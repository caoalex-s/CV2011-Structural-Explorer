import type { Beam } from './beam-intervals.js';
import { criticalSections, evaluate, interiorRoots, sectionAt } from './beam-critical.js';
import { courseColors, symbolLabel } from './symbols.js';
import { math, numberLatex, quantity, measureUnits } from './math.js';

type Cut = { x: number; face: 'left'|'right' };
type Layout = { width: number; left: number; right: number; tension?: boolean; cut?: Cut; hinges?: number[] };
const label = (v: number) => String(+v.toPrecision(4)).replace('-','−');

export function beamDiagrams(beam: Beam, layout: Layout) {
    const {width,left,right,cut,tension} = layout;
    const x = (s:number) => left+(right-left)*s/beam.length;
    const result = criticalSections(beam);
    const selected = cut && sectionAt(beam,cut.x,cut.face);
    const guides = [0,...beam.intervals.map(p=>p.to)];
    let graphic = guides.map(s=>`<path d="M${x(s)} 0V284" class="plot-guide"/>`).join('');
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
        const color = moment ? courseColors.force : courseColors.member;
        const extrema = beam.intervals.flatMap(part=>{
            const terms = part[field], span = part.to-part.from;
            const derivative = terms.slice(1).map((v,i)=>v*(i+1));
            return [0,...interiorRoots(derivative,span),span].map(s=>({s:s+part.from,v:evaluate(terms,s)}));
        });
        const peak = Math.max(0,...extrema.map(p=>Math.abs(p.v)));
        const y = (v:number) => base-(moment && tension ? -1 : 1)*44*v/(peak||1);
        graphic += `<path d="M${left} ${base}H${right}" class="plot-axis"/>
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
            graphic += `<path d="M${a} ${base}V${y(v)}${curve}V${base}Z" fill="${color}" class="plot-shade" fill-opacity=".09"/>
                <path d="M${a} ${previous}V${y(v)}${curve}" class="response-curve" stroke="${color}"/>`;
            previous = y(w);
        }
        graphic += `<path d="M${right} ${previous}V${base}" class="response-curve" stroke="${color}"/>`;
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
        if (moment) for (const s of result.reversals) {
            if (layout.hinges?.some(h=>Math.abs(s-h)<1e-8)) continue;
            graphic += `<circle cx="${x(s)}" cy="${base}" r="4" stroke="${color}" stroke-width="2" fill="white"/>`;
        }
        if (moment) for (const s of layout.hinges??[]) {
            const point=sectionAt(beam,s,'right');
            if(Math.abs(point.M)<1e-8 && Math.abs(sectionAt(beam,s,'left').M)<1e-8)
                graphic += `<rect x="${x(s)-4}" y="${base-4}" width="8" height="8" stroke="${color}" stroke-width="2" fill="white"/>`;
        }
        if (cut && selected) graphic += `<circle cx="${x(cut.x)}" cy="${y(moment?selected.M:selected.V)}" class="cut-ordinate" r="5"/>`;
    }
    if (cut) graphic = `<path d="M${x(cut.x)} 0V283" class="selected-cut"/>`+graphic;
    return `<svg class="beam-plots" viewBox="0 0 ${width} 310" role="img" text-anchor="middle"
        aria-label="Shear force and bending moment from the left end. Positive moment on the ${tension?'tension':'compression'} side.">${graphic}</svg>`;
}

export function criticalFigure(beam: Beam, cut?: Cut, hinges?:number[]) {
    return '<figure class="critical-figure" data-study-figure>'+beamDiagrams(beam,{width:420,left:44,right:376,cut,hinges})+
        '<figcaption>'+(cut?'The dashed line marks the selected cut. ':'')+(hinges?'Squares mark hinges with zero moment on both sides. Circles mark changes of curvature within a continuous part. ':'')+'Positive moments on the compression side.</figcaption></figure>';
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
