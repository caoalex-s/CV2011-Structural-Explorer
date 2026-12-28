// Abscissae are in metres. The vertical scale belongs to the student.
export type Field = 'V' | 'M' | 'uy';
export type Shape = 'line' | 'parabola' | 'cubic';
export interface Point { x:number; y:number }
export interface Knot extends Point {
    // Interpolation from the previous point. Equal abscissae indicate a jump.
    shape:Shape;
    bow:number;
}
export interface SketchLayout {
    stations:number[];
    supports:number[];
    hinges:number[];
    left:number;
    width:number;
    end:string;
}
export type Drawing=Record<Field,Knot[]>;
export const emptyDrawing=():Drawing=>({V:[], M:[], uy:[]});
export const maxPoints=48;

export function readDrawing(raw:string,span:number):Drawing {
    const drawing=JSON.parse(raw);
    for (const field of ['V','M','uy']) {
        const points:Knot[]=drawing[field];
        if (!Array.isArray(points) || points.length>maxPoints ||
            points.some((p,i)=>!Number.isFinite(p.x) || !Number.isFinite(p.y) ||
                p.x<0 || p.x>span || Math.abs(p.y)>1 || (i && points[i-1].x>p.x) ||
                !['line','parabola','cubic'].includes(p.shape) ||
                !Number.isFinite(p.bow) || Math.abs(p.bow)>2))
            throw new Error('Invalid saved diagram');
    }
    return drawing;
}

function slope(a:Point,b:Point) {
    return (b.y-a.y)/(b.x-a.x);
}

// Preserve turning points without overshoot. At an end next to a turning
// point, use the tangent for zero end curvature. Jumps separate the tangents.
function tangent(points:Knot[],i:number,other:Knot,hinges:number[]) {
    const a=points[i-1], b=points[i], c=points[i+1];
    // At an internal hinge each adjacent span has its own end tangent.
    if (!a || !c || a.x===b.x || c.x===b.x || hinges.includes(b.x)) {
        const adjacent=other===a?points[i-2]:points[i+2];
        const secant=slope(b,other);
        if (!adjacent || adjacent.x===other.x || hinges.includes(other.x)) return secant;
        return secant*slope(other,adjacent)<=0 ? 1.5*secant : secant;
    }
    const left=slope(a,b), right=slope(b,c);
    return left*right<=0 ? 0 : 2*left*right/(left+right);
}

export function interpolate(points:Knot[],i:number,t:number,hinges:number[]=[]):Point {
    const a=points[i-1], b=points[i], length=b.x-a.x;
    const x=a.x+length*t, y=a.y+(b.y-a.y)*t;
    if (!length || b.shape==='line') return {x,y};
    if (b.shape==='parabola') return {x,y:y+4*b.bow*t*(1-t)};
    const start=length*tangent(points,i-1,b,hinges);
    const end=length*tangent(points,i,a,hinges);
    return {x,y:y+t*(1-t)*((1-t)*(start-b.y+a.y)-t*(end-b.y+a.y))};
}

export function trace(points:Knot[],hinges:number[]=[]) {
    const samples:Point[]=points.slice(0,1);
    for (let i=1;i<points.length;i++) {
        const steps=points[i].shape==='line' || points[i].x===points[i-1].x ? 1 : 40;
        for (let j=1;j<=steps;j++) samples.push(interpolate(points,i,j/steps,hinges));
    }
    return samples;
}

export function amplitude(points:Point[]) {
    return Math.max(0,...points.map(p=>Math.abs(p.y)));
}

// A downward line load cannot cause a rise in shear. Measure each rise
// relative to the lowest preceding ordinate, excluding support closures.
// Return the first significant interval so the editor can mark it.
export function risingInterval(samples:Point[]) {
    const span=samples.at(-1)?.x;
    const tolerance=.035*amplitude(samples);
    let low=0;
    for (let i=1;i<samples.length;i++) {
        const point=samples[i];
        if (point.x===0 || point.y<=samples[low].y) low=i;
        if (point.x===span || point.y-samples[low].y<=tolerance) continue;
        while (i+1<samples.length && samples[i+1].x!==span && samples[i+1].y>samples[i].y) i++;
        return samples.slice(low,i+1);
    }
    return [];
}

// Problem 4.1. Check features in order of dependency and give one prompt
// per check. Compare slopes relative to the student's own vertical scale.
export function checkPartSpan(field:Field,points:Knot[]) {
    if (points[0]?.x!==0 || points.at(-1)?.x!==8) return 'span';
    const samples=trace(points);
    const scale=amplitude(samples);
    if (!scale) return 'flat';
    const y=(x:number)=>{
        const i=points.findIndex(p=>p.x>=x);
        if (points[i].x===x) return points[i].y/scale;
        const a=points[i-1];
        return interpolate(points,i,(x-a.x)/(points[i].x-a.x)).y/scale;
    };
    const jumps=points.filter((p,i)=>i && points[i-1].x===p.x && points[i-1].y!==p.y);
    const interior=jumps.filter(p=>p.x>0 && p.x<8);
    const curved=(left:number,right:number)=>points.some((p,i)=>i && p.x>left &&
        points[i-1].x<right && p.x>points[i-1].x && p.shape!=='line' &&
        (p.shape==='cubic' || Math.abs(p.bow)>0.03*scale));
    if (field==='V') {
        if (interior.length!==1 || interior[0].x!==6) return 'jump';
        const right=interior[0], left=points[points.indexOf(right)-1];
        // Closing the diagram to zero at either support is optional.
        const start=points.findIndex(p=>p.x>0)-1;
        const end=points.findIndex(p=>p.x===8);
        if (start>1 || end<points.length-2 || (start===1 && points[0].y!==0) ||
            (end<points.length-1 && points[end+1].y!==0)) return 'closure';
        const atA=points[start].y, atB=points[end].y;
        if (atA<=0 || left.y<=0 || right.y>=0 || atB>=0 ||
            samples.some(p=>(p.x>0 && p.x<6 && p.y<=0) || (p.x>6 && p.x<8 && p.y>=0)))
            return 'shearSign';
        const atC=y(4);
        if (!points.some(p=>p.x===4) || atA/scale<=atC+0.1 || curved(0,4) ||
            samples.some(p=>p.x>0 && p.x<4 &&
                Math.abs(p.y/scale-(atA/scale*(1-p.x/4)+atC*p.x/4))>0.08)) return 'loaded';
        if (samples.some(p=>(p.x>=4 && p.x<6 && Math.abs(p.y-left.y)>0.06*scale) ||
            (p.x>6 && p.x<8 && Math.abs(p.y-right.y)>0.06*scale)) ||
            Math.abs(right.y-atB)>0.06*scale) return 'unloaded';
        return 'shearOK';
    }

    if (jumps.length) return field==='M'?'continuous':'unbroken';
    if (y(0)!==0 || y(8)!==0) return field==='M'?'moments':'supports';
    if (field==='M') {
        if (samples.some(p=>p.x>0 && p.x<8 && p.y<=0)) return 'sagging';
        const peak=samples.reduce((a,b)=>a.y>=b.y?a:b);
        if (peak.x!==6 || !points.some(p=>p.x===6) || y(4)>=y(6)) return 'peak';
        if (!points.some(p=>p.x===4) || points.some((p,i)=>i && p.x<=4 &&
            (p.shape!=='parabola' || p.bow<=0)) || y(2)<=y(4)/2 ||
            samples.some((p,i)=>i && p.x<=4 && p.y<samples[i-1].y-0.005*scale))
            return 'parabolic';
        if (curved(4,8) || samples.some(p=>p.x>4 && Math.abs(p.y/scale-
            (p.x<=6 ? y(4)+(p.x-4)*(1-y(4))/2 : (8-p.x)/2))>0.08)) return 'linear';
        return 'momentOK';
    }

    if (samples.some(p=>p.x>0 && p.x<8 && p.y>=0)) return 'down';
    const low=samples.reduce((a,b)=>a.y<b.y?a:b);
    if (low.x<3.6 || low.x>5.2) return 'minimum';
    if (points.slice(1).some(p=>p.shape!=='cubic')) return 'smooth';
    if (points.some((p,i)=>i && p.y===points[i-1].y)) return 'curvature';
    // Compare secants over short intervals to ignore small hand-drawn errors.
    for (let x=0.5;x<8;x+=0.5)
        if (y(x-0.5)+y(x+0.5)-2*y(x)<-0.025) return 'curvature';
    return 'deflectionOK';
}

// Compare signs, discontinuities and curve families at the model's load
// stations. The absolute ordinates are assessed in the numerical parts.
export function checkBeamSketch(id:string,field:Field,points:Knot[],layout:SketchLayout,reference:Point[],other?:Knot[]) {
    if (id==='m3') return checkPartSpan(field,points);
    const {stations,supports,hinges}=layout;
    const span=stations.at(-1)!;
    if (points[0]?.x!==0 || points.at(-1)?.x!==span) return 'span';
    const samples=trace(points,field==='uy'?hinges:[]);
    const scale=amplitude(samples);
    if (!scale) return 'flat';

    // For a section at a jump, read the specified side of the vertical.
    function value(curve:Point[],x:number,right=false) {
        const i=curve.findIndex(p=>p.x>=x);
        if (i<0) return curve.at(-1)!.y;
        const b=curve[i];
        if (b.x!==x && i>0) {
            const a=curve[i-1];
            return a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x);
        }
        if (!right) return b.y;
        let j=i;
        while (curve[j+1]?.x===x) j++;
        return curve[j].y;
    }
    const y=(x:number,right=false)=>value(samples,x,right)/scale;
    const target=(x:number,right=false)=>value(reference,x,right);
    const jumps=(curve:Point[])=>curve.filter((p,i)=>i && p.x===curve[i-1].x && p.y!==curve[i-1].y);
    const changes=jumps(points);
    const marked=(x:number)=>points.some(p=>p.x===x);

    // The two sketches use the same horizontal scale. Compare marked
    // extrema only when both span the beam and have an interior extremum.
    function reversedExtrema() {
        if (id!=='m8' || !other || other[0]?.x!==0 || other.at(-1)?.x!==span) return false;
        const moments=field==='M'?samples:trace(other);
        const deflection=field==='uy'?samples:trace(other);
        const peak=moments.reduce((p,q)=>p.y>=q.y?p:q);
        const low=deflection.reduce((p,q)=>p.y<=q.y?p:q);
        return peak.x>0 && low.x<span && low.y<0 && peak.y>0 && low.x-peak.x>.08;
    }
    if (field==='uy') {
        if (changes.length) return 'unbroken';
        if (supports.some(x=>Math.abs(y(x))>.025)) return 'supports';
        if (hinges.some(x=>!marked(x))) return 'hingeRotation';
        if (points.slice(1).some(p=>p.shape!=='cubic')) return 'smooth';
        if (id==='m9' && Math.abs(y(3))>.12) return 'rotation';
        // Ignore tiny displacements close to supports. Require the main
        // lobes in the correct direction, including the free overhang.
        if (reference.some(p=>Math.abs(p.y)>.18 && y(p.x)*p.y<=0) ||
            samples.some(p=>Math.abs(p.y)>.12*scale && p.y*target(p.x)<-.01*scale)) return 'deflectionSign';
        const low=samples.reduce((a,b)=>a.y<b.y?a:b);
        if (reversedExtrema()) return 'order';
        if (id==='m8' && (low.x<2.6 || low.x>=Math.sqrt(12))) return 'lowest';
        if (id==='m10' && Math.abs(low.x-3)>.35) return 'symmetry';
        if (id==='m7' && (low.x<=4 || low.x>=7 || y(8.55)<=0)) return 'deflectionSign';
        if (id==='m4' && low.x!==8) return 'deflectionSign';
        // Curvature is meaningful only within a continuous length.
        const step=span/16;
        for (let i=1;i<16;i++) {
            const x=i*step;
            if (hinges.some(h=>Math.abs(h-x)<step)) continue;
            const bend=(f:(t:number)=>number)=>f(x-step)+f(x+step)-2*f(x);
            // Half this second difference is the distance from the chord.
            // Ignore reference offsets below 2% of the diagram height.
            const expected=bend(target);
            if (Math.abs(expected)>.04 && bend(y)*Math.sign(expected)<-.045) return 'bend';
        }
        return 'deflectionOK';
    }

    const ends=changes.filter(p=>p.x===0 || p.x===span);
    if (ends.length && (field!=='V' || ends.some(p=>p.x===0?y(0)!==0:y(span,true)!==0) ||
        new Set(ends.map(p=>p.x)).size!==ends.length)) return 'closure';
    const inside=changes.filter(p=>p.x>0 && p.x<span);
    const required=jumps(reference);
    if (inside.length!==required.length || required.some((p,i)=>inside[i].x!==p.x ||
        (target(p.x,true)-target(p.x))*(y(p.x,true)-y(p.x))<=0))
        return field==='V'?'shearJump':'momentJump';

    if (field==='M') {
        if (y(0)!==0 || y(span)!==0) return 'ends';
        if (hinges.some(x=>Math.abs(y(x))>.025)) return 'hingeMoment';
    }
    // Enforce the signs on both sides of every load change. A zero may
    // lie within an interval, so don't require a point at a computed root.
    for (const x of stations) {
        for (const right of [false,true]) {
            if (x===0 && !right || x===span && right) continue;
            if (Math.abs(target(x,right))>.001 && target(x,right)*y(x,right)<=0)
                return field==='V'?'shearSign':'momentSign';
        }
    }
    for (let i=1;i<stations.length;i++) {
        const a=stations[i-1],b=stations[i],mid=(a+b)/2;
        const delta=target(b)-target(a,true);
        const change=y(b)-y(a,true);
        const segments=points.filter((p,j)=>j && points[j-1].x<b && p.x>a && p.x>points[j-1].x);
        const expectedBow=target(mid)-(target(a,true)+target(b))/2;
        const bow=y(mid)-(y(a,true)+y(b))/2;
        if (id==='m8' && field==='M') {
            const peak=samples.reduce((p,q)=>p.y>q.y?p:q);
            if (segments.some(p=>p.shape!=='cubic') || peak.x<=3 || peak.x>3.95 ||
                samples.some(p=>p.x>0 && p.x<span && p.y<=0)) return 'cubicMoment';
            if (reversedExtrema()) return 'order';
            // The single zero of V gives exactly one maximum of M. Allow
            // small hand-drawn ripples, but reject a second distinct peak.
            let highest=0;
            for (const p of samples) {
                if (p.x<=peak.x) {
                    highest=Math.max(highest,p.y);
                    if (highest-p.y>.035*scale) return 'extraPeak';
                } else {
                    if (p.y-highest>.035*scale) return 'extraPeak';
                    highest=Math.min(highest,p.y);
                }
            }
            continue;
        }
        if (Math.abs(expectedBow)>.002) {
            if (segments.some(p=>p.shape!=='parabola') || bow*Math.sign(expectedBow)<.012)
                return field==='V'?'curvedShear':'curvedMoment';
        } else {
            const horizontal=Math.abs(delta)<.001;
            const offLine=samples.some(p=>p.x>a && p.x<b &&
                Math.abs(p.y/scale-y(a,true)-change*(p.x-a)/(b-a))>.055);
            if (offLine || (horizontal && Math.abs(change)>.065))
                return field==='M'?'straightMoment':horizontal?'levelShear':'straightShear';
        }
        if (Math.abs(delta)>.001 && delta*change<=0)
            return field==='V'?'straightShear':'momentSlope';
    }
    if (field==='V') {
        if (id==='m8') {
            if (risingInterval(samples).length) return 'risingShear';
            if (y(3)<=0 || y(4)>=0 || y(.5)>y(0,true)+.025) return 'curvedShear';
        }
        return 'shearOK';
    }
    if (id==='m4') {
        // CD and DB have equal length and carry the same shear. The jump
        // changes the ordinate at D, while the two slopes stay equal.
        const fallCD=y(2)-y(4),fallDB=y(4,true)-y(6);
        if (Math.abs(fallCD-fallDB)>.18) return 'parallel';
    }
    if (id==='m7' && samples.some(p=>p.x>7 && p.x<8 && p.y>.025*scale)) return 'afterHinge';
    if (id==='m4' && samples.some(p=>p.y>.015*scale || p.y/scale<y(6)-.025)) return 'momentSign';
    if (id==='m7' && (y(9.5)<=0 || y(8.6)>=0 || y(9.5)>=y(5.5) ||
        Math.abs(y(8))<=y(5.5) || y(2)<y(8))) return 'twoPeaks';
    if (id==='m11' && (y(2)<=y(8) || y(8)<=0 || Math.abs(y(3))>.22)) return 'twoPeaks';
    if (id==='m10') {
        // The point load changes V abruptly. A single smooth parabola
        // through the midspan point would imply zero shear on both sides.
        if (!marked(3) || y(3)-y(2.75)<.025 || y(3)-y(3.25)<.025 ||
            samples.some(p=>p.y>y(3)*scale+.01*scale)) return 'midspan';
    }
    return 'momentOK';
}
