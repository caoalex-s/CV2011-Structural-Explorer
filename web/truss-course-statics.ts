/** Hand-solution sequences for editable ideal trusses. */
import { sectionCentres } from './section-centres.js';
import { trussReactionFigure } from './reaction-figure.js';
import { jointFreeBody } from './joint-free-body.js';
import { directionTriangle } from './truss-directions.js';
import { sectionSketch, sectionFreeBody } from './truss-section-sketch.js';
import { balanceLine, signedMember } from './truss-notation.js';
import { solve, halfUnit, type Drawing, type Joint } from './ideal-truss.js';
import { add, integer, mul, fraction, type Fraction } from './frame-rational.js';
import { math, measureUnits, quantity } from './math.js';

type Force = { otherEnd?: string; display?: string; label: string; point: Joint; x: number; y: number; projections?: [number, number] };
type Part = { hinge: Joint; joints: Set<string> };
type Balance = { part?: Part; unknowns: Force[]; known: Force[]; centre: Joint; values: number[] };
type Side = 'left' | 'right';
const axes = ['x', 'y'] as const;

const equations = (line: string) => '<div class="worked-equation">' + math(line, true) + '</div>';
const memberName = ([a, b]: [string, string]) => [a, b].sort().join('');
const pointLoad = (point: Joint): Force => ({ label: 'P_{' + point.id + '}', point, x: point.fx, y: point.fy });
const moment = (force: Force, about: Joint) => (force.point.x - about.x) * force.y - (force.point.y - about.y) * force.x;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** Use independent balance equations and check any remaining rows for consistency. */
function solveBalance(rows: number[][], rhs: number[], unknowns: number): number[] | undefined {
    const system = rows.map((row, index) => {
        const scale = Math.max(...row.map(Math.abs), 1);
        return [...row, rhs[index]].map(value => value / scale);
    });
    for (let column = 0; column < unknowns; column++) {
        let pivot = column;
        for (let row = column + 1; row < system.length; row++) {
            if (Math.abs(system[row][column]) > Math.abs(system[pivot][column])) pivot = row;
        }
        if (Math.abs(system[pivot][column]) < 1e-10) return;
        [system[column], system[pivot]] = [system[pivot], system[column]];
        const divisor = system[column][column];
        system[column] = system[column].map(value => value / divisor);
        system.forEach((row, index) => {
            if (index === column) return;
            const factor = row[column];
            system[index] = row.map((value, j) => value - factor * system[column][j]);
        });
    }
    const values = system.slice(0, unknowns).map(row => row[unknowns]);
    if (rows.some((row, index) => Math.abs(sum(row.map((coefficient, i) => coefficient * values[i])) - rhs[index]) >
        1e-8 * Math.max(1, Math.abs(rhs[index]), sum(row.map((coefficient, i) => Math.abs(coefficient * values[i])))))) return;
    return values.map(value => Math.abs(value) < 1e-10 ? 0 : value);
}

// Removing a shared pin disconnects the two parts. Moments about the pin
// eliminate both components it transmits, even when the pin carries a load.
function* pinParts(drawing: Drawing) {
    for (const hinge of drawing.joints) {
        const remaining = new Set(drawing.joints.filter(j => j !== hinge).map(j => j.id));
        while (remaining.size) {
            const joints = new Set([remaining.values().next().value!]);
            for (const id of joints) {
                remaining.delete(id);
                for (const [a,b] of drawing.bars) {
                    if (a === hinge.id || b === hinge.id) continue;
                    if (a === id) joints.add(b);
                    if (b === id) joints.add(a);
                }
            }
            if (joints.size < drawing.joints.length - 1) yield { hinge, joints };
        }
    }
}

function supportBalance(drawing: Drawing): Balance | undefined {
    const centre = drawing.joints.find(joint => joint.support === 'pin') ?? drawing.joints[0];
    if (!centre) return;
    const unknowns = drawing.joints.flatMap(point => {
        if (point.support === 'free') return [];
        const normals = point.support === 'pin' ? [[1, 0, 'x'], [0, 1, 'y']] :
            [[point.rx, point.ry, point.ry === 0 && point.rx > 0 ? 'x' : point.rx === 0 && point.ry > 0 ? 'y' : 'r']];
        return normals.map(([rawX, rawY, name]) => {
            const length = Math.hypot(Number(rawX), Number(rawY));
            return { label: point.id + '_' + name, point, x: Number(rawX) / length, y: Number(rawY) / length };
        });
    });
    const known = drawing.joints.map(pointLoad);
    if (unknowns.length === 4) {
        // Prefer the free body with the fewest reactions, as in a hand solution.
        const count = (part: Part) => unknowns.filter(f => part.joints.has(f.point.id)).length;
        for (const part of [...pinParts(drawing)].sort((a,b) => count(a)-count(b))) {
            const project = [
                (force: Force) => force.x, (force: Force) => force.y,
                (force: Force) => moment(force, centre),
                (force: Force) => part.joints.has(force.point.id) ? moment(force, part.hinge) : 0,
            ];
            const values = solveBalance(project.map(fn => unknowns.map(fn)),
                project.map(fn => -sum(known.map(fn))), 4);
            if (values) return { unknowns, known, centre, values, part };
        }
        return;
    }
    if (unknowns.length !== 3) return;
    const values = balanceForces(unknowns, known, centre);
    if (values) return { unknowns, known, centre, values };
}

function balanceForces(unknowns: Force[], known: Force[], centre: Joint, includeMoment = true) {
    const project = [...axes.map(axis => (force: Force) => force[axis])];
    if (includeMoment) project.push(force => moment(force, centre));
    return solveBalance(project.map(component => unknowns.map(component)),
        project.map(component => -sum(known.map(component))), unknowns.length);
}

const scaled = (forces: Force[], values: number[]) => forces.map((force, index) =>
    ({ ...force, x: force.x * values[index], y: force.y * values[index] }));

function direction(point: Joint, other: Joint, label: string): Force {
    const dx = other.x - point.x, dy = other.y - point.y;
    const length = Math.hypot(dx, dy);
    return { label, point, x: dx / length, y: dy / length, projections: [dx, dy] };
}

// Keep the drawing's end order on the page. The sorted key is used only for
// matching the two ends of a bar in the existing joint and section APIs.
function member(point: Joint, other: Joint, bar: [string,string]): Force {
    return { ...direction(point, other, 'F_{' + memberName(bar) + '}'), otherEnd:other.id, display: 'F_{' + bar.join('') + '}' };
}

type Line = 'x' | 'y' | Joint;
const project = (x: number, y: number, point: Joint, line: Line) =>
    line === 'x' ? x : line === 'y' ? y : (point.x - line.x) * y - (point.y - line.y) * x;

function radical(square: number) {
    let factor = 1;
    for (let i = 2; i*i <= square; i++) {
        while (square % (i*i) === 0) {
            factor *= i;
            square /= i*i;
        }
    }
    return { factor, square };
}

function magnitude(coefficient: Fraction, square = 1): string {
    if (!coefficient.n) return '0';
    const root = radical(square);
    const {n,d} = mul(coefficient,integer(root.factor));
    const abs = n < 0n ? -n : n;
    const top = root.square === 1 ? String(abs) :
        (abs === 1n ? '' : String(abs)) + '\\sqrt{' + root.square + '}';
    return (n < 0n ? '-' : '') + (d === 1n ? top : '\\frac{' + top + '}{' + d + '}');
}

// The joint solver stores force per unit length. Express fractional
// projections in half-metres before extracting square factors. Divide
// the coefficient by the same scale to preserve the physical force.
function workedSteps(drawing: Drawing) {
    const forces = solve(drawing).forces;
    if (!forces) return;
    const records = new Map<string, { dx: number; dy: number; coefficient: Fraction }>();
    forces.forEach((entry, index) => {
        const bar = drawing.bars[index];
        const point = drawing.joints.findIndex(j => j.id === (bar ? bar[0] : entry.name[0]));
        const key = bar ? 'F_{' + memberName(bar) + '}' : entry.name[0] + '_' + entry.name[1];
        records.set(key, { dx:entry.entries[2*point], dy:entry.entries[2*point+1], coefficient:entry.coefficient });
    });
    function components(force: Force) {
        const data = records.get(force.label);
        if (!data) return {dx:force.x, dy:force.y, coefficient:integer(1)};
        if (!force.projections) return data;
        return {dx:force.projections[0], dy:force.projections[1], coefficient:data.coefficient};
    }
    function answer(force: Force) {
        const {dx,dy,coefficient} = components(force);
        const scale = Number.isInteger(dx) && Number.isInteger(dy) ? 1 : 2;
        const value = magnitude(mul(coefficient, fraction(1n, BigInt(scale))), (dx*dx+dy*dy)*scale*scale);
        const result = (force.display ?? force.label) + '=' + quantity(value,measureUnits.force);
        return equations(force.projections ? signedMember(result, Number(coefficient.n)) : result);
    }
    function line(balance: Balance, axis: Line, part?: Part) {
        const name = typeof axis === 'string' ? 'F_' + axis : 'M_{' + axis.id + '}';
        const terms: string[] = [];
        const denominator = typeof axis==='object' && 'denominator' in axis ? Number(axis.denominator) : 2;
        const units = (value:number)=>BigInt(Math.round(value*denominator));
        const onBody = (force: Force) => !part || part.joints.has(force.point.id);
        for (const force of balance.unknowns.filter(onBody)) {
            const vector = components(force);
            const scale = Number.isInteger(vector.dx) && Number.isInteger(vector.dy) ? 1 : 2;
            const dx = scale * vector.dx, dy = scale * vector.dy;
            const p = project(dx,dy,force.point,axis);
            if (!units(p)) continue;
            const length = Math.sqrt(dx*dx+dy*dy);
            const {factor,square} = radical(dx*dx+dy*dy);
            // A moment arm can itself be a half metre.
            const ratio = !Number.isInteger(p) ? magnitude(fraction(units(p),BigInt(denominator)*BigInt(dx*dx+dy*dy)), dx*dx+dy*dy) :
                Number.isInteger(length) ? magnitude(fraction(BigInt(p),BigInt(length))) :
                Math.abs(p) % factor === 0 ? (p < 0 ? '-' : '') + '\\frac{' + Math.abs(p)/factor + '}{\\sqrt{' + square + '}}' :
                magnitude(fraction(BigInt(p),BigInt(dx*dx+dy*dy)),dx*dx+dy*dy);
            terms.push((ratio === '1' ? '' : ratio === '-1' ? '-' : ratio) + (force.display ?? force.label));
        }
        for (const force of balance.known.filter(onBody)) {
            const {dx,dy,coefficient} = components(force);
            if (typeof axis === 'string') {
                const component = mul(halfUnit(axis === 'x' ? dx : dy),coefficient);
                if (component.n) terms.push(magnitude(component));
            } else {
                // A known inclined force can give two signed moment terms.
                for (const [direction,arm] of [[dy,force.point.x-axis.x],[dx,axis.y-force.point.y]]) {
                    const component = mul(halfUnit(direction),coefficient);
                    if (!units(arm) || !component.n) continue;
                    const sign = (component.n < 0n) !== (arm < 0) ? '-' : '';
                    const size = magnitude(component).replace(/^-/,'');
                    const distance = Number.isInteger(2*arm) ? Math.abs(arm) :
                        magnitude(fraction(units(Math.abs(arm)),BigInt(denominator)));
                    terms.push(sign + size + '(' + distance + ')');
                }
            }
        }
        if (!terms.length) return '';
        return balanceLine(name,terms);
    }
    function show(balance: Balance, includeMoment: boolean, onlyMoment = false) {
        const geometry = balance.unknowns.map(force => force.projections
            ? directionTriangle(force.display ?? force.label, ...force.projections) : '').join('');
        const momentLine = includeMoment ? line(balance,balance.centre) : '';
        const componentLines = onlyMoment ? '' : axes.map(axis => line(balance,axis)).join('');
        const part = balance.part;
        const extra = part ? '<p>Separate the truss at the common pin ' + math(part.hinge.id) +
            '. Keep ' + math([...part.joints,part.hinge.id].join(',')) +
            '. Taking moments about the pin eliminates both forces it transmits.</p>' + line(balance,part.hinge,part) : '';
        return geometry + momentLine + componentLines + extra;
    }
    // Resolve the two cut members on either side of the common pin.
    // The point load at the pin is a separate external action on its body.
    function pinForce(pin:string, cut:Force[]) {
        const incident = cut.filter(f => f.otherEnd === pin || f.point.id === pin);
        if (incident.length < 2) return '';
        const lines = axes.map(axis => {
            const values = incident.map(force => {
                const {dx,dy,coefficient} = components(force);
                return mul(halfUnit(axis==='x' ? dx : dy), coefficient);
            });
            const terms = values.map(value=>magnitude(value)).join('+').replaceAll('+-','-');
            return equations(pin+'_'+axis+'='+terms+'='+quantity(magnitude(values.reduce(add)),measureUnits.force));
        });
        return '<h4>Pin force</h4><p>At '+math(pin)+', add the components of '+
            math(incident.map(f=>f.display).join(', '))+' acting on the retained part.</p>'+lines.join('');
    }
    return { show, answer, line, pinForce, complete:(balance: Balance, includeMoment: boolean) =>
        show(balance,includeMoment) + balance.unknowns.map(answer).join('') };
}

// Remove only bars already proved to carry zero force. In particular, a
// support or a loaded joint cannot be treated as an unloaded connection.
function zeroForceSteps(drawing: Drawing, solved: Map<string, number>) {
    const steps: { point: Joint; zero: Force[]; chord: Force[] }[] = [];
    const points = new Map(drawing.joints.map(point => [point.id, point]));
    const parallel = (a: Force, b: Force) => {
        const [x,y] = a.projections!, [u,v] = b.projections!;
        return x*v === y*u;
    };
    let changed = true;
    while (changed) {
        changed = false;
        for (const point of drawing.joints) {
            if (point.support !== 'free' || point.fx || point.fy) continue;
            const incident = drawing.bars.filter(bar => bar.includes(point.id) && !solved.has(memberName(bar)))
                .map(bar => member(point,points.get(bar[0] === point.id ? bar[1] : bar[0])!,bar));
            if (incident.length !== 2 && incident.length !== 3) continue;
            const chord = incident.filter(a => incident.some(b => a !== b && parallel(a,b)));
            if (chord.length !== (incident.length === 2 ? 0 : 2)) continue;
            const zero = incident.filter(f => !chord.includes(f));
            steps.push({point, zero, chord});
            zero.forEach(f => solved.set(f.label.slice(3,-1),0));
            changed = true;
        }
    }
    return steps;
}

export function trussByJoints(drawing: Drawing) {
    const support = supportBalance(drawing);
    if (!support) return;
    const actions = [...scaled(support.unknowns, support.values), ...support.known];
    const ends = new Map(drawing.joints.map(point => [point.id, point]));
    const solved = new Map<string, number>();
    const zeroSteps = zeroForceSteps(drawing,solved);
    const steps: Balance[] = [];
    // For a shared pin, establish the reactions on the separated parts first.
    let reactionsAt = support.part ? 0 : -1;
    for (let pass = 0; pass <= drawing.bars.length; pass++) {
        let progressed = false;
        for (const point of drawing.joints) {
            if (reactionsAt < 0 && point.support !== 'free') continue;
            const unknowns: Force[] = [];
            const known = actions.filter(action => action.point === point);
            for (const bar of drawing.bars.filter(pair => pair.includes(point.id))) {
                const name = memberName(bar);
                const other = ends.get(bar[0] === point.id ? bar[1] : bar[0])!;
                const action = member(point, other, bar);
                const value = solved.get(name);
                if (value === undefined) unknowns.push(action);
                else known.push({ ...action, x: value * action.x, y: value * action.y });
            }
            if (!unknowns.length || unknowns.length > 2) continue;
            const values = balanceForces(unknowns, known, point, false);
            if (!values) continue;
            steps.push({ unknowns, known, values, centre: point });
            unknowns.forEach((force, index) => solved.set(force.label.slice(3, -1), values[index]));
            progressed = true;
        }
        if (solved.size === drawing.bars.length) break;
        if (!progressed) {
            if (reactionsAt >= 0) break;
            reactionsAt = steps.length;
        }
    }
    // A local equation sequence cannot establish consistency at an unsolved joint.
    for (const point of drawing.joints) {
        const incident = drawing.bars.filter(pair => pair.includes(point.id));
        if (incident.some(bar => !solved.has(memberName(bar)))) continue;
        const known = actions.filter(action => action.point === point);
        for (const bar of incident) {
            const other = ends.get(bar[0] === point.id ? bar[1] : bar[0])!;
            const action = direction(point, other, '');
            const value = solved.get(memberName(bar))!;
            known.push({ ...action, x: value * action.x, y: value * action.y });
        }
        if (!balanceForces([], known, point, false)) return;
    }
    return { support, zeroSteps, steps, solved, reactionsAt: reactionsAt < 0 ? steps.length : reactionsAt, complete: solved.size === drawing.bars.length };
}

export function trussBySection(drawing: Drawing, cut: number, axis: 'x' | 'y', side: Side, centreId: string, explain = false) {
    if (!Number.isFinite(cut) || drawing.joints.some(point => Math.abs(point[axis] - cut) < 1e-9)) return;
    const retained = (point: Joint) => side === 'left' ? point[axis] < cut : point[axis] > cut;
    return retainedSection(drawing, drawing.joints.filter(retained).map(j => j.id), centreId, explain);
}

export function retainedSection(drawing: Drawing, ids: string[], centreId: string, explain = false) {
    const support = supportBalance(drawing);
    const centre = centreId.startsWith('@')
        ? sectionCentres(drawing,new Set(ids)).find(choice=>choice.key===centreId)?.point
        : drawing.joints.find(joint => joint.id === centreId);
    const retained = (point: Joint) => ids.includes(point.id);
    if (!support || !centre || !ids.length || ids.some(id => !drawing.joints.some(j => j.id === id))) return;
    const ends = new Map(drawing.joints.map(point => [point.id, point]));
    const unknowns = drawing.bars.flatMap(bar => {
        const a = ends.get(bar[0])!, b = ends.get(bar[1])!;
        if (retained(a) === retained(b)) return [];
        return [retained(a) ? member(a,b,bar) : member(b,a,bar)];
    });
    if (!unknowns.length) return;
    const known = [...scaled(support.unknowns, support.values), ...support.known].filter(force => retained(force.point));
    const values = unknowns.length <= 3 ? balanceForces(unknowns, known, centre) : undefined;
    if (!values) {
        // A curved cut can isolate one force despite a dependent system.
        const active = unknowns.filter(force => Math.abs(moment(force,centre)) > 1e-9);
        if (active.length !== 1) {
            if (!explain) return;
            return {support, section:{unknowns:[],known,centre,values:[]}, cutForces:unknowns,
                retained: drawing.joints.filter(retained).map(j => j.id), partial:true, unresolved:true};
        }
        const value = -sum(known.map(force => moment(force,centre))) / moment(active[0],centre);
        return { support, section: { unknowns:active, known, centre, values:[value] }, cutForces:unknowns,
            retained:drawing.joints.filter(retained).map(j => j.id), partial:true };
    }
    return { support, cutForces:unknowns, partial:false, section: { unknowns, known, centre, values },
        retained: drawing.joints.filter(retained).map(point => point.id) };
}

export function renderTrussJoints(drawing: Drawing, focus = '', continuous = false): string {
    const outcome = trussByJoints(drawing);
    if (!outcome) return '';
    const work = workedSteps(drawing);
    if (!work) return '';
    const zeroSteps = outcome.zeroSteps.map(({point,zero,chord}) => {
        const body = {centre:point, unknowns:zero, values:zero.map(() => 0), known:[]};
        const heading = '<h4>Joint ' + math(point.id) + '</h4><div class="joint-step">' +
            jointFreeBody(point.id,[...zero,...chord],[])+'<div>';
        if (!chord.length) return heading + '<p>Only two non-collinear member forces remain at this unloaded joint. Neither can balance the other.</p>' +
            work.complete(body,false)+'</div></div>';
        const [dx,dy] = chord[0].projections!;
        const axis = !dy ? 'y' : !dx ? 'x' : undefined;
        const line = axis ? work.line(body,axis) :
            balanceLine('F_{\\perp}',[zero[0].display + '\\sin\\theta']);
        return heading + '<p>The lines of action of ' + math(chord[0].display!) + ' and ' +
            math(chord[1].display!) + ' coincide. Resolve perpendicular to this line.' +
            (axis ? '' : ' Here ' + math('\\theta') + ' is the angle from the chord to the third member, so ' +
                math('\\sin\\theta\\ne0') + '.') + '</p>' + line + work.answer(zero[0]) +
            '<p>The two collinear forces balance each other. Their magnitudes need not be zero.</p></div></div>';
    });
    const steps = outcome.steps.map(step => {
        const id = step.centre.id;
        const known = step.known.filter(force=>force.projections && Math.hypot(force.x,force.y)>1e-9);
        const reactions = step.known.filter(force=>!force.projections && !force.label.startsWith('P_'));
        const given = step.known.filter(force=>force.label.startsWith('P_') && (force.x || force.y))
            .map(force=>equations(force.label+'='+quantity('('+force.x+','+force.y+')',measureUnits.force))).join('');
        const transferred = known.length ? '<div class="known-forces"><p>Carry '+math(known.map(f=>f.display??f.label).join(', '))+
            ' across to '+math(id)+'. Each member acts in opposite directions at its two ends.</p>'+known.map(work.answer).join('')+'</div>' : '';
        return '<h4>Joint '+math(id)+'</h4><div class="joint-step">'+jointFreeBody(id,step.unknowns,step.known)+
            '<div>'+given+reactions.map(work.answer).join('')+transferred+work.complete(step,false)+'</div></div>';
    });
    const first = outcome.reactionsAt;
    const reactions = '<h3>Support reactions</h3>' + trussReactionFigure(drawing) + work.complete(outcome.support,true);
    const section = (heading: string, body: string) => body ? '<h3>'+heading+'</h3>'+body : '';
    const prior = section('Zero-force members',zeroSteps.join('')) +
        section('Joint equilibrium',steps.slice(0, first).join(''));
    const sequence = prior + reactions + section('Joint equilibrium',steps.slice(first).join(''));
    const conclusion = outcome.complete ? '<p>Positive forces indicate tension. Negative forces indicate compression.</p>' :
        '<p>The remaining joints need another known force. Choose a section that isolates a member force.</p>';
    if (!focus) return sequence + conclusion;

    const index = outcome.steps.findIndex(step=>step.centre.id===focus);
    const zero = outcome.zeroSteps.findIndex(step=>step.point.id===focus);
    let selected = zero >= 0 ? zeroSteps[zero] : steps[index];
    if (!selected) {
        // The final joint often has no unknowns. Use it as a check rather
        // than silently redirecting the student to the start of the truss.
        const joint = drawing.joints.find(p=>p.id===focus);
        if (!joint) return sequence+conclusion;
        const incident = drawing.bars.filter(pair=>pair.includes(focus));
        if (incident.some(bar=>!outcome.solved.has(memberName(bar))))
            return '<p>Joint '+math(focus)+' needs another known force. Use a section first.</p>'+sequence+conclusion;
        const known = [...scaled(outcome.support.unknowns,outcome.support.values),...outcome.support.known]
            .filter(f=>f.point===joint);
        for (const bar of incident) {
            const other = drawing.joints.find(p=>p.id===bar.find(id=>id!==focus))!;
            known.push(...scaled([member(joint,other,bar)],[outcome.solved.get(memberName(bar))!]));
        }
        selected = '<h4>Check at joint '+math(focus)+'</h4>'+jointFreeBody(focus,[],known)+
            work.complete({centre:joint,known,unknowns:[],values:[]},false);
    }
    if (continuous) {
        // Highlight the requested joint in place, preserving the order in
        // which the support reactions and member forces become available.
        const joint = '<section class="selected-joint" data-joint="'+focus+'">'+selected+'</section>';
        const work = zero >= 0 || index >= 0 ? sequence.replace(selected,()=>joint) : sequence+joint;
        // Derive the route from the actual balances, including the point at
        // which reactions first enter and a final verification joint if needed.
        const order = outcome.steps.map(step => step.centre.id);
        order.splice(first,0,'');
        order.unshift(...outcome.zeroSteps.map(step=>step.point.id));
        if (zero<0 && index<0) order.push(focus);
        const target = zero>=0 ? zero : index<0 ? order.length-1 :
            outcome.zeroSteps.length+index+(index>=first ? 1 : 0);
        const route = order.map((id,i) => '<li'+(i===target ? ' class="joint-goal"' : '')+'>'+
            (id ? math(id) : 'Reactions')+'</li>').join('');
        return '<div class="joint-route"><h3>Find the forces at joint '+math(focus)+'</h3>'+
            '<ol aria-label="Order of equilibrium calculations">'+route+'</ol></div>'+work+conclusion;
    }
    // Separate a compound truss at the pin before using the support reactions.
    const prerequisite = outcome.support.part ? reactions : '';
    const remainder = outcome.support.part ? prior + section('Joint equilibrium',steps.slice(first).join('')) : sequence;
    return prerequisite + '<section class="selected-joint" data-joint="'+focus+'">'+selected+'</section>'+
        '<details class="joint-sequence"><summary>'+
        (prerequisite ? 'All joints' : 'Full sequence and support reactions')+'</summary>'+remainder+conclusion+'</details>';

}

function sectionSolution(drawing: Drawing, outcome: ReturnType<typeof retainedSection>, pinJoint?:string) {
    if (!outcome) return '';
    const work = workedSteps(drawing);
    if (!work) return '';
    const { support, section, retained, cutForces, partial } = outcome;
    const reactions = section.known.some(f => f.point.support !== 'free') ?
        '<h3 data-study-step="Reactions">Support reactions</h3>' + trussReactionFigure(drawing) + work.complete(support,true) : '';
    const activeAt = (point: Joint) => cutForces.filter(f => Math.abs(moment(f,point)) > 1e-9);
    const active = activeAt(section.centre);
    const through = cutForces.filter(f => !active.includes(f));
    const names = (forces: Force[]) => math(forces.map(f => f.display).join(', '));
    const centre = math(section.centre.id);
    const choice = through.length ? '<p>' + (through.length === 1 ? 'The line of action of ' : 'The lines of action of ') +
        names(through) + (through.length === 1 ? ' passes' : ' pass') + ' through ' + centre +
        '. ' + (active.length === 1 ? 'Taking moments here isolates ' + names(active) + '.' : '') + '</p>' : '';
    const body = sectionSketch(drawing,retained,section.centre.id) +
        sectionFreeBody(drawing,retained,section.centre,cutForces,section.known);
    const start = '<h3 data-study-step="Free body">Section equilibrium</h3>' + body + '<p>Keep ' + math(retained.join(',')) +
        '. Assume tension in ' + names(cutForces) + '. Take moments about ' + centre + '.</p>' + choice;
    const equilibrium = '<h3 data-study-step="Equilibrium" data-use-cut>Member forces</h3>';
    const attempt = {...section, unknowns:cutForces};
    if (outcome.unresolved) {
        const alternative = drawing.joints.find(point => activeAt(point).length === 1);
        const hint = alternative ? 'Take moments about ' + math(alternative.id) + ' to isolate ' +
            names(activeAt(alternative)) + '.' : 'Move the cut so that all but one of the unknown forces pass through the same point.';
        return '<div data-unresolved>' + start + (work.line(attempt,section.centre) || balanceLine('M_{'+section.centre.id+'}',[])) + '<p>' +
            (active.length ? 'The moment equation still contains ' + names(active) + '.' :
                'Every cut force has zero moment about this point.') + ' ' + hint + '</p></div>';
    }
    if (partial) {
        const check = drawing.joints.find(p => p.support === 'roller' && p !== support.centre);
        const whole = {...support, unknowns:[], known:[...support.known,...scaled(support.unknowns,support.values)]};
        const reactionCheck = check && reactions ? work.line(whole,check) : '';
        return reactions + start + equilibrium + work.show(attempt,true,true) + section.unknowns.map(work.answer).join('') +
            '<p>Use a joint or another cut for the remaining forces.</p>' +
            (reactionCheck ? '<h4>Reaction check</h4>' + reactionCheck : '');
    }
    // Substitute each new result before forming the next balance. Where
    // simultaneous equations are necessary, keep them together.
    const geometry = cutForces.map(f => directionTriangle(f.display!,...f.projections!)).join('');
    const remaining = [...cutForces];
    const known = [...section.known];
    const lines: Line[] = [section.centre,'y','x'];
    const onLine = (axis: Line) => remaining.filter(f => Math.abs(project(f.x,f.y,f.point,axis)) > 1e-9);
    let sequence = '';
    while (remaining.length) {
        const axis = lines.find(line => onLine(line).length === 1);
        const current = {...section, unknowns:remaining, known};
        if (!axis) {
            sequence += lines.map(line => work.line(current,line)).join('') +
                '<p>Solve the balances together.</p>' + remaining.map(work.answer).join('');
            break;
        }
        const force = onLine(axis)[0];
        sequence += work.line(current,axis) + work.answer(force);
        remaining.splice(remaining.indexOf(force),1);
        lines.splice(lines.indexOf(axis),1);
        known.push(...scaled([force],[section.values[cutForces.indexOf(force)]]));
    }
    const result = {...section, unknowns:[], known:[...section.known,...scaled(cutForces,section.values)]};
    const other = drawing.joints.filter(p => p !== section.centre)
        .sort((a,b) => activeAt(a).length-activeAt(b).length)
        .find(p => activeAt(p).length && work.line(result,p));
    const pin = pinJoint ? work.pinForce(pinJoint, cutForces) : '';
    return reactions + start + equilibrium + geometry + sequence + pin + (other ?
        '<h4 data-study-step="Check" data-use-cut>Moment check</h4><p>Substitute the signed forces and take moments about ' + math(other.id) +
        '.</p>' + work.line(result,other) : '');
}

export function renderRetainedSection(drawing: Drawing, ids: string[], centre: string, pinJoint?:string) {
    return sectionSolution(drawing,retainedSection(drawing,ids,centre,true),pinJoint);
}

export function renderTrussSection(drawing: Drawing, cut: number, axis: 'x' | 'y', side: Side, centre: string): string {
    return sectionSolution(drawing,trussBySection(drawing,cut,axis,side,centre,true));
}
