import type { Beam } from './beam-intervals.js';
import { criticalSections, evaluate, interiorRoots, sectionAt } from './beam-critical.js';
import { courseColors, symbolLabel } from './symbols.js';
import { math, numberLatex, quantity, measureUnits } from './math.js';

type Cut = { x: number; face: 'left'|'right' };
type Layout = { width: number; left: number; right: number; tension?: boolean; cut?: Cut };
const label = (v: number) => String(+v.toPrecision(4)).replace('-','−');

export function beamDiagrams(beam: Beam, layout: Layout) {
    const {width,left,right,cut,tension} = layout;
    const x = (s:number) => left+(right-left)*s/beam.length;
    const result = criticalSections(beam);
    const selected = cut && sectionAt(beam,cut.x,cut.face);
    const guides = [0,...beam.intervals.map(p=>p.to)];
    let graphic = guides.map(s=>`<path d="M${x(s)} 0V284" stroke="#c5cfcb" stroke-dasharray="3 4"/>`).join('');
    const occupied: number[] = [];
    for (const s of [0,beam.length,...guides.slice(1,-1)]) {
        const pos = Math.max(22,Math.min(width-22,x(s)));
        if (Math.abs(x(s)-pos)>22 || occupied.some(other=>Math.abs(pos-other)<50)) continue;
        occupied.push(pos);
        graphic += `<text x="${pos}" y="300">${label(s)} m</text>`;
    }
    for (const field of ['shear','moment'] as const) {
        const moment = field==='moment';
        const base = moment ? 218 : 79;
        const color = moment ? courseColors.member : courseColors.force;
        const extrema = beam.intervals.flatMap(part=>{
            const terms = part[field], span = part.to-part.from;
            const derivative = terms.slice(1).map((v,i)=>v*(i+1));
            return [0,...interiorRoots(derivative,span),span].map(s=>({s:s+part.from,v:evaluate(terms,s)}));
        });
        const peak = Math.max(0,...extrema.map(p=>Math.abs(p.v)));
        const y = (v:number) => base-(moment && tension ? -1 : 1)*44*v/(peak||1);
        graphic += `<path d="M${left} ${base}H${right}" stroke="#84928e"/>
          <text x="12" y="${base-64}" text-anchor="start" fill="${color}" font-weight="600">${symbolLabel(moment?'M (kN m)':'V (kN)')}</text>`;
        let previous = base;
        // A cubic Hermite segment reproduces the complete interval polynomial.
        // Join its one-sided ordinates vertically at concentrated actions.
        for (const part of beam.intervals) {
            const terms = part[field], span = part.to-part.from;
            const a = x(part.from), b = x(part.to), dx = (b-a)/3;
            const v = terms[0], w = evaluate(terms,span);
            const slope = evaluate(terms.slice(1).map((t,i)=>t*(i+1)),span);
            const curve = `C${a+dx} ${y(v+span*terms[1]/3)} ${b-dx} ${y(w-span*slope/3)} ${b} ${y(w)}`;
            graphic += `<path d="M${a} ${base}V${y(v)}${curve}V${base}Z" fill="${color}" fill-opacity=".09"/>
                <path d="M${a} ${previous}V${y(v)}${curve}" fill="none" stroke="${color}" stroke-width="2"/>`;
            previous = y(w);
        }
        graphic += `<path d="M${right} ${previous}V${base}" stroke="${color}" stroke-width="2"/>`;
        const placed: {x:number;y:number}[] = [];
        for (const point of extrema.sort((a,b)=>Math.abs(b.v)-Math.abs(a.v))) {
            if (Math.abs(point.v)<1e-8) continue;
            const u = x(point.s), h = y(point.v);
            const ty = h<base ? h-6 : h+16;
            if (u<20 || u>width-20 ||
                placed.some(p=>Math.abs(p.x-u)<58 && Math.abs(p.y-ty)<24)) continue;
            graphic += `<text x="${u}" y="${ty}" fill="${color}">${label(point.v)}</text>`;
            placed.push({x:u,y:ty});
        }
        if (moment) for (const s of result.reversals)
            graphic += `<circle cx="${x(s)}" cy="${base}" r="4" stroke="${color}" stroke-width="2" fill="white"/>`;
        if (cut && selected) graphic += `<circle cx="${x(cut.x)}" cy="${y(moment?selected.M:selected.V)}" fill="var(--accent)" stroke="white" stroke-width="1.5" r="5"/>`;
    }
    if (cut) graphic = `<path d="M${x(cut.x)} 0V283" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="5 4"/>`+graphic;
    return `<svg class="beam-plots" viewBox="0 0 ${width} 310" role="img" text-anchor="middle"
        aria-label="Shear force and bending moment from the left end. Positive moment on the ${tension?'tension':'compression'} side.">${graphic}</svg>`;
}

export function criticalFigure(beam: Beam, cut?: Cut) {
    return '<figure class="critical-figure" data-study-figure>'+beamDiagrams(beam,{width:420,left:44,right:376,cut})+
        '<figcaption>'+(cut?'The dashed line marks the selected cut. ':'')+'Positive moments on the compression side.</figcaption></figure>';
}

export function criticalLinks(beam: Beam) {
    const {magnitude,candidates,reversals} = criticalSections(beam);
    const peak = candidates.find(p=>Math.abs(p.value)===magnitude)!;
    const axis = beam.intervals[0].member===beam.intervals.at(-1)!.member ? 'x' : 'X';
    const distance = (s:number)=>math(axis+'='+quantity(numberLatex(s,5),measureUnits.length));
    const button = (s:number,face:string,html:string) =>
        `<button type="button" data-distance="${s}" data-limit="${face}">${html} · ${distance(s)}</button>`;
    return (magnitude>1e-9 ? button(peak.x,peak.side??'right',math('\\max |M|='+quantity(numberLatex(magnitude,5),measureUnits.moment))) : '')+
        reversals.map(s=>button(s,'right','Contraflexure')).join('');
}
