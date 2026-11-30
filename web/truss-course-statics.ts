/** Hand-solution sequences for editable ideal trusses. */
import type { Drawing, Joint } from './ideal-truss.js';
import { math, measureUnits, numberLatex, quantity } from './math.js';

type Force = { label: string; point: Joint; x: number; y: number };
type Balance = { unknowns: Force[]; known: Force[]; centre: Joint; values: number[] };
type Side = 'left' | 'right';
const axes = ['x', 'y'] as const;
const n = (value: number) => numberLatex(Math.abs(value) < 1e-10 ? 0 : value);
const equations = (line: string) => '<div class="worked-equation">' + math(line, true) + '</div>';
const memberName = ([a, b]: [string, string]) => [a, b].sort().join('');
const pointLoad = (point: Joint): Force => ({ label: 'P_{' + point.id + '}', point, x: point.fx, y: point.fy });
const moment = (force: Force, about: Joint) => (force.point.x - about.x) * force.y - (force.point.y - about.y) * force.x;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** Eliminate at most three unknowns; extra force/moment equations act as checks. */
function solveBalance(rows: number[][], rhs: number[], unknowns: number): number[] | undefined {
    const system = rows.map((row, index) => {
        const scale = Math.max(...row.map(Math.abs), 1);
        return [...row, rhs[index]].map(value => value / scale);
    });
    for (let column = 0; column < unknowns; column++) {
        let pivot = column;
        for (let row = column + 1; row < system.length; row++) {
            if (Math.abs(system[row][column]) > Math.abs(system[pivot][column])) pivot = row;
        }
        if (Math.abs(system[pivot][column]) < 1e-10) return;
        [system[column], system[pivot]] = [system[pivot], system[column]];
        const divisor = system[column][column];
        system[column] = system[column].map(value => value / divisor);
        system.forEach((row, index) => {
            if (index === column) return;
            const factor = row[column];
            system[index] = row.map((value, j) => value - factor * system[column][j]);
        });
    }
    const values = system.slice(0, unknowns).map(row => row[unknowns]);
    if (rows.some((row, index) => Math.abs(sum(row.map((coefficient, i) => coefficient * values[i])) - rhs[index]) >
        1e-8 * Math.max(1, Math.abs(rhs[index]), sum(row.map((coefficient, i) => Math.abs(coefficient * values[i])))))) return;
    return values.map(value => Math.abs(value) < 1e-10 ? 0 : value);
}

function supportBalance(drawing: Drawing): Balance | undefined {
    const centre = drawing.joints.find(joint => joint.support === 'pin') ?? drawing.joints[0];
    if (!centre) return;
    const unknowns = drawing.joints.flatMap(point => {
        if (point.support === 'free') return [];
        const normals = point.support === 'pin' ? [[1, 0, 'x'], [0, 1, 'y']] :
            [[point.rx, point.ry, 'r']];
        return normals.map(([rawX, rawY, name]) => {
            const length = Math.hypot(Number(rawX), Number(rawY));
            return { label: point.id + '_' + name, point, x: Number(rawX) / length, y: Number(rawY) / length };
        });
    });
    if (unknowns.length !== 3) return;
    const known = drawing.joints.map(pointLoad);
    const values = balanceForces(unknowns, known, centre);
    if (values) return { unknowns, known, centre, values };
}

function balanceForces(unknowns: Force[], known: Force[], centre: Joint, includeMoment = true) {
    const project = [...axes.map(axis => (force: Force) => force[axis])];
    if (includeMoment) project.push(force => moment(force, centre));
    return solveBalance(project.map(component => unknowns.map(component)),
        project.map(component => -sum(known.map(component))), unknowns.length);
}

const scaled = (forces: Force[], values: number[]) => forces.map((force, index) =>
    ({ ...force, x: force.x * values[index], y: force.y * values[index] }));

function direction(point: Joint, other: Joint, label: string): Force {
    const dx = other.x - point.x, dy = other.y - point.y;
    const length = Math.hypot(dx, dy);
    return { label, point, x: dx / length, y: dy / length };
}

function showBalance(balance: Balance, centre: string | null): string {
    const { unknowns, known, values } = balance;
    const lines = axes.map(axis => ({ label: 'F_' + axis, project: (force: Force) => force[axis] }));
    if (centre) lines.unshift({ label: 'M_{' + centre + '}', project: force => moment(force, balance.centre) });
    return lines.map(({ label, project }) => {
        const terms = unknowns.filter(force => Math.abs(project(force)) >= 1e-10)
            .map(force => '(' + n(project(force)) + ')' + force.label);
        terms.push('(' + n(sum(known.map(project))) + ')');
        return equations('\\sum ' + label + '=0:\\quad ' + terms.join('+') + '=0');
    }).join('') + equations(unknowns.map((force, index) => force.label + '=' +
        quantity(n(values[index]), measureUnits.force)).join(',\\quad '));
}

export function trussByJoints(drawing: Drawing) {
    const support = supportBalance(drawing);
    if (!support) return;
    const actions = [...scaled(support.unknowns, support.values), ...support.known];
    const ends = new Map(drawing.joints.map(point => [point.id, point]));
    const solved = new Map<string, number>();
    const steps: Balance[] = [];
    for (let pass = 0; pass < drawing.bars.length; pass++) {
        let progressed = false;
        for (const point of drawing.joints) {
            const unknowns: Force[] = [];
            const known = actions.filter(action => action.point === point);
            for (const bar of drawing.bars.filter(pair => pair.includes(point.id))) {
                const name = memberName(bar);
                const other = ends.get(bar[0] === point.id ? bar[1] : bar[0])!;
                const action = direction(point, other, 'F_{' + name + '}');
                const value = solved.get(name);
                if (value === undefined) unknowns.push(action);
                else known.push({ ...action, x: value * action.x, y: value * action.y });
            }
            if (!unknowns.length || unknowns.length > 2) continue;
            const values = balanceForces(unknowns, known, point, false);
            if (!values) continue;
            steps.push({ unknowns, known, values, centre: point });
            unknowns.forEach((force, index) => solved.set(force.label.slice(3, -1), values[index]));
            progressed = true;
        }
        if (!progressed || solved.size === drawing.bars.length) break;
    }
    // A local equation sequence cannot establish consistency at an unsolved joint.
    for (const point of drawing.joints) {
        const incident = drawing.bars.filter(pair => pair.includes(point.id));
        if (incident.some(bar => !solved.has(memberName(bar)))) continue;
        const known = actions.filter(action => action.point === point);
        for (const bar of incident) {
            const other = ends.get(bar[0] === point.id ? bar[1] : bar[0])!;
            const action = direction(point, other, '');
            const value = solved.get(memberName(bar))!;
            known.push({ ...action, x: value * action.x, y: value * action.y });
        }
        if (!balanceForces([], known, point, false)) return;
    }
    return { support, steps, solved, complete: solved.size === drawing.bars.length };
}

export function trussBySection(drawing: Drawing, cut: number, axis: 'x' | 'y', side: Side, centreId: string) {
    const support = supportBalance(drawing);
    const centre = drawing.joints.find(joint => joint.id === centreId);
    if (!support || !centre || !Number.isFinite(cut) || drawing.joints.some(point => Math.abs(point[axis] - cut) < 1e-9)) return;
    const retained = (point: Joint) => side === 'left' ? point[axis] < cut : point[axis] > cut;
    const ends = new Map(drawing.joints.map(point => [point.id, point]));
    const unknowns = drawing.bars.flatMap(bar => {
        const a = ends.get(bar[0])!, b = ends.get(bar[1])!;
        if (retained(a) === retained(b)) return [];
        return [retained(a) ? direction(a, b, 'F_{' + memberName(bar) + '}') : direction(b, a, 'F_{' + memberName(bar) + '}')];
    });
    if (!unknowns.length || unknowns.length > 3) return;
    const known = [...scaled(support.unknowns, support.values), ...support.known].filter(force => retained(force.point));
    const values = balanceForces(unknowns, known, centre);
    if (values) return { support, section: { unknowns, known, centre, values },
        retained: drawing.joints.filter(retained).map(point => point.id) };
}

export function renderTrussJoints(drawing: Drawing): string {
    const outcome = trussByJoints(drawing);
    if (!outcome) return '';
    return '<h3>1. Balance the whole truss</h3>' + showBalance(outcome.support, outcome.support.centre.id) +
        '<h3>2. Work one joint at a time</h3><p>Assume tension and choose a joint with at most two independent unknown forces. Use each solved force at the adjoining joint.</p>' +
        '<ol>' + outcome.steps.map(step => '<li><h4>Joint ' + step.centre.id + '</h4>' + showBalance(step, null) + '</li>').join('') + '</ol>' +
        (outcome.complete ? '<p>Positive forces are in tension. Negative forces are in compression.</p>' :
            '<p>The remaining joints need another known member force to continue. Try a section that exposes up to three independent unknown forces.</p>');
}

export function renderTrussSection(drawing: Drawing, cut: number, axis: 'x' | 'y', side: Side, centre: string): string {
    const outcome = trussBySection(drawing, cut, axis, side, centre);
    if (!outcome) return '';
    return '<h3>1. Balance the whole truss</h3>' + showBalance(outcome.support, outcome.support.centre.id) +
        '<h3>2. Isolate the cut free body</h3><p>Retain joints ' + outcome.retained.join(', ') +
        '. Assume tensile forces in the cut bars. Take moments about ' + centre + ' and use both force balances.</p>' +
        showBalance(outcome.section, centre) + '<p>Positive forces are in tension. Negative forces are in compression.</p>';
}
