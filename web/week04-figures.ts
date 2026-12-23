import { courseColors, courseStroke, forceSymbol, horizontalDimension, openJoint, supportSymbol, symbolLabel } from './symbols.js';
import type { Drawing } from './ideal-truss.js';
import type { CheckedSection, Query } from './week04-section.js';
type Point = {
    x: number;
    y: number;
};
const sx = (x: number) => 88 + x * 78, sy = (y: number) => 80 - y * 78;
function line(a: Point, b: Point, style: string) {
    return `<line x1="${sx(a.x)}" y1="${sy(a.y)}" x2="${sx(b.x)}" y2="${sy(b.y)}" ${style}/>`;
}
function text(x: number, y: number, label: string, anchor = 'start') {
    return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="15">${symbolLabel(label)}</text>`;
}
function arrow(origin: Point, dx: number, dy: number, label: string, kind: string, name: string, shaft = 34) {
    if (!dx && !dy)
        return '';
    const length = Math.hypot(dx, dy), ux = dx / length, uy = -dy / length;
    const x = sx(origin.x), y = sy(origin.y);
    // Put both horizontal wall reactions outside the truss, even on load
    // reversal. The vertical reaction stays above D and the load below A.
    const fromOrigin = kind === 'cut' || (kind === 'external' ? uy > 0 : name === 'Dy' ? uy < 0 : ux > 0);
    const reach = (fromOrigin ? 1 : -1) * (shaft + 4);
    const ex = x + ux * reach, ey = y + uy * reach;
    const color = kind === 'reaction' ? courseColors.reaction : courseColors.force;
    const left = ex < x;
    const labelY = name === 'P' ? ey - 5 : ey + (ey > y ? 14 : -7);
    // A chord can point straight at an external moment centre. Keep its
    // label beside the shaft, clear of the ring and the centre's letter.
    const caption = kind === 'cut' && !dy
        ? text(x + ux*24, y + (name === 'BC' ? -13 : 23), label, 'middle')
        : text(ex + (left ? -6 : 6), labelY, label, left ? 'end' : 'start');
    return `<g data-action="${name}" data-direction-x="${dx}" data-direction-y="${dy}">
      ${forceSymbol(x,y,dx,dy,color,'',shaft,4,fromOrigin)}
      ${caption}</g>`;
}
type SectionDrawing = {
    terms: Pick<CheckedSection['terms'][number], 'name' | 'x' | 'y'>[];
    reactions: CheckedSection['reactions'];
};
export function diagram(d: Drawing, q: Query, section?: SectionDrawing) {
    const byId = new Map(d.joints.map(j => [j.id, j]));
    const retained = (j: Point) => !section || (q.side === 'left' ? j.x < q.cut : j.x > q.cut);
    const bars: string[] = [], actions: string[] = [];
    const terms = new Map(section?.terms.map(t => [t.name, t]));
    const p = -byId.get('A')!.fy;
    for (const [a, b] of d.bars) {
        let first: Point = byId.get(a)!, last: Point = byId.get(b)!;
        if (!retained(first) && !retained(last))
            continue;
        if (!retained(first))
            [first, last] = [last, first];
        if (!retained(last)) {
            const end = { x: q.cut, y: first.y + (last.y - first.y) * (q.cut - first.x) / (last.x - first.x) };
            const t = terms.get(a + b)!;
            actions.push(arrow(end, t.x, t.y, 'F_' + a + b, 'cut', a + b));
            last = end;
        }
        bars.push(line(first, last, `stroke="${courseColors.member}" stroke-width="${courseStroke.member}"`));
    }
    const joints = d.joints.filter(retained).map(j => {
        const x = sx(j.x), y = sy(j.y);
        // Both wall supports project to the right of the joint.
        const clearance = j.id === q.centre ? 5 : 0;
        const label = text(x-9-clearance,y + (j.y < 0 ? 20+clearance : -14-clearance),j.id,'end');
        const support = section || j.support === 'free' ? '' : supportSymbol(j.support,x,y,-90);
        return support + openJoint(x,y) + label;
    }).join('');
    const a = byId.get('A')!;
    if (retained(a))
        actions.push(arrow(a, 0, -p, Math.abs(p) + ' kN', 'external', 'P'));
    if (section && q.side === 'right') {
        const { Dx, Dy, Ex } = section.reactions;
        const scale = 36 / Math.max(1,Math.abs(Dx),Math.abs(Dy),Math.abs(Ex));
        actions.push(
            arrow(byId.get('D')!, Dx, 0, 'Dₓ ' + Math.abs(Dx) + ' kN', 'reaction', 'Dx', Math.abs(Dx)*scale),
            arrow(byId.get('D')!, 0, Dy, 'Dᵧ ' + Math.abs(Dy) + ' kN', 'reaction', 'Dy', Math.abs(Dy)*scale),
            arrow(byId.get('E')!, Ex, 0, 'Eₓ ' + Math.abs(Ex) + ' kN', 'reaction', 'Ex', Math.abs(Ex)*scale)
        );
    }
    const centre = byId.get(q.centre)!;
    const pivot = `<circle cx="${sx(centre.x)}" cy="${sy(centre.y)}" r="9" fill="none" stroke="${courseColors.reaction}" stroke-width="1.5"/>` +
        (section && !retained(centre) ? text(sx(centre.x), sy(centre.y) + 25, q.centre, 'middle') : '');
    const cut = line({ x: q.cut, y: .6 }, { x: q.cut, y: -2.55 }, `stroke="${courseColors.muted}" stroke-dasharray="6 5" stroke-width="1.5"`);
    const dimensions = section ? '' : `<g fill="${courseColors.muted}">
        ${[0,2,4].map(x => horizontalDimension(sx(x),sx(x+2),sy(-2.88),'2 m')).join('')}
        <path d="M${sx(6.9)} ${sy(0)}v156m-6 0h12m-12 -156h12" stroke="${courseColors.muted}" fill="none"/>
        ${text(sx(6.9)+5, sy(-1), '2 m')}</g>`;
    // Frame the retained body, its cut arrows and the chosen moment centre.
    // Coordinates and force lines stay in the original drawing system.
    const left = section && q.side === 'right' ? Math.min(sx(q.cut) - 90, sx(centre.x) - 20) : 0;
    const right = section && q.side === 'left' ? Math.max(sx(q.cut) + 100, sx(centre.x) + 24) : section ? 725 : 680;
    return `<svg id="${section ? 'section-fbd' : 'section-drawing'}" viewBox="${left} 0 ${right-left} ${section ? 305 : 335}" role="img" aria-label="${section ? q.side + ' free body with cut forces assumed tensile' : 'Seven-joint truss with selected vertical cut'}">${dimensions}${cut}${text(sx(q.cut), sy(.6) - 7, 'a–a', 'middle')}${bars.join('')}${pivot}${joints}${actions.join('')}</svg>`;
}
