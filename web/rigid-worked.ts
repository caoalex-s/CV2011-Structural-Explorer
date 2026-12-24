import type { Model } from './engine.js';
import { math, measureUnits, numberLatex, quantity } from './math.js';
import { momentTerms, signedTerms, type Action } from './course-statics.js';
import { rigidEquilibrium, resolved, type Balance, type Body, type Partition, type Step } from './rigid-equilibrium.js';
import { rigidDiagram } from './rigid-diagram.js';
import { contactCheck } from './roller-contact.js';
import { sectionValue } from './ui.js';

type Solution = NonNullable<ReturnType<typeof rigidEquilibrium>>;
const number = (value: number) => numberLatex(sectionValue(value));
const equation = (...terms: string[]) =>
    '<div class="rigid-balance">' + terms.map(term => math('\\displaystyle ' + term)).join('') + '</div>';

function term(coefficient: number, symbol: string) {
    const magnitude = Math.abs(coefficient);
    return (coefficient < 0 ? '-' : '+') + (magnitude === 1 ? '' : numberLatex(magnitude)) + symbol;
}

function answer(name: string, solution: Solution) {
    const moment = solution.supports.some(a => a.label === name && a.couple);
    const value = sectionValue(solution.values.get(name)!);
    const rounded = Math.abs(Number(value.toPrecision(6)) - value) > 1e-10;
    return name + (rounded ? '\\approx ' : '=') + quantity(number(value), moment ? measureUnits.moment : measureUnits.force);
}

function balance(row: Balance, result?: string) {
    const { axis, pivot, known } = row;
    const symbol = pivot ? `M_{${pivot.at}}` : `F_${axis}`;
    const applied = pivot ? momentTerms(known, pivot.point)
        : signedTerms(known.map(a => axis === 'x' ? a.fx : a.fy));
    const unknowns = [...row.coefficients].map(([name, factor]) => term(factor, name)).join('').replace(/^\+/, '');
    const sum = applied === '0' ? unknowns : unknowns + (applied.startsWith('-') ? '' : '+') + applied;
    return equation(`\\sum ${symbol}=0`, sum + '=0', ...(result ? [result] : []));
}

function elimination(step: Step, solution: Solution) {
    const [first, second] = step.rows, [x, y] = step.solved;
    const a = first.coefficients.get(x)!, b = first.coefficients.get(y)!;
    const c = second.coefficients.get(x)!, d = second.coefficients.get(y)!;
    const reduced = (row: Balance) => (term(row.coefficients.get(x)!, x) +
        term(row.coefficients.get(y)!, y)).replace(/^\+/, '') + '=' + number(row.rhs);
    const ratio = b / d;
    const operation = ratio === 1 ? 'Subtract the second equation from the first' :
        'Multiply the second equation by ' + math(number(ratio)) + ' and subtract it from the first';
    const factor = a - ratio * c;
    const substitution = term(a, '(' + number(solution.values.get(x)!) + ')') + term(b, y);
    return equation(reduced(first), reduced(second)) +
        `<p>${operation} to eliminate ${math(y)}. Substitute ${math(x)} into the first equation.</p>` +
        equation(term(factor, x).replace(/^\+/, '') + '=' + number(first.rhs - ratio * second.rhs), answer(x, solution)) +
        equation(substitution.replace(/^\+/, '') + '=' + number(first.rhs), answer(y, solution));
}

function resultants(loads: Action[]) {
    return loads.map(load => {
        if (!load.distribution) return '';
        const { start, end, length, offset } = load.distribution;
        const a = number(Math.abs(start)), b = number(Math.abs(end)), span = number(length);
        const uniform = start === end;
        const area = uniform ? `(${a})(${span})` : `\\tfrac12(${a}+${b})(${span})`;
        const centroid = uniform ? `${span}/2` : `\\frac{${span}(${a}+2(${b}))}{3(${a}+${b})}`;
        return equation(`W(${load.label})=${area}=${quantity(number(Math.hypot(load.fx, load.fy)), measureUnits.force)}`,
            `\\bar s=${centroid}=${quantity(number(offset), measureUnits.length)}`);
    }).join('');
}

function reactions(solution: Solution) {
    const rows = new Map<string, { x: number; y: number; moment: number }>();
    for (const component of solution.supports) {
        const reaction = resolved(component, solution.values.get(component.label)!);
        const row = rows.get(component.at) ?? { x: 0, y: 0, moment: 0 };
        row.x += reaction.fx;
        row.y += reaction.fy;
        row.moment += reaction.couple;
        rows.set(component.at, row);
    }
    return `<div class="worked-table"><table class="data-table">
        <caption>Support reactions in global axes</caption>
        <thead><tr><th>Point</th><th>${math('R_x')} (kN)</th><th>${math('R_y')} (kN)</th><th>${math('M')} (kN m)</th></tr></thead>
        <tbody>${[...rows].map(([at, row]) => `<tr><th scope="row">${math(at)}</th>
            <td>${math(number(row.x))}</td><td>${math(number(row.y))}</td><td>${math(number(row.moment))}</td></tr>`).join('')}</tbody>
        </table></div>`;
}

function check(solution: Solution) {
    const { supports, values, bodies } = solution;
    const actions = [...bodies.flatMap(body => body.loads), ...supports.map(a => resolved(a, values.get(a.label)!))];
    const pivot = supports[0];
    const contact = contactCheck(supports.filter(a => a.support?.kind === 'roller')
        .map(a => ({ label: a.at, normal: values.get(a.label)!, angle: a.support!.angle })));
    function verify(symbol: string, sum: string, terms: number[]) {
        const rounded = terms.some(value => Math.abs(Number(value.toPrecision(6)) - value) > 1e-10);
        const zero = rounded ? '\\approx 0' : '=0';
        return equation(`\\sum ${symbol}=` + (sum === '0' ? '0' : sum + zero));
    }
    const horizontal = actions.map(a => a.fx), vertical = actions.map(a => a.fy);
    const moments = actions.flatMap(a => [a.fx, a.fy, a.couple, a.point.x - pivot.point.x, a.point.y - pivot.point.y]);
    return `<h3 data-study-step="Check">Whole-structure check</h3>
        ${reactions(solution)}
        <p>The hinge forces cancel in pairs. Check the applied loads and support reactions using the unrounded values.</p>` +
        verify('F_x', signedTerms(horizontal), horizontal) +
        verify('F_y', signedTerms(vertical), vertical) +
        verify(`M_{${pivot.at}}`, momentTerms(actions, pivot.point), moments) + contact;
}

export function renderRigidEquilibrium(model: Model, partition: Partition) {
    const solution = rigidEquilibrium(model, partition);
    if (!solution) return '';
    const { bodies, steps } = solution;
    const drawn = new Set<Body>();
    const solved = new Set<string>();
    let previous: Body | undefined;
    let html = `<h3 data-study-step="Equilibrium">Free bodies</h3>
        <p>Take forces to the right and upwards and anticlockwise moments as positive. The gold arrows show the assumed directions of the unknowns. A negative value reverses the corresponding arrow. At each hinge the two parts exert equal and opposite forces on each other.</p>`;
    if (bodies.some(body => body.loads.some(a => a.distribution))) {
        html += `<p>Replace each distributed load by its resultant ${math('W')}. Measure the centroid distance ${math('\\bar s')} from the start of each loaded region along the member.</p>`;
    }
    if (solution.supports.some(a => a.support?.kind === 'roller')) {
        html += '<p>First allow each roller to restrain motion in both directions along its normal. Check contact after finding the reactions.</p>';
    }
    for (const step of steps) {
        const pair = step.rows.length === 2;
        if (pair && step.rows.every(row => row.pivot)) {
            const [first, second] = step.rows;
            html += `<p>Take moments about ${math(first.pivot!.at)} and ${math(second.pivot!.at)} on the two free bodies.
                Both equations then contain only ${math(step.solved[0])} and ${math(step.solved[1])}.</p>`;
        }
        for (const row of step.rows) {
            const body = row.body;
            const i = bodies.indexOf(body);
            const entering = previous !== body;
            if (entering) {
                html += `<h4>Part ${i + 1} · ${partition.parts[i].map(name => math(name)).join(', ')}</h4>`;
                previous = body;
            }
            if (!drawn.has(body)) {
                html += rigidDiagram(model, body, i + 1) + resultants(body.loads);
                drawn.add(body);
            }
            const transferred = body.unknowns.filter(a => entering && !a.support && solved.has(a.label));
            for (const action of transferred.filter(a => a.fx)) {
                const vertical = transferred.find(a => a.at === action.at && a.fy);
                if (!vertical) continue;
                const x = action.fx * solution.values.get(action.label)!;
                const y = vertical.fy * solution.values.get(vertical.label)!;
                html += `<p>On this part the force at ${math(action.at)} has global components
                    ${math(`(${number(x)},${number(y)})\\,\\mathrm{kN}`)}.</p>`;
            }
            if (!pair && row.pivot && body.unknowns.some(a => a.at === row.pivot!.at && !a.support)) {
                html += `<p>Taking moments about ${math(row.pivot.at)} eliminates both hinge forces there.</p>`;
            }
            html += balance(row, pair ? undefined : answer(step.solved[0], solution));
        }
        if (pair) html += elimination(step, solution);
        for (const name of step.solved) solved.add(name);
    }
    return '<section class="rigid-worked">' + html + check(solution) + '</section>';
}
