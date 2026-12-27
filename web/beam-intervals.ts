import { courseStatics } from './course-statics.js';
import { lineLoadAxis, position, type Model } from './engine.js';
import { math, numberLatex } from './math.js';

const number = (value: number) => numberLatex(value, 7);
const equation = (tex: string) => '<div class="worked-equation">' + math(tex, true) + '</div>';

// Start just inside each interval. A vertical intensity is positive upwards
// in the model, so its integral adds directly to the signed shear.
function memberIntervals(model: Model, id: string) {
    const a = position(model, id, 0), b = position(model, id, 1);
    const length = b.x - a.x;
    if (length <= 0 || a.y !== b.y) return;
    const boundaries = new Set([0, 1]);
    for (const support of model.supports) if (support.member === id) boundaries.add(support.t);
    for (const load of model.loads) {
        if (load.member !== id) continue;
        boundaries.add(load.t);
        if (load.kind === 'distributed') boundaries.add(load.end);
    }
    const stations = [...boundaries].sort((x, y) => x-y);
    const intervals = [];
    for (let i = 1; i < stations.length; i++) {
        const start = stations[i-1], end = stations[i];
        const first = courseStatics(model, id, start, 'right');
        const last = courseStatics(model, id, end, 'left');
        if (!first || !last) return;
        let intensity = 0, slope = 0;
        for (const load of model.loads) {
            if (load.member !== id || load.kind !== 'distributed' || load.t > start || load.end < end) continue;
            const axis = lineLoadAxis(load, 1, 0);
            const gradient = (load.qEnd-load.fy) / (load.end-load.t);
            intensity += axis.y * (load.fy + (start-load.t)*gradient);
            slope += axis.y * gradient / length;
        }
        // Ascending powers of distance from the interval's left boundary.
        const shear = [first.V, intensity, slope/2];
        const moment = [first.M, first.V, intensity/2, slope/6];
        const span = length*(end-start);
        const matches = (terms: number[], expected: number) => {
            const value = terms.reduceRight((carry, term) => carry*span + term, 0);
            return Math.abs(value-expected) <= 1e-7*Math.max(1,Math.abs(expected));
        };
        // Check each expression against a second free body at the far end.
        if (!matches(shear, last.V) || !matches(moment, last.M)) return;
        intervals.push({member:id, start, end, from:start*length, to:end*length, shear, moment, endV:last.V, endM:last.M});
    }
    return { intervals, length };
}

// Use a common abscissa only along a continuous left-to-right chain.
// A branch, an inclined member or a reversed axis requires local sections.
export function beamIntervals(model: Model, id: string) {
    const members = [...model.members].sort((a,b)=>position(model,a.id,0).x-position(model,b.id,0).x);
    let length = 0;
    let offset: number | undefined;
    const intervals = [];
    for (const [i,member] of members.entries()) {
        if (i && members[i-1].b !== member.a) return;
        const span = memberIntervals(model,member.id);
        if (!span) return;
        if (member.id === id) offset = length;
        for (const part of span.intervals)
            intervals.push({...part,from:length+part.from,to:length+part.to});
        length += span.length;
    }
    if (offset === undefined) return;
    return { intervals, length, offset };
}

export type Beam = NonNullable<ReturnType<typeof beamIntervals>>;
export type Interval = Beam['intervals'][number];

export function polynomial(terms: number[], variable: string) {
    let text = '';
    terms.forEach((term, degree) => {
        if (Math.abs(term) < 1e-10) return;
        const magnitude = Math.abs(term);
        text += term < 0 ? '-' : text ? '+' : '';
        if (!degree || magnitude !== 1) text += number(magnitude);
        if (degree) text += variable + (degree > 1 ? '^'+degree : '');
    });
    return text || '0';
}

export function beamExpressions(model: Model, id: string, station: number, side: 'left'|'right', beam = beamIntervals(model,id)) {
    if (!beam) return '';
    const { length, intervals } = beam;
    const axis = model.members.length === 1 ? 'x' : 'X';
    const x = beam.offset + station * (position(model,id,1).x - position(model,id,0).x);
    const direction = position(model,id,1).x>position(model,id,0).x ? 'right' : 'left';
    const face = station === 0 ? direction : station === 1 ? (direction==='right'?'left':'right') : side;
    let area = '';
    const content = intervals.map((part, i) => {
        const { from, to, shear, moment } = part;
        const selected = (x > from || x === from && (face === 'right' || !i)) &&
            (x < to || x === to && (face === 'left' || i === intervals.length-1));
        const variable = from ? 'u' : axis;
        const range = math(number(from)+'<'+axis+'<'+number(to)) +
            (from ? ' &nbsp; '+math('u='+axis+'-'+number(from)) : '');
        if (selected) {
            // Use the interval limits, excluding jumps at either endpoint.
            const a = number(from), b = number(to);
            const jump = (field:string) => field+'('+b+'^-)-'+field+'('+a+'^+)';
            const integral = '\\int_{'+a+'}^{'+b+'}';
            area = '<h4>Signed areas</h4><p>Use the interval containing the cut. Exclude point loads and applied moments at its ends.</p>'+
                equation(jump('V')+'=-'+integral+' q\\,\\mathrm d'+axis+'='+number(part.endV-shear[0])+'\\,\\mathrm{kN}')+
                equation(jump('M')+'='+integral+' V\\,\\mathrm d'+axis+'='+number(part.endM-moment[0])+'\\,\\mathrm{kN\\,m}');
        }
        const previous = intervals[i-1];
        let interpretation = '';
        if (previous && Math.abs(shear[0]-previous.endV)>1e-8) {
            const left = previous.endV, right = shear[0];
            const signs = Math.abs(left)<1e-8 || Math.abs(right)<1e-8 ? 'One limiting shear is zero.' :
                left*right<0 ? 'The shear changes sign.' : 'The shear keeps the same sign.';
            const continuous = Math.abs(moment[0]-previous.endM)<1e-8;
            const curvature = continuous && Math.abs(moment[0])>1e-8 ?
                ' Since '+math('M^-=M^+='+number(moment[0]))+', the curvature keeps its sign.' : '';
            interpretation = '<p>'+math('V^-='+number(left))+', '+math('V^+='+number(right))+'. '+signs+curvature+'</p>';
        }
        const jump = previous ? [['V', shear[0]-previous.endV], ['M', moment[0]-previous.endM]] as const : [];
        const jumps = jump.filter(([,delta]) => Math.abs(delta)>1e-8)
            .map(([name,delta]) => math(name+'^+-'+name+'^-='+number(delta))).join(' &nbsp; ');
        return '<div class="beam-interval"'+(selected?' aria-current="step"':'')+'>' +
            (jumps ? '<p>At '+math(axis+'='+number(from))+', '+jumps+'.</p>' : '') + interpretation +
            '<strong>'+range+'</strong>' + equation('V('+axis+')='+polynomial(shear,variable)) +
            equation('M('+axis+')='+polynomial(moment,variable)) + '</div>';
    }).join('');
    const units = '<p>Measure '+math(axis)+' from the left end in metres. '+
        (axis === 'X' ? 'At this cut, '+math('X='+number(beam.offset)+(direction==='right'?'+x=':'-x=')+number(x))+', where '+math('x')+' is local to the selected member. ' : '')+'Use '+
        math(String.raw`\mathrm{kN}`)+' for '+math('V')+' and '+math(String.raw`\mathrm{kN\,m}`)+' for '+math('M')+'.</p>';
    const fixedLeft = model.members.length === 1 && model.supports.length === 1 && model.supports[0].kind === 'fixed' && model.supports[0].t === 0;
    const uniform = intervals.length === 1 && intervals[0].shear[2] === 0;
    let tip = '';
    if (fixedLeft && uniform && Math.abs(intervals[0].endM)<1e-9) {
        const w = -intervals[0].shear[1], p = -intervals[0].endV;
        const root = w ? p/w : NaN;
        const crossing = root > 0 && root < length ?
            '<p>Setting '+math('V(s)=0')+' gives '+math('s='+number(root))+', hence '+math('x='+number(length-root))+
            '. The corresponding moment is '+math('M(s)='+number(p*root-w*root*root/2))+'.</p>' :
            '<p>'+(w===0 && p===0 ? 'The shear vanishes throughout.' : 'The shear has no interior zero.')+'</p>';
        tip = '<h4>Right segment</h4><p>Keep the free end. Let '+math('s='+number(length)+'-x')+
            '.'+(w ? ' The uniform load acts over this length. Its resultant acts at '+math('s/2')+' from the cut.' : '')+'</p>' +
            equation(String.raw`\sum F_y=0\quad V+(${polynomial([p,-w],'s')})=0`) +
            equation(String.raw`\sum M_{\rm cut}=0\quad -M+(${polynomial([0,p,-w/2],'s')})=0`) +
            equation('V(s)='+polynomial([-p,w],'s')+String.raw`\qquad M(s)=s\left(`+polynomial([p,-w/2],'s')+String.raw`\right)`) + crossing;
    }
    return '<section class="beam-expressions" data-study-step="Intervals"><h3>Shear force and bending moment</h3>'+units+tip+
        '<p>Within each interval, '+math(String.raw`\mathrm dV/\mathrm d${axis}=-q`)+' and '+
        math(String.raw`\mathrm dM/\mathrm d${axis}=V`)+'. Start with the values just inside the left boundary. Take '+math('q')+' as positive downwards.</p>'+
        '<div class="beam-intervals">'+content+'</div>'+area+'</section>';
}
