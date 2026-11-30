/** Unit-load displacement and rotation from real and virtual section equilibrium. */
import { courseStatics } from './course-statics.js';
import { integratePolynomial, memberBreakpoints } from './course-beam.js';
import { position, type Model } from './engine.js';
import { math, numberLatex, quantity } from './math.js';
import { memberLabel } from './model-view.js';
import { escapeHtml } from './ui.js';

export const virtualDirections = {
    downward: 'Downward displacement', upward: 'Upward displacement',
    rightward: 'Rightward displacement', leftward: 'Leftward displacement',
    rotation: 'Counterclockwise rotation',
} as const;
export type VirtualDirection = keyof typeof virtualDirections;

type Query = { member: string; station: number; side: 'left' | 'right'; direction: VirtualDirection };
type Shear = { GA: number; factor: number };

/** For each member, integrate the real and virtual force products on their common intervals. */
export function courseVirtualWork(model: Model, query: Query, shear?: Shear) {
    const { member, station, side, direction } = query;
    const real = courseStatics(model, member, station, side);
    if (!real || model.members.some(item => !(item.EA > 0) || !(item.EI > 0))) return;
    const unit: Model = { ...model, loads: [{
        id: 'unit', member, t: station, end: 1, kind: direction === 'rotation' ? 'moment' : 'force',
        fy: direction === 'upward' ? 1 : direction === 'downward' ? -1 : 0,
        fx: direction === 'rightward' ? 1 : direction === 'leftward' ? -1 : 0,
        mz: direction === 'rotation' ? 1 : 0, qEnd: 0,
    }] };
    const virtual = courseStatics(unit, member, station, side);
    if (!virtual) return;
    const intervals = model.members.flatMap(item => {
        const start = position(model, item.id, 0), end = position(model, item.id, 1);
        const length = Math.hypot(end.x - start.x, end.y - start.y);
        const cuts = memberBreakpoints(model, item.id, item.id === member ? [station] : []);
        return cuts.slice(1).map((to, index) => {
            const from = cuts[index];
            // The four abscissae are reused for all three force products.
            const samples = new Map<number, [NonNullable<ReturnType<typeof courseStatics>>,
                NonNullable<ReturnType<typeof courseStatics>>]>();
            const pair = (t: number, face: 'left' | 'right' = 'right') => [
                courseStatics(model, item.id, t, face)!, courseStatics(unit, item.id, t, face)!,
            ] as const;
            const contribution = (field: 'M' | 'N' | 'V', rigidity: number) =>
                integratePolynomial(from, to, t => {
                    if (!samples.has(t)) samples.set(t, [...pair(t)]);
                    const [actual, dummy] = samples.get(t)!;
                    return length * actual[field] * dummy[field] / rigidity;
                });
            const [realStart, virtualStart] = pair(from, 'right');
            const [realEnd, virtualEnd] = pair(to, 'left');
            return { member: memberLabel(model, item), from: length * from, to: length * to,
                bending: contribution('M', item.EI), axial: contribution('N', item.EA),
                shear: shear ? shear.factor * contribution('V', shear.GA) : 0,
                moments: [realStart.M, realEnd.M, virtualStart.M, virtualEnd.M] };
        });
    });
    const total = intervals.reduce((sum, interval) => sum + interval.bending + interval.axial + interval.shear, 0);
    return { real, virtual, intervals, total };
}

export function renderCourseVirtualWork(model: Model, query: Query, shear?: Shear): string {
    const work = courseVirtualWork(model, query, shear);
    if (!work) return '';
    const rotation = query.direction === 'rotation';
    const factor = rotation ? 1 : 1000;
    const units = rotation ? 'rad' : 'mm';
    const n = numberLatex;
    const magnitude = (value: number) => math(n(value));
    const rows = work.intervals.map(term =>
        '<tr><th scope="row">' + escapeHtml(term.member) + '</th><td>' + magnitude(term.from) + ' to ' + magnitude(term.to) + '</td>' +
        '<td>' + term.moments.slice(0, 2).map(magnitude).join(' to ') + '</td>' +
        '<td>' + term.moments.slice(2).map(magnitude).join(' to ') + '</td>' +
        [term.bending, term.axial, ...(shear ? [term.shear] : [])].map(value => '<td>' + magnitude(factor * value) + '</td>').join('') + '</tr>',
    ).join('');
    const reactionRows = work.real.reactions.map((reaction, index) => {
        const virtual = work.virtual.reactions[index];
        const components = (values: number[]) => values.map(value => '<td>' + magnitude(value) + '</td>').join('');
        return '<tr><th scope="row">' + math(reaction.label) + '</th>' +
            components([reaction.fx, reaction.fy, reaction.couple, virtual.fx, virtual.fy, virtual.couple]) + '</tr>';
    }).join('');
    const formula = String.raw`\sum_{\mathrm{members}}\int\left(\frac{Mm}{EI}+\frac{Nn}{EA}` +
        (shear ? String.raw`+\frac{KV\nu}{GA}` : '') + String.raw`\right)\,\mathrm dx`;
    return '<h3>1. Form real and virtual free bodies</h3><p>Keep the supports and geometry. In the virtual system, replace all applied actions by a ' +
        (rotation ? 'counterclockwise unit couple' : query.direction + ' unit force') +
        ' at the selected cut. Solve the reactions and section actions by equilibrium for both systems.</p>' +
        '<div class="worked-table"><table class="data-table"><caption>Support reactions in kN and kN m</caption>' +
        '<thead><tr><th>Support</th><th>Real x</th><th>Real y</th><th>Real moment</th><th>Unit x</th><th>Unit y</th><th>Unit moment</th></tr></thead>' +
        '<tbody>' + reactionRows + '</tbody></table></div>' +
        '<h3>2. Multiply the actions for each interval</h3><p>Use the same member axes in the two systems. Split each member at the real and virtual actions. Integrate the action products between successive breakpoints.</p>' +
        '<div class="worked-equation">' + math(formula, true) + '</div>' +
        '<div class="worked-table"><table class="data-table"><thead><tr><th>Member</th><th>Local interval (m)</th><th>Real M endpoints</th>' +
        '<th>Virtual m endpoints</th><th>Bending (' + units + ')</th><th>Axial (' + units + ')</th>' +
        (shear ? '<th>Shear (' + units + ')</th>' : '') + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<h3>3. Sum the contributions</h3><p>The result is signed in the direction of the applied virtual action.</p>' +
        '<div class="worked-equation">' + math((rotation ? String.raw`\theta` : String.raw`\Delta`) + '=' +
            quantity(n(factor * work.total), '\\mathrm{' + units + '}'), true) + '</div>';
}
