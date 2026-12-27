import type { Drawing, Joint } from './ideal-truss.js';
import { courseColors, symbolLabel, openJoint, forceSymbol } from './symbols.js';

// Show the partition itself. A curved section is defined by which joints it
// retains, so tracing a line through the drawing is unnecessary.
export function sectionSketch(drawing: Drawing, retained: string[], centre: string): string {
    const xs = drawing.joints.map(j => j.x), ys = drawing.joints.map(j => j.y);
    const left = Math.min(...xs), top = Math.max(...ys), bottom = Math.min(...ys);
    const width = Math.max(...xs)-left, height = top-bottom;
    const scale = Math.min(430/Math.max(1,width),230/Math.max(1,height));
    const x = (point: Joint) => 28 + (point.x-left)*scale;
    const y = (point: Joint) => 30 + (top-point.y)*scale;
    const points = new Map(drawing.joints.map(j => [j.id,j]));
    const kept = new Set(retained);
    const { member, muted, reaction, force } = courseColors;
    const lines = drawing.bars.map(([a,b]) => {
        const p = points.get(a)!, q = points.get(b)!;
        const crosses = kept.has(a) !== kept.has(b);
        const color = crosses ? force : kept.has(a) ? member : muted;
        const style = crosses ? 'stroke-dasharray="7 4" stroke-width="3"' :
            kept.has(a) ? 'stroke-width="3"' : 'stroke-width="1.5" opacity=".45"';
        return '<line x1="'+x(p)+'" y1="'+y(p)+'" x2="'+x(q)+'" y2="'+y(q)+'" stroke="'+color+'" '+style+'/>';
    });
    const joints = drawing.joints.map(j => {
        const fill = kept.has(j.id) ? member : 'white';
        const ring = j.id === centre ? '<circle r="10" fill="none" stroke="'+reaction+'" stroke-width="2.5"/>' : '';
        const middle = j.y !== bottom && j.y !== top;
        const labelX = middle ? (j.x < left + width/2 ? -16 : 16) : 0;
        const labelY = middle ? 5 : j.y === bottom ? 23 : -13;
        return '<g transform="translate('+x(j)+' '+y(j)+')">'+ring+
            '<circle r="5" fill="'+fill+'" stroke="'+member+'" stroke-width="1.5"/>'+
            '<text x="'+labelX+'" y="'+labelY+'" text-anchor="middle" style="paint-order:stroke;stroke:white;stroke-width:3px">'+
            symbolLabel(j.id)+'</text></g>';
    });
    return '<figure class="truss-partition"><svg viewBox="0 0 '+(width*scale+56)+' '+(height*scale+62)+
        '" role="img" aria-label="Retained joints '+retained.join(', ')+'. Moment centre '+centre+'.">'+
        lines.join('')+joints.join('')+'</svg><figcaption>Filled joints belong to the retained part. Dashed members cross the cut. '+(drawing.joints.some(j=>j.id===centre)?'The ring marks the moment centre.':'The free body shows the intersection of the extended lines.')+'</figcaption></figure>';
}

type Action = { point: Joint; x: number; y: number; label: string; display?: string };
type Position = { x: number; y: number };

export function sectionFreeBody(drawing: Drawing, retained: string[], centre: Joint, cut: Action[], known: Action[]) {
    const body = drawing.joints.filter(j => retained.includes(j.id));
    const frame = [...new Set([...body,centre])];
    const left = Math.min(...frame.map(j => j.x)), top = Math.max(...frame.map(j => j.y));
    const width = Math.max(...frame.map(j => j.x))-left, height = top-Math.min(...frame.map(j => j.y));
    const scale = Math.min(380/Math.max(1,width),230/Math.max(1,height));
    const position = (p: Joint) => ({x:100+(p.x-left)*scale, y:86+(top-p.y)*scale});
    const points = new Map(frame.map(j => [j.id,position(j)]));
    const occupied = [...points.values()];
    const bounds = [...occupied];
    const segments: [Position, Position][] = [];
    const {member,force,reaction} = courseColors;
    const bars = drawing.bars.filter(([a,b]) => retained.includes(a) && retained.includes(b)).map(([a,b]) => {
        const p = points.get(a)!, q = points.get(b)!;
        segments.push([p,q]);
        return `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" stroke="${member}" stroke-width="3"/>`;
    });
    const clearance = (p: Position) => Math.min(...segments.map(([a,b]) => {
        const x = b.x-a.x, y = b.y-a.y;
        const t = Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y)));
        return Math.hypot(p.x-a.x-t*x,p.y-a.y-t*y);
    }),...occupied.map(q => Math.hypot(q.x-p.x,q.y-p.y)));
    const labels: {text: string; origin: Position}[] = [];
    const size = (f: Action) => Math.hypot(f.x,f.y);
    const loads = known.filter(f => size(f) > 1e-9);
    const largest = Math.max(...loads.map(size));
    const actions = [...cut,...loads].map(f => {
        const trial = cut.includes(f);
        const p = position(f.point);
        const length = trial ? 42 : 48*size(f)/largest;
        const end = (sign: number) => ({x:p.x+sign*(length+7)*f.x/size(f), y:p.y-sign*(length+7)*f.y/size(f)});
        // A known force may point towards the pin from outside the body.
        // A tensile trial always points outwards along the severed member.
        const outward = trial || clearance(end(1)) > clearance(end(-1));
        const q = end(outward ? 1 : -1);
        segments.push([p,q]);
        bounds.push(q);
        const name = (f.display ?? f.label).replace(/[{}]/g,'');
        const color = trial || name.startsWith('P_') ? force : reaction;
        labels.push({origin:q,text:name});
        return `<g data-action="${name}" data-trial="${trial}">${forceSymbol(p.x,p.y,f.x,f.y,color,'',length,7,outward)}</g>`;
    });
    const pivot = position(centre);
    const extensions = drawing.joints.includes(centre) ? '' :
        cut.filter(f=>Math.abs((f.point.x-centre.x)*f.y-(f.point.y-centre.y)*f.x)<1e-8)
            .map(f=>`<line x1="${position(f.point).x}" y1="${position(f.point).y}" x2="${pivot.x}" y2="${pivot.y}" stroke="${reaction}" stroke-width="1.6" stroke-dasharray="5 4"/>`).join('');
    const ring = `<circle cx="${pivot.x}" cy="${pivot.y}" r="10" fill="none" stroke="${reaction}" stroke-width="2"/>`;
    const pins = body.map(j => openJoint(position(j).x,position(j).y,4));
    frame.forEach(j => labels.push({origin:position(j),text:j.id}));
    const text = labels.map(({origin,text}) => {
        const radius = text.length === 1 ? 22 : 28;
        const candidates = Array.from({length:8},(_,i) => ({
            x:origin.x+radius*Math.cos(i*Math.PI/4), y:origin.y+radius*Math.sin(i*Math.PI/4)
        }));
        const best = candidates.sort((a,b) => Math.round(clearance(b))-Math.round(clearance(a)))[0];
        occupied.push(best);
        bounds.push(best);
        return `<text x="${best.x}" y="${best.y+5}" text-anchor="middle">${symbolLabel(text)}</text>`;
    });
    // Fit the actual labels, including a centre outside the retained part.
    const xs = bounds.map(p => p.x), ys = bounds.map(p => p.y);
    const x = Math.min(...xs)-30, y = Math.min(...ys)-23;
    const view = [x,y,Math.max(...xs)+30-x,Math.max(...ys)+25-y].join(' ');
    return `<figure class="truss-partition truss-free-body"><svg viewBox="${view}"
        role="img" aria-label="Free body of ${retained.join(', ')}. Cut forces point outwards. Moment centre ${centre.id}.">
        ${extensions}${bars.join('')}${ring}${actions.join('')}${pins.join('')}${text.join('')}</svg>
        <figcaption>Retained part. Cut arrows show assumed tension. Applied forces and reactions share one scale.</figcaption></figure>`;
}
