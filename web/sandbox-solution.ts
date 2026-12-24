/** Method selection and result binding for the current sandbox drawing. */
import type { Portion } from './section-portion.js';
import { renderStability } from './week01-stability.js';
import { renderCourseBeam } from './course-beam.js';
import { renderCourseVirtualWork, virtualDirections, type VirtualDirection } from './course-frame-work.js';
import { renderCourseStatics, renderForceSuperposition } from './course-statics.js';
import type { Analysis, Model } from './engine.js';
import { renderLiveCourseMethod } from './sandbox-methods.js';
import { superpositionPractice } from './week04-workshop.js';
import { escapeHtml } from './ui.js';

const methods = {
    stability: 'Stability, static determinacy and reactions',
    sections: 'Equilibrium and method of sections',
    integration: 'Double integration',
    macaulay: 'Macaulay’s method',
    'load-equation': 'Load equation',
    'moment-area': 'Moment-area theorems',
    'force-superposition': 'Superposition of shear and moment',
    superposition: 'Superposition of deflections',
    energy: 'Conservation of energy',
    'virtual-work': 'Virtual work',
} as const;
type Method = keyof typeof methods;
const methodGroups = [
    { label: 'Structural idealisation', options: ['stability'] },
    { label: 'Internal forces', options: ['sections', 'force-superposition'] },
    { label: 'Beam slopes and deflections', options: ['integration', 'macaulay', 'load-equation', 'moment-area', 'superposition', 'energy'] },
    { label: 'Beam and frame displacements', options: ['virtual-work'] },
] as const satisfies readonly { label: string; options: readonly Method[] }[];
type Cut = { model: Model; member: string; station: number; side: 'left' | 'right'; analysis: Analysis };
const recommended: Record<string, Method> = {
    'compound-beam': 'stability', 'support-equilibrium': 'stability', 'tributary-load': 'stability',
    'week04-superposition': 'force-superposition', 'week04-three-loads': 'force-superposition',
    'week04-moved-load': 'force-superposition', 'week04-larger-tip': 'force-superposition',
    'beam-integration': 'integration', 'beam-superposition': 'superposition',
    'beam-moment-area': 'moment-area', 'hinged-beam-moment-area': 'moment-area',
    'cantilever-energy': 'energy', 'beam-virtual-work': 'virtual-work', 'right-angle-cantilever': 'virtual-work',
};

function unsupported(method: Method): string {
    if (method === 'stability') return 'Use rigid parts joined by ideal hinges. A closed rigid loop requires additional cuts.';
    if (method === 'sections' || method === 'force-superposition' || method === 'virtual-work')
        return 'Use a determinate beam or connected frame. This generator covers a fixed support, a pin and roller, or one internal hinge with two pins or a fixed support and roller.';
    if (method === 'load-equation')
        return 'Use one horizontal prismatic beam with a fixed support or a pin and vertical roller. Use the load equation for distributed loads, or select double integration for concentrated actions.';
    if (method === 'energy')
        return 'Use one horizontal prismatic beam with a fixed support or a pin and vertical roller, and one transverse point force. For a different response direction or several loads, select virtual work.';
    return 'Use one horizontal prismatic beam with a fixed support or a pin and vertical roller. Moment-area also supports a horizontal hinged beam with one fixed support and a vertical roller.';
}

export function mountSandboxSolution(host: HTMLDetailsElement, lesson: string, sourceWeek?: number,
    onPortionChange: () => void = () => {}) {
    host.id = 'sandbox-worked-methods';
    host.className = 'panel sandbox-course-method';
    const options = methodGroups.map(group =>
        '<optgroup label="' + escapeHtml(group.label) + '">' + group.options.map(value =>
            '<option value="' + value + '">' + escapeHtml(methods[value]) + '</option>').join('') + '</optgroup>').join('');
    host.innerHTML = '<summary>Worked solution</summary><form class="sandbox-course-picker">' +
        '<label>CV2011 method <select name="method">' + options + '</select></label>' +
        '<label data-portion>Retain <select name="portion"><option value="start">Start of member</option>' +
        '<option value="end">End of member</option></select></label>' +
        '<div class="sandbox-course-picker" data-virtual-inputs hidden>' +
        '<label>Response <select name="direction">' + Object.entries(virtualDirections).map(([value,label]) =>
            '<option value="' + value + '">' + label + '</option>').join('') + '</select></label>' +
        '<label>Include shear with GA (kN)<input name="shearRigidity" type="number" step="any" min="0.000001" placeholder="Optional"></label>' +
        '<label>Shear form factor <input name="shearFactor" type="number" step="any" min="0.000001" value="1.2" required></label></div>' +
        '<button type="submit" class="primary">Generate solution</button></form>' +
        '<p data-method-status role="status"></p><div data-method-output></div>';
    const form = host.querySelector('form')!;
    const method = form.elements.namedItem('method') as HTMLSelectElement;
    const portion = form.elements.namedItem('portion') as HTMLSelectElement;
    const portionField = host.querySelector<HTMLElement>('[data-portion]')!;
    // The same beam is used for reactions in Week 01 and a cut at B in Week 04.
    const rollerSection = lesson === 'week01-overhang' && sourceWeek === 4;
    if (rollerSection || ['week04-distributed', 'week04-equivalent', 'week04-tip', 'week04-superposition',
        'week04-three-loads', 'week04-larger-tip', 'week04-moved-load',
        'week04-trapezoid', 'week04-downward', 'week04-reversed', 'week04-overhang'].includes(lesson)) {
        portion.value = 'end';
    }
    const direction = form.elements.namedItem('direction') as HTMLSelectElement;
    const shearRigidity = form.elements.namedItem('shearRigidity') as HTMLInputElement;
    const shearFactor = form.elements.namedItem('shearFactor') as HTMLInputElement;
    const virtual = host.querySelector<HTMLElement>('[data-virtual-inputs]')!;
    const button = form.querySelector('button')!;
    const status = host.querySelector<HTMLElement>('[data-method-status]')!;
    const output = host.querySelector<HTMLElement>('[data-method-output]')!;
    let current: Cut;
    let signature = '';
    const practice = superpositionPractice.find(item => item.sandbox.id === lesson);
    if (rollerSection) method.value = 'sections';
    else if (lesson.startsWith('week01-')) method.value = 'stability';
    else method.value = practice ? 'force-superposition' : recommended[lesson] ?? 'sections';
    if (lesson === 'right-angle-cantilever') shearRigidity.value = '120000';
    const retainedPortion = (): Portion => portion.value === 'end' ? 'end' : 'start';
    let preferredPortion = retainedPortion();
    portion.onchange = () => {
        preferredPortion = retainedPortion();
        onPortionChange();
    };
    function canGenerate() {
        return current.analysis.status === 'stable' && !!current.member ||
            current.analysis.status === 'unstable' && method.value === 'stability';
    }
    function updateOptions() {
        portionField.hidden = method.value !== 'sections' && method.value !== 'force-superposition';
        virtual.hidden = method.value !== 'virtual-work';
        shearRigidity.disabled = virtual.hidden;
        direction.disabled = virtual.hidden;
        shearFactor.disabled = virtual.hidden || shearRigidity.value === '';
    }
    updateOptions();
    const clear = (message: string) => {
        output.replaceChildren();
        status.textContent = message;
    };
    form.oninput = () => {
        updateOptions();
        button.disabled = !canGenerate();
        if (button.disabled) return clear(current.analysis.message);
        if (output.childElementCount) clear('Generate again to apply the selected options.');
        else status.textContent = '';
    };
    form.onsubmit = event => {
        event.preventDefault();
        const selected = method.value as Method;
        const { model, member, station, side } = current;
        let html = '';
        const retained = retainedPortion();
        if (!canGenerate()) return;
        if (selected === 'stability') html = renderStability(model, current.analysis);
        else if (selected === 'sections') html = renderCourseStatics(model, member, station, side, retained);
        else if (selected === 'force-superposition') html = renderForceSuperposition(model, member, station, side, retained);
        else if (selected === 'virtual-work') {
            const shear = shearRigidity.value === '' ? undefined :
                { GA: shearRigidity.valueAsNumber, factor: shearFactor.valueAsNumber };
            html = renderCourseVirtualWork(model, { member, station, side, direction: direction.value as VirtualDirection }, shear);
        } else {
            html = renderCourseBeam(selected, model, station);
            if (!html && selected === 'moment-area') {
                const candidate = renderLiveCourseMethod('hinged-beam-moment-area', model, member, station);
                if (!candidate.includes('Restart the example')) html = candidate.replace(/^<h2>[^<]*<\/h2>/, '');
            }
        }
        if (html) {
            output.innerHTML = '<h3>' + methods[selected] + '</h3>' + html;
            if (output.querySelector('[data-count-unavailable]')) status.textContent = 'Rigid-part count unavailable for this drawing.';
            else if (output.querySelector('[data-classification-only]')) status.textContent = 'Classification only. Reactions have not been calculated.';
            else status.textContent = selected === 'stability' ? 'Solution for the current structure.' : 'Solution for the current drawing and section.';
        } else if ((current.analysis.degree ?? 0) > 0) {
            clear('This drawing is statically indeterminate (degree ' + current.analysis.degree +
                '). Its reactions or member forces require compatibility in addition to equilibrium. ' + unsupported(selected));
        } else clear(unsupported(selected));
    };
    return {
        retainedPortion,
        focus() {
            host.open = true;
            host.scrollIntoView({ block: 'start' });
            method.focus({ preventScroll: true });
        },
        update(cut: Cut) {
            current = cut;
            const key = JSON.stringify([cut.model, cut.member, cut.station, cut.side, cut.analysis.status]);
            if (key === signature) return;
            signature = key;
            const member = cut.model.members.find(item => item.id === cut.member);
            const start = cut.model.nodes.find(node => node.id === member?.a);
            const end = cut.model.nodes.find(node => node.id === member?.b);
            const horizontal = start && end && start.y === end.y && start.x < end.x;
            portion.options[0].text = horizontal ? 'Left segment' : 'Start of member';
            portion.options[1].text = horizontal ? 'Right segment' : 'End of member';
            portion.disabled = cut.station === 0 || cut.station === 1;
            portion.value = portion.disabled ? (cut.station === 0 ? 'end' : 'start') : preferredPortion;
            const hadResult = output.childElementCount > 0;
            button.disabled = !canGenerate();
            clear(button.disabled ? cut.analysis.message : hadResult ? 'Drawing or cut changed. Generate a solution for the current state.' : '');
        },
    };
}
