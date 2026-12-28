import { amplitude, checkBeamSketch, emptyDrawing, interpolate, maxPoints, readDrawing, risingInterval, trace } from './sketch.js';
import type { Field, Knot, Point, Shape, SketchLayout } from './sketch.js';

const clamp=(n:number,low:number,high:number)=>Math.max(low,Math.min(n,high));

type SaveSketch=(sketch:string|undefined,help:'first'|'feedback'|'solution')=>boolean;

export function setupSketch(root:HTMLElement,saveAttempt:SaveSketch) {
    const problem=root.closest<HTMLElement>('[data-problem]')!;
    const launchers=problem.querySelectorAll<HTMLButtonElement>('[data-sketch-launch]');
    const progress=problem.querySelector<HTMLElement>('[data-sketch-count]')!;
    const dialog=root.querySelector('dialog')!;
    const plot=root.querySelector<SVGSVGElement>('.plot svg')!;
    const layout:SketchLayout=JSON.parse(dialog.dataset.layout!);
    const {stations,hinges,supports}=layout;
    const span=stations.at(-1)!;
    const reference:Record<Field,Point[]>=JSON.parse(dialog.dataset.reference!);
    const button=(name:string)=>root.querySelector<HTMLButtonElement>('[data-'+name+']')!;
    const warning=root.querySelector<HTMLElement>('[data-unsaved]')!;
    let drawing=emptyDrawing();
    let field:Field='V';
    const shapes:Record<Field,Shape>={V:'line',M:'line',uy:'cubic'};
    const undo:Record<Field,Knot[][]>={V:[],M:[],uy:[]};
    let compare=false;
    let cursor:Point|undefined;
    let drag:{
        pointer:number; index:number; bow:boolean; before:Knot[];
        startX:number; startY:number; offsetX:number; offsetY:number;
        moving:boolean;
    }|undefined;

    function save(help:'first'|'feedback'|'solution'='first') {
        const started=Object.values(drawing).some(points=>points.length);
        warning.hidden=saveAttempt(started?JSON.stringify(drawing):undefined,help);
    }
    function commit(before:Knot[]) {
        undo[field].push(before);
        if (undo[field].length>80) undo[field].shift();
        save();
        refresh();
    }

    // Keep the beam and drawing at the same scale as the viewport changes.
    const abscissa=(x:number)=>plot.clientWidth*(layout.left+layout.width*x/span);
    const ordinate=(y:number)=>plot.clientHeight/2-y*(plot.clientHeight/2-14);
    function symbols() {
        const handles=drawing[field].map((p,index)=>({...p,index,bow:false}));
        drawing[field].forEach((p,i,points)=>{
            if (i && p.shape==='parabola' && p.x>points[i-1].x)
                handles.push({...p,...interpolate(points,i,0.5),index:i,bow:true});
        });
        return handles;
    }
    function paint() {
        if (!dialog.open) return;
        const points=drawing[field];
        const curve=trace(points,field==='uy'?hinges:[]);
        const axis=ordinate(0);
        const path=(values:Point[],scale=1)=>values.map(({x,y},i)=>
            (i?'L':'M')+abscissa(x)+' '+ordinate(y*scale)).join('');
        plot.querySelector('.guides')!.innerHTML=stations.map(x=>
            '<path d="M'+abscissa(x)+' 0v'+plot.clientHeight+'" stroke="var(--line)" stroke-dasharray="5 4"/>').join('')+
            '<path d="M'+abscissa(0)+' '+axis+'H'+abscissa(span)+'" stroke="var(--figure-muted)"/>';
        plot.querySelector('.attempt-line')!.setAttribute('d',path(curve));
        const highlight=root.querySelector('[data-prompt="risingShear"]:not([hidden])');
        plot.querySelector('.rising-interval')!.setAttribute('d',highlight?path(risingInterval(curve)):'');
        plot.querySelector('.reference')!.setAttribute('d',compare?path(reference[field],amplitude(curve)):'');
        const handles=symbols();
        const active=handles.find(p=>p.index===drag?.index && p.bow===drag.bow);
        const alignment=plot.querySelector('.alignment')!;
        alignment.replaceChildren();
        if (active) {
            const x=abscissa(active.x), y=ordinate(active.y);
            const vertical=stations.includes(active.x) || points.some((p,i)=>i!==active.index && p.x===active.x);
            const horizontal=active.y===0 || points.some((p,i)=>i!==active.index && p.y===active.y);
            const guides=(vertical?'M'+x+' 0v'+plot.clientHeight:'')+
                (horizontal?'M'+abscissa(0)+' '+y+'H'+abscissa(span):'');
            alignment.innerHTML='<path d="'+guides+'" stroke="var(--figure-force)" stroke-width="1.5" stroke-dasharray="5 4"/>'+
                '<circle cx="'+x+'" cy="'+y+'" r="12" fill="var(--figure-force)" opacity=".18"/>';
        }
        plot.querySelector('.knots')!.innerHTML=handles.map(p=>{
            const x=abscissa(p.x), y=ordinate(p.y);
            const mark=p.bow?'<rect width="10" height="10" x="-5" y="-5" fill="var(--figure-member)"/>':
                '<circle r="5" fill="white" stroke="var(--figure-member)" stroke-width="2.5"/>';
            return '<g transform="translate('+x+' '+y+')">'+mark+'</g>';
        }).join('');
        const marker=plot.querySelector('.cursor')!;
        marker.setAttribute('visibility',cursor?'visible':'hidden');
        if (cursor) {
            marker.setAttribute('cx',String(abscissa(cursor.x)));
            marker.setAttribute('cy',String(ordinate(cursor.y)));
            root.querySelector('[data-location]')!.textContent=cursor.x+' metres, '+Math.round(cursor.y*100)+'% of height';
        }
    }
    function guide(key:string) {
        for (const item of root.querySelectorAll<HTMLElement>('[data-guide]'))
            item.hidden=item.dataset.guide!==key;
    }
    function feedback(key='') {
        for (const item of root.querySelectorAll<HTMLElement>('[data-prompt]'))
            item.hidden=item.dataset.prompt!==key;
    }
    // Reaching both ends records an attempt. Only an explicit check
    // gives feedback. The final part also asks for an explanation.
    const fields:Field[]=['V','M','uy'];
    function spansBeam(key:Field) {
        const points=drawing[key];
        return points[0]?.x===0 && points.at(-1)?.x===span;
    }
    function refresh(show=false) {
        compare=show;
        const points=drawing[field];
        const count=fields.filter(spansBeam).length;
        const started=fields.some(key=>drawing[key].length);
        const action=count===fields.length?'Review sketches':started?'Continue sketching':'Start sketching';
        for (const launcher of launchers)
            launcher.querySelector('[data-launch-label]')!.textContent=action;
        progress.hidden=!started;
        progress.textContent=count+' of '+fields.length+' drawn';
        for (const task of root.querySelectorAll<HTMLElement>('[data-task]'))
            task.hidden=task.dataset.task!==field;
        for (const tab of root.querySelectorAll('button[data-field]'))
            tab.setAttribute('aria-pressed',String(tab.getAttribute('data-field')===field));
        for (const tool of root.querySelectorAll('button[data-shape]'))
            tool.setAttribute('aria-pressed',String(tool.getAttribute('data-shape')===shapes[field]));
        button('undo').disabled=!undo[field].length;
        button('clear').disabled=!points.length;
        button('check').disabled=points.length<2;
        const complete=spansBeam(field);
        button('compare').disabled=!complete || !amplitude(trace(points));
        button('compare').setAttribute('aria-pressed',String(show));
        button('compare').textContent=show?'Hide curve':'Compare';
        feedback();
        guide(show?'compare':complete?field:shapes[field]);
        paint();
    }

    // A missed jump can be inserted at a station already on the diagram.
    // Keep the rest of the drawing and undo the insertion in one step.
    function insertJump(p:Point) {
        const points=drawing[field];
        if (field==='uy' || points.length>=maxPoints || !stations.includes(p.x)) return false;
        const i=points.findIndex(q=>q.x===p.x);
        if (i<0 || points[i+1]?.x===p.x || points[i].y===p.y) return false;
        points.splice(i+1,0,{...p,shape:'line',bow:0});
        boundCurve(i+2);
        return true;
    }
    function place(p:Point) {
        const points=drawing[field], last=points.at(-1);
        if (!last && p.x!==0) { guide('start'); return false; }
        if (last && p.x<last.x) {
            if (insertJump(p)) return true;
            guide('past');
            return false;
        }
        if (points.length>=maxPoints) { guide('full'); return false; }
        if (last && p.x===last.x && p.y===last.y) return false;
        const bow=last ? Math.max(.08,Math.abs(p.y-last.y)*0.2) : 0;
        points.push({...p,shape:shapes[field],bow});
        boundCurve(points.length-1);
        return true;
    }
    function position(event:PointerEvent,index:number):Point {
        const box=plot.getBoundingClientRect();
        const px=event.clientX-box.left-(drag?.offsetX??0);
        const py=event.clientY-box.top-(drag?.offsetY??0);
        const points=drawing[field];
        const adjacent=[points[index-1],points[index+1]].filter(Boolean);
        const touch=event.pointerType==='touch';
        const snap=(values:number[],pixel:number,toPixel:(v:number)=>number,radius:number)=>
            values.sort((a,b)=>Math.abs(toPixel(a)-pixel)-Math.abs(toPixel(b)-pixel))
                .find(value=>Math.abs(toPixel(value)-pixel)<=radius);

        // A finger can cover a station. Keep the vertical snap much smaller
        // so that a low shear plateau is distinguishable from the zero axis.
        // A horizontal tangent need not coincide with a load change.
        const targets=field==='uy' ? [...supports,...hinges,span] : [...stations,...adjacent.map(p=>p.x)];
        // Preserve space for a turning point close to a support on short spans.
        const spacing=Math.min(...stations.slice(1).map((x,i)=>abscissa(x)-abscissa(stations[i])));
        const radiusX=Math.min(touch?16:8,spacing*.35);
        const station=snap(targets,px,abscissa,radiusX);
        const rawX=(px-abscissa(0))/(abscissa(1)-abscissa(0));
        const x=index===0 && drag ? 0 : clamp(station??rawX,0,span);
        const levels=[0];
        if (field!=='uy') {
            for (const p of adjacent) if (p.x!==x) levels.push(p.y);
        }
        const support=field==='uy'?supports.includes(x):field==='M' && (x===0 || x===span || hinges.includes(x));
        const radius=support ? (touch?10:6) : (touch?4:3);
        const level=drag?.bow ? undefined : snap(levels,py,ordinate,radius);
        const rawY=(ordinate(0)-py)/(ordinate(0)-14);
        return {x,y:clamp(level??rawY,-1,1)};
    }
    function changeSegment(px:number,py:number) {
        const points=drawing[field];
        if (!spansBeam(field)) return false;
        for (let i=1;i<points.length;i++) {
            const a=points[i-1],b=points[i];
            if (px<=abscissa(a.x) || px>=abscissa(b.x)) continue;
            const fraction=(px-abscissa(a.x))/(abscissa(b.x)-abscissa(a.x));
            const at=interpolate(points,i,fraction,field==='uy'?hinges:[]);
            if (Math.abs(py-ordinate(at.y))>12 || b.shape===shapes[field]) return false;
            b.shape=shapes[field];
            boundCurve(i);
            return true;
        }
        return false;
    }
    plot.onpointerdown=event=>{
        if (drag || !event.isPrimary || event.button!==0) return;
        cursor=undefined;
        const points=drawing[field], before=structuredClone(points);
        const box=plot.getBoundingClientRect();
        const px=event.clientX-box.left, py=event.clientY-box.top;
        const touch=event.pointerType==='touch';
        const distance=(p:Point)=>Math.hypot(px-abscissa(p.x),py-ordinate(p.y));
        // On short bays, a new point can fall within the 44 px target
        // of the previous handle. Leave room for the next station.
        const last=points.at(-1);
        const extending=last && points.length>1 && last.x<span &&
            px>abscissa(last.x)+9 && abscissa(span)-abscissa(last.x)<45;
        const hit=symbols().sort((a,b)=>distance(a)-distance(b))
            .find(p=>distance(p)<=(touch && !extending?22:8));
        if (!hit) {
            const margin=touch?16:8;
            if (px<abscissa(0)-margin || px>abscissa(span)+margin) return;
            const p=position(event,points.length);
            if (last && p.x<last.x) {
                if (insertJump(p) || changeSegment(px,py)) commit(before);
                else guide('past');
                return;
            }
            if (!place(p)) return;
        }
        // Preserve the offset between a finger and the selected handle. A
        // tap or a small tremor must not shift an existing point.
        drag={
            before,index:hit?.index??points.length-1,bow:!!hit?.bow,pointer:event.pointerId,
            startX:event.clientX,startY:event.clientY,moving:false,
            offsetX:hit?px-abscissa(hit.x):0,offsetY:hit?py-ordinate(hit.y):0,
        };
        plot.setPointerCapture(event.pointerId);
        paint();
    };
    // Bound the whole parabola, including a vertex between the handles.
    function boundCurve(i:number) {
        const a=drawing[field][i-1], b=drawing[field][i];
        if (!a || b?.shape!=='parabola') return;
        const limit=(sign:number)=>
            (Math.sqrt(1-sign*a.y)+Math.sqrt(1-sign*b.y))**2/4;
        b.bow=clamp(b.bow,-limit(-1),limit(1));
    }
    plot.onpointermove=event=>{
        if (!drag || drag.pointer!==event.pointerId) return;
        const travel=Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY);
        if (!drag.moving && travel<(event.pointerType==='touch'?5:1)) return;
        drag.moving=true;
        const i=drag.index, points=drawing[field], p=position(event,i);
        const prev=points[i-1], current=points[i];
        if (drag.bow) {
            current.bow=p.y-(prev.y+current.y)/2;
        } else {
            current.x=clamp(p.x,prev?.x??0,points[i+1]?.x??span);
            current.y=p.y;
            if (i && i===drag.before.length) current.bow=Math.max(.08,Math.abs(p.y-prev.y)*0.2);
        }
        boundCurve(i);
        boundCurve(i+1);
        paint();
    };
    plot.onpointerup=event=>{
        if (!drag || drag.pointer!==event.pointerId) return;
        const {before,index,moving,bow,offsetX,offsetY}=drag;
        drag=undefined;
        // Keep the large touch target for dragging. A separate tap just
        // above or below the point can still create a short jump.
        if (!moving && !bow && before[index] && Math.abs(offsetX)<=8 && Math.abs(offsetY)>8) {
            const p=position(event,index);
            if (p.x===before[index].x) insertJump(p);
        }
        if (JSON.stringify(before)!==JSON.stringify(drawing[field])) commit(before);
        else paint();
    };
    function cancelDrag() {
        if (!drag) return;
        drawing[field]=drag.before;
        drag=undefined;
        paint();
    }
    plot.onlostpointercapture=plot.onpointercancel=event=>{
        if (drag?.pointer===event.pointerId) cancelDrag();
    };

    plot.onkeydown=event=>{
        if (drag || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter','Backspace'].includes(event.key)) return;
        event.preventDefault();
        const points=drawing[field];
        const last=points.at(-1);
        if (event.shiftKey && last?.shape==='parabola' && points.length>1 &&
            (event.key==='ArrowUp' || event.key==='ArrowDown')) {
            const before=structuredClone(points);
            last.bow+=event.key==='ArrowUp' ? .025 : -.025;
            boundCurve(points.length-1);
            commit(before);
            root.querySelector('[data-location]')!.textContent='Parabola midpoint at '+
                Math.round(100*interpolate(points,points.length-1,.5).y)+'% of height';
            return;
        }
        cursor??={x:last?.x??0,y:last?.y??0};
        if (event.key==='Backspace') { button('undo').click(); cursor=undefined; }
        else if (event.key==='Enter') {
            const before=points.slice();
            if (place(cursor)) commit(before);
        } else {
            const xStep=event.shiftKey?1:0.25;
            if (event.key==='ArrowLeft') cursor.x=clamp(cursor.x-xStep,0,span);
            if (event.key==='ArrowRight') cursor.x=clamp(cursor.x+xStep,0,span);
            if (event.key==='ArrowUp') cursor.y=Math.min(1,+(cursor.y+0.05).toFixed(2));
            if (event.key==='ArrowDown') cursor.y=Math.max(-1,+(cursor.y-0.05).toFixed(2));
        }
        paint();
    };
    plot.onblur=()=>{ cursor=undefined; paint(); };
    for (const tab of root.querySelectorAll<HTMLButtonElement>('button[data-field]'))
        tab.onclick=()=>{
            cancelDrag();
            cursor=undefined;
            field=tab.dataset.field as Field;
            refresh();
        };
    for (const tool of root.querySelectorAll<HTMLButtonElement>('button[data-shape]'))
        tool.onclick=()=>{
            shapes[field]=tool.dataset.shape as Shape;
            refresh();
            if (spansBeam(field)) guide('change');
        };
    button('undo').onclick=()=>{
        cancelDrag();
        const previous=undo[field].pop();
        if (previous) { drawing[field]=previous; save(); refresh(); }
    };
    button('clear').onclick=()=>{
        cancelDrag();
        const before=drawing[field];
        drawing[field]=[];
        commit(before);
    };
    button('check').onclick=()=>{
        refresh(compare);
        const other=field==='M'?drawing.uy:drawing.M;
        const key=checkBeamSketch(problem.dataset.problem!,field,drawing[field],layout,reference[field],other);
        feedback(key);
        paint();
        const response=root.querySelector<HTMLElement>('.response')!;
        const overflow=response.getBoundingClientRect().bottom-dialog.getBoundingClientRect().bottom;
        if (overflow>0) dialog.scrollTop+=overflow+12;
        if (key!=='span') save('feedback');
    };
    button('compare').onclick=()=>{
        refresh(!compare);
        if (compare) save('solution');
    };
    for (const launcher of launchers) launcher.onclick=()=>{
        if (spansBeam(field)) field=fields.find(key=>!spansBeam(key))??field;
        dialog.showModal();
        dialog.scrollTop=0;
        refresh();
    };
    const prediction=problem.querySelector<HTMLButtonElement>('.predict-shape');
    if (prediction) prediction.onclick=()=>{
        field='uy';
        dialog.showModal();
        dialog.scrollTop=0;
        refresh();
    };
    button('close').onclick=()=>dialog.close();
    dialog.onclick=event=>{
        if (event.target!==dialog) return;
        const box=dialog.getBoundingClientRect();
        if (event.clientX<box.left || event.clientX>box.right ||
            event.clientY<box.top || event.clientY>box.bottom) dialog.close();
    };
    dialog.onclose=()=>{ cursor=undefined; cancelDrag(); refresh(); };
    new ResizeObserver(paint).observe(plot);
    return function restore(saved?:string) {
        drawing=emptyDrawing();
        warning.hidden=true;
        if (saved) {
            try { drawing=readDrawing(saved,span); }
            catch { warning.hidden=false; }
        }
        undo.V=[]; undo.M=[]; undo.uy=[];
        field='V';
        shapes.V='line'; shapes.M='line'; shapes.uy='cubic';
        cursor=undefined;
        refresh();
    };
}
