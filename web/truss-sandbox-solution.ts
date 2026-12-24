/** Course-method controls for the current ideal-truss drawing. */
import { solve, type Drawing } from './ideal-truss.js';
import { renderTrussJoints, renderTrussSection, renderRetainedSection } from './truss-course-statics.js';
import { mountTrussVirtualWork } from './truss-virtual-work.js';

export function mountTrussSolution(host: HTMLElement, virtualLesson: boolean,
    preset: { cut?: number; side: string; retained: string }, onReveal: (method: string) => void) {
    host.className = 'panel sandbox-course-method';
    host.innerHTML = '<h2>Generate a worked solution</h2><form class="sandbox-course-picker">' +
        '<label>CV2011 method <select name="method"><option value="joints">Method of joints</option>' +
        '<option value="sections">Method of sections</option><option value="virtual">Virtual work</option></select></label>' +
        '<div class="sandbox-course-picker" data-truss-cut hidden>' +
        '<label>Section <select name="axis"><option value="x">Vertical (x)</option><option value="y">Horizontal (y)</option><option value="joints">Retained joints</option></select></label>' +
        '<label hidden>Retained joints<input name="retained" placeholder="A, B, L" autocomplete="off" required></label>' +
        '<label>Cut coordinate (m) <input name="cut" type="number" step="any" required></label>' +
        '<label>Retain joints with <select name="side"><option value="left">Smaller values</option>' +
        '<option value="right">Larger values</option></select></label>' +
        '<label>Moment centre <select name="centre"></select></label></div>' +
        '<button type="submit">Generate solution</button></form><p data-truss-method-status role="status"></p>' +
        '<div data-truss-method-output></div><section data-truss-virtual hidden></section>';
    const form = host.querySelector('form')!;
    const pick = (name: string) => form.elements.namedItem(name) as HTMLSelectElement;
    const method = pick('method'), axis = pick('axis'), side = pick('side'), centre = pick('centre');
    const cut = form.elements.namedItem('cut') as HTMLInputElement;
    const retained = form.elements.namedItem('retained') as HTMLInputElement;
    const cutControls = host.querySelector<HTMLElement>('[data-truss-cut]')!;
    const virtualPanel = host.querySelector<HTMLElement>('[data-truss-virtual]')!;
    const virtual = mountTrussVirtualWork(virtualPanel, virtualLesson);
    const submit = form.querySelector('button')!;
    const status = host.querySelector<HTMLElement>('[data-truss-method-status]')!;
    const output = host.querySelector<HTMLElement>('[data-truss-method-output]')!;
    let current: Drawing;
    let pending = false;
    let virtualSeen = false;
    function checkVirtual() {
        if (!pending && !virtualPanel.hidden && !virtualSeen && virtualPanel.querySelector('.data-table, .worked-equation')) {
            virtualSeen = true;
            onReveal('Virtual work');
        }
    }
    virtualPanel.addEventListener('input', checkVirtual);
    method.value = virtualLesson ? 'virtual' : preset.retained || preset.cut ? 'sections' : 'joints';
    if (preset.retained) {
        axis.value = 'joints';
        retained.value = preset.retained;
    }
    const clear = () => { output.replaceChildren(); status.textContent = ''; };
    function options() {
        cutControls.hidden = method.value !== 'sections';
        const manual = axis.value === 'joints';
        for (const field of [side, cut, retained]) {
            field.parentElement!.hidden = field === retained ? !manual : manual;
            field.disabled = cutControls.hidden || field.parentElement!.hidden;
        }
        axis.disabled = centre.disabled = cutControls.hidden;
        virtualPanel.hidden = pending || method.value !== 'virtual';
        submit.hidden = method.value === 'virtual';
        submit.disabled = pending;
        if (pending) status.textContent = 'Apply the joint edits before generating a solution.';
    }
    options();
    function setDefaultCut() {
        if (axis.value === 'joints') return;
        const coordinate = axis.value as 'x' | 'y';
        const stations = [...new Set(current.joints.map(point => point[coordinate]))].sort((a, b) => a - b);
        cut.value = stations.length > 1 ? String((stations[0] + stations[1]) / 2) : '';
    }
    form.oninput = event => {
        clear();
        if (event.target === axis) setDefaultCut();
        options();
        checkVirtual();
    };
    form.onsubmit = event => {
        event.preventDefault();
        if (pending || method.value === 'virtual') return;
        if (!solve(current).forces) {
            status.textContent = 'Use a stable, statically determinate truss for these solutions.';
            return;
        }
        const ids = retained.value.toUpperCase().replace(/[,\s]+/g,'').split('');
        if (method.value === 'sections' && axis.value === 'joints' &&
            (!ids.length || new Set(ids).size !== ids.length || ids.length >= current.joints.length ||
            ids.some(id => !current.joints.some(j => j.id === id)))) {
            status.textContent = 'Enter each retained joint once. Leave at least one joint on the other side of the cut.';
            return;
        }
        const html = method.value === 'joints' ? renderTrussJoints(current) :
            axis.value === 'joints' ? renderRetainedSection(current,ids,centre.value) :
            renderTrussSection(current, cut.valueAsNumber, axis.value as 'x' | 'y',
                side.value as 'left' | 'right', centre.value);
        output.innerHTML = html;
        if (output.querySelector('[data-unresolved]')) {
            status.textContent = 'This moment equation does not isolate a member force.';
            return;
        }
        if (html) onReveal(method.selectedOptions[0].text);
        status.textContent = html ? 'Solution for the current truss.' :
            method.value === 'sections'
                ? 'Choose a cut between joints with up to three independent unknowns, or a moment centre that eliminates all but one cut force.'
                : 'Use three independent reactions, or four reactions with a common pin that separates the truss into two parts.';
    };
    return {
        beginDraft() {
            pending = true;
            clear();
            options();
        },
        discardDraft() {
            if (!pending) return false;
            pending = false;
            clear();
            options();
            checkVirtual();
            return true;
        },
        update(drawing: Drawing, reset = false) {
            pending = false;
            virtualSeen = false;
            current = drawing;
            const initial = reset || !centre.value;
            const previous = initial && preset.retained ? 'L' : initial && preset.cut ? 'C' : centre.value;
            if (initial && preset.cut) {
                method.value = 'sections';
                axis.value = 'x';
                side.value = preset.side;
                cut.value = String(preset.cut);
            }
            if (preset.retained && reset) {
                method.value = 'sections';
                axis.value = 'joints';
                retained.value = preset.retained;
                options();
            }
            centre.innerHTML = drawing.joints.map(point => '<option>' + point.id + '</option>').join('');
            if (drawing.joints.some(point => point.id === previous)) centre.value = previous;
            if ((reset && !preset.cut) || !cut.value) setDefaultCut();
            clear();
            virtual.update(drawing, reset);
            options();
            checkVirtual();
        },
    };
}
