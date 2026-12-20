/** Unit-load method for stable, statically determinate ideal planar trusses. */
import { joint, rectangle, solve, type Drawing } from './ideal-truss.js';
import { math, numberLatex, quantity } from './math.js';

export function courseTrussDrawing(lesson: string | null): Drawing | undefined {
    if (lesson === 'week02-triangle') return {
        kind: 'ideal-planar-truss',
        joints: [{ ...joint('A', 0, 0), support: 'pin' }, { ...joint('B', 8, 0), support: 'roller' },
            { ...joint('C', 4, 3), fy: -12 }],
        bars: [['A', 'B'], ['A', 'C'], ['B', 'C']],
    };
    if (lesson === 'braced-truss') return rectangle();
    if (lesson !== 'triangle-truss' && lesson !== 'zero-force-truss' && lesson !== 'truss-virtual-work') return;
    const joints = [{ ...joint('A', 0, 0), support: 'pin' as const },
        { ...joint('B', 6, 0), support: 'roller' as const }, { ...joint('C', 3, 4), fy: -8 }];
    const drawing: Drawing = { kind: 'ideal-planar-truss', joints, bars: [['A', 'B'], ['A', 'C'], ['B', 'C']] };
    if (lesson === 'zero-force-truss') {
        drawing.joints.push(joint('D', 3, 0));
        drawing.bars = [['A', 'D'], ['D', 'B'], ['A', 'C'], ['B', 'C'], ['D', 'C']];
    }
    return drawing;
}

const directions = {
    downward: [0, -1], upward: [0, 1], rightward: [1, 0], leftward: [-1, 0],
} as const;
type Direction = keyof typeof directions;

/** Signed length changes are in mm, EA in kN, and the result in mm. */
export function trussVirtualWork(drawing: Drawing, target: string, direction: Direction, EA: number,
    lengthChanges: ReadonlyMap<string, number> = new Map()) {
    if (!(EA > 0) || !Number.isFinite(EA) || !drawing.joints.some(point => point.id === target)) return;
    const real = solve(drawing).forces;
    if (!real) return;
    const [fx, fy] = directions[direction];
    const virtualDrawing: Drawing = { ...drawing, joints: drawing.joints.map(point =>
        ({ ...point, fx: point.id === target ? fx : 0, fy: point.id === target ? fy : 0 })) };
    const virtual = solve(virtualDrawing).forces;
    if (!virtual) return;
    const terms = real.slice(0, drawing.bars.length).map((bar, index) => {
        const unitForce = virtual[index].value;
        const lengthChange = lengthChanges.get(bar.name) ?? 0;
        const elastic = 1000 * bar.value * unitForce * bar.length / EA;
        const imposed = unitForce * lengthChange;
        return { bar: bar.name, length: bar.length, force: bar.value, unitForce, elastic, imposed };
    });
    return { terms, displacement: terms.reduce((total, term) => total + term.elastic + term.imposed, 0) };
}

export function mountTrussVirtualWork(host: HTMLElement, courseDefaults = false) {
    host.innerHTML = '<h2>Displacement by virtual work</h2><p>Choose the joint and direction of the unit force. Enter signed free length changes for thermal expansion or fabrication.</p>' +
        '<form class="sandbox-course-picker"><label>Joint <select name="joint"></select></label>' +
        '<label>Direction <select name="direction">' +
        Object.keys(directions).map(direction => '<option>' + direction + '</option>').join('') + '</select></label>' +
        '<label>Common EA (kN) <input name="rigidity" type="number" min="0.001" step="any" required value="20000"></label></form>' +
        '<div data-length-changes class="sandbox-course-picker"></div><div data-virtual-result></div>';
    const form = host.querySelector('form')!;
    const target = form.elements.namedItem('joint') as HTMLSelectElement;
    const direction = form.elements.namedItem('direction') as HTMLSelectElement;
    const rigidity = form.elements.namedItem('rigidity') as HTMLInputElement;
    const lengths = host.querySelector<HTMLElement>('[data-length-changes]')!;
    const result = host.querySelector<HTMLElement>('[data-virtual-result]')!;
    const defaultChanges = new Map<string, number>(courseDefaults ? [['AC', 2], ['BC', -1]] : []);
    const lengthChanges = new Map(defaultChanges);
    let drawing: Drawing;
    function render() {
        const selectedDirection = direction.value as Direction;
        const entry = rigidity.validity.valid && trussVirtualWork(drawing, target.value, selectedDirection,
            rigidity.valueAsNumber, lengthChanges);
        if (!entry) {
            result.textContent = 'Choose a joint and a positive axial rigidity on a stable, statically determinate truss.';
            return;
        }
        const n = numberLatex;
        result.innerHTML = '<p>Positive displacement acts in the chosen ' + selectedDirection + ' direction. Bar forces use tension as positive.</p>' +
            '<div class="worked-table"><table class="data-table"><thead><tr><th>Bar</th><th>Length (m)</th><th>Real force (kN)</th>' +
            '<th>Force per unit load</th><th>Elastic (mm)</th><th>Free length change term (mm)</th></tr></thead><tbody>' +
            entry.terms.map(term => '<tr><th scope="row">' + term.bar + '</th>' +
                [term.length, term.force, term.unitForce, term.elastic, term.imposed].map(value => '<td>' + math(n(value)) + '</td>').join('') +
                '</tr>').join('') + '</tbody></table></div><div class="worked-equation">' +
            math(String.raw`\Delta=\sum_i n_i\left(\frac{F_iL_i}{EA}+\delta_i^0\right)` +
                ' = ' + quantity(n(entry.displacement), String.raw`\mathrm{mm}`), true) + '</div>';
    }
    form.oninput = render;
    form.onsubmit = event => event.preventDefault();
    lengths.oninput = event => {
        const field = event.target as HTMLInputElement;
        if (Number.isFinite(field.valueAsNumber)) lengthChanges.set(field.name, field.valueAsNumber);
        else lengthChanges.delete(field.name);
        render();
    };
    return {
        update(next: Drawing, reset = false) {
            drawing = next;
            if (reset) {
                form.reset();
                lengthChanges.clear();
                defaultChanges.forEach((value, key) => lengthChanges.set(key, value));
            }
            const previous = reset ? 'C' : target.value || 'C';
            target.innerHTML = drawing.joints.map(point => '<option>' + point.id + '</option>').join('');
            if (drawing.joints.some(point => point.id === previous)) target.value = previous;
            lengths.innerHTML = drawing.bars.map(([a, b]) => '<label>' + a + b + ' length change (mm) <input name="' + a + b +
                '" type="number" step="any" value="' + (lengthChanges.get(a + b) ?? 0) + '"></label>').join('');
            render();
        },
    };
}
