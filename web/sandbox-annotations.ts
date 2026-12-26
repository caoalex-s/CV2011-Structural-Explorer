import { position, type Model } from './engine.js';
import { horizontalDimension } from './symbols.js';
import { formatSectionResult } from './ui.js';

type Point = { x: number; y: number };

/** Dimension a horizontal beam at each change of loading or support.
 * For a frame give the overall horizontal and vertical projections. Never
 * move a tick to fit text. Crowded chains fall back to the overall span. */
export function drawingDimensions(model: Model, screen: (point: Point) => Point, width: number, height: number, font: number, showCut: boolean) {
    if (!model.members.length) return '';
    const xs = model.nodes.map(p => p.x), ys = model.nodes.map(p => p.y);
    const left = Math.min(...xs), right = Math.max(...xs);
    const bottom = Math.min(...ys), top = Math.max(...ys);
    const a = screen({x:left, y:bottom}), b = screen({x:right, y:top});
    if (a.x < 60 || b.x > width-24 || a.y > height-76 || b.y < 26) return '';
    const label = (value: number) => formatSectionResult(value) + ' m';
    const fits = (pixels: number, value: number) => pixels > font * (.56 * label(value).length + 1);
    const horizontal = bottom === top;
    let lines = '';
    if (right > left && fits(b.x-a.x,right-left)) {
        const ticks = new Set(xs);
        if (horizontal) {
            for (const item of [...model.loads, ...model.supports]) {
                ticks.add(position(model,item.member,item.t).x);
                if (item.kind === 'distributed') ticks.add(position(model,item.member,item.end).x);
            }
        }
        const stations = [...ticks].sort((x,y) => x-y);
        // The cut handle has a fixed screen size. The drawing font
        // follows the same scale on narrow screens.
        const spacing = showCut ? Math.max(100,7.5*font) : 100;
        const baseline = horizontal ? Math.min(a.y+spacing,height-25) : height-25;
        const project = (x: number) => screen({x,y:bottom}).x;
        for (let i=1; i<stations.length; i++) {
            const start = stations[i-1], end = stations[i];
            if (!horizontal || !fits(project(end)-project(start), end-start)) {
                lines = horizontalDimension(a.x,b.x,baseline,label(right-left));
                break;
            }
            lines += horizontalDimension(project(start),project(end),baseline,label(end-start));
        }
    }
    if (!horizontal && fits(a.y-b.y,top-bottom)) {
        lines += '<g transform="translate(40 0) rotate(-90)">' +
            horizontalDimension(-a.y,-b.y,0,label(top-bottom)) + '</g>';
    }
    return lines ? '<g class="model-dimensions" pointer-events="none">'+lines+'</g>' : '';
}

export function drawingMemberLength(model: Model, member: string) {
    const a = position(model,member,0), b = position(model,member,1);
    return Math.hypot(b.x-a.x,b.y-a.y);
}

/** Keep the solver and saved URLs in member fractions. Students enter the
 * distance along the member from its first joint, including on inclined bars. */
export function distanceControl(change: (fraction: number) => void) {
    const parameter = document.getElementById('frame-parameter-label');
    if (!parameter) return;
    const label = document.createElement('label');
    const title = document.createElement('span');
    const input = document.createElement('input');
    input.id = 'cut-distance';
    input.type = 'number';
    input.min = '0';
    input.step = 'any';
    input.required = true;
    label.append(title,input);
    parameter.before(label);
    const side = document.getElementById('frame-side-label')!;
    const original = side.firstChild!.textContent;
    let current = 0;
    let stops: number[] = [];
    input.oninput = () => {
        if (!input.validity.valid) return;
        const fraction = input.valueAsNumber / Number(input.max);
        // Recover an exact load station after converting metres back to a
        // fraction. Never snap a nearby but distinct physical cut.
        const at = stops.find(t => Math.abs(t-fraction) <= 4*Number.EPSILON);
        change(at ?? fraction);
    };
    input.onkeydown = event => {
        if (event.key === 'Enter' && input.reportValidity()) input.blur();
        if (event.key === 'Escape') input.blur();
    };
    input.onblur = () => { input.value = String(current); };
    return (enabled: boolean, model: Model, member: string, t: number, caption: string) => {
        parameter.hidden = enabled;
        label.hidden = !enabled;
        side.firstChild!.textContent = enabled ? 'Limit at cut ' : original;
        side.hidden = enabled && !(t>0 && t<1 && (
            model.loads.some(l=>l.member===member && l.kind!=='distributed' && l.t===t) ||
            model.supports.some(s=>s.member===member && s.t===t)));
        if (!enabled) return;
        const length = drawingMemberLength(model,member);
        input.disabled = !length;
        input.max = String(length);
        current = Number((length*t).toPrecision(12));
        if (t === 1) current = length;
        if (document.activeElement !== input) input.value = String(current);
        if (title.innerHTML !== caption) title.innerHTML = caption;
        stops = [0, 1, ...model.supports.filter(s=>s.member===member).map(s=>s.t),
            ...model.loads.filter(l=>l.member===member).flatMap(l=>l.kind==='distributed' ? [l.t,l.end] : [l.t])];
    };
}
