import { angleVector, nodeLabels, position, type Model, type Support } from './engine.js';
import { appliedActions, type Action } from './course-statics.js';
import type { rigidParts } from './week01-stability.js';

export type Partition = NonNullable<ReturnType<typeof rigidParts>>;
type Point = Action['point'];
export type Unknown = Action & { at: string; support?: Support };
export type Body = {
    members: string[];
    nodes: Map<string, Point>;
    loads: Action[];
    unknowns: Unknown[];
};
export type Balance = {
    body: Body;
    axis: 'x' | 'y' | 'moment';
    pivot?: { at: string; point: Point };
    known: Action[];
    coefficients: Map<string, number>;
    rhs: number;
};
export type Step = { rows: Balance[]; solved: string[] };

function separate(model: Model, partition: Partition) {
    const labels = nodeLabels(model);
    const bodies: Body[] = partition.groups.map(members => {
        const nodes = new Map<string, Point>();
        for (const member of model.members.filter(m => members.includes(m.id))) {
            for (const id of [member.a, member.b]) {
                nodes.set(labels.get(id)!, model.nodes.find(p => p.id === id)!);
            }
        }
        // A load at a hinge belongs only to the member on which it was drawn.
        const loads = appliedActions(model, id => members.includes(id) ? [0, 1] : undefined,
            id => members.includes(id));
        return { members, nodes, loads, unknowns: [] };
    });
    const part = (member: string) => bodies.find(body => body.members.includes(member))!;
    for (const [index, support] of model.supports.entries()) {
        const member = model.members.find(item => item.id === support.member)!;
        const point = position(model, member.id, support.t);
        const node = support.t === 0 ? member.a : support.t === 1 ? member.b : undefined;
        const at = node ? labels.get(node)! : `S_{${index + 1}}`;
        const add = (label: string, fx: number, fy: number, couple = 0) =>
            part(member.id).unknowns.push({ label, fx, fy, couple, support, point, at });
        if (support.kind === 'roller') {
            const { x, y } = angleVector(support.angle);
            add(y === 1 ? `{${at}}_y` : x === 1 ? `{${at}}_x` : `R_{${at}}`, x, y);
        } else if (support.kind === 'fixed' || support.kind === 'pin') {
            add(`{${at}}_x`, 1, 0);
            add(`{${at}}_y`, 0, 1);
            if (support.kind === 'fixed') add(`M_{${at}}`, 0, 0, 1);
        } else return;
    }
    const names = new Set(bodies.flatMap(body => body.unknowns.map(u => u.label)));
    for (const { node, member, reference } of partition.releases) {
        const at = labels.get(node)!;
        const point = model.nodes.find(p => p.id === node)!;
        if (part(reference) === part(member)) return;
        for (const direction of ['x', 'y']) {
            const label = `{${at}}_${direction}`;
            if (names.has(label)) return;
            names.add(label);
            const fx = direction === 'x' ? 1 : 0;
            const fy = direction === 'y' ? 1 : 0;
            part(member).unknowns.push({ label, at, point, fx, fy, couple: 0 });
            part(reference).unknowns.push({ label, at, point, fx: -fx, fy: -fy, couple: 0 });
        }
    }
    if (names.size !== partition.r || !model.supports.length) return;
    return bodies;
}

export function resolved(action: Unknown, value: number): Action {
    return { label: action.label, point: action.point,
        fx: action.fx * value, fy: action.fy * value, couple: action.couple * value };
}

function balances(body: Body, values: Map<string, number>): Balance[] {
    const known = [...body.loads];
    const remaining: Unknown[] = [];
    for (const action of body.unknowns) {
        const value = values.get(action.label);
        if (value === undefined) remaining.push(action);
        else known.push(resolved(action, value));
    }
    const pivots = new Map(body.unknowns.map(action => [action.at, action.point]));
    function row(axis: Balance['axis'], pivot?: Balance['pivot']): Balance {
        function project(a: Action) {
            if (axis === 'x') return a.fx;
            if (axis === 'y') return a.fy;
            const centre = pivot!.point;
            return (a.point.x - centre.x) * a.fy - (a.point.y - centre.y) * a.fx + a.couple;
        }
        const coefficients = new Map<string, number>();
        for (const action of remaining) {
            const coefficient = project(action);
            if (Math.abs(coefficient) > 1e-10) coefficients.set(action.label, coefficient);
        }
        return { body, axis, pivot, coefficients, known,
            rhs: -known.reduce((total, a) => total + project(a), 0) };
    }
    const moments = Array.from(pivots, ([at, point]) => row('moment', { at, point }));
    const forces = [row('x'), row('y')];
    if (remaining.length <= 2) return [...forces, ...moments];
    // A moment about an unresolved hinge eliminates both of its components.
    const hinge = (row: Balance) => remaining.some(a => !a.support && a.at === row.pivot?.at);
    moments.sort((a, b) => Number(hinge(b)) - Number(hinge(a)));
    return [...moments, ...forces];
}

/** Prefer a single balance. Two frame parts may instead isolate the same
 * pair of hinge components by taking moments about different hinges. */
function nextStep(rows: Balance[], values: Map<string, number>): Step | undefined {
    const single = rows.find(row => row.coefficients.size === 1);
    if (single) {
        const [[name, factor]] = single.coefficients;
        values.set(name, single.rhs / factor);
        return { rows: [single], solved: [name] };
    }
    const pairs = rows.filter(row => row.coefficients.size === 2);
    for (const first of pairs) {
        const [[x, a], [y, b]] = first.coefficients;
        for (const second of pairs) {
            const c = second.coefficients.get(x), d = second.coefficients.get(y);
            if (c === undefined || d === undefined) continue;
            const determinant = a * d - b * c;
            if (Math.abs(determinant) < 1e-10 * Math.hypot(a, b) * Math.hypot(c, d)) continue;
            values.set(x, (first.rhs * d - second.rhs * b) / determinant);
            values.set(y, (a * second.rhs - c * first.rhs) / determinant);
            return { rows: [first, second], solved: [x, y] };
        }
    }
}

/** No stiffness results enter the derivation. Reject incomplete sequences
 * and verify force and moment balance on every separated part. */
export function rigidEquilibrium(model: Model, partition: Partition) {
    if (partition.D !== 0 || !partition.releases.length) return;
    const bodies = separate(model, partition);
    if (!bodies) return;
    const steps: Step[] = [];
    const values = new Map<string, number>();
    while (values.size < partition.r) {
        const remaining = (body: Body) => body.unknowns.filter(a => !values.has(a.label)).length;
        const active = bodies.filter(remaining).sort((a, b) => remaining(a) - remaining(b));
        const step = nextStep(active.flatMap(body => balances(body, values)), values);
        if (!step || step.solved.some(key => !Number.isFinite(values.get(key)))) return;
        steps.push(step);
    }
    for (const body of bodies) {
        for (const row of balances(body, values)) {
            const centre = row.pivot?.point;
            const scale = row.known.reduce((total, a) => {
                if (!centre) return total + Math.abs(row.axis === 'x' ? a.fx : a.fy);
                return total + Math.abs((a.point.x - centre.x) * a.fy)
                    + Math.abs((a.point.y - centre.y) * a.fx) + Math.abs(a.couple);
            }, 1);
            if (Math.abs(row.rhs) > 1e-8 * scale) return;
        }
    }
    const supports = bodies.flatMap(body => body.unknowns.filter(a => a.support));
    return { bodies, steps, supports, values };
}
