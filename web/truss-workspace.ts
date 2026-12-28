import { drawingStorage, tabStorage, onTemporaryStorage } from './workspace-storage.js';
import { practiceTrussModel } from './practice-models.js';
import { practiceReturn } from './practice-return.js';
import { permittedMotion } from './permitted-motion.js';
import { trussToolLabel } from './workspace-icons.js';
import { freeDrawingHeader } from './free-drawing.js';
import { showChoices, symbolChoice } from './workspace-choices.js';
import { math } from './math.js';
import { signedMember, tensionSymbol, compressionSymbol } from './truss-notation.js';
import { courseColors, courseStroke, horizontalDimension, forceSymbol, openJoint, supportSymbol, symbolLabel } from './symbols.js';
import { analyseJoint, classifyTruss, forceAttempt } from './truss-study.js';
import { showTrussNavigation, arrangeTrussWorkspace, trussActivities, type TrussActivity } from './truss-navigation.js';
import { createLearningSession } from './learning-session.js';
import { checkDrawing, invalidateCheck, isolateForCheck } from './truss-check.js';
import { rectangle, rectangleCase, joint, solve, validate, hasHalfUnits, overlappingBars, exact, number } from './ideal-truss.js';
import type { Drawing, Joint } from './ideal-truss.js';
import { element as el, escapeHtml as esc, formatSectionResult, downloadJson } from './ui.js';
import { mountSandboxCourse, sandboxExample } from './sandbox-course.js';
import { trussLesson } from './truss-lesson.js';
import { mountTrussSolution } from './truss-sandbox-solution.js';
const courseLesson = sandboxExample(location.search);
const lessonName = courseLesson?.example.sandbox.id ?? null;
const preset = trussLesson(lessonName, new URLSearchParams(location.search));
const practiceId = new URLSearchParams(location.search).get('practice') ?? '';
const bankTruss = !courseLesson && practiceTrussModel(practiceId);
const trial=!!bankTruss && new URLSearchParams(location.search).has('try');
if (bankTruss) {
    preset.model=bankTruss;
    preset.key=(trial?'trial-':'bank-')+practiceId;
}
// A first attempt opens an unmarked truss. Only the worked example
// nominates a joint, a cut or the part to retain.
if (bankTruss && !trial) {
    if (['j3','j3-loaded'].includes(practiceId)) preset.joint='B';
    if (practiceId==='j8') preset.joint='A';
    if (practiceId==='j9') preset.joint='B';
    if (['t3','t5','t8','t9'].includes(practiceId)) preset.cut=6;
    if (practiceId==='t4') preset.cut=7.5;
    if (practiceId==='t6') preset.retained='A, B, L';
    if (practiceId==='t7') preset.retained='A, B';
}
const { model:starter, key:drawingKey } = preset;
const storage = starter ? 'cv2011-course-truss:' + drawingKey : 'cv2011-ideal-truss-v1';
type Event = {
    courseId: string;
    time: string;
    action: string;
    answer: string;
    drawing: Drawing;
};
showTrussNavigation('ideal-planar-truss');
document.body.classList.add('truss-workspace');
let drawingRevision = 0;
let pendingRecord: Promise<unknown> = Promise.resolve();
let drawing = starter ? structuredClone(starter) : rectangle();
onTemporaryStorage(()=>downloadJson('cv2011-truss.json',drawing));
let events: Event[] = [], chosen = preset.joint, tool = 'edit', start = '', predicted = false, revealed = false;
try {
    const saved = JSON.parse(drawingStorage.getItem(storage) || 'null');
    if (saved && !trial) {
        validate(saved.drawing);
        drawing = saved.drawing;
        events = Array.isArray(saved.events) ? saved.events : [];
    }
}
catch { /* An invalid saved drawing opens the example. */ }
el('workspace').innerHTML = `<header class="exercise-heading"><p class="course-reference">Week 02 · Planar trusses</p><h1>Ideal planar truss</h1></header>
<p class="exercise-intro">What holds a rectangular panel in shape? Compare the braced panel with the same panel after removing ${math('AC')} or rotating the roller at ${math('B')}. Can you construct the braced panel by adding one joint and two members to a triangle?</p>
<div class="modelbar"><button id="rectangle">Reset rectangle</button><button id="blank">Blank drawing</button><button id="diagonal">Remove ${math('AC')}</button><button id="rotate">Rotate roller ${math('B')}</button></div>
<div class="work-grid"><aside class="panel"><h2>Drawing tools</h2>
<select id="truss-tool" aria-label="Drawing tool"><option value="edit">Edit joint</option><option value="joint">Add joint</option><option value="bar">Connect two joints</option><option value="remove">Remove member</option></select><p id="hint" role="status"></p><form id="truss-add-joint" hidden><label><span>${math('x')} (m)</span><input id="truss-x" step="0.5" type="number" min="-1000" max="1000" required></label><label><span>${math('y')} (m)</span><input id="truss-y" step="0.5" type="number" min="-1000" max="1000" required></label><button>Add joint</button></form>
<form id="truss-connect" hidden><label>First joint<select id="bar-start" required></select></label><label>Second joint<select id="bar-end" required></select></label><button>Connect joints</button></form><div id="inspector"></div></aside>
<section class="canvas-column panel"><svg id="truss-canvas" viewBox="0 0 600 360" aria-label="Ideal truss drawing" style="width:100%;touch-action:manipulation"></svg><p class="truss-axis-key">${math('+x')} right · ${math('+y')} up</p></section>
<section class="panel"><h2>Predict the response</h2><form id="prediction"><label>Member idealisation <select name="ideal" required><option value="">Choose</option><option>Two-force member</option><option>Member carrying bending moment</option></select></label>
<label>Count ${math("m+r-2j")} <input name="count" type="number" required></label>
<label>Stability <select name="state" required><option value="">Choose</option><option>Stable and determinate</option><option>Stable and indeterminate</option><option>Mechanism</option></select></label>
<label>Permitted joint motion <input name="motion" required></label><button>Record prediction</button></form><p id="feedback" role="status"></p><button id="reveal" disabled>Reveal equilibrium</button></section></div>
<section id="response" class="panel" hidden></section><section id="history" class="panel" hidden></section><section id="insights-panel" class="panel" hidden></section>`;
// Compare edits with the loading in the problem the student opened.
const referenceDrawing = starter;
const courseGuide = mountSandboxCourse(referenceDrawing);
if (courseLesson && starter) {
    el('workspace').querySelector('h1')!.textContent = preset.practice?.title ?? courseLesson.example.title;
    el('workspace').querySelector('.course-reference')!.textContent =
        'Week ' + String(courseGuide.place?.week ?? courseLesson.week).padStart(2, '0') + ' · ' + (lessonName === 'truss-virtual-work' ? 'Virtual work' : courseLesson.week === 3 ? 'Method of sections' : 'Planar trusses');
    el('workspace').querySelector<HTMLElement>('.exercise-intro')!.hidden = true;
    el('rectangle').textContent = 'Restart lesson example';
}
const methodPanel = document.createElement('section');
el('response').before(methodPanel);
const useActivities = !courseLesson || courseLesson.week<=4;
const trussSolution = mountTrussSolution(methodPanel, lessonName === 'truss-virtual-work',
    { ...preset, useActivities, guided: !!courseLesson && courseLesson.week <= 4,
        // The point load at C belongs to the right triangle.
        connection:bankTruss && practiceId==='t7' ? {pin:'C', parts:['AB','CDE']} : undefined,
        initialCentre:!trial && bankTruss && ['t3','t8'].includes(practiceId)?'B':!trial && bankTruss && practiceId==='t7'?'C':undefined,
        checkStability: (lessonName === 'braced-truss' && !preset.practice) || (!!bankTruss && ['j1','s2','s2-flat'].includes(practiceId)) },
    method => record('reveal', 'Generated solution · ' + method), motionFigure);
arrangeTrussWorkspace(courseGuide,useActivities);
let activity: TrussActivity = 'model';
// A lesson can nominate a joint for analysis without opening its editor.
let editingJoint = false;
const grid = document.querySelector<HTMLElement>('.work-grid')!;
const analysisView = document.createElement('aside');
analysisView.className = 'truss-analysis';
const jointControl = document.createElement('label');
jointControl.className = 'inspect-joint';
jointControl.innerHTML = 'Joint <select id="inspect-joint"></select>';
const attempt = document.createElement('div');
attempt.className = 'beam-attempt truss-attempt';
const stabilityPanel = document.createElement('section');
const activities = useActivities ? trussActivities(grid,showActivity) : undefined;
if (useActivities) {
    grid.append(analysisView);
    const tools = document.createElement('div');
    tools.className = 'truss-drawing-tools';
    tools.append(el('truss-tool'));
    el('truss-model').prepend(tools);
    el('truss-tools').querySelector('h2')!.remove();
    el('truss-canvas').before(jointControl);
    methodPanel.querySelector('form > button')!.before(attempt);
    stabilityPanel.className = 'truss-classification';
    stabilityPanel.innerHTML = '<h3>Stability prediction</h3>';
    const prediction = document.querySelector<HTMLElement>('.truss-prediction')!;
    el('truss-model').append(stabilityPanel);
    stabilityPanel.append(prediction,el('response'));
    el('inspect-joint').onchange = ()=>{
        chosen = el<HTMLSelectElement>('inspect-joint').value;
        paint();
    };
}
function showActivity(next:TrussActivity) {
    activity = next;
    choosingCentre = false;
    editingJoint = false;
    // Selecting a joint in a calculation must never add or delete a bar.
    tool = mode.value = next==='model' && !drawing.joints.length ? 'joint' : 'edit';
    start = '';
    if (next!=='solve') trussSolution.clear();
    // Analysing exposes the answer. A later prediction for this exact
    // drawing must be recorded as assisted, even without a worked solution.
    if (next==='analyse' && drawing.joints.length) record('reveal','Truss analysis');
    paint();
}
function updateActivity() {
    if (!useActivities) return;
    const modelling = activity==='model', solving = activity==='solve';
    const method = methodPanel.querySelector<HTMLSelectElement>('[name=method]')!.value;
    el('truss-tools').hidden = !modelling;
    el('truss-tools').classList.toggle('editing-joint',editingJoint);
    el('truss-model').classList.toggle('drawing-truss',modelling);
    methodPanel.hidden = !solving;
    stabilityPanel.hidden = !solving || method!=='stability';
    analysisView.hidden = activity!=='analyse';
    jointControl.hidden = modelling || solving && method!=='joints' || !drawing.joints.length;
    showChoices(mode,'Drawing tool',trussToolLabel);
    const select = el<HTMLSelectElement>('inspect-joint');
    select.replaceChildren(...drawing.joints.map(j=>new Option(j.id,j.id,false,j.id===chosen)));
    if (!jointControl.hidden) showChoices(select,'Joint',symbolChoice);
    for (const line of svg.querySelectorAll<SVGLineElement>('[data-member]')) delete line.dataset.state;
    if (!stabilityPanel.hidden) {
        showChoices(el('prediction').querySelector<HTMLSelectElement>('[name=ideal]')!,'Member idealisation');
        showChoices(el('prediction').querySelector<HTMLSelectElement>('[name=state]')!,'Stability');
    }
    if (solving) forceAttempt(attempt,drawing,method,chosen,trussSolution.section());
    else attempt.replaceChildren();
    if (analysisView.hidden) return;
    if (!drawing.joints.length) {
        analysisView.textContent = 'Add joints and members in Model.';
        return;
    }
    const result = solve(drawing);
    analysisView.innerHTML = classifyTruss(drawing,result);
    if (result.motions.length) {
        const motion = trussMotion(result.motions[0]);
        if (motion) {
            svg.querySelector('[data-joint-selection]')?.remove();
            svg.insertAdjacentHTML('beforeend',motion.markup);
            const family = rectangleCase(drawing);
            const reason = family==='horizontal' ?
                'The roller reaction at '+math('B')+' passes through '+math('A')+'. It cannot resist rotation about '+math('A')+'.' :
                family==='unbraced' ? 'The top chord can move sideways. Which diagonal would prevent this motion?' :
                result.columns.length===2*drawing.joints.length ?
                    'The count is zero, yet the restraint directions and member geometry allow motion.' :
                    'Which member or restraint would prevent this motion?';
            const name = family==='unbraced' ? 'Internal mechanism' : motion.name;
            analysisView.innerHTML += '<h3>'+name+'</h3><p>The dashed outline shows one exaggerated motion. The arrows show the direction in which each joint can start to move.</p><p>'+reason+'</p>';
        }
        return;
    }
    if (!result.forces) {
        analysisView.innerHTML += '<p>Equilibrium alone cannot determine the member forces.</p>';
        return;
    }
    for (const [index,line] of svg.querySelectorAll<SVGLineElement>('[data-member]').entries()) {
        const sign = result.forces[index].coefficient.n;
        line.dataset.state = sign>0n ? 'tension' : sign<0n ? 'compression' : 'zero';
    }
    analysisView.innerHTML += '<div class="truss-key"><span>Tension '+math(tensionSymbol)+'</span><span>Compression '+
        math(compressionSymbol)+'</span><span>Zero</span></div>'+analyseJoint(drawing,result,chosen);
}

const session = createLearningSession({ exercise: 'ideal_planar_truss', notify: message => { el('hint').textContent = message; }, onConnectionChange: () => session.updateStatus() });
session.updateStatus();
el('instructor').onclick = async () => { await pendingRecord; el('insights-panel').hidden = false; await session.renderInsights(); el('insights-panel').scrollIntoView(); };
const svg = document.querySelector<SVGSVGElement>('#truss-canvas')!;
const persist = () => drawingStorage.setItem(storage, JSON.stringify({ drawing, events }));
trussSolution.update(drawing);
courseGuide.update(drawing);
if (courseGuide.reference) {
    const { trigger } = courseGuide.reference;
    methodPanel.append(trigger);
    if (referenceDrawing) trigger.addEventListener('click',()=>record('reveal','Original worked solution',referenceDrawing));
} else {
    const reference = courseGuide.host.querySelector<HTMLDetailsElement>('details.sandbox-course-reference');
    if (referenceDrawing && reference) reference.ontoggle = () => {
        if (reference.open) record('reveal','Original worked solution',referenceDrawing);
    };
}
function record(action: string, answer: string, model = drawing) {
    events.push({ courseId: session.courseId, time: new Date().toISOString(), action, answer, drawing: structuredClone(model) });
    persist();
    const snapshot = structuredClone(model);
    pendingRecord = session.record({ model: snapshot, section: 0, step: 'ideal_planar_truss', side: '', hintUsed: false, solutionRevealed: action === 'reveal' || action === 'assisted retry' }, action === 'first prediction' ? 'first_prediction' : action === 'assisted retry' ? 'retry' : action, answer, '', pendingRecord).catch(error => { el('hint').textContent = String(error); });
}
function change(edit: (copy: Drawing) => void, selectAfter?: string, reset = false) {
    try {
        const copy = structuredClone(drawing);
        edit(copy);
        validate(copy);
        // Older saved drawings may need several edits to remove all overlaps.
        const existing = overlappingBars(drawing);
        for (const conflict of overlappingBars(copy)) {
            if (!existing.has(conflict)) throw Error(conflict + '. Connect adjacent joints instead.');
        }
        drawingRevision++;
        invalidateCheck();
        drawing = copy;
        courseGuide.update(drawing);
        trussSolution.update(drawing,reset);
        activities?.pending(false);
        if (selectAfter) chosen = selectAfter;
        predicted = false;
        revealed = false;
        start = '';
        el<HTMLFormElement>('prediction').reset();
        el('response').hidden = true;
        el('history').hidden = true;
        el('feedback').textContent = '';
        el<HTMLButtonElement>('reveal').disabled = true;
        persist();
        paint();
        return true;
    }
    catch (error) {
        el('hint').textContent = String(error);
        return false;
    }
}
const mode = el<HTMLSelectElement>('truss-tool');
if (!courseLesson && !drawing.joints.length) tool = mode.value = 'joint';
mode.onchange = () => { tool = mode.value; editingJoint = false; start = ''; paint(); };
function addJoint(x: number, y: number) {
    const id = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find(letter => !drawing.joints.some(j => j.id === letter));
    if (!id) { el('hint').textContent = 'All joint letters are in use.'; return false; }
    if (!change(copy => copy.joints.push(joint(id, x, y)), id)) return false;
    el('hint').innerHTML = `Added joint ${math(id)} at ${math(`(${x},${y})\\,\\mathrm{m}`)}.`;
    return true;
}
function connectJoints(a: string, b: string) {
    if (!change(copy => copy.bars.push([a, b]))) return false;
    el('hint').innerHTML = `Connected joints ${math(a)} and ${math(b)}.`;
    return true;
}
el<HTMLFormElement>('truss-add-joint').onsubmit = event => {
    event.preventDefault();
    const x = el<HTMLInputElement>('truss-x'), y = el<HTMLInputElement>('truss-y');
    if (addJoint(x.valueAsNumber, y.valueAsNumber)) { x.focus(); x.select(); }
};
el<HTMLFormElement>('truss-connect').onsubmit = event => {
    event.preventDefault();
    if (connectJoints(el<HTMLSelectElement>('bar-start').value, el<HTMLSelectElement>('bar-end').value))
        document.querySelector<HTMLElement>('#bar-start + .workspace-choices [tabindex="0"]')?.focus();
};
el<HTMLSelectElement>('bar-start').onchange = event => { start = (event.target as HTMLSelectElement).value; };
function coordinates() {
    const xs = drawing.joints.map(j => j.x), ys = drawing.joints.map(j => j.y);
    const left = Math.min(0, ...xs), right = Math.max(4, ...xs), bottom = Math.min(0, ...ys), top = Math.max(3, ...ys);
    const s = Math.min(440 / (right - left), 220 / (top - bottom));
    return { s, left, top, x: (n: number) => 80 + (n - left) * s, y: (n: number) => 65 + (top - n) * s };
}
function arrow(x: number, y: number, dx: number, dy: number, label: string, color = courseColors.force, fromJoint = true, shaft = 34) {
    const length = Math.hypot(dx, dy);
    if (!length)
        return '';
    // For compression the arrowhead lies at the joint. Keep both the
    // shaft and the label on the side occupied by the actual member.
    const reach = (fromJoint ? 1 : -1) * (Math.max(shaft,18) + 5);
    const ex = x + reach * dx / length, ey = y - reach * dy / length;
    return forceSymbol(x,y,dx,dy,color,'',shaft,5,fromJoint) +
        `<text x="${ex + (ex < x ? -5 : 5)}" y="${ey + (ey < y ? -6 : 6)}" text-anchor="${ex < x ? 'end' : 'start'}" class="truss-force-value" font-size="13">${symbolLabel(label)}</text>`;
}
// Keep external arrows on the less crowded side of the line of action.
function outward(point: Joint, dx: number, dy: number) {
    const neighbours = drawing.bars.filter(pair => pair.includes(point.id))
        .map(pair => drawing.joints.find(j => j.id === (pair[0] === point.id ? pair[1] : pair[0]))!);
    const projections = neighbours.map(j => {
        const x = j.x - point.x, y = j.y - point.y;
        return (dx*x + dy*y) / Math.hypot(x,y);
    });
    return Math.max(0,...projections) <= -Math.min(0,...projections);
}
let choosingCentre = false;
const cutTools = document.createElement('div');
cutTools.className = 'section-selection';
cutTools.hidden = true;
const keepTool = document.createElement('button');
const centreTool = document.createElement('button');
keepTool.type = centreTool.type = 'button';
keepTool.textContent = 'Retained joints';
centreTool.textContent = 'Moment centre';
keepTool.onclick = () => { choosingCentre = false; previewCut(); };
centreTool.onclick = () => { choosingCentre = true; previewCut(); };
cutTools.append(keepTool,centreTool);
svg.before(cutTools);
const cutCaption = document.createElement('p');
cutCaption.setAttribute('aria-live','polite');
cutCaption.className = 'cut-preview';
const intersections=document.createElement('div');
intersections.className='section-selection';
intersections.hidden=true;
svg.after(cutCaption,intersections);
methodPanel.addEventListener('input',event=>{
    if (attempt.contains(event.target as Node) || stabilityPanel.contains(event.target as Node)) return;
    if ((event.target as HTMLInputElement).name === 'axis' || (event.target as HTMLInputElement).name === 'method')
        choosingCentre = false;
    previewCut();
    updateActivity();
});
function previewCut() {
    const previousView = svg.querySelector('[data-cut-preview]')?.getAttribute('data-original-view');
    if (previousView) svg.setAttribute('viewBox',previousView);
    svg.querySelector('[data-cut-preview]')?.remove();
    const section = useActivities && activity!=='solve' ? undefined : trussSolution.section();
    cutTools.hidden = !useActivities || section?.direction !== 'joints';
    keepTool.setAttribute('aria-pressed',String(!choosingCentre));
    centreTool.setAttribute('aria-pressed',String(choosingCentre));
    for (const target of svg.querySelectorAll<SVGElement>('[data-node]')) {
        const id = target.dataset.node!;
        const retaining = !cutTools.hidden && !choosingCentre;
        if (section && useActivities) {
            target.setAttribute('aria-pressed',String(retaining ? section.keep.has(id) : section.centre === id));
            target.setAttribute('aria-label',retaining ? 'Retain joint '+id : 'Take moments about '+id);
        } else {
            target.removeAttribute('aria-pressed');
            target.setAttribute('aria-label','Joint '+id);
        }
    }
    const marker = svg.querySelector<SVGElement>('[data-joint-selection]');
    if (marker) marker.style.display = section ? 'none' : '';
    const crossing: string[] = [];
    for (const line of svg.querySelectorAll<SVGLineElement>('[data-member]')) {
        delete line.dataset.region;
        if (!section) continue;
        const [a,b] = line.dataset.member!;
        const first = section.keep.has(a), second = section.keep.has(b);
        line.dataset.region = first !== second ? 'cut' : first ? 'kept' : 'other';
        if (first !== second) crossing.push(a+b);
    }
    intersections.replaceChildren();
    intersections.hidden = !section?.intersections.length;
    cutCaption.hidden = !section;
    if (!section) return;
    const {direction,station,keep,centre} = section;
    for (const item of section.intersections) {
        const button=document.createElement('button');
        button.type='button';
        button.dataset.intersection=item.key;
        button.setAttribute('aria-pressed',String(centre===item.key));
        button.innerHTML='Intersect '+math(item.lines[0])+' and '+math(item.lines[1]);
        button.onclick=()=>trussSolution.pickSectionJoint(item.key,true);
        intersections.append(button);
    }
    const construction=section.intersections.find(item=>item.key===centre);
    const c = coordinates(), point = construction?.point ?? drawing.joints.find(j=>j.id===centre);
    if (!point) return;
    const xs = drawing.joints.map(j=>c.x(j.x)), ys = drawing.joints.map(j=>c.y(j.y));
    const ends = direction === 'x' ?
        `x1="${c.x(station)}" x2="${c.x(station)}" y1="${Math.min(...ys)-12}" y2="${Math.max(...ys)+12}"` :
        `y1="${c.y(station)}" y2="${c.y(station)}" x1="${Math.min(...xs)-12}" x2="${Math.max(...xs)+12}"`;
    const cutLine = direction === 'joints' ? '' : `<line ${ends} stroke-dasharray="5 4"/>`;
    const dots = direction === 'joints' ? drawing.joints.filter(j=>keep.has(j.id)).map(j=>
        `<circle cx="${c.x(j.x)}" cy="${c.y(j.y)}" r="3" fill="var(--figure-force)" stroke="none"/>`).join('') : '';
    const extensions = construction?.lines.map(line => {
        const endpoints = drawing.joints.filter(node=>line.includes(node.id));
        const distance = (p: Joint) => Math.hypot(p.x-point.x,p.y-point.y);
        const nearest = endpoints.sort((a,b)=>distance(a)-distance(b))[0];
        return `<line x1="${c.x(nearest.x)}" y1="${c.y(nearest.y)}" x2="${c.x(point.x)}" y2="${c.y(point.y)}" stroke-dasharray="5 4"/>`;
    }).join('') ?? '';
    svg.insertAdjacentHTML('beforeend', `<g data-cut-preview pointer-events="none" fill="none" stroke="var(--accent)" stroke-width="1.7">
        ${dots}${cutLine}${extensions}<circle cx="${c.x(point.x)}" cy="${c.y(point.y)}" r="10"/></g>`);
    // On a centre change the model is already painted. Include the new
    // construction in the viewport without resetting the student's edits.
    if (construction && svg.querySelector('.truss-dimensions')) {
        const bounds=svg.getBBox(), margin=17;
        svg.querySelector('[data-cut-preview]')!.setAttribute('data-original-view',svg.getAttribute('viewBox')!);
        svg.setAttribute('viewBox',[bounds.x-margin,bounds.y-margin,bounds.width+2*margin,bounds.height+2*margin].join(' '));
    }
    cutCaption.innerHTML = 'Retain '+math([...keep].join(', '))+' · '+
        (crossing.length ? 'Cut '+math(crossing.join(', ')) : 'No members cut')+' · Moments about '+math(point.id)
        +(construction?' '+math('('+Number(point.x.toFixed(3))+', '+Number(point.y.toFixed(3))+')')+' m':'');
}
function paint() {
    // Rebuilding the inspector discards any unapplied fields.
    if (trussSolution.discardDraft()) {
        activities?.pending(false);
        el('feedback').textContent = '';
    }
    el('prediction').querySelector('button')!.disabled = false;
    if (!drawing.joints.some(j => j.id === chosen)) {
        chosen = drawing.joints[0]?.id || '';
        editingJoint = false;
    }
    if (useActivities || courseLesson && lessonName !== 'truss-virtual-work') trussSolution.focusJoint(chosen);
    courseGuide.selectJoint(chosen);
    const c = coordinates(), find = (id: string) => drawing.joints.find(j => j.id === id)!;
    const showJoint = !useActivities || activity!=='model' || editingJoint;
    const highlight = tool==='bar' ? start : showJoint ? chosen : '';
    const largestLoad = Math.max(1,...drawing.joints.map(j => Math.hypot(j.fx,j.fy)));
    const compact = drawing.joints.length > 9;
    const lowerChord = Math.min(...drawing.joints.map(point => point.y));
    const rightEdge = Math.max(...drawing.joints.map(point => point.x));
    const rightWall = drawing.joints.some(p => p.x === rightEdge && p.support === 'roller' && !p.ry);
    svg.innerHTML = drawing.bars.map(([a, b]) => {
        const p = find(a), q = find(b);
        const ends = `x1="${c.x(p.x)}" y1="${c.y(p.y)}" x2="${c.x(q.x)}" y2="${c.y(q.y)}"`;
        return `<line data-member="${a}${b}" ${ends} stroke="${courseColors.member}" stroke-width="${courseStroke.member}"/>
            <line data-edge="${a}${b}" ${ends} stroke="transparent" stroke-width="10" pointer-events="stroke"/>`;
    }).join('') + drawing.joints.map(j => {
        const x = c.x(j.x), y = c.y(j.y);
        // A pin above the wall roller bears on the same wall. Drawing
        // it below the joint would cover the vertical end member.
        const wall = rightWall && j.x === rightEdge && (j.support === 'pin' || (j.support === 'roller' && !j.ry));
        const rotation = wall ? -90 : j.support === 'roller' ? Math.atan2(j.rx,j.ry)*180/Math.PI : 0;
        const support = j.support === 'free' ? '' : supportSymbol(j.support,x,y,rotation);
        // Keep the full interaction target even when the joint is drawn to scale.
        const selected = j.id === highlight ? `<circle data-joint-selection cx="${x}" cy="${y}" r="10" fill="none" stroke-dasharray="13 3" stroke="${courseColors.reaction}" stroke-width="2"/>` : '';
        const right = x > 300 && j.fx <= 0 && !wall;
        const below = j.y === lowerChord && (j.support === 'free' && !j.fy || wall && activity!=='analyse');
        const coordinates = editingJoint && activity==='model' && chosen===j.id
            ? `<tspan font-size="85%">(${j.x}, ${j.y}) m</tspan>` : '';
        const label = `<text data-joint-label="${j.id}" x="${below ? x : x + (right ? 12 : -12)}" y="${below ? y+38 : y-(wall ? 28 : 13)}" text-anchor="${below ? 'middle' : right ? 'start' : 'end'}" font-size="17">${symbolLabel(j.id)}${coordinates}</text>`;
        const shaft = 56 * Math.hypot(j.fx,j.fy) / largestLoad;
        const loadLabel = formatSectionResult(Math.hypot(j.fx,j.fy)) + ' kN';
        // Put the chord labels outside the web. A downward point load
        // needs room for its shaft and value to the right of the letter.
        const upper = j.y === c.top;
        const lower = j.y === lowerChord && j.support === 'free';
        const outside = x > 300 ? 1 : -1;
        const labelX = upper ? x : lower ? x - (j.fy ? 15 : 0) : x + outside * 18;
        const labelY = upper ? y - 13 : lower ? y + 21 : j.support === 'free' ? y + 5 : y - 9;
        const compactLabel = `<text data-joint-label="${j.id}" x="${labelX}" y="${labelY}"
            font-size="16" text-anchor="middle" style="paint-order:stroke;stroke:white;stroke-width:3px">${symbolLabel(j.id)}</text>`;
        return support + selected + arrow(x,y,j.fx,j.fy,loadLabel,courseColors.force,outward(j,j.fx,j.fy),shaft) +
            openJoint(x,y) + (compact ? compactLabel : label) + `<circle data-node="${j.id}" cx="${x}" cy="${y}" r="12" fill="transparent" tabindex="0" role="button" aria-label="Joint ${j.id}"/>`;
    }).join('');
    previewCut();
    updateActivity();
    // Fit the drawing including the actual load labels. Keep the complete
    // grid available while placing joints so new points can extend the span.
    const crowdedAxes: ('x'|'y')[] = [];
    if (tool!=='joint' && drawing.joints.length>1) {
        const bounds = svg.getBBox();
        // Dimension panel spacings outside the labels, supports and arrows.
        const chain = (axis:'x'|'y', baseline:number) => {
            const stations = [...new Set(drawing.joints.map(j=>j[axis]))].sort((a,b)=>a-b);
            const along = (value:number) => axis==='x' ? c.x(value) : -c.y(value);
            let markup = '';
            for (let i=1; i<stations.length; i++) {
                const a = stations[i-1], b = stations[i], label = formatSectionResult(b-a)+' m';
                if (along(b)-along(a)<13*label.length+8) {
                    crowdedAxes.push(axis);
                    return '';
                }
                markup += horizontalDimension(along(a),along(b),baseline,label);
            }
            return markup;
        };
        const horizontal = chain('x',bounds.y+bounds.height+34);
        const vertical = chain('y',bounds.x-16);
        svg.insertAdjacentHTML('beforeend',`<g class="truss-dimensions" pointer-events="none">
            ${horizontal}<g transform="rotate(-90)">${vertical}</g></g>`);
    }
    const inclined = drawing.joints.filter(j=>j.fx && j.fy);
    const key = document.querySelector<HTMLElement>('.truss-axis-key')!;
    const notes = inclined.map(j=>
        math('P_{'+j.id+'}=('+j.fx+','+j.fy+')\\,\\mathrm{kN}'));
    // Keep the actual panel dimensions available even when a short bay
    // leaves no space for its label on the dimension line.
    for (const axis of crowdedAxes) {
        const stations = [...new Set(drawing.joints.map(j=>j[axis]))].sort((a,b)=>a-b);
        const spacings = stations.slice(1).map((value,i)=>formatSectionResult(value-stations[i]));
        notes.push((axis==='x' ? 'Left to right ' : 'Bottom to top ')+
            spacings.map(length=>math(length+'\\,\\mathrm{m}')).join(', '));
    }
    key.innerHTML = notes.join(' · ');
    key.hidden = !notes.length;
    const bounds = svg.getBBox();
    const margin = 17;
    const view = [bounds.x-margin, bounds.y-margin, bounds.width+2*margin, bounds.height+2*margin];
    svg.setAttribute('viewBox', tool === 'joint' || drawing.joints.length < 2 ? '0 0 600 360' : view.join(' '));
    const ac = drawing.bars.some(([a, b]) => [a, b].sort().join('') === 'AC');
    const panel = rectangle();
    const showShortcuts = drawing.joints.length === panel.joints.length && panel.joints.every(joint => {
        const match = find(joint.id);
        return match?.x === joint.x && match.y === joint.y;
    });
    el('diagonal').hidden = el('rotate').hidden = !showShortcuts;
    el('diagonal').innerHTML = (ac ? 'Remove ' : 'Add ')+math('AC');
    el<HTMLButtonElement>('diagonal').disabled = !find('A') || !find('C');
    el<HTMLButtonElement>('rotate').disabled = find('B')?.support !== 'roller';
    el('hint').textContent = tool === 'bar' ? (start ? 'Select the second joint.' : 'Select the first joint.') : tool === 'remove' ? 'Click a member to remove it.' : '';
    const conflict = overlappingBars(drawing).values().next().value;
    if (conflict) el('hint').textContent = conflict + '. Remove the overlapping member.';
    if (useActivities && tool==='edit' && !editingJoint)
        el('hint').textContent = drawing.joints.length ? 'Select a joint to edit its position, loads or support.' : 'Choose Add joint to start drawing.';
    el('truss-add-joint').hidden = tool !== 'joint';
    el('truss-connect').hidden = tool !== 'bar';
    if (tool === 'joint') el('hint').textContent = 'Enter coordinates in steps of 0.5 m or select a point on the drawing.';
    if (tool === 'bar') {
        const options = '<option value="">Choose a joint</option>' + drawing.joints.map(j => `<option>${j.id}</option>`).join('');
        for (const id of ['bar-start', 'bar-end']) el(id).innerHTML = options;
        el<HTMLSelectElement>('bar-start').value = start;
        showChoices(el('bar-start'),'First joint',symbolChoice);
        showChoices(el('bar-end'),'Second joint',symbolChoice);
        el('hint').innerHTML = start ? 'From '+math(start)+', select the second joint.' : 'Select two joints to connect them.';
    }
    if (tool !== 'edit') { el('inspector').replaceChildren(); return; }
    const j = find(chosen);
    const jointFields = [
        math('x')+' (m)', math('y')+' (m)', 'Load '+math('F_x')+' (kN)', 'Load '+math('F_y')+' (kN)',
        'Roller reaction direction '+math('x'), 'Roller reaction direction '+math('y'),
    ];
    el('inspector').innerHTML = j ? `<form id="joint-edit"><label class="joint-list">Joint <select id="choose">${drawing.joints.map(v => '<option ' + (v.id === chosen ? 'selected' : '') + '>' + v.id + '</option>').join('')}</select></label>` +
        (['x', 'y', 'fx', 'fy', 'rx', 'ry'] as const).map((k, i) => `<label><span>${jointFields[i]}</span><input type="number" name="${k}" step="${i < 4 ? 0.5 : 1}" required value="${j[k]}"></label>`).join('') +
        `<label>Support <select name="support">${['free', 'pin', 'roller'].map(s => '<option ' + (s === j.support ? 'selected' : '') + '>' + s + '</option>').join('')}</select></label><button>Apply joint edits</button></form><p class="small">Use increments of 0.5 m or 0.5 kN.</p><button id="delete-joint">Delete joint</button>` : '';
    if (!j)
        return;
    if (useActivities) {
        const heading = document.createElement('div');
        heading.className = 'joint-heading';
        heading.innerHTML = '<h3>Joint '+math(j.id)+'</h3><button type="button" aria-label="Close joint editor">×</button>';
        heading.querySelector('button')!.onclick = ()=>{
            editingJoint = false;
            paint();
            svg.querySelector<SVGElement>('[data-node="'+chosen+'"]')?.focus({preventScroll:true});
        };
        el('joint-edit').before(heading);
    }
    const support = el('joint-edit').querySelector<HTMLSelectElement>('[name=support]')!;
    function showRollerDirection() {
        for (const field of el('joint-edit').querySelectorAll<HTMLInputElement>('[name=rx], [name=ry]'))
            field.closest('label')!.hidden = support.value !== 'roller';
    }
    showChoices(el('choose'),'Joint',symbolChoice);
    showChoices(support,'Support',['Free','Pin','Roller']);
    support.onchange = showRollerDirection;
    showRollerDirection();
    el<HTMLSelectElement>('choose').onchange = e => { chosen = (e.target as HTMLSelectElement).value; editingJoint = true; paint(); };
    el<HTMLFormElement>('joint-edit').oninput = e => {
        if ((e.target as HTMLElement).id === 'choose')
            return;
        drawingRevision++;
        invalidateCheck();
        predicted = false;
        revealed = false;
        el('response').hidden = true;
        el<HTMLButtonElement>('reveal').disabled = true;
        el('prediction').querySelector('button')!.disabled = true;
        trussSolution.beginDraft();
        activities?.pending(true);
        el('hint').textContent = 'Apply the joint edits before continuing.';
        el('history').hidden = true;
        el('feedback').textContent = 'Apply the joint edits before predicting.';
    };
    el<HTMLFormElement>('joint-edit').onsubmit = e => {
        e.preventDefault();
        const data = new FormData(e.currentTarget as HTMLFormElement);
        change(copy => {
            const v = copy.joints.find(p => p.id === chosen)!;
            for (const key of ['x', 'y', 'fx', 'fy', 'rx', 'ry'] as const)
                v[key] = Number(data.get(key));
            v.support = data.get('support') as Joint['support'];
        });
    };
    el('delete-joint').onclick = () => change(copy => { copy.joints = copy.joints.filter(v => v.id !== chosen); copy.bars = copy.bars.filter(b => !b.includes(chosen)); });
}
// The same joint targets work with a pointer or the keyboard. Repainting
// replaces the SVG nodes, so restore focus to the new target afterwards.
svg.onkeydown = event => {
    const target = (event.target as Element).closest<SVGElement>('[data-node]');
    if (!target || !['Enter',' '].includes(event.key)) return;
    event.preventDefault();
    target.dispatchEvent(new MouseEvent('click',{bubbles:true}));
    svg.querySelector<SVGElement>('[data-node="'+target.dataset.node+'"]')?.focus({preventScroll:true});
};
svg.onclick = e => {
    const target = e.target as SVGElement;
    const node = target.getAttribute('data-node') ?? target.closest('[data-joint-label]')?.getAttribute('data-joint-label');
    const edge = target.getAttribute('data-edge');
    if (tool === 'joint') {
        if (node)
            return;
        const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse()), c = coordinates();
        const snap = (value: number) => Math.round(2*value)/2;
        addJoint(snap((point.x - 80) / c.s + c.left), snap(c.top - (point.y - 65) / c.s));
    }
    else if (tool === 'bar' && node) {
        if (!start) {
            start = node;
            paint();
        }
        else
            connectJoints(start, node);
    }
    else if (tool === 'remove' && edge)
        change(copy => { copy.bars = copy.bars.filter(pair => pair.join('') !== edge); });
    else if (node) {
        if (activity==='solve' && methodPanel.querySelector<HTMLSelectElement>('[name=method]')!.value==='sections') {
            trussSolution.pickSectionJoint(node,choosingCentre);
            return;
        }
        chosen = node;
        editingJoint = activity==='model' && tool==='edit';
        paint();
    } else if (editingJoint && !el<HTMLFormElement>('joint-edit').querySelector('input:invalid') &&
            !document.querySelector('[data-activity=solve]:disabled')) {
        editingJoint = false;
        paint();
    }
};
if (!courseLesson) {
    document.body.classList.add('free-drawing');
    const header = document.querySelector<HTMLElement>('.exercise-heading')!;
    header.querySelector('.course-reference')!.remove();
    document.querySelector('.exercise-intro')!.remove();
    const replaceDrawing = (next: Drawing) => {
        activity = 'model';
        activities!.select(activity);
        editingJoint = false;
        tool = mode.value = next.joints.length ? 'edit' : 'joint';
        return change(copy=>Object.assign(copy,next),next.joints[0]?.id,true);
    };
    freeDrawingHeader({
        kind:'truss', heading:header.querySelector('h1')!, storage,
        actions:header.querySelector<HTMLElement>('.workspace-actions')!,
        commands:el('blank').parentElement!,
        read:()=>drawing, empty:()=>!drawing.joints.length,
        start:()=>replaceDrawing({kind:'ideal-planar-truss',joints:[],bars:[]}),
        preset:el('rectangle'),
        restore:replaceDrawing,
    });
    if(bankTruss) {
        el('rectangle').textContent='Restart problem';
        practiceReturn(practiceId,grid,()=>replaceDrawing(structuredClone(bankTruss)));
    }
    el('blank').hidden = true;
} else el('blank').onclick = () => change(copy => { copy.joints = []; copy.bars = []; });
el('rectangle').onclick = () => {
    editingJoint = false;
    change(copy => Object.assign(copy, starter ? structuredClone(starter) : rectangle()), preset.joint, true);
};
el('diagonal').onclick = () => change(copy => {
    const i = copy.bars.findIndex(pair => [...pair].sort().join('') === 'AC');
    if (i < 0)
        copy.bars.push(['A', 'C']);
    else
        copy.bars.splice(i, 1);
});
el('rotate').onclick = () => change(copy => { const b = copy.joints.find(j => j.id === 'B')!; [b.rx, b.ry] = b.rx === 0 ? [1, 0] : [0, 1]; });
el<HTMLFormElement>('prediction').onsubmit = e => {
    e.preventDefault();
    if (!drawing.joints.length) {
        el('feedback').textContent = 'Add a joint before predicting.';
        return;
    }
    const data = Object.fromEntries(new FormData(e.currentTarget as HTMLFormElement));
    let result: ReturnType<typeof solve>;
    try {
        result = solve(drawing);
    }
    catch (error) {
        el('feedback').textContent = String(error);
        return;
    }
    const count = result.columns.length - 2 * drawing.joints.length;
    const state = result.motions.length ? 'Mechanism' : result.redundancy ? 'Stable and indeterminate' : 'Stable and determinate';
    const prior = events.filter(event => event.courseId === session.courseId && JSON.stringify(event.drawing) === JSON.stringify(drawing));
    record(prior.some(event => event.action === 'reveal') ? 'assisted retry' : prior.length ? 'retry' : 'first prediction', JSON.stringify(data));
    predicted = true;
    el<HTMLButtonElement>('reveal').disabled = false;
    el('feedback').textContent = [data.ideal === 'Two-force member' ? 'Idealisation correct.' : 'Reconsider the actions at a pin.',
        Number(data.count) === count ? 'Count correct.' : 'Recount members, reaction components and joint equations.',
        data.state === state ? 'Stability prediction correct.' : 'Check the independent restraint directions.',
        'Compare your motion with the joint displacements at reveal.'].join(' ');
};
el('reveal').onclick = () => { if (!predicted)
    return; record('reveal', ''); revealed = true; showResponse(); };
el('replay').onclick = () => {
    const panel = el('history');
    panel.hidden = false;
    panel.innerHTML = '<h2>Local replay</h2><p>Predictions and reveals on this device, in submission order.</p>' +
        events.filter(v => v.courseId === session.courseId).map(v => '<details><summary>' + esc(v.action) + ' · ' + esc(v.time) + '</summary><pre>' + esc(v.answer) + '\n' + esc(JSON.stringify(v.drawing, null, 2)) + '</pre></details>').join('') +
        '<button id="save-truss-events">Save local replay</button>';
    el('save-truss-events').onclick = () => downloadJson('ideal-truss-replay.json', events.filter(v => v.courseId === session.courseId));
    panel.scrollIntoView();
};
paint();
function showResponse() {
    const result = solve(drawing), { columns, rank, motions, compatible, forces, redundancy } = result;
    const family = rectangleCase(drawing), m = drawing.bars.length, r = columns.length - m, j = drawing.joints.length;
    const motionRows = motions.map((mode, i) => `<p data-motion="${mode.u.map(exact).join(',')}" data-work="${exact(mode.work)}">Mode ${i + 1} · ${drawing.joints.map((p, k) => p.id + ' (' + exact(mode.u[2 * k]) + ', ' + exact(mode.u[2 * k + 1]) + ')').join(', ')}. Virtual work of the joint loads for this motion = ${exact(mode.work)}.</p>`).join('');
    const response = el('response');
    response.hidden = false;
    response.innerHTML = `<h2>Equilibrium of your drawing</h2><p>Straight members with frictionless pins and loads applied only at joints carry axial force. Each joint supplies two force equations.</p>
    <p>${m} members + ${r} reaction components − 2 × ${j} joints = ${m + r - 2 * j}. The equilibrium matrix has rank ${rank}. There are ${2 * j - rank} independent permitted motions and ${redundancy} independent self-equilibrated force systems.</p>` +
        (family === 'unbraced' ? '<p>The top edge can sway horizontally while A and B stay fixed. This internal mechanism changes the panel shape.</p>' :
            family === 'horizontal' ? '<p>The roller permits vertical motion at B. Its horizontal reaction passes through A, so neither support restrains rigid rotation about A.</p>' : '') +
        (family === 'braced' || family === 'horizontal' ? '<p>ABC is a triangle. Adding joint D with members AD and CD forms triangle ACD along AC. This construction makes the assembly a simple truss. Changing the roller direction changes its external restraint.</p>' : family === 'unbraced' ? '<p>Removing AC leaves a four-bar chain. Its sides can change their angles without changing length.</p>' : '') +
        motionRows + (compatible ? '' : '<p>The joint loads do nonzero virtual work on a permitted motion. Static equilibrium is impossible for this load.</p>') +
        (compatible && redundancy ? '<p>Joint equilibrium leaves redundant forces undetermined.</p>' : '') +
        (family === 'braced' ? `<h3>Whole-truss equilibrium</h3><p>Let P be the signed horizontal load at C. Here P = ${drawing.joints.find(v => v.id === 'C')!.fx} kN. Taking moments about A gives 4Bᵧ − 3P = 0. Horizontal and vertical equilibrium give Aₓ = −P and Aᵧ = −Bᵧ = −3P/4.</p>
    <h3>Method of joints</h3><p>At unloaded D, the two non-collinear members each carry zero force. Assume tension acts away from each joint. At C, horizontal equilibrium gives P − (4/5)F<sub>AC</sub> = 0. Vertical equilibrium gives −F<sub>BC</sub> − (3/5)F<sub>AC</sub> = 0. Thus F<sub>AC</sub> = 5P/4 and F<sub>BC</sub> = −3P/4. At B, horizontal equilibrium gives F<sub>AB</sub> = 0.</p>` : '') +
        (forces ? `<table aria-label="Forces"><caption>Member forces and support reactions</caption><thead><tr><th>Quantity</th><th>Signed force (kN)</th><th>Member state or reaction direction</th></tr></thead><tbody>${forces.map((f, i) => `<tr><th>${f.name}</th><td>${Number(f.value.toPrecision(7))}</td><td>${i < m ? (f.coefficient.n > 0n ? math(tensionSymbol) + ' Tension' : f.coefficient.n < 0n ? math(compressionSymbol) + ' Compression' : 'Zero') : 'Along reaction direction (signed)'}</td></tr>`).join('')}</tbody></table>
    <h3>Joint free bodies</h3><p>The equilibrium equations assume outward tension. A member in tension pulls away from the joint. A member in compression pushes towards it. Arrow lengths share a scale within each joint. Read the force magnitudes from the table. A zero-force member has no arrow.</p><div id="free-bodies" style="display:flex;flex-wrap:wrap"></div>` : '') +
        (family ? '<p id="proof-scope">Reference geometry, connectivity, supports and load pattern match the ' + family + ' rectangle theorem. The signed load P is a parameter of the proof.</p>' : '<p>The rank and equilibrium results for this edited drawing use exact rational elimination.</p>');
    if (forces) {
        el('free-bodies').innerHTML = drawing.joints.map((v, i) => {
            const largest = Math.max(1e-12, Math.hypot(v.fx,v.fy), ...forces.map(f =>
                Math.abs(number(f.coefficient)) * Math.hypot(f.entries[2*i],f.entries[2*i+1])));
            const arrows = forces.map((f,index) => {
                const dx = number(f.coefficient)*f.entries[2*i], dy = number(f.coefficient)*f.entries[2*i+1];
                if (!dx && !dy) return '';
                const member = index < m;
                return arrow(92,66,dx,dy,f.name,member ? courseColors.force : courseColors.reaction,
                    member ? f.coefficient.n > 0n : outward(v,dx,dy), 40*Math.hypot(dx,dy)/largest);
            }).join('');
            const load = arrow(92,66,v.fx,v.fy,'P',courseColors.force,outward(v,v.fx,v.fy),40*Math.hypot(v.fx,v.fy)/largest);
            return `<figure style="margin:8px"><svg width="184" height="132" viewBox="0 0 184 132" aria-label="Joint ${v.id} free body">${arrows}${load}${openJoint(92,66,4)}</svg><figcaption>Joint ${v.id}</figcaption></figure>`;
        }).join('');
    }
    if (forces) {
        const external = drawing.joints.flatMap((v, i) => [
            { x: v.x, y: v.y, dx: v.fx, dy: v.fy, label: '(' + v.fx + ', ' + v.fy + ')', color: courseColors.force },
            ...forces.slice(m).filter(f => f.entries[2 * i] || f.entries[2 * i + 1]).map(f => ({
                x: v.x, y: v.y, dx: number(f.coefficient) * f.entries[2 * i], dy: number(f.coefficient) * f.entries[2 * i + 1],
                label: f.name + ' ' + Number(Math.abs(f.value).toPrecision(6)), color: courseColors.reaction
            }))
        ]);
        const whole = document.createElement('div');
        whole.innerHTML = responseFigure('Whole-truss free body · arrows show actual directions, reaction magnitudes in kN', external);
        response.querySelector('h3')?.before(whole);
    }
    if (motions.length) {
        response.insertAdjacentHTML('beforeend', motionFigure(motions[0]));
    }
    if (forces) {
        const answer = document.createElement('p');
        answer.innerHTML = 'Member force magnitudes · ' + forces.slice(0,m).map(f => {
            const magnitude = '|F_{' + f.name + '}|=' + Number(Math.abs(f.value).toPrecision(7)) + '\\,\\mathrm{kN}';
            return math(signedMember(magnitude, f.value));
        }).join(', ') + '.';
        response.querySelector('table[aria-label="Forces"]')?.after(answer);
    }
    const equations = document.createElement('details');
    equations.innerHTML = '<summary>Joint equilibrium equations</summary><p>Assume tension in each member. Each coefficient is the component of a unit vector pointing away from the joint. Reaction directions follow the supports.</p><table><thead><tr><th>Joint</th><th>ΣFₓ = 0</th><th>ΣFᵧ = 0</th></tr></thead><tbody>' + jointEquations(drawing, result) + '</tbody></table>';
    response.append(equations);
    const verification = document.createElement('p');
    verification.setAttribute('role', 'status');
    const checkButton = document.createElement('button');
    checkButton.textContent = 'Check this drawing with Lean';
    if (hasHalfUnits(drawing)) {
        verification.textContent = 'The equilibrium calculation uses exact fractions. The separate Lean check accepts only whole metres and kilonewtons.';
        response.append(verification);
        response.scrollIntoView();
        return;
    }
    response.append(checkButton, verification);
    const run = () => void checkDrawing(structuredClone(drawing), message => { verification.textContent = message; });
    checkButton.onclick = async () => {
        if (crossOriginIsolated) {
            run();
            return;
        }
        try {
            const revision = drawingRevision;
            await pendingRecord;
            await isolateForCheck();
            if (revision !== drawingRevision || !revealed)
                return;
            if (session.connected)
                tabStorage.setItem('cv2011-truss-reconnect', '1');
            tabStorage.setItem('cv2011-truss-resume-check', JSON.stringify(drawing));
            location.reload();
        }
        catch (error) {
            verification.textContent = String(error);
        }
    };
    if (crossOriginIsolated) {
        verification.textContent = 'Checking the original drawing locally…';
        run();
    }
    response.scrollIntoView();
}
if (tabStorage.getItem('cv2011-truss-resume-check') === JSON.stringify(drawing)) {
    tabStorage.removeItem('cv2011-truss-resume-check');
    if (tabStorage.getItem('cv2011-truss-reconnect') === '1') {
        tabStorage.removeItem('cv2011-truss-reconnect');
        await session.connect();
    }
    if (events.some(event => event.courseId === session.courseId && event.action === 'reveal' && JSON.stringify(event.drawing) === JSON.stringify(drawing))) {
        const lastAnswer = [...events].reverse().find(event => event.courseId === session.courseId &&
            event.action !== 'reveal' && JSON.stringify(event.drawing) === JSON.stringify(drawing));
        if (lastAnswer) {
            const values = JSON.parse(lastAnswer.answer) as Record<string,string>;
            const form = el<HTMLFormElement>('prediction');
            for (const [name,value] of Object.entries(values)) {
                const input = form.elements.namedItem(name);
                if (input instanceof HTMLInputElement || input instanceof HTMLSelectElement) input.value = value;
            }
        }
        if (activities) {
            const method = methodPanel.querySelector<HTMLSelectElement>('[name=method]')!;
            method.value = 'stability';
            method.dispatchEvent(new Event('input',{bubbles:true}));
            activities.select('solve');
            showActivity('solve');
        }
        predicted = revealed = true;
        el<HTMLButtonElement>('reveal').disabled = false;
        showResponse();
    }
}
function jointEquations(d: Drawing, result: ReturnType<typeof solve>) {
    const geometry = (value: number, length: number) => {
        if (Number.isInteger(length))
            return length === 1 ? String(value) : String(value) + '/' + length;
        return String(2*value) + '/√' + Math.round(4 * length * length);
    };
    return d.joints.map((j, i) => {
        const equation = (axis: number) => {
            const load = axis === 0 ? j.fx : j.fy;
            const terms = load ? [String(load)] : [];
            result.columns.forEach((c, k) => {
                const component = c.entries[2 * i + axis];
                if (component)
                    terms.push('(' + geometry(component, c.length) + ') ' + (k < d.bars.length ? 'F' : 'R') + '<sub>' + c.name + '</sub>');
            });
            return (terms.join(' + ') || '0') + ' = 0';
        };
        return '<tr><th>' + j.id + '</th><td>' + equation(0) + '</td><td>' + equation(1) + '</td></tr>';
    }).join('');
}
function trussMotion(motion: ReturnType<typeof solve>['motions'][number]) {
    const c = coordinates();
    const joints = drawing.joints.map((point,i)=>({
        ...point, ux:number(motion.u[2*i]), uy:number(motion.u[2*i+1]),
    }));
    return permittedMotion(joints,drawing.bars,p=>({x:c.x(p.x),y:c.y(p.y)}),38);
}
function motionFigure(motion: ReturnType<typeof solve>['motions'][number]) {
    const view = trussMotion(motion);
    return view ? responseFigure('Permitted motion · '+view.name+' · dashed outline shows one exaggerated small motion', [], view.markup) : '';
}
function responseFigure(title: string, vectors: {
    x: number;
    y: number;
    dx: number;
    dy: number;
    label: string;
    color: string;
}[], motion = '') {
    const c = coordinates(), byId = new Map(drawing.joints.map(j => [j.id, j]));
    const bars = drawing.bars.map(([a, b]) => {
        const first = byId.get(a)!, second = byId.get(b)!;
        return `<line x1="${c.x(first.x)}" y1="${c.y(first.y)}" x2="${c.x(second.x)}" y2="${c.y(second.y)}" stroke="${courseColors.member}" stroke-width="${courseStroke.member}"/>`;
    }).join('');
    const nodes = drawing.joints.map(j => openJoint(c.x(j.x),c.y(j.y)) +
        `<text x="${c.x(j.x)-14}" y="${c.y(j.y)-10}">${symbolLabel(j.id)}</text>`).join('');
    const maximum = Math.max(1e-12,...vectors.map(v => Math.hypot(v.dx,v.dy)));
    const actions = vectors.map(v => {
        const point = drawing.joints.find(j => j.x === v.x && j.y === v.y)!;
        return arrow(c.x(v.x),c.y(v.y),v.dx,v.dy,v.label,v.color,
            outward(point,v.dx,v.dy),40*Math.hypot(v.dx,v.dy)/maximum);
    }).join('');
    return `<figure><figcaption>${esc(title)}</figcaption><svg viewBox="0 0 600 360" style="width:min(100%,640px)" role="img" aria-label="${esc(title)}">${bars}${nodes}${actions}${motion}</svg></figure>`;
}
