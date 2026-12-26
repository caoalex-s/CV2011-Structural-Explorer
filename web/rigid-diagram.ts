import { nodeLabels, type Model } from './engine.js';
import { math, quantity, measureUnits, numberLatex } from './math.js';
import type { Action } from './course-statics.js';
import type { Body } from './rigid-equilibrium.js';
import { courseColors, courseStroke, forceSymbol, momentSymbol, openJoint, symbolLabel } from './symbols.js';
import { formatNumber } from './ui.js';

type Point = Action['point'];
const plain = (label: string) => label.replace(/[{}]/g, '');
const labelAt = (point: Point, label: string, color: string) =>
    `<text x="${point.x}" y="${point.y + 5}" fill="${color}" text-anchor="middle">${symbolLabel(plain(label))}</text>`;

/** Keep each line of action through its station. Prefer the unoccupied
 * side of that station, reversing the shaft placement but never the force. */
export function rigidDiagram(model: Model, body: Body, part: number) {
    const labels = nodeLabels(model);
    const nodes = [...body.nodes.values()];
    const xs = nodes.map(p => p.x), ys = nodes.map(p => p.y);
    const left = Math.min(...xs), top = Math.max(...ys);
    const width = Math.max(...xs) - left, height = top - Math.min(...ys);
    const scale = Math.min(258 / width, 156 / height);
    const project = (p: Point) => ({
        x: 212 + (p.x - left - width / 2) * scale, y: 82 + (top - p.y) * scale,
    });
    const lengths = new Map<number, string[]>();
    const continuous = new Set<string>();
    const ends = new Set<string>();
    const occupied: Point[] = [];
    const clearance = (p: Point) => Math.min(70, ...occupied.map(q => Math.hypot(q.x - p.x, q.y - p.y)));
    const members = model.members.filter(m => body.members.includes(m.id)).map(m => {
        const start = labels.get(m.a)!, end = labels.get(m.b)!;
        for (const name of [start, end]) {
            if (ends.has(name)) continuous.add(name);
            ends.add(name);
        }
        const first = body.nodes.get(start)!, last = body.nodes.get(end)!;
        const length = Math.hypot(last.x - first.x, last.y - first.y);
        lengths.set(length, [...(lengths.get(length) ?? []), start + end]);
        const a = project(first), b = project(last);
        const count = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 5);
        for (let i = 0; i <= count; i++) {
            occupied.push({ x: a.x + (b.x - a.x) * i / count, y: a.y + (b.y - a.y) * i / count });
        }
        return `M${a.x} ${a.y}L${b.x} ${b.y}`;
    }).join('');
    const { member, force, reaction } = courseColors;
    function arrow(action: Action, label: string, color: string) {
        const p = project(action.point);
        if (action.couple) {
            const target = { x: p.x + 31, y: p.y - 32 };
            occupied.push(target);
            return momentSymbol(p.x, p.y, action.couple, color, '', 21) + labelAt(target, label, color);
        }
        const magnitude = Math.hypot(action.fx, action.fy);
        if (!magnitude) return '';
        const along = (s: number) => ({ x: p.x + action.fx * s / magnitude, y: p.y - action.fy * s / magnitude });
        const score = (sign: number) => clearance(along(24 * sign)) + clearance(along(50 * sign));
        const sign = score(1) > score(-1) ? 1 : -1;
        const vertical = Math.abs(action.fy) >= Math.abs(action.fx);
        const target = along((vertical ? 62 : 54) * sign);
        if (!vertical) target.y -= 19;
        // At a continuous column the axial force lies on the member itself.
        // Keep its shaft on that line and move only the label to one side.
        const onMember = score(sign) < 10;
        if (onMember) {
            const mid = along(28 * sign);
            target.x = mid.x + (vertical ? 21 : 0);
            target.y = mid.y - (vertical ? 0 : 20);
        }
        occupied.push(along(16 * sign), along(31 * sign), along(45 * sign), target);
        return forceSymbol(p.x, p.y, action.fx, action.fy, color, '', onMember ? 30 : 39, 7, sign > 0)
            + labelAt(target, label, color);
    }
    const loads = body.loads.map(a => {
        const value = formatNumber(Math.abs(a.couple) || Math.hypot(a.fx, a.fy), 5);
        return arrow(a, value + (a.couple ? ' kN m' : ' kN'), force);
    }).join('');
    const reactions = body.unknowns.map(a => arrow(a, a.label, reaction)).join('');
    const joints = [...body.nodes].map(([name, point]) => {
        const p = project(point);
        const hinge = body.unknowns.some(a => !a.support && a.at === name);
        const gap = body.unknowns.some(a => a.couple && a.at === name) ? 27 : 14;
        const positions = [[-1,-1],[1,-1],[-1,1],[1,1]].map(([dx, dy]) =>
            ({ x: p.x + gap * dx, y: p.y + gap * dy }));
        positions.sort((a, b) => clearance(b) - clearance(a));
        occupied.push(positions[0]);
        // A hinge force can act on a continuous column without releasing it.
        const joint = hinge && !continuous.has(name) ? openJoint(p.x, p.y) : '';
        return joint + labelAt(positions[0], name, member);
    }).join('');
    const dimensions = [...lengths].map(([length, names]) =>
        math(names.join('=') + '=' + quantity(numberLatex(length), measureUnits.length)));
    return `<figure class="rigid-diagram"><svg viewBox="0 0 424 ${164 + height * scale}" role="img"
        aria-label="Free-body diagram of part ${part}. Applied loads and assumed reaction directions.">
        <path d="${members}" stroke="${member}" stroke-width="${courseStroke.member}" fill="none"/>
        ${loads}${reactions}${joints}</svg>
        <figcaption>${dimensions.join(', ')}</figcaption></figure>`;
}
