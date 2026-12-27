/** Build the free bodies from the edited beam.
 * The hinge variable is positive upwards on the part to its right. */
import { angleVector, nodeLabels, position, type Model } from './engine.js';
import { uniformRuns, type LoadRun } from './beam-load-runs.js';
import { math, numberLatex } from './math.js';
import { courseColors, forceSymbol, horizontalDimension, momentSymbol, symbolLabel } from './symbols.js';

import { beamExpressions, type Interval } from './beam-intervals.js';
import { criticalSolution } from './beam-critical.js';
import { criticalFigure } from './beam-diagrams.js';

type Station = { name: string; x: number };
type Restraint = Station & { kind: 'pin' | 'roller' | 'fixed' | 'hinge'; sign: number; normalY?: number };
type Action = { x: number; fy: number; moment: number; run?: LoadRun };
type Part = { left: Station; right: Station; name: string; restraints: Restraint[]; loads: Action[] };
const num = (value: number) => numberLatex(value);
const short = (value: number) => Number(value.toPrecision(5));
const equation = (tex: string) => `<div class="worked-equation">${math(tex, true)}</div>`;

function separate(model: Model, hinges: string[]) {
    const labels = nodeLabels(model);
    const nodes = [...model.nodes].sort((a,b) => a.x - b.x);
    const stations = nodes.map(node => ({ x: node.x, name: labels.get(node.id)! }));
    const boundaries = stations.filter((s,i) => !i || i === stations.length - 1 || hinges.includes(s.name));
    if (hinges.length < 1 || hinges.length > 2 || boundaries.length !== hinges.length+2 ||
        nodes.length !== model.members.length + 1) return;
    const parts: Part[] = boundaries.slice(1).map((right,i) => {
        const left = boundaries[i];
        const restraints: Restraint[] = [];
        if (i > 0) restraints.push({ ...left, kind: 'hinge', sign: 1 });
        if (i < boundaries.length-2) restraints.push({ ...right, kind: 'hinge', sign: -1 });
        return { left, right, name: left.name + right.name, restraints, loads: [] };
    });
    // Ownership follows the member, even when the load is exactly at a hinge.
    const owner = new Map<string,Part>();
    for (let i = 1; i < nodes.length; i++) {
        const a = nodes[i - 1], b = nodes[i];
        if (a.y !== b.y || a.x >= b.x) return;
        const member = model.members.find(m => (m.a === a.id && m.b === b.id) || (m.a === b.id && m.b === a.id));
        if (!member) return;
        owner.set(member.id, parts.find(part => b.x <= part.right.x)!);
    }
    for (const support of model.supports) {
        const { kind, member, t } = support;
        if (kind !== 'pin' && kind !== 'fixed' && !(kind === 'roller' && angleVector(support.angle).x === 0)) return;
        const point = stations.find(s => s.x === position(model, member, t).x);
        if (!point || hinges.includes(point.name)) return;
        owner.get(member)!.restraints.push({ ...point, kind, sign: 1,
            normalY: kind === 'roller' ? angleVector(support.angle).y : undefined });
    }
    const runs = uniformRuns(model);
    for (const load of model.loads) {
        const part = owner.get(load.member)!;
        const { x } = position(model, load.member, load.t);
        if (load.kind === 'distributed') {
            const run = runs.get(load.id);
            if (!run) return;
            if (run.ids[0] !== load.id) continue;
            if (run.start < part.left.x || run.end > part.right.x) return;
            part.loads.push({ x: (run.start + run.end)/2, fy: run.intensity * (run.end - run.start), moment: 0, run });
        } else if (load.kind === 'force' && load.fx === 0) {
            part.loads.push({ x, fy: load.fy, moment: 0 });
        } else if (load.kind === 'moment') part.loads.push({ x, fy: 0, moment: load.mz });
        else return;
    }
    return parts;
}

function stability(parts: Part[]) {
    const anchors = parts.flatMap(p => p.restraints).filter(r => r.kind === 'pin' || r.kind === 'fixed');
    if (anchors.length !== 1) return;
    const held = new Set<string>();
    const pending = new Set(parts);
    const steps: string[] = [];
    while (pending.size) {
        const before = pending.size;
        for (const part of pending) {
            const known = part.restraints.filter(r => r.kind !== 'hinge' || held.has(r.name));
            const fixed = known.find(r => r.kind === 'fixed');
            if (fixed) steps.push(`The fixed support at ${math(fixed.name)} restrains ${math(part.name)}.`);
            else if (known.length === 2 && known[0].x !== known[1].x) {
                const [a,b] = known.map(r => math(r.name));
                if (known.every(r => r.kind === 'roller')) {
                    steps.push(`The rollers at ${a} and ${b} prevent vertical translation and rotation of ${math(part.name)}. This part alone could still slide horizontally.`);
                } else if (known.every(r => r.kind === 'hinge')) {
                    steps.push(`The adjoining parts prevent vertical movement at ${a} and ${b}. Since the length of ${math(part.name)} is fixed, its ends must also move together horizontally.`);
                } else {
                    const pivot = known.find(r => r.kind !== 'roller')!;
                    const roller = known.find(r => r.kind === 'roller')!;
                    steps.push(`Point ${math(pivot.name)} cannot move vertically. The roller at ${math(roller.name)} prevents rotation of ${math(part.name)} about ${math(pivot.name)}.`);
                }
            } else continue;
            part.restraints.forEach(r => held.add(r.name));
            pending.delete(part);
        }
        if (before === pending.size) return;
    }
    return `<h3>Stability</h3>
        <ol>${steps.map(step => `<li>${step}</li>`).join('')}</ol>
        <p>The ${anchors[0].kind === 'pin' ? 'pin' : 'fixed support'} at ${math(anchors[0].name)} prevents horizontal translation. Each horizontal part maintains its length, so the horizontal displacement at each hinge is zero. With all the supports in contact, the beam is stable and, since ${math('D=0')}, statically determinate.</p>`;
}

/** Keep one drawing scale across all parts. If two stations are too
 * close to dimension, list the offsets from the left end below the figure. */
function freeBody(part: Part, scale: number) {
    const { member, reaction, force } = courseColors;
    const centre = (part.left.x + part.right.x) / 2;
    const at = (x: number) => 210 + scale * (x - centre);
    const left = at(part.left.x), right = at(part.right.x);
    const text = (x: number, y: number, label: string) => `<text x="${x}" y="${y}">${symbolLabel(label)}</text>`;
    const y = 74;
    let drawing = `<path data-rigid-part="${part.name}" d="M${left} ${y}H${right}" stroke="${member}" stroke-width="3"/>`;
    for (const load of part.loads) {
        const x = at(load.x);
        if (load.moment) {
            drawing += momentSymbol(x,y,load.moment,force,'',20) + text(x,31,short(Math.abs(load.moment)) + ' kN m');
        } else if (load.fy) {
            drawing += forceSymbol(x,y,0,load.fy,force,'',34,5,load.fy > 0) + text(x,24,short(Math.abs(load.fy)) + ' kN');
        }
    }
    for (const r of part.restraints) {
        const x = at(r.x);
        const colour = r.kind === 'hinge' ? force : reaction;
        drawing += forceSymbol(x,y,0,r.sign,colour,'',32,5,r.sign < 0) + text(x,131,r.name + '_y');
        if (r.kind !== 'roller') {
            // External horizontal reactions point right, including the fixed end at F.
            const dx = r.kind === 'hinge' ? r.sign : 1;
            const outward = r.kind !== 'hinge' && x > 210;
            drawing += forceSymbol(x,y,dx,0,colour,'',32,5,outward) +
                text(x + (outward ? 37 : -34*dx),60,r.name + '_x');
            if (r.kind === 'fixed') {
                // An anticlockwise arc above the beam leaves both force arrows clear.
                drawing += `<path d="M${x+23} 60 a27 27 0 0 0 -44 -4" stroke="${colour}" stroke-width="2" fill="none"/>
                    <path d="M${x-25} 61l2 -11l7 5Z" fill="${colour}"/>` + text(x,30,'M_' + r.name);
            }
        }
    }
    drawing += text(left+16,96,part.left.name) + text(right-16,96,part.right.name);
    const stations = [...new Set([part.left.x, part.right.x, ...part.restraints.map(r => r.x),
        ...part.loads.map(load => load.x)])].sort((a,b) => a-b);
    const segments = stations.slice(1).map((x,i) => ({
        start: at(stations[i]), end: at(x), label: short(x-stations[i]) + ' m',
    }));
    const crowded = segments.some((s,i) => {
        if (!i) return false;
        const previous = segments[i-1];
        const gap = (s.end - previous.start) / 2;
        return gap < (s.label.length + previous.label.length) * 4.5 + 3;
    });
    const lengths = crowded ? [{ start: left, end: right, label: short(part.right.x-part.left.x) + ' m' }] : segments;
    for (const { start, end, label } of lengths) {
        drawing += horizontalDimension(start,end,166,label);
    }
    const distances = segments.map(s => s.label).join(', ');
    const note = crowded && segments.length > 1 ?
        `<p>Successive distances from ${math(part.left.name)} to ${math(part.right.name)} are ${distances}.</p>` : '';
    return `<svg role="img" aria-label="Free body of ${part.name}" viewBox="0 0 420 180"
        style="display:block;width:100%;max-width:27rem;margin:auto;background:white;fill:${member};text-anchor:middle;font-size:16px">
        <desc>Successive distances from ${part.left.name} to ${part.right.name} are ${distances}.</desc>${drawing}</svg>${note}`;
}

function describeLoads(part: Part) {
    return part.loads.map(({run,x,fy,moment}) => {
        const station = part.restraints.find(r => r.kind === 'hinge' && r.x === x);
        if (station) return `<p>Include the ${moment ? 'applied moment' : 'point load'} at ${math(station.name)} on ${math(part.name)} only. Reverse the hinge forces on the adjoining part.</p>`;
        if (moment) return `<p>The ${short(Math.abs(moment))} kN m applied moment acts ${moment > 0 ? 'anticlockwise' : 'clockwise'}.</p>`;
        const distance = `${short(x - part.left.x)} m from ${math(part.left.name)}`;
        if (!run) return x === part.left.x ? '' : `<p>The ${short(Math.abs(fy))} kN force acts ${distance}.</p>`;
        return `<p>Replace the uniform load by its resultant at the midpoint of the loaded length, ${distance}.</p>` +
            equation(`${num(Math.abs(run.intensity))}(${num(run.end - run.start)})=${num(Math.abs(fy))}\\,\\mathrm{kN}.`);
    }).join('');
}

function sumTerms(terms: string[]) {
    return terms.filter(Boolean).join('+').replaceAll('+-','-') || '0';
}

/** Roller normals point away from the supporting surface. A reaction in the
 * opposite direction is possible in the bilateral model only. */
function rollerContact(parts: Part[], values: Map<string,number>) {
    const notes: string[] = [];
    for (const r of parts.flatMap(p => p.restraints)) {
        if (r.normalY === undefined) continue;
        const force = values.get(r.name)!;
        const compression = force * r.normalY;
        if (compression < -1e-9) {
            const side = r.normalY > 0 ? 'below' : 'above';
            const direction = force < 0 ? 'downwards' : 'upwards';
            notes.push(`Equilibrium requires ${short(Math.abs(force))} kN ${direction} at ${math(r.name)}. A roller ${side} the beam can only push on it. Contact would be lost. Remove this restraint and check stability again before using the reactions.`);
        } else if (Math.abs(compression) <= 1e-9) {
            notes.push(`The reaction at ${math(r.name)} is zero. The roller carries no load. This is the limiting case for contact.`);
        }
    }
    return notes.length ? `<aside class="roller-contact"><h4>Check roller contact</h4>${notes.map(note => `<p>${note}</p>`).join('')}</aside>` : '';
}

/** Take moments about one unknown, then use vertical equilibrium.
 * A previously solved hinge enters the next body with the opposite sign. */
function equilibrium(parts: Part[], cut?: CompoundCut) {
    let fixedMoment=0;
    const scale = 296 / Math.max(...parts.map(p => p.right.x - p.left.x));
    const values = new Map<string,number>();
    const pending = new Set(parts);
    const steps: string[] = [];
    const count = (part: Part) => part.restraints.reduce((n,r) => n + (r.kind === 'fixed' ? 2 : 1),0);
    const counts = parts.map(p => `${count(p)} on ${math(p.name)}`);
    let start = '';
    while (pending.size) {
        const unknowns = (part: Part) => part.restraints.filter(r => !values.has(r.name));
        const part = [...pending].find(p => unknowns(p).reduce((n,r) => n + (r.kind === 'fixed' ? 2 : 1),0) === 2);
        if (!part) return;
        if (!steps.length) start = math(part.name);
        const [pivot, other] = unknowns(part).sort((a,b) => Number(a.kind === 'hinge') - Number(b.kind === 'hinge'));
        const actions = [...part.loads];
        let transfer = '';
        for (const r of part.restraints) {
            if (!values.has(r.name)) continue;
            const fy = r.sign * values.get(r.name)!;
            actions.push({ x: r.x, fy, moment: 0 });
            transfer += `<p>At ${math(r.name)}, the adjoining part exerts ${fy ? `${short(Math.abs(fy))} kN ${fy > 0 ? 'upwards' : 'downwards'}` : 'no vertical force'} on ${math(part.name)}.</p>`;
        }
        const coefficient = other ? other.sign * (other.x - pivot.x) : 1;
        if (!coefficient) return;
        const moment = actions.reduce((total,a) => total + a.moment + a.fy * (a.x - pivot.x),0);
        const second = -moment / coefficient;
        const first = -(actions.reduce((total,a) => total + a.fy,0) + (other ? second * other.sign : 0)) / pivot.sign;
        if (other) values.set(other.name,second);
        else fixedMoment=second;
        values.set(pivot.name,first);
        const symbol = other ? `{${other.name}}_y` : `M_{${pivot.name}}`;
        const moments = actions.map(a => {
            if (a.moment) return num(a.moment);
            const arm = a.x - pivot.x;
            return a.fy && arm ? `${num(a.fy * Math.sign(arm))}(${num(Math.abs(arm))})` : '';
        });
        const forces = actions.filter(a => a.fy).map(a => num(a.fy));
        if (other) forces.push(num(other.sign * second));
        const sense = !other ? 'clockwise' : other.sign > 0 ? 'downwards' : 'upwards';
        const unit = other ? 'kN' : 'kN\\,m';
        const factor = coefficient === 1 ? '' : coefficient === -1 ? '-' : num(coefficient);
        const vertical = `{${pivot.name}}_y`;
        const location = pivot.x === part.left.x || pivot.x === part.right.x ? '' :
            `<p>${math(pivot.name)} is ${short(pivot.x - part.left.x)} m from ${math(part.left.name)} and ${short(part.right.x - pivot.x)} m from ${math(part.right.name)}.</p>`;
        steps.push(`<h4>Equilibrium of ${math(part.name)}</h4>${freeBody(part,scale)}${location}${describeLoads(part)}${transfer}
            <p>Take moments about ${math(pivot.name)} to eliminate ${math(vertical)}.</p>` +
            equation(`\\sum M_{${pivot.name}}=${sumTerms([...moments,factor + symbol])}=0.`) +
            equation(`${symbol}=${num(second)}\\,\\mathrm{${unit}}.`) +
            equation(`\\sum F_y=${sumTerms([(pivot.sign < 0 ? '-' : '') + vertical,...forces])}=0.`) +
            equation(`${vertical}=${num(first)}\\,\\mathrm{kN}.`) +
            (second < 0 ? `<p>${math(symbol)} acts ${sense} on ${math(part.name)}.</p>` : ''));
        pending.delete(part);
    }
    const unknowns=counts.length===2?counts.join(' and '):counts[0]+', '+counts[1]+' and '+counts[2];
    const hinge=parts[0].right.name;
    const anchor=parts.flatMap(part=>part.restraints).find(r=>r.kind==='pin'||r.kind==='fixed')!;
    const unanchored=parts[0].restraints.includes(anchor)?parts[1]:parts[0];
    const horizontal=parts.length===2
        ? equation(`\\sum F_x=${anchor.name}_x=0`)+equation(`\\sum F_x(${unanchored.name})=${hinge}_x=0`)
        : '<p>Each end part has only one hinge. Horizontal equilibrium of these two parts gives zero horizontal force at both hinges.</p>';
    return `${rollerContact(parts,values)}<h3 data-study-step="Equilibrium">Which part can you solve first?</h3>
        <p>There are no applied horizontal forces. Horizontal equilibrium of the whole beam gives zero horizontal reaction.</p>${horizontal}
        <p>Count the remaining unknowns. There are ${unknowns}. Start with ${start}, where the vertical force and moment equations suffice.</p>
        <p>We use the same scale for the free bodies. Take upward forces and anticlockwise moments as positive in the equations. Each unknown is positive in the direction of its arrow. A negative value reverses that direction.</p>${steps.join('')}` + (cut ? compoundDiagrams(parts,values,fixedMoment,cut) : '');
}

export function compoundBeamSolution(model: Model, hinges: string[], cut?: CompoundCut) {
    const parts = separate(model, hinges);
    if (!parts) return;
    const check = stability(parts);
    if (!check) return;
    const steps = equilibrium(parts,cut);
    if (steps) return check + steps;
}

// Restore each line load after finding reactions. A resultant for a whole
// part cannot be used when the cut passes through the loaded length.
export interface CompoundCut {
    model: Model;
    member: string;
    station: number;
    side: 'left'|'right';
}

function compoundDiagrams(parts:Part[], values:Map<string,number>, fixedMoment:number, cut:CompoundCut) {
    const {model,member,station,side}=cut;
    const origin=parts[0].left.x;
    const intervals:Interval[]=[];
    for (const part of parts) {
        const actions=[...part.loads];
        for (const r of part.restraints) {
            actions.push({x:r.x,fy:r.sign*values.get(r.name)!,moment:r.kind==='fixed'?fixedMoment:0});
        }
        const boundaries=new Set([part.left.x,part.right.x]);
        for (const action of actions) {
            if (action.run) {
                boundaries.add(action.run.start);
                boundaries.add(action.run.end);
            } else boundaries.add(action.x);
        }
        const stations=[...boundaries].sort((a,b)=>a-b);
        // Each hinge starts a new free body. Apply its transferred force once.
        let V=0, M=0;
        for (const [i,x] of stations.entries()) {
            let intensity=0;
            for (const {run,fy,moment,x:at} of actions) {
                if (run) {
                    if (run.start<=x && x<run.end) intensity+=run.intensity;
                } else if (at===x) {
                    V+=fy;
                    M-=moment;
                }
            }
            const next=stations[i+1];
            if (next===undefined) break;
            const length=next-x;
            const shear=[V,intensity,0],moment=[M,V,intensity/2,0];
            M+=V*length+intensity*length**2/2;
            V+=intensity*length;
            intervals.push({from:x-origin,to:next-origin,member:part.name,
                start:(x-part.left.x)/(part.right.x-part.left.x),end:(next-part.left.x)/(part.right.x-part.left.x),
                shear,moment,endV:V,endM:M});
        }
        // Each isolated part must close independently, including its end actions.
        if (Math.abs(V)>1e-7 || Math.abs(M)>1e-7) return '';
    }
    const offset=position(model,member,0).x-origin;
    const beam={offset,intervals,length:parts.at(-1)!.right.x-origin};
    const x=position(model,member,station).x-origin;
    const forwards=position(model,member,1).x>position(model,member,0).x;
    const localFace=station===0?'right':station===1?'left':side;
    const face=forwards?localFace:localFace==='right'?'left':'right';
    const hingeValue=(moment:number)=>num(Math.abs(moment)<1e-10?0:moment);
    const hinges=parts.slice(1).map(part=>part.left.x-origin);
    const checks=parts.slice(1).map(part=>{
        const at=part.left.x-origin;
        const before=intervals.find(p=>p.to===at)!;
        const after=intervals.find(p=>p.from===at)!;
        const name=part.left.name;
        // A moment applied at the hinge can change one limit.
        return equation('M('+name+'^-)='+hingeValue(before.endM)+',\\quad M('+name+'^+)='+hingeValue(after.moment[0]));
    }).join('');
    return beamExpressions(model,member,station,face,beam)+criticalFigure(beam,{x,face},hinges)+
        '<h4>Internal hinges</h4><p>Each hinge transmits force and allows the two parts to rotate independently. Check the moment on each side in '+math('\\mathrm{kN\\,m}')+'.</p>'+
        checks+criticalSolution(beam,'X',hinges)+criticalFigure(beam,undefined,hinges);
}
