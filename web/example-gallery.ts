import { courseDrawingContext } from './course-drawings.js';
import { courseTrussDrawing } from './truss-virtual-work.js';
import { example, lineLoadAxis, position, type Model } from './engine.js';
import type { Drawing } from './ideal-truss.js';
import { courseColors, forceSymbol, momentSymbol, openJoint, supportSymbol } from './symbols.js';
import { distributedLoad } from './distributed-load.js';

type Point = {x:number; y:number};
type Structure = Model | Drawing;

/** Use the source model at its original aspect ratio. All diagrams leave
 * the same clearance for the supports and arrows outside the geometry. */
export function thumbnail(model: Structure) {
    const nodes = 'joints' in model ? model.joints : model.nodes;
    const xs = nodes.map(n=>n.x), ys = nodes.map(n=>n.y);
    const width = Math.max(...xs)-Math.min(...xs), height = Math.max(...ys)-Math.min(...ys);
    const scale = Math.min(260/width,94/height);
    const map = (p: Point) => ({
        x:180+scale*(p.x-Math.min(...xs)-width/2),
        y:96-scale*(p.y-Math.min(...ys)-height/2),
    });
    const node = (id: string)=>map(nodes.find(n=>n.id===id)!);
    const member = (a: string,b: string)=>{
        const p = node(a), q = node(b);
        return `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" stroke="${courseColors.member}" stroke-width="4"/>`;
    };
    let body = '';
    if ('joints' in model) {
        body = model.bars.map(([a,b])=>member(a,b)).join('');
        for (const joint of model.joints) {
            const {x,y} = map(joint);
            const wall = joint.x===Math.max(...xs) && model.joints.some(p=>p.x===joint.x && p.support==='roller' && !p.ry);
            const angle = wall && (joint.support==='pin' || !joint.ry) ? -90 :
                joint.support==='roller' ? Math.atan2(joint.rx,joint.ry)*180/Math.PI : 0;
            if (joint.support!=='free') body += supportSymbol(joint.support,x,y,angle);
            body += openJoint(x,y,5);
            // Put bottom-chord loads below the joint and top loads above it.
            const outside = joint.fy<0 ? y>=96 : joint.fx>0 ? x>=180 : joint.fy>0 ? y<96 : x<180;
            body += forceSymbol(x,y,joint.fx,joint.fy,courseColors.force,'',35,7,outside);
        }
    } else {
        body = model.members.map(m=>member(m.a,m.b)).join('');
        const at = (id:string,t:number)=>map(position(model,id,t));
        const angle = (id:string)=>{
            const a = at(id,0), b = at(id,1);
            return Math.atan2(a.y-b.y,b.x-a.x);
        };
        for (const support of model.supports) {
            const {x,y} = at(support.member,support.t);
            const rotation = support.kind==='fixed' ? -angle(support.member)*180/Math.PI+(support.t===1?180:0) :
                support.kind==='pin' ? 0 : 90-support.angle;
            body += supportSymbol(support.kind,x,y,rotation);
        }
        for (const p of model.nodes) {
            const {x,y} = map(p);
            if (p.joint==='pinned') body += openJoint(x,y,6);
        }
        for (const load of model.loads) {
            const p = at(load.member,load.t);
            if (load.kind==='force') body += forceSymbol(p.x,p.y,load.fx,load.fy,courseColors.force,'',42,3);
            if (load.kind==='moment') body += momentSymbol(p.x,p.y,load.mz,courseColors.force,'',21);
            if (load.kind==='distributed') {
                const a = angle(load.member);
                const axis = lineLoadAxis(load,Math.cos(a),Math.sin(a));
                const limit = (t:number,intensity:number)=>({
                    ...at(load.member,t),intensity,
                    boundaryOnly:model.loads.some(l=>l.kind==='force' && l.member===load.member && l.t===t),
                });
                body += distributedLoad(limit(load.t,load.fy),limit(load.end,load.qEnd),axis,31);
            }
        }
    }
    return `<svg viewBox="0 0 360 192" aria-hidden="true" focusable="false">${body}</svg>`;
}

function courseModel(path: string) {
    const search = new URL(path,document.baseURI).search;
    const id = new URLSearchParams(search).get('lesson');
    return courseDrawingContext(search)?.model ?? courseTrussDrawing(id==='truss-section' ? 'week02-cantilever' : id);
}

/** Keep the actual links so a course example always opens its own saved
 * drawing. A starter, in contrast, loads into the active free editor. */
export function exampleGallery(dialog:HTMLDialogElement, form:HTMLFormElement, starters?:HTMLElement) {
    dialog.classList.add('example-gallery');
    const tabs = document.createElement('div');
    tabs.className = 'gallery-tabs';
    const gallery = document.createElement('div');
    gallery.className = 'gallery-content';
    const groups = Array.from(form.querySelectorAll<HTMLOptGroupElement>('optgroup:not([disabled])'));
    const pages = new Map<HTMLButtonElement,HTMLElement>();
    function page(label:string, title:string) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        const section = document.createElement('section');
        const heading = document.createElement('h3');
        heading.textContent = title;
        section.append(heading);
        button.onclick = ()=>{
            for (const [tab,content] of pages) {
                tab.setAttribute('aria-pressed',String(tab===button));
                content.hidden = tab!==button;
            }
            gallery.scrollTop = 0;
        };
        tabs.append(button);
        gallery.append(section);
        pages.set(button,section);
        return section;
    }
    function card(target:HTMLElement,model:Structure|undefined) {
        target.className = 'example-tile';
        if (model) target.insertAdjacentHTML('afterbegin',thumbnail(model));
        return target;
    }
    if (starters) {
        const pageRoot = page('Start','Starter models');
        for (const button of Array.from(starters.querySelectorAll('button'))) {
            const preset = button.dataset.preset!;
            if (['beam','cantilever','udl','overhang','frame','hinge'].includes(preset))
                pageRoot.append(card(button,example(preset)));
        }
        // Retain access to specialist connection models without drawing
        // misleading thumbnails which omit springs and relative releases.
        const extra = document.createElement('div');
        extra.className = 'gallery-extra';
        extra.append(...starters.children);
        pageRoot.append(extra);
    }
    let initial = starters ? 0 : 1;
    groups.forEach((group,index)=>{
        const root = page('Week 0'+(index+1),group.label.split(' · ')[1]);
        for (const item of group.querySelectorAll('option')) {
            const link = document.createElement('a');
            link.href = item.value;
            link.textContent = item.text;
            if (item.selected) {
                link.setAttribute('aria-current','page');
                initial = pages.size-1;
            }
            root.append(card(link,courseModel(item.value)));
        }
    });
    dialog.append(tabs,gallery);
    Array.from(pages.keys())[initial].click();
}
