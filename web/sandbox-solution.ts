/** Method selection and result binding for the current sandbox drawing. */
import { allWeeks } from './free-drawing.js';
import { retainedSegment, type Portion } from './section-portion.js';
import { showChoices } from './workspace-choices.js';
import { methodSummary } from './method-summary.js';
import { presentSteps } from './solution-reader.js';
import { criticalFigure } from './beam-diagrams.js';
import { criticalSolution } from './beam-critical.js';
import { beamExpressions, beamIntervals } from './beam-intervals.js';
import { rigidParts, renderStability } from './week01-stability.js';
import { renderCourseBeam } from './course-beam.js';
import { renderCourseVirtualWork, virtualDirections, type VirtualDirection } from './course-frame-work.js';
import { courseStatics, renderCourseStatics, renderForceSuperposition } from './course-statics.js';
import { analyse, position, type Analysis, type Model } from './engine.js';
import { sampleSection } from './responses.js';
import { sectionFreeBody } from './section-free-body.js';
import { loadLabels, loadLabelLatex } from './load-labels.js';
import { renderLiveCourseMethod } from './sandbox-methods.js';
import { superpositionPractice, workshopStations } from './week04-workshop.js';
import { math, numberLatex, measureUnits, quantity } from './math.js';
import { answerVerdict, escapeHtml } from './ui.js';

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
        return 'Use one horizontal prismatic beam with a fixed support or a pin and vertical roller. Use the load equation for line loads, or select double integration for point loads and applied moments.';
    if (method === 'energy')
        return 'Use one horizontal prismatic beam with a fixed support or a pin and vertical roller, and one transverse point load. For a different response direction or several loads, select virtual work.';
    return 'Use one horizontal prismatic beam with a fixed support or a pin and vertical roller. Moment-area also supports a horizontal hinged beam with one fixed support and a vertical roller.';
}

// The original member labels and cut stay fixed under superposition. Each
// figure must carry the actions for its own load case, including reactions.
function individualLoads(output: HTMLElement, cut: Cut, portion: Portion) {
    const {model, member, station, side} = cut;
    const labels = loadLabels(model);
    const combined = output.firstElementChild as HTMLElement;
    if (!model.loads.length || !combined) return;
    combined.dataset.studyStep = 'Sum';
    const limit = station === 0 ? 'right' : station === 1 ? 'left' : side;
    for (const part of output.querySelectorAll<HTMLElement>(':scope > [data-contribution]')) {
        const index = Number(part.dataset.contribution);
        const load = model.loads[index];
        const label = labels.get(load.id)!;
        const isolated = {...model,loads:[{...load,label}]};
        const response = analyse(isolated);
        const sample = sampleSection(response,member,station,limit,isolated);
        const heading = document.createElement('h3');
        heading.dataset.studyStep = label;
        heading.dataset.loadSymbol = label;
        const summary = part.querySelector('summary')!;
        heading.append(...summary.childNodes);
        summary.remove();
        combined.before(heading);
        if (sample) {
            const figure = document.createElement('div');
            figure.className = 'individual-body';
            figure.dataset.studyFigure = '';
            figure.innerHTML = sectionFreeBody(isolated,response,member,station,limit,sample,portion,index);
            combined.before(figure);
        }
        const balances = document.createElement('div');
        balances.className = 'load-balances';
        balances.append(...part.childNodes);
        combined.before(balances);
        part.remove();
    }
}

function prepareAttempt(panel: HTMLElement, cut: Cut, method: string, portion: Portion) {
    panel.hidden = true;
    panel.replaceChildren();
    const {model,member,station,side,analysis} = cut;
    if (!member || !['stable','unstable'].includes(analysis.status)) return;
    const stability = method==='stability';
    if (!stability && method!=='sections' && method!=='force-superposition') return;
    const values = analysis.status==='stable' && !analysis.degree ? courseStatics(model,member,station,side,portion) : undefined;
    if (stability ? !rigidParts(model) : !values) return;

    const answers: {symbol:string;unit:string;value:number;hint:string}[] = [];
    const force = measureUnits.force;
    const equilibrium = math('\\sum F_y=0');
    let hint = 'Check whether the restraints prevent translation and rotation of each rigid part. Compare the number of unknowns with the independent equilibrium equations.';
    let prompt = 'Classify the structure.';
    let figure = '';
    if (stability) {
        if (values) {
            const symbol = '{'+values.primaryLabel+'}_y';
            prompt += ' If determinate, find the vertical reaction '+math(symbol)+' (positive upwards).';
            answers.push({symbol,unit:force,value:values.primaryReaction.fy,hint:'Check '+equilibrium+' for the whole structure.'});
        }
    } else if (values) {
        const segment = retainedSegment(station,side,portion);
        const atLoad = model.loads.filter(l=>l.member===member && l.kind!=='distributed' && l.t===station);
        const atSupport = model.supports.some(s=>s.member===member && s.t===station);
        const interior = station > 0 && station < 1;
        const limit = interior && (atLoad.length || atSupport) ? (side==='left' ? '^-' : '^+') : '';
        prompt = 'Find '+math('V'+limit)+' and '+math('M'+limit)+' at '+
            math('x='+quantity(numberLatex(values.station),measureUnits.length))+'.';
        if (limit) {
            const labels = loadLabels(model);
            const actions = atLoad.map(l=>math(loadLabelLatex(labels.get(l.id)!)));
            if (atSupport) actions.push('the support reaction');
            prompt += ' Cut just '+(side==='left' ? 'before' : 'after')+' the marked station. '+
                (segment.includes(station) ? 'Include ' : 'Exclude ')+actions.join(' and ')+
                (segment.includes(station) ? ' on' : ' from')+' the retained segment.';
        }
        answers.push({symbol:'V',unit:force,value:values.V,hint:'Resolve the forces normal to the member. Check which side of the cut contains each point load.'},
            {symbol:'M',unit:measureUnits.moment,value:values.M,hint:'Take moments about the cut. Use the centroid of the load on the retained portion.'});
        hint = 'Use the retained segment. In member axes, apply '+equilibrium+' and '+math('\\sum M_{\\mathrm{cut}}=0')+
            '. A line load contributes only over the length you retain.';
        const sample = sampleSection(analysis,member,station,side,model);
        if (sample) figure = '<div class="individual-body">'+
            sectionFreeBody(model,analysis,member,station,side,sample,portion,undefined,true)+'</div>';
    }
    panel.hidden = false;
    panel.innerHTML = '<p>'+prompt+'</p><div class="attempt-fields">'+
        (stability ? '<label>Structure<select><option value="">Choose</option><option value="determinate">Stable and determinate</option>'+
            '<option value="indeterminate">Stable and indeterminate</option><option value="unstable">Unstable</option></select></label>' : '')+
        answers.map(({symbol,unit})=>'<label>'+math(symbol+'\\;('+unit+')')+'<input type="number" step="any" autocomplete="off"></label>').join('')+
        '<button type="button">Check</button></div><div role="status"></div>'+
        '<details><summary>Hint</summary><p>'+hint+'</p>'+figure+'</details>';
    const feedback = panel.querySelector<HTMLElement>('[role=status]')!;
    const fields = panel.querySelectorAll('input');
    const classification = panel.querySelector('select');
    if (classification) showChoices(classification,'Structure');
    const check = panel.querySelector('button')!;
    check.hidden = true;
    panel.oninput = event => {
        event.stopPropagation();
        check.hidden = classification ? !classification.value : !Array.from(fields).some(field=>field.value!=='');
        feedback.replaceChildren();
    };
    panel.onkeydown = event => {
        if (event.key==='Enter' && event.target instanceof HTMLInputElement) {
            event.preventDefault();
            check.click();
        }
    };
    check.onclick = () => {
        const category = analysis.status==='unstable' ? 'unstable' : analysis.degree ? 'indeterminate' : 'determinate';
        if (classification && classification.value!==category) {
            feedback.innerHTML = classification.value ?
                '<strong class="answer-verdict" data-verdict="incorrect">Incorrect classification.</strong> Check the restraint directions and the number of independent equations.' :
                'Choose a classification first.';
            return;
        }
        const results = answers.map(({symbol,value,hint},i)=>{
            const response = fields[i].valueAsNumber;
            // Accept answers rounded to three significant figures or two decimal places.
            const tolerance = Math.max(.0051,.005*Math.abs(value));
            const opposite = Number.isFinite(response) && Math.abs(response-value)>tolerance && Math.abs(response+value)<=tolerance;
            if (opposite && figure) panel.querySelector('details')!.open = true;
            const correct=Math.abs(response-value)<=tolerance;
            const message = !Number.isFinite(response) ? 'Enter a value.' :
                correct ? '' :
                opposite && figure ? 'Check the sign. The magnitude is correct. '+
                    (symbol==='V' ? 'The shear force acts ' : 'The bending moment acts ')+
                    (value < 0 ? 'opposite to' : 'in the direction of')+' the positive arrow below.' :
                opposite ? 'Check the sign against the positive direction.' : hint;
            const verdict=!Number.isFinite(response)?'missing':correct?'correct':'incorrect';
            return '<p>'+math(symbol)+' · '+answerVerdict(verdict)+' '+message+'</p>';
        });
        feedback.innerHTML = (classification ? '<p><strong class="answer-verdict" data-verdict="correct">Correct classification.</strong></p>' : '')+results.join('');
    };
}

export function mountSandboxSolution(host: HTMLDetailsElement, lesson: string, sourceWeek?: number,
    onPortionChange: () => void = () => {}, originalBeam?: Model, initialMethod?: Method) {
    host.id = 'sandbox-worked-methods';
    host.className = 'panel sandbox-course-method';
    const standalone = !sourceWeek && !lesson && !allWeeks();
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
    const attempt = document.createElement('div');
    attempt.className = 'beam-attempt';
    attempt.hidden = true;
    button.before(attempt);
    const status = host.querySelector<HTMLElement>('[data-method-status]')!;
    const output = host.querySelector<HTMLElement>('[data-method-output]')!;
    let current: Cut;
    let signature = '';
    const practice = superpositionPractice.find(item => item.sandbox.id === lesson);
    if (rollerSection) method.value = 'sections';
    else if (lesson.startsWith('week01-')) method.value = 'stability';
    else method.value = initialMethod ?? (practice ? 'force-superposition' : recommended[lesson] ?? 'sections');
    if (lesson === 'right-angle-cantilever') shearRigidity.value = '120000';
    const summary = !sourceWeek || sourceWeek<=4 ? methodSummary(form,()=>{
        const name = method.selectedOptions[0].text;
        return portionField.hidden ? name : name+' · '+portion.selectedOptions[0].text;
    },standalone) : undefined;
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
    summary?.update();
    method.onchange = () => onPortionChange();
    // Keep the live figure and its handler when a cut or method changes.
    const body = document.getElementById('section-free-body') as HTMLDetailsElement;
    const bodyLocation = document.createComment('Section free body');
    function restoreBody() {
        if (output.contains(body)) {
            bodyLocation.replaceWith(body);
            body.open = false;
        }
    }
    const clear = (message: string) => {
        restoreBody();
        output.replaceChildren();
        status.textContent = message;
        if (host.open && (!sourceWeek || sourceWeek<=4)) prepareAttempt(attempt,current,method.value,retainedPortion());
        else attempt.hidden = true;
    };
    form.oninput = () => {
        updateOptions();
        button.disabled = !canGenerate();
        if (button.disabled) return clear(current.analysis.message);
        if (output.childElementCount) clear('Generate again to apply the selected options.');
        else clear('');
    };
    form.onsubmit = event => {
        event.preventDefault();
        const selected = method.value as Method;
        const { model, member, station, side } = current;
        let html = '';
        const retained = retainedPortion();
        if (!canGenerate()) return;
        if (selected === 'stability') {
            const includeCuts = standalone || sourceWeek===4;
            html = renderStability(model, current.analysis, includeCuts ? current : undefined);
        }
        else if (selected === 'sections') {
            const stations = originalBeam ? workshopStations(originalBeam,model) : [];
            const names = new Map(stations.map(point=>[point.x,point.name]));
            html = renderCourseStatics(model, member, station, side, retained, false, true, names);
        }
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
            document.dispatchEvent(new Event('practice-solution'));
            restoreBody();
            const sectionMethod = selected === 'sections' || selected === 'force-superposition';
            attempt.hidden = true;
            const beam = sectionMethod ? beamIntervals(model,member) : undefined;
            let diagrams = '';
            if (beam) {
                const x = beam.offset+station*(position(model,member,1).x-position(model,member,0).x);
                diagrams = beamExpressions(model,member,station,side,beam)+criticalFigure(beam,{x,face:side})+
                    criticalSolution(beam,model.members.length===1?'x':'X')+criticalFigure(beam);
            }
            const guided = (!sourceWeek || sourceWeek <= 4) && (selected === 'stability' || sectionMethod);
            output.innerHTML = (guided ? '' : '<h3>' + methods[selected] + '</h3>') + html + diagrams;
            if (sectionMethod && !body.hidden) {
                const target = selected === 'sections' ? output.querySelector('[data-free-body-step]') : output.querySelector('.worked-table');
                if (target) {
                    body.before(bodyLocation);
                    target.after(body);
                    body.open = true;
                }
            }
            if (guided && selected === 'force-superposition') individualLoads(output,current,retained);
            if (guided) presentSteps(output,model);
            if (output.querySelector('[data-count-unavailable]')) status.textContent = 'Rigid-part count unavailable for this drawing.';
            else if (output.querySelector('[data-classification-only]')) status.textContent = 'Classification only. Reactions have not been calculated.';
            else status.textContent = guided ? '' : selected === 'stability' ? 'Solution for the current structure.' : 'Solution for the current drawing and section.';
        } else if ((current.analysis.degree ?? 0) > 0) {
            clear('This drawing is statically indeterminate (degree ' + current.analysis.degree +
                '). Its reactions or member forces require compatibility in addition to equilibrium. ' + unsupported(selected));
        } else clear(unsupported(selected));
    };
    return {
        retainedPortion,
        reset() {
            restoreBody();
            output.replaceChildren();
            status.textContent = '';
            attempt.hidden = true;
            signature = '';
        },
        usesSection: () => !portionField.hidden,
        focus() {
            host.open = true;
            if (!output.childElementCount && (!sourceWeek || sourceWeek<=4)) prepareAttempt(attempt,current,method.value,retainedPortion());
            // Keep the selected cut and its controls in view before the first attempt.
            const target = document.querySelector('.beam-activities:not([hidden])') ?? host;
            target.scrollIntoView({ block: 'start' });
            const choice = form.querySelector<HTMLElement>('[role=radio][aria-checked=true]');
            (summary?.change ?? choice ?? method).focus({ preventScroll: true });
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
            if (standalone) {
                // A numerical result alone does not establish that the current
                // cut can be solved using the equilibrium equations we teach.
                const sections = cut.analysis.status==='stable' && !cut.analysis.degree &&
                    !!courseStatics(cut.model,cut.member,cut.station,cut.side,retainedPortion());
                const available = new Set(['stability']);
                if (sections) available.add('sections');
                if (sections && cut.model.loads.length>1) available.add('force-superposition');
                for (const option of method.options) option.hidden = !available.has(option.value);
                if (!available.has(method.value)) method.value = sections ? 'sections' : 'stability';
                updateOptions();
            }
            summary?.update();
            const hadResult = output.childElementCount > 0;
            button.disabled = !canGenerate();
            clear(button.disabled ? cut.analysis.message : hadResult ? 'Drawing or cut changed. Generate a solution for the current state.' : '');
        },
    };
}
