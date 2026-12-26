/** Whole-body equilibrium for vertical loading between a pin and a roller.
 * Station values are signed abscissae from the pin, in metres. A drawing that
 * needs more than this one dimension line keeps its original model view. */
import { courseColors, forceSymbol, openJoint, symbolLabel } from './symbols.js';
import type { Drawing } from './ideal-truss.js';
import type { Action } from './course-statics.js';
import { math, measureUnits, numberLatex, quantity } from './math.js';

type Point = { x:number; y:number };
type Load = { point:Point; fy:number; id?:string };
type Support = Point & { id:string };
const format = (value:number) => String(Number(value.toPrecision(6)));

export function beamReactionFigure(pin:Support, roller:Support, rollerSymbol:string, actions:Action[],
    stationNames?: ReadonlyMap<number,string>) {
    if (actions.some(a=>a.couple || a.fx)) return '';
    // Match the editable drawing by coordinate. A resultant is not a joint.
    const loads = actions.filter(a=>a.fy).map(a=>({
        ...a, id:a.distribution ? undefined : stationNames?.get(a.point.x),
    }));
    const areas = loads.flatMap(a=>{
        const d = a.distribution;
        if (!d) return [];
        const intensity = d.start===d.end ? numberLatex(Math.abs(d.start)) :
            '\\frac{'+numberLatex(Math.abs(d.start))+'+'+numberLatex(Math.abs(d.end))+'}{2}';
        const area = math('R_{'+a.label+'}='+intensity+'('+numberLatex(d.length)+')='+
            quantity(numberLatex(Math.abs(a.fy)),measureUnits.force));
        const arm = a.point.x-pin.x;
        const start = arm-d.length/2;
        const distance = d.start===d.end ?
            (Math.abs(start)<1e-10 ? '' : numberLatex(start)+'+')+'\\frac{'+numberLatex(d.length)+'}{2}=' : '';
        return [area, math('x_{'+a.label+'}='+distance+quantity(numberLatex(arm),measureUnits.length))];
    });
    return reactionFigure(pin,roller,rollerSymbol,loads,undefined,areas.join(' '));
}

export function trussReactionFigure(drawing:Drawing) {
    const pin = drawing.joints.find(j=>j.support==='pin');
    const roller = drawing.joints.find(j=>j.support==='roller');
    if (!pin || !roller || roller.rx || roller.ry<=0 ||
        drawing.joints.filter(j=>j.support!=='free').length!==2 || drawing.joints.some(j=>j.fx)) return '';
    const loads = drawing.joints.filter(j=>j.fy).map(point=>({point,fy:point.fy,id:point.id}));
    return reactionFigure(pin,roller,roller.id+'_y',loads,drawing);
}

function reactionFigure(pin:Support, roller:Support, rollerSymbol:string, loads:Load[], truss?:Drawing, areas='') {
    if (pin.y!==roller.y || pin.x>=roller.x || !loads.length ||
        ![pin,roller].every(p=>/^[A-Z]+$/.test(p.id))) return '';
    const points = truss?.joints ?? [pin,roller];
    const top = Math.max(...points.map(p=>p.y));
    if (points.some(p=>p.x<pin.x || p.x>roller.x || p.y<pin.y) ||
        loads.some(({point})=>point.x<=pin.x || point.x>=roller.x || point.y!==pin.y && point.y!==top)) return '';

    // A single scale preserves the member angles. Reserve a separate lane
    // below the arrows for distances, including the roller moment arm.
    const scale = 336/(roller.x-pin.x);
    const spaceAbove = truss && loads.every(l=>l.point.y===pin.y) ? 22 : 82;
    const base = spaceAbove+(top-pin.y)*scale;
    if (base>360) return '';
    const x = (p:Point)=>64+(p.x-pin.x)*scale;
    const y = (p:Point)=>base-(p.y-pin.y)*scale;
    const stations = [pin,...loads.map(l=>l.point),roller].sort((a,b)=>a.x-b.x);
    const labels = loads.map(l=>format(Math.abs(l.fy))+' kN');
    // Beam loads sit above the member, so only the dimension numerals
    // compete for space next to an end support.
    const spacing = Math.max(46,...labels.map(label=>label.length*8));
    for (let i=1; i<stations.length; i++) {
        const previous = stations[i-1], current = stations[i];
        const atBeamEnd = !truss && (previous===pin || current===roller);
        const digits = [previous,current].map(p=>format(p.x-pin.x).length);
        const tickSpacing = 6+5*(digits[0]+digits[1]);
        if (x(current)-x(previous) < Math.max(tickSpacing,atBeamEnd ? 30 : spacing)) return '';
    }

    const {member,force,reaction,muted} = courseColors;
    const label = (px:number,py:number,name:string,color=member) =>
        `<text x="${px}" y="${py}" fill="${color}">${symbolLabel(name)}</text>`;
    const segment = (a:Point,b:Point) =>
        `<path d="M${x(a)} ${y(a)}L${x(b)} ${y(b)}" stroke="${member}" stroke-width="3"/>`;
    const joints = new Map(points.map(p=>[p.id,p]));
    let svg = truss ? truss.bars.map(([a,b])=>segment(joints.get(a)!,joints.get(b)!)).join('') :
        segment(pin,roller);
    if (truss) for (const p of points) svg += openJoint(x(p),y(p),3.6);
    svg += label(x(pin)-13,base-12,pin.id)+label(x(roller)+13,base-12,roller.id);
    const gold = 'var(--reaction-ink)';
    svg += forceSymbol(x(pin),base,1,0,reaction,'',44,6)+label(26,base+21,pin.id+'_x',gold);
    for (const p of [pin,roller]) {
        const symbol = p===pin ? pin.id+'_y' : rollerSymbol.replace(/[{}]/g,'');
        svg += forceSymbol(x(p),base,0,1,reaction,'',42,6)+label(x(p),base+68,symbol,gold);
    }
    const largest = Math.max(...loads.map(l=>Math.abs(l.fy)));
    loads.forEach(({point,fy,id},i)=>{
        const below = !!truss && point.y===pin.y;
        const length = Math.max(16,44*Math.abs(fy)/largest);
        svg += forceSymbol(x(point),y(point),0,fy,force,'',length,6,below===(fy<0));
        svg += label(x(point),below ? base+68 : y(point)-57,labels[i],force);
        if (id && truss) svg += label(x(point)-15,y(point)+(below ? 20 : -11),id);
        else if (id) svg += label(x(point),base+22,id);
    });
    const axis = base+94;
    svg += `<path d="M64 ${axis}H400" stroke="${muted}"/>` + label(26,axis+6,'x (m)',muted);
    for (const point of stations) {
        svg += `<path d="M${x(point)} ${axis-6}v12" stroke="${muted}"/>`;
        svg += label(x(point),axis+25,format(point.x-pin.x));
    }
    const description = loads.map((l,i)=>labels[i]+(l.fy<0?' down':' up')+' at '+format(l.point.x-pin.x)+' m').join(', ');
    return `<figure class="reaction-body" data-reaction-body>
        <svg role="img" viewBox="0 0 438 ${axis+38}" text-anchor="middle"
        aria-label="Free body. Distances from pin ${pin.id}. ${description}. Roller ${roller.id} at ${format(roller.x-pin.x)} m.">${svg}</svg>
        ${areas ? '<figcaption>'+areas+'</figcaption>' : ''}</figure>`;
}
