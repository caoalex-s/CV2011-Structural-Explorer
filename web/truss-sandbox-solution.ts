/** Course-method controls for the current ideal-truss drawing. */
import { presentSteps } from './solution-reader.js';
import { math } from './math.js';
import { solve, type Drawing } from './ideal-truss.js';
import { renderTrussJoints, renderTrussSection, renderRetainedSection } from './truss-course-statics.js';
import { mountTrussVirtualWork } from './truss-virtual-work.js';

function stability(drawing: Drawing, result: ReturnType<typeof solve>) {
    const m = drawing.bars.length, j = drawing.joints.length, r = result.columns.length - m;
    const count = math(`m+r-2j=${m}+${r}-2(${j})=${m+r-2*j}`, true);
    const motion = result.motions[0];
    if (!motion) return count + '<p>The supports and members prevent joint motion. ' +
        (result.redundancy ? 'The truss is statically indeterminate to degree '+math(String(result.redundancy))+'.' :
            'The truss is stable and statically determinate.') + '</p>';
    const moving = drawing.joints.flatMap(({id},i) => {
        const x = motion.u[2*i].n !== 0n, y = motion.u[2*i+1].n !== 0n;
        return x || y ? [math(id) + (x && y ? ' moves obliquely' : x ? ' moves horizontally' : ' moves vertically')] : [];
    });
    return count + '<p>The truss is unstable. In one possible small motion, '+moving.join(' and ')+
        '. No member changes length to first order. '+
        (m+r===2*j ? 'The count alone misses this mechanism.' : 'Which restraint would prevent this motion?')+'</p>';
}

export function mountTrussSolution(host: HTMLElement, virtualLesson: boolean,
    preset: { guided: boolean; checkStability?: boolean; cut?: number; side: string; retained: string },
    onReveal: (method: string) => void,
    motionFigure: (motion: ReturnType<typeof solve>['motions'][number]) => string) {
    host.className = 'panel sandbox-course-method';
    host.innerHTML = '<h2>Worked solution</h2><form class="sandbox-course-picker">' +
        '<label>CV2011 method <select name="method"><option value="joints">Method of joints</option>' +
        '<option value="sections">Method of sections</option><option value="virtual">Virtual work</option></select></label>' +
        '<div class="sandbox-course-picker" data-truss-cut hidden>' +
        '<label>Section <select name="axis"><option value="x">Vertical (x)</option><option value="y">Horizontal (y)</option><option value="joints">Retained joints</option></select></label>' +
        '<label hidden>Retained joints<input name="retained" placeholder="A, B, L" autocomplete="off" required></label>' +
        '<label>Cut coordinate (m) <input name="cut" type="number" step="any" required></label>' +
        '<label>Retain <select name="side"><option value="left">Smaller values</option>' +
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
    if (!virtualLesson) method.add(new Option('Stability and static determinacy', 'stability'), 0);
    method.value = preset.checkStability ? 'stability' : virtualLesson ? 'virtual' : preset.retained || preset.cut ? 'sections' : 'joints';
    if (preset.retained) {
        axis.value = 'joints';
        retained.value = preset.retained;
    }
    let focusedJoint = '';
    const clear = () => { output.replaceChildren(); status.textContent = ''; };
    function options() {
        cutControls.hidden = method.value !== 'sections';
        const manual = axis.value === 'joints';
        side.options[0].text = axis.value === 'x' ? 'Left' : 'Lower';
        side.options[1].text = axis.value === 'x' ? 'Right' : 'Upper';
        submit.innerHTML = focusedJoint && method.value === 'joints' ? 'Solve joint ' + math(focusedJoint) :
            method.value === 'stability' ? 'Check stability' : 'Generate solution';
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
        if (!current.joints.length) {
            status.textContent = 'Draw the truss first.';
            return;
        }
        const result = solve(current);
        if (method.value === 'stability' || !result.forces) {
            const motion = result.motions[0];
            output.innerHTML = stability(current,result) + (motion ? motionFigure(motion) : '');
            status.textContent = method.value === 'stability' ? '' : 'Equilibrium cannot give a unique set of forces.';
            onReveal('Stability and static determinacy');
            return;
        }
        const ids = retained.value.toUpperCase().replace(/[,\s]+/g,'').split('');
        if (method.value === 'sections' && axis.value === 'joints' &&
            (!ids.length || new Set(ids).size !== ids.length || ids.length >= current.joints.length ||
            ids.some(id => !current.joints.some(j => j.id === id)))) {
            status.textContent = 'Enter each retained joint once. Leave at least one joint on the other side of the cut.';
            return;
        }
        const html = method.value === 'joints' ? renderTrussJoints(current, focusedJoint) :
            axis.value === 'joints' ? renderRetainedSection(current,ids,centre.value) :
            renderTrussSection(current, cut.valueAsNumber, axis.value as 'x' | 'y',
                side.value as 'left' | 'right', centre.value);
        output.innerHTML = html;
        if (output.querySelector('[data-unresolved]')) {
            status.textContent = 'This moment equation does not isolate a member force.';
            return;
        }
        if (html && (preset.guided || document.body.dataset.trussActivity)) presentSteps(output);
        if (html) onReveal(method.selectedOptions[0].text);
        status.textContent = html ? (preset.guided ? '' : 'Solution for the current truss.') :
            method.value === 'sections'
                ? 'Choose a cut between joints with up to three independent unknowns, or a moment centre that eliminates all but one cut force.'
                : 'Use three independent reactions, or four reactions with a common pin that separates the truss into two parts.';
    };
    return {
        clear,
        section() {
            if (method.value !== 'sections' || !current.joints.length) return;
            const direction = axis.value as 'x' | 'y' | 'joints';
            const station = cut.valueAsNumber;
            if (direction !== 'joints' && (!Number.isFinite(station) ||
                current.joints.some(j=>Math.abs(j[direction]-station)<1e-8))) return;
            const ids = direction === 'joints' ? retained.value.toUpperCase().replace(/[,\s]+/g,'').split('') :
                current.joints.filter(j=>(j[direction]<station)===(side.value==='left')).map(j=>j.id);
            const keep = new Set(ids);
            if (!ids.length || keep.size !== ids.length || ids.length >= current.joints.length ||
                ids.some(id=>!current.joints.some(j=>j.id===id))) return;
            return { direction, station, keep, centre: centre.value };
        },
        focusJoint(id: string) {
            if (id === focusedJoint) return;
            focusedJoint = id;
            options();
            if (method.value === 'joints') clear();
        },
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
            if (reset && !preset.cut && !preset.retained && !virtualLesson)
                method.value = preset.checkStability ? 'stability' : 'joints';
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
