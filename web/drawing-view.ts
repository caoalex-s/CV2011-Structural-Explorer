import { lineLoadAxis, nodeLabels, position, type Analysis, type Load, type Model } from './engine.js';
import { loadEnvelopes } from './distributed-load.js';
import { loadLabels, loadLabelLatex } from './load-labels.js';
import { math, measureUnits, numberLatex, quantity } from './math.js';

type Point = { x: number; y: number };
type View = { cx: number; cy: number; scale: number };

/** The structure scales uniformly. Force arrows, captions, the cut grip and
 * the scale bar use drawing units, so reserve space for them on each side. */
export function fitDrawing(nodes: Point[], width: number, height: number): View {
    if (!nodes.length) return { cx: 4, cy: 0, scale: 85 };
    const xs = nodes.map(p => p.x), ys = nodes.map(p => p.y);
    const left = Math.min(...xs), right = Math.max(...xs);
    const bottom = Math.min(...ys), top = Math.max(...ys);
    const margin = top === bottom ? 95 : 108;
    const scale = Math.min(500, (width - 2 * margin) / (right - left), (height - 212) / (top - bottom));
    return { cx: (left + right) / 2, cy: (bottom + top) / 2, scale: nodes.length === 1 ? 85 : scale };
}

/** Hold the point beneath the wheel still. A long span may already fit
 * below the usual lower limit, so minus must never increase the scale. */
export function zoomDrawing(view: View, factor: number, anchor: Point, fitScale: number): View {
    const minimum = Math.min(view.scale, 10, fitScale / 4);
    const scale = Math.max(minimum, Math.min(Math.max(view.scale, 1000), view.scale * factor));
    const ratio = view.scale / scale;
    return { scale, cx: anchor.x + (view.cx - anchor.x) * ratio, cy: anchor.y + (view.cy - anchor.y) * ratio };
}

export function compactDrawing(model: Model) {
    if (!model.loads.length) return false;
    const frame = model.nodes.some(p => p.y !== model.nodes[0].y);
    const lines = model.loads.filter(load => load.kind === 'distributed');
    const fixed = model.supports.some(s => s.kind === 'fixed');
    // Two end intensities need more space than the envelope leaves above a beam.
    const longCaption = lines.some(load => load.fy !== load.qEnd);
    return model.loads.length >= 2 || model.supports.length >= 3 || longCaption ||
        (fixed && (lines.length > 0 || frame));
}

function direction(x: number, y: number) {
    if (!x && !y) return '';
    if (!x) return y > 0 ? '\\uparrow' : '\\downarrow';
    if (!y) return x > 0 ? '\\rightarrow' : '\\leftarrow';
    return `\\angle ${numberLatex(Math.atan2(y, x) * 180 / Math.PI)}^\\circ`;
}

function appliedValue(model: Model, load: Load) {
    if (load.kind === 'moment') {
        const sense = load.mz > 0 ? '\\circlearrowleft' : load.mz < 0 ? '\\circlearrowright' : '';
        return quantity(numberLatex(Math.abs(load.mz)), measureUnits.moment) + sense;
    }
    if (load.kind === 'force') {
        return quantity(numberLatex(Math.hypot(load.fx, load.fy)), measureUnits.force) + direction(load.fx, load.fy);
    }
    const a = position(model, load.member, 0), b = position(model, load.member, 1);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const axis = lineLoadAxis(load, (b.x - a.x) / length, (b.y - a.y) / length);
    const intensity = (value: number) => numberLatex(Math.abs(value)) + direction(axis.x * value, axis.y * value);
    if (load.fy === load.qEnd) {
        return quantity(numberLatex(Math.abs(load.fy)), '\\mathrm{kN/m}') + direction(axis.x * load.fy, axis.y * load.fy);
    }
    return quantity(`(${intensity(load.fy)},\\,${intensity(load.qEnd)})`, '\\mathrm{kN/m}');
}

/** Keep magnitudes and directions readable below a busy drawing. Combine
 * identical loads only when their directions and both end values agree. */
export function drawingKey(model: Model, reactions: Analysis['reactions']) {
    const labels = loadLabels(model);
    const groups = new Map<string, string[]>();
    for (const load of model.loads) {
        const value = appliedValue(model, load);
        groups.set(value, [...(groups.get(value) ?? []), loadLabelLatex(labels.get(load.id)!)]);
    }
    const loads = [...groups].map(([value, names]) => math(names.join('=') + '=' + value));
    const { profiles } = loadEnvelopes(model.loads);
    for (const load of model.loads) {
        const profile = profiles.get(load.id);
        if (!profile || profile.divider || profile.components.length === 1) continue;
        const sum = profile.components.map(id => loadLabelLatex(labels.get(id)!)).join('+');
        loads.push(math(sum + '=' + appliedValue(model, { ...load, fy: profile.fy, qEnd: profile.qEnd })));
    }
    const nodes = nodeLabels(model);
    const forces: string[] = [];
    for (const r of reactions) {
        const node = model.nodes.find(p => Math.hypot(p.x - r.x, p.y - r.y) < 1e-7);
        if (!node) continue; // Between nodes the reaction retains its full caption.
        const at = nodes.get(node.id)!;
        for (const [symbol, value, unit] of [
            [`{${at}}_x`, r.fx, measureUnits.force], [`{${at}}_y`, r.fy, measureUnits.force],
            [`M_{${at}}`, r.mz, measureUnits.moment],
        ] as const) {
            if (Math.abs(value) > 1e-7) forces.push(math(symbol + '=' + quantity(numberLatex(value), unit)));
        }
    }
    const row = (title: string, items: string[]) => items.length ?
        `<div class="key-${title.toLowerCase()}"><strong>${title}</strong><div>${items.join('')}</div></div>` : '';
    return row('Loads', loads) + row('Reactions', forces);
}

/** Choose nearby label positions in SVG coordinates. Move text alone,
 * keeping the nodes, shafts and the draggable attachment points fixed. */
export function placeDrawingLabels(svg: SVGSVGElement) {
    const { width, height } = svg.viewBox.baseVal;
    const obstacles = [...svg.querySelectorAll<SVGGraphicsElement>(
        '[data-object="member"] .hit, [data-vector] .hit, [data-vector] [stroke-dasharray], [data-object="load"] > path, .cut-ordinate, .drawing-scale, [data-object="node"] .node-hit, [data-rotate-force] circle'
    )].map(item => DOMRect.fromRect(item.getBBox()));
    // The spaces between arrows also belong to the distributed load.
    for (const group of svg.querySelectorAll<SVGGElement>('[data-object="load"]')) {
        const line = group.querySelector<SVGPathElement>(':scope > path.hit');
        if (!line) continue;
        const envelope = line.getBBox();
        const shafts = [...group.querySelectorAll<SVGPathElement>('[data-vector] .hit')].map(path => path.getBBox());
        const left = Math.min(envelope.x, ...shafts.map(p => p.x));
        const right = Math.max(envelope.x + envelope.width, ...shafts.map(p => p.x + p.width));
        const top = Math.min(envelope.y, ...shafts.map(p => p.y));
        const bottom = Math.max(envelope.y + envelope.height, ...shafts.map(p => p.y + p.height));
        obstacles.push(new DOMRect(left, top, right - left, bottom - top));
    }
    // Support symbols are drawn in a rotated, translated local system.
    const matrix = svg.getScreenCTM();
    if (!matrix?.a) return;
    for (const path of svg.querySelectorAll('[data-object="support"] path')) {
        const box = path.getBoundingClientRect();
        obstacles.push(new DOMRect((box.left - matrix.e) / matrix.a, (box.top - matrix.f) / matrix.a,
            box.width / matrix.a, box.height / matrix.a));
    }
    const labels = [...svg.querySelectorAll<SVGTextElement>('.node-label,.svg-label')];
    // getBBox() may return an SVGRect without left/right/top/bottom.
    const boxes = labels.map(label => DOMRect.fromRect(label.getBBox()));
    const placed: DOMRect[] = [];
    const overlap = (a: DOMRect, b: DOMRect) => Math.max(0, Math.min(a.right, b.right + 4) - Math.max(a.left, b.left - 4))
        * Math.max(0, Math.min(a.bottom, b.bottom + 4) - Math.max(a.top, b.top - 4));
    const beam = !svg.classList.contains('frame-drawing');
    labels.forEach((label, i) => {
        const box = boxes[i];
        const node = label.closest('[data-object="node"],[data-station]')?.querySelector('circle');
        const centres: Point[] = [];
        const x = Number(node?.getAttribute('cx')), y = Number(node?.getAttribute('cy'));
        if (node) {
            for (const gap of [21, 32, 46]) {
                for (const [dx, dy] of [[-1,-1],[1,-1],[-1,1],[1,1],[0,-1],[0,1],[-1,0],[1,0]]) {
                    centres.push({ x: x + gap * dx, y: y + gap * dy });
                }
            }
        } else {
            for (const dx of [0,-26,26,-48,48]) for (const dy of [0,-24,24,-46,46]) {
                centres.push({ x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 + dy });
            }
        }
        let best = box, cost = Infinity;
        for (const p of centres) {
            const candidate = new DOMRect(p.x - box.width / 2, p.y - box.height / 2, box.width, box.height);
            if (candidate.left < 5 || candidate.top < 5 || candidate.right > width - 5 || candidate.bottom > height - 5) continue;
            let score = Math.hypot(candidate.x - box.x, candidate.y - box.y);
            // Align a beam letter with its own station, even when the next
            // support is only a letter-width away. Prefer the nearest clear
            // side of a frame joint over a distant diagonal position.
            if (node) {
                score = 0.2 * score + Math.hypot(p.x - x, p.y - y);
                if (beam) score += Math.abs(p.x - x) * 6;
            }
            for (const other of placed) score += 10 * overlap(candidate, other);
            for (const item of obstacles) score += overlap(candidate, item);
            if (score < cost) { best = candidate; cost = score; }
        }
        placed.push(best);
        label.setAttribute('x', String(Number(label.getAttribute('x')) + best.x - box.x));
        label.setAttribute('y', String(Number(label.getAttribute('y')) + best.y - box.y));
    });
}
