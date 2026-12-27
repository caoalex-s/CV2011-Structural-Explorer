import { polynomial, type Beam, type Interval } from './beam-intervals.js';
import { math, measureUnits, numberLatex, quantity } from './math.js';

export function evaluate(terms: number[], distance: number) {
    return terms.reduceRight((value, term) => value*distance + term, 0);
}

// Isolate roots between consecutive turning points. Solving in the unit
// interval keeps the tolerance independent of the span length. A double
// root is a possible stationary point even when the shear keeps its sign.
function unitRoots(terms: number[]): number[] {
    const scale = Math.max(...terms.map(Math.abs));
    if (!scale || terms.length < 2) return [];
    const coefficients = terms.map(value=>value/scale);
    const derivative = coefficients.slice(1).map((value,i)=>value*(i+1));
    const boundaries = [0,...unitRoots(derivative),1];
    const roots: number[] = [];
    for (let i=1; i<boundaries.length; i++) {
        let a = boundaries[i-1], b = boundaries[i];
        const left = evaluate(coefficients,a), right = evaluate(coefficients,b);
        if (Math.abs(left)<1e-11) {
            if (a>0) roots.push(a);
        } else if (Math.abs(right)>=1e-11 && left*right<0) {
            for (let j=0; j<55; j++) {
                const mid = (a+b)/2;
                if (evaluate(coefficients,mid)*left>0) a = mid;
                else b = mid;
            }
            roots.push((a+b)/2);
        }
    }
    return roots;
}

export function interiorRoots(terms: number[], span: number) {
    return unitRoots(terms.map((term,i)=>term*span**i)).map(root=>root*span);
}

type Limit = 'left' | 'right';
export function sectionAt(beam: Beam, x: number, face: Limit) {
    const part = beam.intervals.find(p=> (x>p.from || x===p.from && face==='right') &&
        (x<p.to || x===p.to && face==='left')) ?? (x<=0 ? beam.intervals[0] : beam.intervals.at(-1)!);
    const s = Math.max(0,Math.min(x-part.from,part.to-part.from));
    const station = part.start+(part.end-part.start)*s/(part.to-part.from);
    return {member:part.member, station, V:evaluate(part.shear,s), M:evaluate(part.moment,s)};
}

export interface Candidate { x: number; value: number; side?: Limit; part: Interval; stationary?: boolean }
const clean = (value: number) => Math.abs(value)<1e-9 ? 0 : value;
export function criticalSections(beam: Beam) {
    const candidates: Candidate[] = [];
    const reversals: number[] = [], jumps: number[] = [], touches: number[] = [];
    const plateaux: Interval[] = [];
    let previousSign = 0;
    for (const [i,part] of beam.intervals.entries()) {
        const {from,to,moment,shear} = part;
        const span = to-from;
        const previous = beam.intervals[i-1];
        const start = clean(moment[0]);
        const jump = previous && Math.abs(previous.endM-start)>1e-8;
        if (jump) {
            candidates.at(-1)!.side = 'left';
            if (previous.endM*start<0) jumps.push(from);
        }
        if (!previous || jump) candidates.push({x:from,value:start,part,side:jump?'right':undefined});
        if (shear.every(v=>Math.abs(v)<1e-12)) plateaux.push(part);
        for (const s of interiorRoots(shear,span))
            candidates.push({x:from+s,value:clean(evaluate(moment,s)),part,stationary:true});
        candidates.push({x:to,value:clean(part.endM),part});

        // Compare signs on the open intervals either side of each root.
        // An end zero, a flat zero interval and a step across zero are distinct.
        const nodes = [0,...interiorRoots(moment,span),span];
        for (let j=0; j<nodes.length-1; j++) {
            const sign = Math.sign(evaluate(moment,(nodes[j]+nodes[j+1])/2));
            if (previousSign && sign && (j>0 || (!jump && !start))) {
                (previousSign===sign ? touches : reversals).push(from+nodes[j]);
            }
            previousSign = sign;
        }
    }
    const maximum = Math.max(...candidates.map(c=>c.value));
    const minimum = Math.min(...candidates.map(c=>c.value));
    return {candidates,maximum,minimum,magnitude:Math.max(maximum,-minimum),plateaux,reversals,touches,jumps};
}

const n = (value:number) => numberLatex(clean(value),6);
const metres = (x:number) => quantity(n(x),measureUnits.length);
const momentValue = (v:number) => quantity(n(v),measureUnits.moment);
const line = (s:string) => '<div class="worked-equation">'+math(s,true)+'</div>';

export function criticalSolution(beam: Beam, axis: 'x'|'X', hinges:number[] = []) {
    const result = criticalSections(beam);
    const positions = (values:number[]) => math(axis+'='+quantity(values.map(n).join(', '),measureUnits.length));
    const steps = result.candidates.filter(p=>p.stationary).map(({part,x,value})=>{
        const u = part.from ? 'u' : axis;
        const offset = part.from ? '<p>'+math('u='+axis+'-'+n(part.from))+'.</p>' : '';
        return offset+line('V('+axis+')='+polynomial(part.shear,u)+'=0')+
            line((part.from ? 'u='+n(x-part.from)+'\\quad ' : '')+axis+'='+metres(x))+
            line('M('+n(x)+')='+polynomial(part.moment,'('+n(x-part.from)+')')+'\\approx '+momentValue(value));
    }).join('');
    const corners = beam.intervals.slice(1).map((part,i)=>{
        const left = beam.intervals[i];
        if (clean(left.endV)*clean(part.shear[0])>=0 || Math.abs(left.endM-part.moment[0])>1e-8) return '';
        const kind = left.endV>0 ? 'maximum' : 'minimum';
        const force = (v:number)=>quantity(n(v),measureUnits.force);
        return '<p>At '+math(axis+'='+metres(part.from))+', the shear changes sign.</p>'+
            line('V^-='+force(left.endV)+'\\qquad V^+='+force(part.shear[0]))+
            '<p>The moment is continuous. Its slope changes from '+(left.endV>0?'positive to negative':'negative to positive')+
            ', so '+math('M')+' has a local '+kind+' here.</p>';
    }).join('');
    const peak = result.candidates.find(p=>Math.abs(p.value)===result.magnitude)!;
    const peakPosition = axis+'='+n(peak.x)+(peak.side==='left'?'^-':peak.side==='right'?'^+':'')+'\\,\\mathrm{m}';
    const rows = result.candidates.map(({x,side,value})=>{
        const face = side==='left' ? '^-' : side==='right' ? '^+' : '';
        return '<tr><td>'+math(n(x)+face)+'</td><td>'+math(n(value))+'</td></tr>';
    }).join('');
    const flat = result.plateaux.map(p=>'<p>Throughout '+math(n(p.from)+'<'+axis+'<'+n(p.to))+
        ', '+math('V('+axis+')=0')+' and '+math('M('+axis+')='+momentValue(p.moment[0]))+'.</p>').join('');
    // Opposite moment signs across a hinge need not imply a continuous tangent.
    const atHinge = (x:number)=>hinges.some(h=>Math.abs(x-h)<1e-8);
    const interior = result.reversals.filter(x=>!atHinge(x));
    const releases = result.reversals.filter(atHinge);
    const zeroEquations = interior.map(x=>{
        const p = beam.intervals.find(p=>p.from<=x && x<=p.to)!;
        const variable = p.from ? '('+axis+'-'+n(p.from)+')' : axis;
        return line('M('+axis+')='+polynomial(p.moment,variable)+'=0')+line(axis+'='+metres(x));
    }).join('');
    const sense = result.minimum>=0 && result.maximum>0 ? 'The curvature is positive wherever the moment is nonzero.' :
        result.maximum<=0 && result.minimum<0 ? 'The curvature is negative wherever the moment is nonzero.' :
        !result.magnitude ? 'The curvature is zero throughout.' : 'The moment does not change sign at any interior zero.';
    const reversal = interior.length ? '<p>The moment passes through zero and changes sign at '+
        positions(interior)+'. The curvature reverses there.</p>' : releases.length ? '' : '<p>'+sense+'</p>';
    const rotation = releases.length ? '<p>At '+positions(releases)+', the bending moments on the adjoining spans approach zero from opposite signs. The hinge permits different rotations on the two sides.</p>' : '';
    const touches = result.touches.length ? '<p>At '+positions(result.touches)+', the moment reaches zero without changing sign.</p>' : '';
    const jumps = result.jumps.length ? '<p>At '+positions(result.jumps)+', the moment jumps between opposite signs. Neither limiting moment is zero.</p>' : '';
    return '<section class="critical-sections" data-study-step="Critical sections"><h3>Critical sections</h3>'+
        '<p>Within each interval, '+math('\\mathrm dM/\\mathrm d'+axis+'=V')+'. Compare the moments where shear vanishes with the values at the ends of every interval. At an applied moment, use both limits.</p>'+
        steps+corners+flat+'<div class="worked-table"><table class="data-table"><thead><tr><th>'+math(axis)+' (m)</th><th>'+math('M')+' (kN m)</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
        line('M_{\\max}='+momentValue(result.maximum))+line('M_{\\min}='+momentValue(result.minimum))+
        line('\\max |M|='+momentValue(result.magnitude)+(result.magnitude ? '\\quad '+peakPosition : ''))+
        '<h3>Curvature</h3><p>For positive flexural rigidity, '+math('\\kappa=M/(EI)')+
        '. The moment and curvature have the same sign.</p>'+zeroEquations+reversal+rotation+touches+jumps+'</section>';
}
