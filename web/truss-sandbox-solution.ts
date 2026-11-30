/** Course-method controls for the current ideal-truss drawing. */
import { solve, type Drawing } from './ideal-truss.js';
import { renderTrussJoints, renderTrussSection } from './truss-course-statics.js';
import { mountTrussVirtualWork } from './truss-virtual-work.js';

export function mountTrussSolution(host: HTMLElement, virtualLesson: boolean) {
    host.className = 'panel sandbox-course-method';
    host.innerHTML = '<h2>Generate a worked solution</h2><form class="sandbox-course-picker">' +
        '<label>CV2011 method <select name="method"><option value="joints">Method of joints</option>' +
        '<option value="sections">Method of sections</option><option value="virtual">Virtual work</option></select></label>' +
        '<div class="sandbox-course-picker" data-truss-cut hidden>' +
        '<label>Cut orientation <select name="axis"><option value="x">Vertical (x)</option><option value="y">Horizontal (y)</option></select></label>' +
        '<label>Cut coordinate (m) <input name="cut" type="number" step="any" required></label>' +
        '<label>Retain joints with <select name="side"><option value="left">Smaller coordinates</option>' +
        '<option value="right">Larger coordinates</option></select></label>' +
        '<label>Moment centre <select name="centre"></select></label></div>' +
        '<button type="submit">Generate solution</button></form><p data-truss-method-status role="status"></p>' +
        '<div data-truss-method-output></div><section data-truss-virtual hidden></section>';
    const form = host.querySelector('form')!;
    const pick = (name: string) => form.elements.namedItem(name) as HTMLSelectElement;
    const method = pick('method'), axis = pick('axis'), side = pick('side'), centre = pick('centre');
    const cut = form.elements.namedItem('cut') as HTMLInputElement;
    const cutControls = host.querySelector<HTMLElement>('[data-truss-cut]')!;
    const virtualPanel = host.querySelector<HTMLElement>('[data-truss-virtual]')!;
    const virtual = mountTrussVirtualWork(virtualPanel, virtualLesson);
    const submit = form.querySelector('button')!;
    const status = host.querySelector<HTMLElement>('[data-truss-method-status]')!;
    const output = host.querySelector<HTMLElement>('[data-truss-method-output]')!;
    let current: Drawing;
    method.value = virtualLesson ? 'virtual' : 'joints';
    const clear = () => { output.replaceChildren(); status.textContent = ''; };
    function options() {
        cutControls.hidden = method.value !== 'sections';
        for (const field of [axis, side, centre, cut]) field.disabled = cutControls.hidden;
        virtualPanel.hidden = method.value !== 'virtual';
        submit.hidden = !virtualPanel.hidden;
    }
    options();
    function setDefaultCut() {
        const coordinate = axis.value as 'x' | 'y';
        const stations = [...new Set(current.joints.map(point => point[coordinate]))].sort((a, b) => a - b);
        cut.value = stations.length > 1 ? String((stations[0] + stations[1]) / 2) : '';
    }
    form.oninput = event => {
        clear();
        if (event.target === axis) setDefaultCut();
        options();
    };
    form.onsubmit = event => {
        event.preventDefault();
        if (method.value === 'virtual') return;
        if (!solve(current).forces) {
            status.textContent = 'Use a stable, statically determinate truss for these solutions.';
            return;
        }
        const html = method.value === 'joints' ? renderTrussJoints(current) :
            renderTrussSection(current, cut.valueAsNumber, axis.value as 'x' | 'y',
                side.value as 'left' | 'right', centre.value);
        output.innerHTML = html;
        status.textContent = html ? 'Solution for the current truss.' :
            method.value === 'sections'
                ? 'Place the cut between joints. Choose a section that crosses up to three bars with independent equilibrium equations.'
                : 'This joint sequence needs three independent support reactions.';
    };
    return {
        update(drawing: Drawing, reset = false) {
            current = drawing;
            const previous = centre.value;
            centre.innerHTML = drawing.joints.map(point => '<option>' + point.id + '</option>').join('');
            if (drawing.joints.some(point => point.id === previous)) centre.value = previous;
            if (reset || !cut.value) setDefaultCut();
            clear();
            virtual.update(drawing, reset);
        },
    };
}
