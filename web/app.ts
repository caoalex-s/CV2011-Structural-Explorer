import { drawingStorage, tabStorage, onTemporaryStorage } from './workspace-storage.js';
/** Workspace controller: model/history ownership, pointer interaction, and canvas drawing.
 * Presentation is delegated to inspector.ts, responses.ts, workspace-controls.ts,
 * and worked.ts. learning-session.ts owns connection settings and submitted records.
 * New lesson pages can supply models through this boundary without changing engine.ts.
 */
import { practiceBeamModel } from './practice-models.js';
import { practiceReturn } from './practice-return.js';
import { beamIntervals, type Beam } from './beam-intervals.js';
import { sectionAt } from './beam-critical.js';
import { beamDiagrams, criticalLinks } from './beam-diagrams.js';
import { setWorkspaceBusy } from './workspace-readiness.js';
import { analyse, example, lineLoadAxis, position, splitMember, nodeLabels, referenceMember } from './engine.js';
import type { Model, Analysis, Point, Member, Support, Load, Sample } from './engine.js';
import { courseColors, courseStroke, forceSymbol, momentSymbol, openJoint, rotationalSpring, supportShape, symbolLabel } from './symbols.js';
import { renderWorked, showWorkedSolution } from './worked.js';
import { renderCourseConventions } from './course.js';
import { assignLoadLabels, loadLabels } from './load-labels.js';
import { workspaceConventions } from './axes.js';
import { math, measureUnits, quantity } from './math.js';
import { element as $, showDialog, escapeHtml as escape, formatNumber as number, formatSectionResult, downloadJson as download } from './ui.js';
import { jointConnections, memberLabel } from './model-view.js';
import type { Selection } from './model-view.js';
import { angleSnap, wrap } from './direction-dial.js';
import { pointAngle, setPointForce } from './point-force-edit.js';
import { renderInspector } from './inspector.js';
import { renderResponses, sampleSection } from './responses.js';
import { sectionFreeBody } from './section-free-body.js';
import { createDiagramPin } from './diagram-pin.js';
import { distributedLoad, loadEnvelopes } from './distributed-load.js';
import { permittedMotion } from './permitted-motion.js';
import { attachedMembers } from './course-statics.js';
import { retainedSegment } from './section-portion.js';
import { drawingDimensions, drawingMemberLength, distanceControl } from './sandbox-annotations.js';
import { fitDrawing, zoomDrawing, compactDrawing, drawingKey, placeDrawingLabels } from './drawing-view.js';
import { createSandboxCut } from './sandbox-cut.js';
import { freeDrawingHeader } from './free-drawing.js';
import { createDrawingWorkspace } from './drawing-workspace.js';
import { createWorkspaceControls } from './workspace-controls.js';
import { createLearningSession } from './learning-session.js';
import { createEvidenceEnvelope, EvidenceRequests, parseDrawing } from './model-evidence.js';
import type { Attempt } from './learning-session.js';
import { lessonContext } from './lesson-beam.js';
import { courseDrawingContext, lessonBeamCut } from './course-drawings.js';
import { mountSandboxCourse, sandboxExample } from './sandbox-course.js';
import { mountSandboxSolution } from './sandbox-solution.js';
import { createPortalPanel, isPortalWorkspace, isCheckedWorkspace, portalStorageKey } from './portal-live.js';
import { workshopStations } from './week04-workshop.js';
import { boundaryStation, stationLabel } from './load-stations.js';
import { createMomentExercise, portalExercise, exerciseStorage, exerciseStep } from './portal-exercise.js';
let momentExercise: ReturnType<typeof createMomentExercise> | undefined;
const clone = <T>(value: T): T => structuredClone(value);
const id = (prefix: string) => `${prefix}${crypto.randomUUID().slice(0, 6)}`;
renderCourseConventions();
// On a phone the model comes first. Keep the DOM order and keyboard order together.
const narrowWorkspace = matchMedia('(max-width: 750px)');
function arrangeWorkspace() {
    if (document.body.classList.contains('drawing-workspace')) return;
    for (const disclosure of document.querySelectorAll<HTMLDetailsElement>('#drawing-toolbox, .exercise-directory, .model-files')) {
        disclosure.open = !narrowWorkspace.matches && (disclosure.id === 'drawing-toolbox' || !document.body.classList.contains('drawing-workspace'));
    }
    const canvas = document.getElementById('canvas')!;
    const toolbar = document.querySelector('.response-toolbar')!;
    const canvasHeader = document.querySelector('.canvas-header')!;
    if (narrowWorkspace.matches) (canvas.parentElement!.querySelector('.drawing-key') ?? canvas).after(toolbar, canvasHeader);
    else canvas.before(toolbar, canvasHeader);
}
arrangeWorkspace();
narrowWorkspace.addEventListener('change', arrangeWorkspace);
const drawingLesson = !isPortalWorkspace && courseDrawingContext(location.search);
const lesson = drawingLesson || lessonContext(location.search);
if (isPortalWorkspace) {
    const exerciseLink = $('portal-exercise-link').querySelector('a')!;
    exerciseLink.href = '../?exercise=portal-absolute-moment#sandbox';
}
const practiceId=new URLSearchParams(location.search).get('practice') ?? '';
const bankBeam=(!isPortalWorkspace && !lesson && !portalExercise) ? practiceBeamModel(practiceId) : undefined;
const trial=!!bankBeam && new URLSearchParams(location.search).has('try');
const modelStorageKey = trial ? 'cv2011-trial-beam:'+practiceId : bankBeam ? 'cv2011-bank-beam:'+practiceId : portalExercise ? exerciseStorage : isPortalWorkspace ? portalStorageKey : lesson?.storageKey || 'cv2011-model';
if (lesson) {
    const lessonLink = drawingLesson ? '' : '<a href="learn/beam-basics/">← Back to the beam lesson</a> · ';
    $('workspace').insertAdjacentHTML('afterbegin', `<p class="lesson-banner">${lessonLink}<a href="./#sandbox">Return to your saved sandbox</a> · <button id="restart-lesson" class="quiet">Restart lesson example</button></p>`);
    $('restart-lesson').onclick = () => {
        courseSolution?.reset();
        activity = guidedDrawing ? 'model' : 'analyse';
        paired = lessonWeek === 4;
        if (courseMethodPanel) courseMethodPanel.open = false;
        commit(() => {
            model = clone(lesson.model);
            if (drawingLesson) {
                currentMember = drawingLesson.member; sectionT = drawingLesson.station;
                layer = drawingLesson.layer; controls.showLayer(layer);
                side = drawingLesson.momentSide;
                $<HTMLSelectElement>('moment-side').value = side;
            }
        });
        fit(); render();
    };
}
let model: Model = portalExercise ? { nodes:[], members:[], supports:[], loads:[] } : isPortalWorkspace
    ? example('frame') : lesson ? clone(lesson.model) : bankBeam ? clone(bankBeam) : example();
try {
    const saved = trial ? null : drawingStorage.getItem(modelStorageKey);
    if (saved) {
        const candidate = JSON.parse(saved);
        if (isPortalWorkspace) {
            // The numerical diagram engine has its own length/tolerance
            // limits. Exact checker inputs use the strict source schema.
            parseDrawing(candidate);
            model = candidate;
        } else if (analyse(candidate).status !== 'invalid')
            model = candidate;
    }
}
catch { /* Recover from stale browser storage with the default model. */ }
assignLoadLabels(model);
const originalLessonDrawing = drawingLesson ? clone(drawingLesson.model) : undefined;
if (originalLessonDrawing) assignLoadLabels(originalLessonDrawing);
const sandboxMethods = !isPortalWorkspace && !portalExercise;
const workedPanel = $('worked-panel');
const courseGuide = isPortalWorkspace ? undefined : mountSandboxCourse(originalLessonDrawing, sandboxMethods ? {
    picker: document.querySelector('.exercise-directory .exercise-links')!,
    before: workedPanel,
} : undefined);
const courseEntry = sandboxExample(location.search);
const activeExample = courseEntry?.example;
const exampleName = $('active-sandbox-example');
if (sandboxMethods && courseEntry && courseGuide) {
    const back = courseGuide.host.querySelector('.lesson-return');
    if (back) exampleName.append(back);
    else exampleName.textContent = 'Week ' + String(courseEntry.week).padStart(2, '0');
    const state = courseGuide.host.querySelector('.sandbox-course-state');
    if (state) exampleName.append(state);
    $('page-title').before(exampleName);
    const task = courseGuide.host.querySelector('.sandbox-course-task');
    if (task) document.querySelector('.workspace-intro')!.after(task);
}
if (drawingLesson && courseGuide) {
    const banner = document.querySelector<HTMLElement>('.lesson-banner')!;
    banner.hidden = true;
    courseGuide.host.append(banner);
}
const lessonWeek = courseGuide?.place?.week ?? courseEntry?.week;
const courseMethodPanel = sandboxMethods ? document.createElement('details') : undefined;
const courseSolution = courseMethodPanel && mountSandboxSolution(courseMethodPanel,
    activeExample?.sandbox.id ?? (bankBeam && ['s1','s1-wall','h5','l2','l2-edge','s3','s4','h6'].includes(practiceId)?'week01-bank':''),
    lessonWeek, () => render(), drawingLesson && drawingLesson.week === 4 ? originalLessonDrawing : undefined,
    !trial && bankBeam && practiceId==='m10' ? 'force-superposition' : undefined);
const solutionAction = $('sandbox-solution-action');
const guidedDrawing = !!(sandboxMethods && drawingLesson && lessonWeek && lessonWeek <= 4);
const beamWorkspace = sandboxMethods && (!lesson || guidedDrawing);
type Activity = 'model' | 'analyse' | 'solve';
const freeDrawing = sandboxMethods && !lesson && !courseEntry;
let activity: Activity = beamWorkspace ? 'model' : 'analyse';
let inspecting = activity==='analyse';
let paired = freeDrawing || lessonWeek === 4;
const activities = document.createElement('div');
activities.className = 'beam-activities';
activities.setAttribute('role','group');
activities.setAttribute('aria-label','Sandbox activity');
const pairAction = document.createElement('button');
pairAction.type = 'button';
pairAction.id = 'pair-diagrams';
pairAction.innerHTML = '<b aria-hidden="true">'+math('V,M')+'</b><span>Diagrams</span>';
pairAction.title = 'Align the shear force and bending moment diagrams';
if (beamWorkspace) {
    const heading = document.querySelector('.workspace-intro + .sandbox-course-task') ?? document.querySelector('.workspace-intro')!;
    heading.after(activities);
    solutionAction.classList.remove('primary');
    for (const key of ['model','analyse','solve'] as const) {
        const action = key==='solve' ? solutionAction : document.createElement('button');
        if (key!=='solve') action.id = guidedDrawing && key==='analyse' ? 'lesson-results' : 'beam-'+key;
        action.setAttribute('type','button');
        action.dataset.activity = key;
        action.textContent = {model:'Model',analyse:'Analyse',solve:'Solve'}[key];
        activities.append(action);
        action.onclick = () => {
            const pinned = activities.getBoundingClientRect().top<=1;
            if (key!=='solve' && activity==='solve') courseSolution?.reset();
            if (key!=='model' && tool!=='select') {
                tool = 'select';
                start = hover = null;
                controls.showTool(tool);
                $('tool-hint').textContent = 'Select an object to edit. Drag to move.';
            }
            if (activity!==key) selected = null;
            activity = key;
            if (courseMethodPanel) courseMethodPanel.open = key==='solve';
            render();
            // Switching from a long calculation should land on the drawing,
            // even when the next activity also fills several screens.
            if (pinned) document.querySelector('.work-grid')!.scrollIntoView({block:'start'});
            if (key==='solve') courseSolution!.focus();
        };
    }
    for (const symbol of $('layers').querySelectorAll('[data-layer]:not([data-layer=none]) b'))
        symbol.innerHTML = math(symbol.textContent!);
    $('layers').prepend(pairAction);
    pairAction.onclick = () => {
        paired = true;
        layer = 'M';
        render();
    };
}
function updateLessonView() {
    inspecting = activity==='analyse';
    document.body.classList.toggle('lesson-attempt', mode==='sandbox' && !inspecting);
    document.body.classList.toggle('lesson-reactions', guidedDrawing && lessonWeek===1 && mode==='sandbox' && !(activity==='solve' && courseSolution?.usesSection()));
    document.body.classList.toggle('beam-solving', activity==='solve' && mode==='sandbox');
    activities.hidden = mode!=='sandbox';
    document.body.classList.toggle('beam-modelling', beamWorkspace && mode==='sandbox' && activity==='model');
    document.body.classList.toggle('beam-analysing', beamWorkspace && mode==='sandbox' && inspecting);
    for (const action of activities.querySelectorAll('button'))
        action.setAttribute('aria-pressed',String(action.dataset.activity===activity));
    if (beamWorkspace && courseMethodPanel) courseMethodPanel.hidden = mode!=='sandbox' || activity!=='solve';
}
if (courseMethodPanel) {
    (courseGuide?.host ?? workedPanel).before(courseMethodPanel);
    if (beamWorkspace && courseGuide?.reference) courseMethodPanel.append(courseGuide.reference.trigger);
    if (!beamWorkspace) solutionAction.onclick = () => courseSolution!.focus();
    courseMethodPanel.ontoggle = () => {
        solutionAction.setAttribute('aria-expanded', String(courseMethodPanel.open));
    };
}
let analysis: Analysis = analyse(model);
let tool = 'select', layer = drawingLesson ? drawingLesson.layer : 'M', mode = 'sandbox';
let side: 'compression' | 'tension' = drawingLesson ? drawingLesson.momentSide : 'compression';
const launch = new URLSearchParams(location.search);
if (drawingLesson && launch.get('plot') === 'tension') side = 'tension';
$<HTMLSelectElement>('moment-side').value = side;
const diagramPin = createDiagramPin(modelStorageKey + '/pinned-diagram');
$('pin-diagram').onclick = () => { diagramPin.toggle(model,layer); renderCanvas(); };
let selected: Selection | null = null;
let start: Snap | null = null, hover: Snap | null = null;
let view = { scale: 85, cx: 4, cy: 0 };
let autoFit = true;
let compactLabels = false;
const drawingValues = document.createElement('div');
drawingValues.className = 'drawing-key';
drawingValues.hidden = true;
let lastKey: { analysis: Analysis; showReactions: boolean } | undefined;
let drag: {
    kind: string;
    id?: string;
    before?: Model;
    x: number;
    y: number;
    cx: number;
    cy: number;
} | null = null;
const history: Model[] = [], future: Model[] = [];
let currentMember = isPortalWorkspace ? 'BC' : (drawingLesson ? drawingLesson.member : model.members[0]?.id) || '';
let sectionT = drawingLesson ? drawingLesson.station : 0.5;
const requestedCut = launch.get('cut');
const originalBeam = drawingLesson && JSON.stringify(originalLessonDrawing) === JSON.stringify(model);
const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
// A fresh link specifies a new section. A checker reload or browser history
// traversal must keep the student's subsequent edits to the view.
const newLessonView = originalBeam && (!navigation || navigation.type === 'navigate') &&
    (launch.has('fromCourse') || launch.has('cut') || launch.has('plot'));
if (requestedCut && originalBeam && drawingLesson.week === 4) {
    const cut = lessonBeamCut(model, Number(requestedCut));
    if (cut) {
        sectionT = cut.station;
        currentMember = cut.member;
    }
}
let restoredPortalView = false;
let restoreCheckerControls: (() => void) | undefined;
function preserveCheckerView() {
    tabStorage.setItem(modelStorageKey + '/view', JSON.stringify({ model: JSON.stringify(model),
        member: currentMember, parameter: sectionT, layer, mode, side, view, autoFit, selected, tool,
        history, future, solutionStep, solutionRevealed, hintUsed, practiceResultsVisible, practiceView,
        gridSpacing: $<HTMLInputElement>('grid-spacing').value,
        focused: document.querySelector('.work-grid')!.classList.contains('is-focused'),
        checkboxes: Object.fromEntries([...document.querySelectorAll<HTMLInputElement>('input[type=checkbox][id]')]
            .map(input => [input.id, input.checked])) }));
}
if (isCheckedWorkspace) {
    // Activation reloads this page once. Restore its view/query only for the
    // identical saved model; a certificate is always checked afresh.
    const stateKey = modelStorageKey + '/view';
    try {
        const saved = tabStorage.getItem(stateKey);
        tabStorage.removeItem(stateKey);
        const state = saved ? JSON.parse(saved) : null;
        if (state?.model === JSON.stringify(model) && model.members.some(member => member.id === state.member)
            && Number.isFinite(state.parameter) && state.parameter >= 0 && state.parameter <= 1
            && ['M', 'V', 'N', 'displacement', 'none'].includes(state.layer)
            && ['sandbox', 'practice', 'insights'].includes(state.mode)
            && ['tension', 'compression'].includes(state.side)
            && Number.isFinite(state.view?.scale) && state.view.scale > 0
            && Number.isFinite(state.view?.cx) && Number.isFinite(state.view?.cy)) {
            if (!newLessonView) {
                currentMember = state.member;
                sectionT = state.parameter;
                layer = state.layer;
                side = state.side;
            }
            mode = state.mode;
            view = state.view;
            autoFit = state.autoFit === true;
            // History contains drawings only; accepted reports are never restored.
            for (const [target, snapshots] of [[history, state.history], [future, state.future]] as const) {
                if (Array.isArray(snapshots) && snapshots.length <= 60) {
                    snapshots.forEach(snapshot => parseDrawing(snapshot));
                    target.push(...snapshots);
                }
            }
            const selectionCollections: Record<string, { id: string }[]> = {
                node: model.nodes, member: model.members, load: model.loads, support: model.supports,
            };
            if (state.selected && selectionCollections[state.selected.type]?.some(item => item.id === state.selected.id))
                selected = { type: state.selected.type, id: state.selected.id };
            if ([...document.querySelectorAll<HTMLElement>('[data-tool]')].some(button => button.dataset.tool === state.tool)) tool = state.tool;
            restoreCheckerControls = () => {
                if (state.practiceView && typeof state.practiceView.answer === 'string' && typeof state.practiceView.units === 'string')
                    practiceView = { ...state.practiceView, pending: false };
                if (state.solutionStep in stepDefinitions) solutionStep = state.solutionStep;
                solutionRevealed = state.solutionRevealed === true;
                hintUsed = state.hintUsed === true;
                practiceResultsVisible = state.practiceResultsVisible === true;
                if (Number(state.gridSpacing) > 0) $<HTMLInputElement>('grid-spacing').value = state.gridSpacing;
                $<HTMLSelectElement>('moment-side').value = side;
                controls.setFocus(state.focused === true);
                controls.showTool(tool);
            };
            for (const [id, checked] of Object.entries(state.checkboxes || {})) {
                const input = document.getElementById(id);
                if (input instanceof HTMLInputElement && input.type === 'checkbox' && typeof checked === 'boolean') input.checked = checked;
            }
            restoredPortalView = true;
        }
    } catch { /* Ignore stale view state; the model has its own recovery above. */ }
    window.addEventListener('beforeunload', preserveCheckerView);
}
let updateDistance: ReturnType<typeof distanceControl>;
let portalPanel: ReturnType<typeof createPortalPanel> | undefined;
let portalSignature = '';
let previewingCut = false;
const evidenceRequests = new EvidenceRequests();
let evidenceRawSource: string | undefined;
const cutSide = (): 'left' | 'right' => sectionT === 0 ? 'right' : sectionT === 1 ? 'left'
    : document.querySelector<HTMLSelectElement>('#frame-side')?.value === 'left' ? 'left' : 'right';
const evidenceQuery = () => ({ member: currentMember, parameter: sectionT, cutSide: cutSide(), quantity: 'section-response', units: 'kN, kN m, m, rad', signConvention: 'global y upward; rotation counterclockwise; tension N positive; sagging M positive; dM/dx = V' });
function updateEvidenceBinding(preview = false) {
    if (isCheckedWorkspace) $<HTMLInputElement>('section-position').value = String(sectionT * 1000);
    try { evidenceRequests.update(model, evidenceQuery()); }
    catch { evidenceRequests.invalidate(); }
    // Render-only changes do not repeatedly launch checks. Mechanical/query
    // changes, including a revert, synchronously remove the previous result.
    const signature = JSON.stringify([model, currentMember, sectionT, cutSide()]);
    if (signature !== portalSignature) {
        portalSignature = signature;
        momentExercise?.bind(signature + ($<HTMLSelectElement>('frame-side')?.value || ''));
        previewingCut = preview;
        portalPanel?.update(currentMember, sectionT, preview);
    }
}
let solutionStep = 'reaction_left', solutionRevealed = false, hintUsed = false, practiceResultsVisible = false;
interface PracticeView { key: string; answer: string; units: string; submission?: string; pending?: boolean }
let practiceView: PracticeView | undefined;
const svg = $('canvas') as unknown as SVGSVGElement;
// Redraw the geometry independently so the cut grip retains keyboard focus
// and pointer capture while inspection updates the free body and checked query.
const geometry = document.createElementNS('http://www.w3.org/2000/svg','g');
svg.append(geometry);
const updateCutGrip = createSandboxCut(svg,(parameter, face, preview) => {
    const nextFace = parameter === 0 ? 'right' : parameter === 1 ? 'left' : face;
    if (parameter === sectionT && nextFace === cutSide()) {
        if (!preview && previewingCut) {
            previewingCut = false;
            portalPanel?.update(currentMember,sectionT);
        }
        return;
    }
    sectionT = parameter;
    $<HTMLSelectElement>('frame-side').value = nextFace;
    render(true,preview);
});
// Shared drawing dimensions keep pointer mapping, fitting and annotations aligned.
let canvasWidth = 1000;
let canvasHeight = 400;
function sizeDrawing() {
    const width = narrowWorkspace.matches && (isDrawingSandbox() || isPortalWorkspace || portalExercise) ? 640 : 1000;
    // Freeze the coordinate system until the pointer is released.
    if (drag || rotation) return;
    const frame = isDrawingSandbox() && model.nodes.some(p => p.y !== model.nodes[0].y);
    const height = width === 640 && document.querySelector('.work-grid.is-focused') ? 640 : frame ? 520 : 400;
    svg.classList.toggle('frame-drawing', frame);
    if (width === canvasWidth && height === canvasHeight) return;
    canvasHeight = height;
    // Preserve the visible span and pan centre when the drawing sheet changes width.
    view.scale *= width / canvasWidth;
    canvasWidth = width;
    svg.setAttribute('viewBox', `0 0 ${width} ${canvasHeight}`);
}
svg.setAttribute('viewBox', `0 0 ${canvasWidth} ${canvasHeight}`);
interface Snap {
    x: number;
    y: number;
    node?: string;
    member?: string;
    t?: number;
}
function toast(message: string) { $('toast').textContent = message; $('toast').classList.add('show'); setTimeout(() => $('toast').classList.remove('show'), 4200); }
function checkpoint(before = model) { history.push(clone(before)); if (history.length > 60)
    history.shift(); future.length = 0; }
function changed(keepInspector = false) {
    // Removing the import status above the drawing would shift the pivot
    // beneath an active pointer. Dismiss it once the rotation finishes.
    if (!rotation) $('workspace-operation').hidden = true;
    evidenceRawSource = undefined;
    assignLoadLabels(model);
    updateEvidenceBinding();
    analysis = analyse(model);
    drawingStorage.setItem(modelStorageKey, JSON.stringify(model));
    render(keepInspector);
}
function editModel(action: () => void, startUndo: boolean, keepInspector: boolean) {
    if (startUndo) checkpoint();
    action();
    solutionRevealed = false;
    hintUsed = false;
    practiceResultsVisible = false;
    changed(keepInspector);
}
function commit(action: () => void) { editModel(action, true, false); }
function screen(point: {
    x: number;
    y: number;
}) { return { x: canvasWidth / 2 + (point.x - view.cx) * view.scale, y: canvasHeight / 2 - (point.y - view.cy) * view.scale }; }
function world(event: PointerEvent | WheelEvent) { const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM()!.inverse()); return { x: view.cx + (p.x - canvasWidth / 2) / view.scale, y: view.cy - (p.y - canvasHeight / 2) / view.scale }; }
function projection(point: {
    x: number;
    y: number;
}, member: Member) {
    const a = model.nodes.find(n => n.id === member.a)!, b = model.nodes.find(n => n.id === member.b)!;
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (length * length)));
    const p = { x: a.x + t * dx, y: a.y + t * dy };
    return { ...p, t, distance: Math.hypot(point.x - p.x, point.y - p.y), length };
}
function nearestMember(point: {
    x: number;
    y: number;
}) {
    return model.members.map(member => ({ ...projection(point, member), member: member.id })).sort((a, b) => a.distance - b.distance)[0];
}
function snap(point: {
    x: number;
    y: number;
}, exclude?: string): Snap {
    const enabled = $<HTMLInputElement>('snap').checked, radius = 14 / view.scale;
    if (enabled) {
        const node = model.nodes.filter(n => n.id !== exclude).find(n => Math.hypot(n.x - point.x, n.y - point.y) < radius);
        if (node)
            return { ...node, node: node.id };
        const closest = nearestMember(point);
        if (closest && closest.distance < radius) {
            const grid = Math.max(0.05, Number($<HTMLInputElement>('grid-spacing').value) || 0.5);
            const t = Math.max(0, Math.min(1, Math.round(closest.t * closest.length / grid) * grid / closest.length));
            return { ...position(model, closest.member, t), member: closest.member, t };
        }
        const grid = Math.max(0.05, Number($<HTMLInputElement>('grid-spacing').value) || 0.5);
        return { x: Math.round(point.x / grid) * grid, y: Math.round(point.y / grid) * grid };
    }
    return point;
}
function fit() {
    autoFit = true;
    if (isDrawingSandbox()) {
        view = fitDrawing(model.nodes, canvasWidth, canvasHeight);
        return;
    }
    if (!model.nodes.length) {
        view = { scale: 85, cx: 4, cy: 0 };
        return;
    }
    const xs = model.nodes.map(n => n.x), ys = model.nodes.map(n => n.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    view = { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, scale: Math.min(100, (canvasWidth - 240) / Math.max(maxX - minX, 1), (canvasHeight - 200) / Math.max(maxY - minY, 1)) };
}
function ensureNode(point: Snap): string {
    if (point.node)
        return point.node;
    const existing = model.nodes.find(n => Math.hypot(n.x - point.x, n.y - point.y) < 1e-7);
    if (existing)
        return existing.id;
    const nodeId = id('J');
    if (point.member && point.t !== undefined)
        return splitMember(model, point.member, point.t, nodeId);
    model.nodes.push({ id: nodeId, x: point.x, y: point.y });
    return nodeId;
}
function spanPixels(length:number) {
    return length * view.scale * (svg.getScreenCTM()?.a || 1);
}
function loadProjection(point:{x:number;y:number}) {
    const first = start;
    if (!first?.member) return nearestMember(point);
    const owner = model.members.find(m => m.id === first.member)!;
    // At a shared joint the second boundary determines which span is loaded.
    const joint = first.t === 0 ? owner.a : first.t === 1 ? owner.b : undefined;
    const eligible = joint ? model.members.filter(m => m.a === joint || m.b === joint) : [owner];
    return eligible.map(m => ({...projection(point,m),member:m.id})).sort((a,b)=>a.distance-b.distance)[0];
}
function attach(point: {
    x: number;
    y: number;
}) {
    const closest = tool === 'distributed' ? loadProjection(point) : nearestMember(point);
    if (!closest || closest.distance > 30 / view.scale) {
        toast('Place this object on a member.');
        return null;
    }
    let t = closest.t;
    if (tool === 'distributed') {
        t = boundaryStation(t,spanPixels(closest.length),$<HTMLInputElement>('snap').checked);
    } else if ($<HTMLInputElement>('snap').checked) {
        const grid = Number($<HTMLInputElement>('grid-spacing').value) || 0.5;
        t = Math.max(0, Math.min(1, Math.round(t * closest.length / grid) * grid / closest.length));
    }
    return { member: closest.member, t };
}
function supportDrawing(support: Support) {
    const p = screen(position(model, support.member, support.t));
    const member = model.members.find(item => item.id === support.member)!;
    const a = position(model, member.id, 0), b = position(model, member.id, 1);
    const memberAngle = -Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    const rotation = ['roller', 'guided'].includes(support.kind) ? 90 - support.angle : support.kind === 'fixed' ? memberAngle + (support.t === 1 ? 180 : 0) : 0;
    const selectedRing = selected?.id === support.id ? '<circle r="36" fill="none" stroke-dasharray="3 3" opacity=".5"/>' : '';
    const custom = support.kind === 'custom' ? `<text y="29" text-anchor="middle" stroke="none" fill="${courseColors.ink}" font-size="8">${support.fixX ? 'x' : ''}${support.fixY ? 'y' : ''}${support.fixRotation ? 'θ' : ''}</text>` : '';
    return `<g class="clickable" data-object="support" data-id="${escape(support.id)}" transform="translate(${p.x} ${p.y}) rotate(${rotation})" stroke="${courseColors.member}" stroke-width="${courseStroke.support}" fill="none"><title>${escape(support.kind)} ground support</title><circle cy="15" r="25" class="node-hit" stroke="none"/>${selectedRing}${supportShape(support.kind)}${custom}</g>`;
}
let rotation: {
    load: Load; pointer: number; offset: number; snap: (raw: number) => number;
    outward: boolean; startX: number; startY: number; changed: boolean;
} | undefined;

function isDrawingSandbox() { return mode === 'sandbox' && document.body.classList.contains('drawing-workspace'); }

// Extend a concentrated force above a line load so the student can see
// both actions even when the response diagram also peaks at the force.
function pointReach(load: Load) {
    const overLine = compactLabels && model.loads.some(line => line.kind === 'distributed' &&
        line.member === load.member && line.t <= load.t && load.t <= line.end);
    return overLine ? 86 : 65;
}

function pointHandle(load: Load) {
    const origin = screen(position(model,load.member,load.t));
    const magnitude = Math.hypot(load.fx,load.fy);
    const ux = load.fx/magnitude, uy = -load.fy/magnitude;
    const scale = svg.getScreenCTM()?.a || 1;
    const radius = 22/scale;
    function room(dx: number, dy: number) {
        const x = dx > 0 ? (canvasWidth-radius-origin.x)/dx : dx < 0 ? (radius-origin.x)/dx : Infinity;
        const y = dy > 0 ? (canvasHeight-radius-origin.y)/dy : dy < 0 ? (radius-origin.y)/dy : Infinity;
        return Math.min(x,y);
    }
    // Near a sheet edge the free tip may have more room than the tail. Keep
    // that choice fixed during rotation so the free end follows the pointer.
    const tail = room(-ux,-uy), tip = room(ux,uy);
    const target = pointReach(load);
    const outward = rotation?.load === load ? rotation.outward : tail < target && tip > tail;
    const reach = Math.max(12,Math.min(target,outward ? tip : tail));
    const sign = outward ? 1 : -1;
    return {x:origin.x+sign*reach*ux,y:origin.y+sign*reach*uy,reach,outward,radius};
}

/** Keep the annotation touch target clear of the shaft, handle and section marker. */
function placePointCaption(label: SVGTextElement, load: Load, h: ReturnType<typeof pointHandle>) {
    const box = label.getBBox();
    const origin = screen(position(model,load.member,load.t));
    const clearance = 5/(svg.getScreenCTM()?.a || 1);
    const obstacles = [...svg.querySelectorAll<SVGGraphicsElement>('.cut-marker,[data-horizontal-reaction] text')]
        .map(element => element.getBBox());
    obstacles.push(new DOMRect(Math.min(origin.x,h.x),Math.min(origin.y,h.y),
        Math.abs(origin.x-h.x),Math.abs(origin.y-h.y)));
    const left = h.x-h.radius-clearance-box.width, right = h.x+h.radius+clearance;
    const above = Math.min(h.y,origin.y)-box.height-clearance, below = Math.max(h.y,origin.y)+clearance;
    const sides = h.x < origin.x ? [left,right] : [right,left];
    const levels = h.y > origin.y ? [below,above] : [above,below];
    let best = {x:0,y:0,score:Infinity};
    for (const x of sides) for (const y of levels) {
        const px = Math.max(clearance, Math.min(x,canvasWidth-box.width-clearance));
        const py = Math.max(clearance, Math.min(y,canvasHeight-box.height-clearance));
        let score = Math.abs(px-x) + Math.abs(py-y);
        for (const blocked of obstacles) {
            const w = Math.min(px+box.width,blocked.x+blocked.width+clearance)-Math.max(px,blocked.x-clearance);
            const ht = Math.min(py+box.height,blocked.y+blocked.height+clearance)-Math.max(py,blocked.y-clearance);
            if (w>0 && ht>0) score += w*ht;
        }
        if (score < best.score) best={x:px,y:py,score};
    }
    label.setAttribute('x',String(Number(label.getAttribute('x'))+best.x-box.x));
    label.setAttribute('y',String(Number(label.getAttribute('y'))+best.y-box.y));
}

function loadDrawing(load: Load, envelopes: ReturnType<typeof loadEnvelopes>) {
    const p = screen(position(model, load.member, load.t));
    const label = loadLabels(model).get(load.id)!;
    const color = courseColors.force;
    const caption = (full: string) => compactLabels ? label : full;
    const tag = `class="clickable" ${load.kind === 'force' && isDrawingSandbox() ? 'data-point-force' : ''} data-object="load" data-id="${escape(load.id)}"`;
    // Concentric arcs keep each applied couple centred on its attachment.
    const labelBelow = p.y < canvasHeight / 2;
    const preceding = model.loads.slice(0, model.loads.indexOf(load));
    const coupleLane = load.kind === 'moment' ? preceding.filter(other => {
        if (other.kind !== 'moment') return false;
        const origin = screen(position(model, other.member, other.t));
        return Math.hypot(origin.x - p.x, origin.y - p.y) < 1;
    }).length : 0;
    if (load.kind === 'force' && Math.hypot(load.fx, load.fy) < 1e-12 || load.kind === 'moment' && Math.abs(load.mz) < 1e-12)
        return `<g ${tag}><circle cx="${p.x}" cy="${p.y}" r="16" class="node-hit"/><text x="${p.x + 8}" y="${load.kind === 'moment' ? (labelBelow ? p.y + 49 + 10 * coupleLane : p.y - 35 - 10 * coupleLane) : p.y - 15}" dy="${labelBelow ? coupleLane : -coupleLane}em" class="svg-label">${symbolLabel(caption(`${label} = 0 ${load.kind === 'force' ? 'kN' : 'kN m'}`))}</text></g>`;
    if (load.kind === 'force') {
        const magnitude = Math.hypot(load.fx, load.fy);
        const handle = selected?.type === 'load' && selected.id === load.id && isDrawingSandbox() ? pointHandle(load) : undefined;
        return `<g ${tag}>${forceSymbol(p.x, p.y, load.fx, load.fy, color, caption(`${label} = ${number(magnitude)} kN`), (handle?.reach ?? pointReach(load)) - 5, 5, handle?.outward)}</g>`;
    }
    if (load.kind === 'moment') {
        return `<g ${tag}>${momentSymbol(p.x, p.y, load.mz, color, caption(`${label} = ${number(Math.abs(load.mz))} kN m`), 25 + 10 * coupleLane, coupleLane, labelBelow)}</g>`;
    }
    const end = screen(position(model, load.member, load.end));
    const dx = end.x - p.x, dy = p.y - end.y;
    const length = Math.hypot(dx, dy);
    const axis = lineLoadAxis(load, dx / length, dy / length);
    function limit(point: { x: number; y: number }, intensity: number, station: number) {
        // A point force at the same station can share this line of action.
        // Leave its arrowhead distinct and close the distributed load with a rule.
        const boundaryOnly = model.loads.some(other => {
            if (other.kind !== 'force') return false;
            const magnitude = Math.hypot(other.fx, other.fy);
            if (!magnitude || Math.abs(other.fx * axis.y - other.fy * axis.x) > magnitude * 1e-8) return false;
            const origin = screen(position(model, other.member, other.t));
            return Math.hypot(origin.x - point.x, origin.y - point.y) < 1e-6;
        });
        // End each tip on the member edge or joint outline.
        const member = model.members.find(item => item.id === load.member)!;
        const jointId = station === 0 ? member.a : station === 1 ? member.b : undefined;
        const joint = jointId && model.nodes.find(item => item.id === jointId);
        const gap = joint ? (joint.joint === 'pinned' ? 6 : 3) : 2;
        return { ...point, intensity, boundaryOnly, gap };
    }
    const sheet = { width: canvasWidth, height: canvasHeight, pixelsPerUnit: svg.getScreenCTM()?.a || 1 };
    const profile = envelopes.profiles.get(load.id)!;
    const arrows = distributedLoad(limit(p, profile.fy, load.t), limit(end, profile.qEnd, load.end),
        axis, 53, sheet, envelopes.maximum, profile.divider);
    const loadShape = arrows || `<path class="hit" d="M ${p.x} ${p.y} L ${end.x} ${end.y}"/>`;
    const endpointLabel = (end: string) => `${label}${label.includes('_') ? ',' : '_'}${end}`;
    const sign = load.direction === undefined ? -1 : 1;
    const axisLabel = load.direction === undefined ? '↓ +' : load.direction === 'member-normal' ? '+local y' : number(load.direction) + '° global';
    const intensityLabel = load.qEnd === load.fy ? `${label} = ${number(sign * load.fy)}` : `${endpointLabel('a')} = ${number(sign * load.fy)} → ${endpointLabel('b')} = ${number(sign * load.qEnd)}`;
    const fraction = profile.divider ? .3 : profile.components.length > 1 ? .7 : .5;
    const middle = { x: p.x + fraction * (end.x - p.x), y: p.y + fraction * (end.y - p.y) };
    // Leave room for the peak response ordinate above or below a beam.
    const clearance = layer !== 'none' && Math.abs(axis.y) > 0.9 ? 97 : 78;
    const offset = -Math.sign(load.fy + load.qEnd || load.fy || 1) * clearance;
    const x = compactLabels ? middle.x + axis.x * offset : middle.x;
    const y = compactLabels ? middle.y - axis.y * offset + 5 : Math.min(p.y, end.y) - 67;
    const text = compactLabels ? label : `${intensityLabel} kN/m (${axisLabel})`;
    return `<g ${tag}>${loadShape}<text class="svg-label" x="${x}" y="${y}" text-anchor="middle">${symbolLabel(text)}</text></g>`;
}
function jointDrawing(node: Point) {
    const p = screen(node), connected = jointConnections(model, node);
    const others = connected.filter(item => item.member.id !== referenceMember(model, node.id));
    const pinned = others.length > 0 && others.every(item => item.rule.axial === 'rigid' && item.rule.transverse === 'rigid' && item.rule.rotation === 'free');
    const semiRigid = others.length > 0 && others.every(item => item.rule.axial === 'rigid' && item.rule.transverse === 'rigid' && typeof item.rule.rotation === 'number');
    // Continuous members meet without a symbol. The invisible hit area below
    // still anchors the label and lets students select or drag the joint.
    let shape = '';
    if (pinned) shape = openJoint(p.x, p.y, 5.5);
    else if (semiRigid) shape = rotationalSpring(p.x, p.y);
    else for (const { member, end, rule } of others) {
        if (Object.values(rule).every(value => value === 'rigid')) continue;
        const opposite = screen(position(model, member.id, end === 'a' ? 1 : 0));
        const length = Math.hypot(opposite.x - p.x, opposite.y - p.y);
        const q = { x: p.x + (opposite.x - p.x) / length * 19, y: p.y + (opposite.y - p.y) / length * 19 };
        if (rule.axial === 'free' && rule.transverse === 'rigid' && rule.rotation === 'free') {
            const angle = Math.atan2(opposite.y - p.y, opposite.x - p.x) * 180 / Math.PI;
            shape += `<g transform="translate(${q.x} ${q.y}) rotate(${angle})" stroke="${courseColors.member}" stroke-width="1.5"><circle r="4" fill="white"/><path d="M -9 -6 H 9 M -9 6 H 9"/></g>`;
        } else if (typeof rule.rotation === 'number' && rule.axial === 'rigid' && rule.transverse === 'rigid') shape += rotationalSpring(q.x, q.y);
        else if (rule.rotation === 'free' && rule.axial === 'rigid' && rule.transverse === 'rigid') shape += openJoint(q.x, q.y, 5.5);
        else shape += `<path d="M ${q.x} ${q.y - 7} l 7 7 l -7 7 l -7 -7 Z" fill="white" stroke="${courseColors.member}" stroke-width="1.5"/>`;
    }
    // Put labels away from the directions occupied by connected members. This
    // moves only text; the node marker and all applied actions remain anchored.
    const candidates = [{ x: -16, y: -15 }, { x: 16, y: -15 }, { x: 18, y: 19 }, { x: -18, y: 19 }];
    const offset = candidates.sort((a, b) => {
        const score = (candidate: { x: number; y: number }) => connected.reduce((sum, item) => {
            const other = screen(position(model, item.member.id, item.end === 'a' ? 1 : 0));
            const direction = ((other.x - p.x) * candidate.x + (other.y - p.y) * candidate.y) / (Math.hypot(other.x - p.x, other.y - p.y) * Math.hypot(candidate.x, candidate.y));
            return sum + Math.max(0, direction);
        }, 0);
        return score(a) - score(b);
    })[0];
    const custom = others.some(item => Object.values(item.rule).some(value => value !== 'rigid'));
    const kind = pinned ? 'pinned' : semiRigid ? 'semi-rigid' : custom ? 'custom' : 'rigid';
    const title = { rigid: 'Rigid joint', pinned: 'Pinned joint', 'semi-rigid': 'Semi-rigid joint', custom: 'Joint with member-specific constraints' };
    const label = nodeLabels(model).get(node.id);
    const active = selected?.type === 'node' && selected.id === node.id;
    return `<g class="clickable" data-object="node" data-id="${escape(node.id)}" data-joint-symbol="${kind}">
        <title>${title[kind]} ${label}</title>
        <circle cx="${p.x}" cy="${p.y}" r="13" class="node-hit${active ? ' selected' : ''}"/>
        ${shape}
        <text x="${p.x + offset.x}" y="${p.y + offset.y}" text-anchor="middle" class="node-label">${label}</text>
    </g>`;
}
function responsesVisible() {
    return (mode !== 'sandbox' || inspecting) && (mode !== 'practice' || practiceResultsVisible) && (!portalExercise || momentExercise?.visible === true);
}
const charts = document.createElement('div');
charts.className = 'beam-charts';
charts.innerHTML = '<div class="plot-cut" role="slider" tabindex="0" aria-label="Cut from left end in metres" aria-valuemin="0"></div><div class="cut-limits" hidden></div><div class="plot-links"></div>';
const limits = charts.querySelector<HTMLElement>('.cut-limits')!;
const plotCut = charts.firstElementChild as HTMLElement;
const plotLinks = charts.lastElementChild as HTMLElement;
let diagramCache: { analysis: Analysis; member: string; beam?: Beam } | undefined;

function alignDiagrams() {
    const eligible = beamWorkspace && isDrawingSandbox() && responsesVisible() && analysis.status==='stable';
    if (eligible && (diagramCache?.analysis!==analysis || diagramCache.member!==currentMember)) {
        diagramCache = {analysis,member:currentMember,beam:beamIntervals(model,currentMember)};
        plotLinks.innerHTML = diagramCache.beam ? criticalLinks(diagramCache.beam) : '';
    }
    const beam = eligible ? diagramCache?.beam : undefined;
    pairAction.hidden = !beam;
    // The result rows open individual diagrams. The full toolbar remains
    // available when focus view hides the results or there is no sample.
    $('layers').classList.toggle('direct-plots',!!beam && !!$('section-results').querySelector('[data-plot]'));
    charts.hidden = !paired || !beam;
    pairAction.setAttribute('aria-pressed',String(!charts.hidden));
    pairAction.classList.toggle('active',!charts.hidden);
    controls.showLayer(charts.hidden ? layer : '');
    $('moment-options').hidden = charts.hidden && layer!=='M';
    if (!beam || charts.hidden) return false;
    const matrix = svg.getScreenCTM(), rect = svg.getBoundingClientRect();
    if (!matrix || !rect.width) return false;
    const start = position(model,currentMember,0);
    const distance = beam.offset+sectionT*(position(model,currentMember,1).x-start.x);
    // Include the SVG's aspect-ratio padding as well as zoom and pan.
    const left = matrix.e-rect.left + matrix.a*screen({x:start.x-beam.offset,y:start.y}).x;
    const right = left+matrix.a*view.scale*beam.length;
    plotCut.innerHTML = beamDiagrams(beam,{width:rect.width,left,right,tension:side==='tension',cut:{x:distance,face:cutSide()}});
    // At a jump the selected face alone cannot describe the shear change.
    const leftLimit = sectionAt(beam, distance, 'left');
    const rightLimit = sectionAt(beam, distance, 'right');
    limits.hidden = Math.abs(leftLimit.V-rightLimit.V) < 1e-8;
    if (!limits.hidden) {
        const shear = (symbol:string, value:number) => math(symbol+'='+quantity(
            (value > 0 ? '+' : '')+formatSectionResult(value), measureUnits.force));
        const values = [shear('V^{-}',leftLimit.V),shear('V^{+}',rightLimit.V)];
        if (Math.abs(leftLimit.M-rightLimit.M) < 1e-8)
            values.push(math('M='+quantity(formatSectionResult(leftLimit.M),measureUnits.moment)));
        limits.innerHTML = values.join(' ');
    }
    plotCut.setAttribute('aria-valuemax',String(beam.length));
    plotCut.setAttribute('aria-valuenow',String(distance));
    function moveCut(x:number,face:'left'|'right') {
        const point = sectionAt(beam!,Math.max(0,Math.min(x,beam!.length)),face);
        currentMember = point.member;
        sectionT = point.station;
        $<HTMLSelectElement>('frame-side').value = sectionT===1 ? 'left' : sectionT===0 ? 'right' : face;
        render();
    }
    plotCut.onclick = event => {
        const s = (event.clientX-plotCut.getBoundingClientRect().left-left)/(right-left)*beam.length;
        const snap = beam.intervals.find(p=>Math.abs(p.to-s)*(right-left)/beam.length<5);
        moveCut(snap?.to ?? s,snap && s<snap.to ? 'left':'right');
    };
    plotCut.onkeydown = event => {
        const step = beam.length/100;
        const target = {ArrowLeft:distance-step,ArrowRight:distance+step,Home:0,End:beam.length}[event.key];
        if (target===undefined) return;
        event.preventDefault();
        moveCut(target,target<distance?'left':'right');
    };
    plotLinks.onclick = event => {
        const action = (event.target as Element).closest<HTMLButtonElement>('[data-distance]');
        if (action) moveCut(Number(action.dataset.distance),action.dataset.limit==='left'?'left':'right');
    };
    return true;
}

function renderCanvas() {
    sizeDrawing();
    const sandbox = isDrawingSandbox();
    if (sandbox && autoFit && !drag && !rotation && !start) fit();
    const fitControl = $('fit');
    fitControl.setAttribute('aria-label',sandbox ? 'Auto fit' : 'Fit drawing');
    fitControl.title = !sandbox ? 'Fit drawing' : autoFit ? 'Pause auto fit' : 'Auto fit · Keep the whole structure in view';
    if (sandbox) fitControl.setAttribute('aria-pressed', String(autoFit));
    else fitControl.removeAttribute('aria-pressed');
    compactLabels = sandbox && compactDrawing(model);
    svg.toggleAttribute('data-compact', compactLabels);
    // Font sizes inside the viewBox shrink with the entire sheet. Compensate
    // before measuring the labels and placing the cut grip.
    if (sandbox) {
        const scale = svg.getScreenCTM()?.a || 1;
        svg.style.setProperty('--drawing-label-size', Math.max(16,Math.min(32,13/scale))+'px');
    }
    const showReactions = $<HTMLInputElement>('show-reactions').checked && responsesVisible();
    const diagramNote = $('frame-diagram-note');
    diagramNote.hidden = true;
    if (svg.nextElementSibling !== diagramNote) svg.after(diagramNote);
    if (compactLabels) {
        if (diagramNote.nextElementSibling !== drawingValues) diagramNote.after(drawingValues);
        if (lastKey?.analysis !== analysis || lastKey.showReactions !== showReactions) {
            drawingValues.innerHTML = drawingKey(model, showReactions ? analysis.reactions : []);
            lastKey = { analysis, showReactions };
        }
        drawingValues.hidden = !drawingValues.childElementCount;
    } else drawingValues.hidden = true;
    const signsExpanded = isDrawingSandbox() || ($('workspace-conventions').querySelector('details')?.open ?? false);
    $('workspace-conventions').innerHTML = workspaceConventions(model, currentMember);
    $('workspace-conventions').querySelector('details')!.open = signsExpanded;
    const grid = Math.max(0.05, Number($<HTMLInputElement>('grid-spacing').value) || 0.5);
    // Thin the dots at small scales without changing the snap spacing.
    const step = grid * view.scale;
    const spacing = sandbox ? step * Math.max(1, Math.ceil(14 / step)) : step;
    const origin = screen({ x: 0, y: 0 });
    let drawing = `<defs><pattern id="grid" width="${spacing}" height="${spacing}" patternUnits="userSpaceOnUse" x="${origin.x % spacing}" y="${origin.y % spacing}"><circle cx="0" cy="0" r="1" fill="#dce5df"/></pattern></defs><rect width="${canvasWidth}" height="${canvasHeight}" fill="url(#grid)"/>`;
    const aligned = alignDiagrams();
    if (sandbox) drawingWorkspace.describeView(inspecting, aligned, layer);
    const pinned = diagramPin.update(isDrawingSandbox() && responsesVisible() && !aligned,model,analysis,layer,currentMember,sectionT,cutSide());
    const comparison = $('diagram-comparison');
    // The comparison panel is the permanent end of the drawing group.
    if (beamWorkspace && charts.nextElementSibling!==comparison) comparison.before(charts);
    const plots = pinned ? [{solution:analysis, reference:false},{solution:pinned.analysis, reference:true}] :
        [{solution:analysis,reference:false}];
    const all = analysis.elements.flatMap(e => e.samples);
    if (!aligned && analysis.status === 'stable' && layer !== 'none' && responsesVisible()) {
        if (layer === 'displacement') {
            const maximum = Math.max(...all.map(p => Math.hypot(p.ux, p.uy)), pinned?.peak ?? 0, 1e-12), magnification = 55 / (view.scale * maximum);
            for (const plot of plots) for (const element of plot.solution.elements) {
                const path = element.samples.map((p, i) => { const q = screen({ x: p.x + p.ux * magnification, y: p.y + p.uy * magnification }); return `${i ? 'L' : 'M'} ${q.x} ${q.y}`; }).join(' ');
                drawing += `<path data-diagram="${plot.reference ? 'pinned' : 'current'}" d="${path}" fill="none" stroke="${courseColors.reaction}" stroke-width="2.5" pointer-events="none"/>`;
            }
            diagramNote.textContent = 'Displacement magnification ×' + number(magnification) + '. Reported displacements are unscaled.';
            diagramNote.hidden = false;
        }
        else {
            const field = layer as 'N' | 'V' | 'M', maximum = Math.max(...all.map(p => Math.abs(p[field])), pinned?.peak ?? 0, 1e-10), scale = 70 / maximum;
            const color = field === 'V' ? courseColors.member : courseColors.force;
            for (const plot of plots) for (const element of plot.solution.elements) {
                const direction = field === 'M' ? (side === 'tension' ? -1 : 1) : 1;
                const points = element.samples.map(p => screen({ x: p.x - element.s * p[field] * scale / view.scale * direction, y: p.y + element.c * p[field] * scale / view.scale * direction }));
                const a = screen(element.samples[0]), b = screen(element.samples.at(-1)!);
                const path = `M ${a.x} ${a.y} ` + points.map(p => `L ${p.x} ${p.y}`).join(' ') + ` L ${b.x} ${b.y} Z`;
                drawing += `<path data-diagram="${plot.reference ? 'pinned' : 'current'}" d="${path}" fill="${color}" fill-opacity=".11" stroke="${color}" stroke-width="1.3" pointer-events="none"/>`;
            }
            const section = sectionSample();
            if (section && document.body.classList.contains('drawing-workspace')) {
                const member = model.members.find(item => item.id === currentMember)!;
                const a = position(model, member.id, 0), b = position(model, member.id, 1);
                const length = Math.hypot(b.x - a.x, b.y - a.y);
                const sense = field === 'M' && side === 'tension' ? -1 : 1;
                const offset = section[field] * scale * sense / view.scale;
                const station = position(model, member.id, sectionT);
                const dot = screen({x: station.x - (b.y-a.y)/length*offset, y: station.y + (b.x-a.x)/length*offset});
                drawing += `<circle class="cut-ordinate" data-side="${cutSide()}" cx="${dot.x}" cy="${dot.y}" r="5"><title>Selected ${field} = ${formatSectionResult(section[field])} ${field === 'M' ? 'kN m' : 'kN'}</title></circle>`;
            }
            // Retain the scale note at zero response so a load edit cannot shift the inspector dial.
            if (all.length) {
                const peak = all.reduce((a, b) => Math.abs(a[field]) > Math.abs(b[field]) ? a : b);
                diagramNote.innerHTML = (pinned ? 'Current peak ' : 'Peak ') + math('|' + field + '|=' + quantity(number(Math.abs(peak[field])), field === 'M' ? measureUnits.moment : measureUnits.force)) + (pinned ? ' · Shared diagram scale' : ' · Diagram scaled to fit');
                diagramNote.hidden = false;
            }
        }
    }
    if (sandbox && activity === 'solve' && courseSolution?.usesSection() && analysis.status === 'stable' && currentMember) {
        const { retainEnd } = retainedSegment(sectionT,cutSide(),courseSolution.retainedPortion());
        const selectedMember = model.members.find(m=>m.id===currentMember);
        const attached = selectedMember && attachedMembers(model,selectedMember,retainEnd);
        if (attached) {
            const span = (id: string, start: number, end: number) => {
                const a = screen(position(model,id,start)), b = screen(position(model,id,end));
                return `M${a.x} ${a.y}L${b.x} ${b.y}`;
            };
            const path = span(currentMember,retainEnd ? 1 : 0,sectionT)+attached.map(m=>span(m.id,0,1)).join('');
            drawing += `<path class="retained-span" pointer-events="none" d="${path}"/>`;
        }
    }
    for (const member of model.members) {
        const a = screen(position(model, member.id, 0)), b = screen(position(model, member.id, 1));
        drawing += `<g class="clickable" data-object="member" data-id="${escape(member.id)}"><path d="M ${a.x} ${a.y} L ${b.x} ${b.y}" stroke="${courseColors.member}" stroke-width="${selected?.id === member.id ? 6 : courseStroke.member}" stroke-linecap="round"/><path d="M ${a.x} ${a.y} L ${b.x} ${b.y}" class="hit"/></g>`;
    }
    for (const support of model.supports)
        drawing += supportDrawing(support);
    const envelopes = loadEnvelopes(model.loads);
    for (const load of model.loads) {
        if (selected?.type === 'load' && selected.id === load.id && document.body.classList.contains('drawing-workspace')) {
            const attachment = screen(position(model, load.member, load.t));
            drawing += `<circle class="attachment-ring" cx="${attachment.x}" cy="${attachment.y}" r="11" pointer-events="none"/>`;
        }
        drawing += loadDrawing(load, envelopes);
    }
    if (sandbox && drawingLesson && drawingLesson.week === 4 && originalLessonDrawing) {
        for (const station of workshopStations(originalLessonDrawing, model)) {
            const p = screen(station);
            drawing += `<g data-station="${station.name}" pointer-events="none"><circle cx="${p.x}" cy="${p.y}" r="0" fill="none"/><text x="${p.x}" y="${p.y + 27}" text-anchor="middle" class="node-label">${station.name}</text></g>`;
        }
    }
    for (const node of model.nodes) drawing += jointDrawing(node);
    if (showReactions)
        for (const reaction of analysis.reactions) {
            const p = screen(reaction);
            const node = model.nodes.find(node => Math.hypot(node.x - reaction.x, node.y - reaction.y) < 1e-7);
            const label = node ? nodeLabels(model).get(node.id)! : `R${analysis.reactions.indexOf(reaction) + 1}`;
            if (Math.abs(reaction.fy) > 1e-7)
                drawing += `<g pointer-events="none" class="${p.x > canvasWidth * .75 ? 'reaction-label-left' : ''}">${forceSymbol(p.x, p.y, 0, reaction.fy, courseColors.reaction, compactLabels && node ? '' : `${label}ᵧ = ${number(Math.abs(reaction.fy))} kN`, 42, 44)}</g>`;
            if (Math.abs(reaction.fx) > 1e-7)
                drawing += `<g pointer-events="none" data-horizontal-reaction>${forceSymbol(p.x, p.y, reaction.fx, 0, courseColors.reaction, compactLabels && node ? '' : `${label}ₓ = ${number(Math.abs(reaction.fx))} kN`, 42, 20)}</g>`;
            if (Math.abs(reaction.mz) > 1e-7)
                drawing += `<g pointer-events="none" data-moment-reaction>${momentSymbol(p.x, p.y, reaction.mz, courseColors.reaction, compactLabels && node ? '' : `M_${label} = ${number(Math.abs(reaction.mz))} kN m`, compactLabels ? 30 : 37)}</g>`;
        }
    if (analysis.mechanism && sandbox && inspecting && beamWorkspace) {
        // A sliding release can have different motions on either side of one
        // joint. Do not join those ends with a fictitious displaced member.
        const joints = analysis.mechanism.flatMap(p => p.node ? [{...p,id:p.node}] : []);
        const sliding = model.members.some(m => [m.connectionA,m.connectionB].some(end =>
            end && (end.axial==='free' || end.transverse==='free')));
        const motion = permittedMotion(joints,sliding ? [] : model.members.map(m=>[m.a,m.b]),screen,44);
        const note = $('status').querySelector('.status-message');
        if (motion) drawing += motion.markup;
        if (note) note.textContent = motion && !sliding
            ? motion.name+'. The dashed outline shows one exaggerated small motion. Which restraint would prevent it?'
            : 'Check the released member ends and the restraint directions. A free motion remains.';
    } else if (analysis.mechanism && (!sandbox || inspecting))
        for (const motion of analysis.mechanism) {
            const p = screen(motion);
            drawing += `<path class="mechanism" d="M ${p.x} ${p.y} l ${motion.ux * 60} ${-motion.uy * 60}" stroke-width="3"/>`;
        }
    const showCut = !sandbox || !beamWorkspace || inspecting || (activity==='solve' && courseSolution?.usesSection());
    if (showCut && currentMember && model.members.some(m => m.id === currentMember) && analysis.status === 'stable') {
        const a = position(model, currentMember, 0), b = position(model, currentMember, 1), p = screen(position(model, currentMember, sectionT));
        const length = Math.hypot(b.x - a.x, b.y - a.y), nx = -(b.y - a.y) / length, ny = -(b.x - a.x) / length;
        drawing += `<path class="cut-marker selected-cut" d="M ${p.x - nx * 40} ${p.y - ny * 40} L ${p.x + nx * 40} ${p.y + ny * 40}" pointer-events="none"/><circle cx="${p.x}" cy="${p.y}" r="3" fill="var(--accent)"/>`;
    }
    if (start && hover) {
        const a = screen(start), b = screen(hover);
        drawing += `<path d="M ${a.x} ${a.y} L ${b.x} ${b.y}" stroke="var(--figure-force)" stroke-width="3" stroke-dasharray="6 5"/><circle cx="${a.x}" cy="${a.y}" r="5" fill="var(--figure-force)"/>`;
    }
    if (hover && tool !== 'select') {
        const p = screen(hover);
        drawing += `<circle cx="${p.x}" cy="${p.y}" r="8" fill="none" stroke="var(--figure-force)" stroke-width="1.5"/>`;
    }
    if (freeDrawing && mode==='sandbox' && (tool==='member' || !model.members.length)) {
        const prompt = tool!=='member' ? 'Choose Member to begin.' : start ? 'Select the other end of the member.' :
            model.members.length ? 'Select the start of another member or choose a different tool.' : 'Select the start of the first member.';
        const hint = $('tool-hint');
        if (hint.textContent!==prompt) hint.textContent = prompt;
    } else if (!model.members.length)
        drawing += `<text x="${canvasWidth / 2}" y="${canvasHeight / 2 - 20}" text-anchor="middle" class="svg-label" style="font-size:23px">Your structure starts here.</text><text x="${canvasWidth / 2}" y="${canvasHeight / 2 + 15}" text-anchor="middle" class="svg-value">Choose Draw member, then its two endpoints.</text>`;
    const dimensions = sandbox && activity !== 'analyse' && autoFit && !drag && !rotation && !start
        ? drawingDimensions(model, screen, canvasWidth, canvasHeight,
            parseFloat(svg.style.getPropertyValue('--drawing-label-size')),!!showCut)
        : '';
    if (dimensions) drawing += dimensions;
    else if (model.members.length && sandbox) {
        // The scale bar measures undeformed model length, independently of diagram magnification.
        const metres = 2 ** Math.floor(Math.log2(90 / view.scale));
        const end = svg.classList.contains('frame-drawing') ? (canvasWidth + metres * view.scale) / 2 : canvasWidth - 25;
        const begin = end - metres * view.scale;
        drawing += `<g class="drawing-scale" aria-label="Drawing scale"><path d="M${begin} ${canvasHeight - 34}v6H${end}v-6"/><text x="${(begin + end) / 2}" y="${canvasHeight - 39}" text-anchor="middle">${number(metres)} m</text></g>`;
    }
    geometry.innerHTML = drawing;
    if (selected && document.body.classList.contains('drawing-workspace')) {
        const target = svg.querySelector('[data-object="' + CSS.escape(selected.type) + '"][data-id="' + CSS.escape(selected.id) + '"]');
        target?.classList.add('drawing-selection');
    }
    if (isDrawingSandbox()) {
        const point = selected?.type === 'load' ? model.loads.find(l => l.id === selected?.id && l.kind === 'force') : undefined;
        if (point && Math.hypot(point.fx,point.fy) >= 1e-12) {
            const h = pointHandle(point);
            const caption = svg.querySelector<SVGTextElement>(`[data-point-force][data-id="${CSS.escape(point.id)}"] text`);
            if (caption) placePointCaption(caption,point,h);
            const angle = number(wrap(pointAngle(point)));
            const textX = Math.max(45,Math.min(canvasWidth-45,h.x));
            const textY = h.y > canvasHeight-65 ? h.y-h.radius-8 : h.y+h.radius+21;
            geometry.insertAdjacentHTML('beforeend',`<g data-rotate-force="${escape(point.id)}" class="rotate-handle"><title>Rotate point load</title>
                <circle cx="${h.x}" cy="${h.y}" r="${h.radius}" fill="transparent"/>
                <circle cx="${h.x}" cy="${h.y}" r="${h.radius*.26}" fill="#fffdf6" stroke="${courseColors.force}" stroke-width="2"/>
                </g>${rotation?.changed ? `<text class="rotate-angle svg-value" x="${textX}" y="${textY}" text-anchor="middle" pointer-events="none">${angle}°</text>` : ''}`);
        }
    }
    if (compactLabels) placeDrawingLabels(svg);
    else fitCanvasAnnotations();
    for (const label of svg.querySelectorAll<SVGTextElement>('[data-point-force] text')) {
        const box = label.getBBox();
        const hit = document.createElementNS('http://www.w3.org/2000/svg','rect');
        hit.setAttribute('data-force-annotation','');
        hit.setAttribute('x',String(box.x-2)); hit.setAttribute('y',String(box.y-2));
        hit.setAttribute('width',String(box.width+4)); hit.setAttribute('height',String(box.height+4));
        hit.setAttribute('fill','transparent');
        label.after(hit);
    }
    const member = model.members.find(m => m.id === currentMember);
    const inspect = isDrawingSandbox() && tool === 'select' && analysis.status === 'stable' && member;
    svg.setAttribute('role',inspect ? 'group' : 'img');
    updateCutGrip(inspect && showCut ? {
        member:member.id, start:screen(position(model,member.id,0)), end:screen(position(model,member.id,1)),
        distance:beamWorkspace ? formatSectionResult(drawingMemberLength(model,member.id)*sectionT)+
            ' m from '+nodeLabels(model).get(member.a) : undefined,
        parameter:sectionT, face:cutSide(), stations:[0,1,
            ...model.supports.filter(s=>s.member===member.id).map(s=>s.t),
            ...model.loads.filter(l=>l.member===member.id).flatMap(l=>l.kind==='distributed' ? [l.t,l.end] : [l.t])]
    } : undefined);

}

/** Keep labels legible at the canvas edges without moving their force vectors.
 * Measure all labels before writing positions to avoid repeated layout passes.
 */
function fitCanvasAnnotations(): void {
    const bounds = svg.getBoundingClientRect();
    const pixelScale = svg.getScreenCTM()?.a;
    if (!pixelScale || bounds.width === 0) return;
    // On the phone portal sheet use the space outside each column. Keep the
    // caption above its reaction shaft and the base moment beside its arc.
    if (narrowWorkspace.matches && (isPortalWorkspace || portalExercise)) {
        for (const label of svg.querySelectorAll<SVGTextElement>('[data-horizontal-reaction] text')) {
            const vector = label.closest<SVGElement>('[data-vector]')!;
            const x = Number(vector.dataset.originX), left = x <= canvasWidth/2;
            label.setAttribute('text-anchor',left ? 'end' : 'start');
            label.setAttribute('x',String(x + (left ? -38 : 38)));
            label.setAttribute('y',String(Number(vector.dataset.originY)-10));
        }
    }
    const adjustments = Array.from(svg.querySelectorAll<SVGTextElement>('.svg-label, .svg-value')).map(label => {
        const box = label.getBoundingClientRect();
        const shift = box.left < bounds.left + 8 ? bounds.left + 8 - box.left
            : box.right > bounds.right - 8 ? bounds.right - 8 - box.right : 0;
        return { label, shift, left: box.left + shift, right: box.right + shift, top: box.top, bottom: box.bottom };
    });
    const forceLabels = adjustments.filter(({label}) => label.closest('[data-object="load"] [data-vector="force"]'));
    const fixedCaptions = adjustments.filter(({label}) => label.closest('[data-moment-reaction]'));
    const obstacles = [...forceLabels, ...fixedCaptions, ...[...svg.querySelectorAll('.node-label')].map(label=>label.getBoundingClientRect())]
        .sort((a,b)=>b.bottom-a.bottom);
    for (const annotation of adjustments) {
        const {label, shift} = annotation;
        if (shift) label.setAttribute('x', String(Number(label.getAttribute('x')) + shift / pixelScale));
        if (!label.closest('[data-horizontal-reaction]')) continue;
        // When the two text boxes meet, lift only the reaction caption.
        // Keep both force vectors on their original lines of action.
        let bottom = annotation.bottom;
        for (const force of obstacles) {
            if (force.right + 6 <= annotation.left || force.left >= annotation.right + 6) continue;
            const top = bottom - (annotation.bottom - annotation.top);
            if (bottom > force.top - 6 && top < force.bottom + 6) bottom = force.top - 6;
        }
        if (bottom < annotation.bottom) {
            const delta = (bottom - annotation.bottom) / pixelScale;
            const x = Number(label.getAttribute('x')), y = Number(label.getAttribute('y'));
            label.setAttribute('y', String(y + delta));
            if (isPortalWorkspace || portalExercise) {
                const leader = document.createElementNS(svg.namespaceURI,'path');
                leader.setAttribute('d', `M${x} ${y}v${delta + 3}`);
                leader.setAttribute('stroke',courseColors.reaction);
                leader.setAttribute('stroke-width','1');
                label.before(leader);
            }
        }
    }
}
// Re-establish original label anchors after a viewport or font-metric change.
window.addEventListener('resize', renderCanvas);
document.fonts.addEventListener('loadingdone', renderCanvas);
void document.fonts.ready.then(renderCanvas);
function inspector(): void {
    renderInspector({
        container: $('inspector'), model, analysis, selected,
        resultsVisible: responsesVisible(),
        commit, adjustLoad: (edit, first) => editModel(edit, first, true), clearSelection: () => { selected = null; inspector(); },
        removeSelected, projectToMember: projection, notify: toast,
    });
}
function removeSelected() {
    if (!selected)
        return;
    commit(() => {
        if (selected!.type === 'node') {
            const members = model.members.filter(m => m.a === selected!.id || m.b === selected!.id).map(m => m.id);
            model.members = model.members.filter(m => !members.includes(m.id));
            model.loads = model.loads.filter(l => !members.includes(l.member));
            model.supports = model.supports.filter(s => !members.includes(s.member));
            model.nodes = model.nodes.filter(n => n.id !== selected!.id);
        }
        else if (selected!.type === 'member') {
            model.members = model.members.filter(m => m.id !== selected!.id);
            model.loads = model.loads.filter(l => l.member !== selected!.id);
            model.supports = model.supports.filter(s => s.member !== selected!.id);
        }
        else if (selected!.type === 'load')
            model.loads = model.loads.filter(l => l.id !== selected!.id);
        else
            model.supports = model.supports.filter(s => s.id !== selected!.id);
        selected = null;
    });
}
function sectionSample(): Sample | undefined {
    return sampleSection(analysis, currentMember, sectionT, cutSide(), model);
}
function renderFreeBody(sample: Sample | undefined) {
    const panel = $('section-free-body');
    panel.hidden = mode !== 'sandbox' || !sample || activity==='model';
    $('section-free-body-content').innerHTML = !panel.hidden && sample
        ? sectionFreeBody(model, analysis, currentMember, sectionT, cutSide(), sample, courseSolution?.retainedPortion())
        : '';
}
function render(keepInspector = false, previewCut = false) {
    updateLessonView();
    courseGuide?.update(model);
    const member = model.members.find(m => m.id === currentMember) ?? model.members[0];
    currentMember = member?.id ?? '';
    // The course verifier grades the right-hand limit except at the member end.
    const face = document.querySelector<HTMLSelectElement>('#frame-side');
    if (face) {
        face.disabled = mode === 'practice';
        if (face.disabled) face.value = sectionT === 1 ? 'left' : 'right';
    }
    updateEvidenceBinding(previewCut);
    if (mode === 'practice') {
        const key = JSON.stringify([model, currentMember, sectionT, cutSide(), solutionStep, session.courseId]);
        if (practiceView?.key !== key) {
            practiceView = { key, answer: '', units: stepDefinitions[solutionStep].units };
            practiceResultsVisible = solutionRevealed = false;
            hintUsed = session.sawPracticeAid(model, [solutionStep], 'hint');
        }
    }
    document.body.classList.toggle('practice-predicting', mode === 'practice' && !!problem() && !practiceResultsVisible);
    if (mode === 'sandbox') courseSolution?.update({ model, member: currentMember, station: sectionT, side: cutSide(), analysis });
    const section = renderResponses({ model, analysis, currentMember, sectionT, layer, cutSide: cutSide(),
        resultsVisible: responsesVisible() });
    if (isDrawingSandbox() && beamWorkspace && inspecting) {
        $<HTMLDetailsElement>('section-free-body').open = true;
        document.querySelector<HTMLDetailsElement>('.support-reactions')!.open = true;
    }
    if (isDrawingSandbox() && beamWorkspace && inspecting && section.sample) {
        // Use the existing layer handlers so pins, scales and signs stay in sync.
        for (const [index,field] of ['N','V','M'].entries()) {
            const row = $('section-results').children[index];
            const link = document.createElement('button');
            link.type = 'button';
            link.dataset.plot = field;
            const label = row.querySelector('small')!;
            link.setAttribute('aria-label','Show '+['normal force','shear force','bending moment'][index]+' diagram');
            link.append(...row.childNodes);
            row.append(link);
            link.onclick = () => {
                $('layers').querySelector<HTMLButtonElement>('[data-layer="'+field+'"]')!.click();
                $('section-results').querySelector<HTMLElement>('[data-plot="'+field+'"]')?.focus({preventScroll:true});
            };
        }
    }
    const physicalCut = beamWorkspace && isDrawingSandbox() && !!member;
    updateDistance?.(physicalCut, model, currentMember, sectionT, physicalCut
        ? math('x')+' from '+math(nodeLabels(model).get(member.a)!)+' (m)' : '');
    document.body.classList.toggle('free-motion',physicalCut && inspecting && analysis.status==='unstable');
    document.body.classList.toggle('hide-section-controls',!!physicalCut &&
        (analysis.status!=='stable' || (activity==='solve' && !courseSolution?.usesSection())));
    drawingWorkspace.update(model, selected, section.sample, section.stationMath, section.face);
    renderFreeBody(section.sample);
    const checkedScope = document.getElementById('checked-section');
    if (checkedScope) checkedScope.innerHTML = member ? `${escape(memberLabel(model, member))} at ${section.stationMath.join(', ')} (just ${cutSide()})` : 'Choose a member.';
    controls.setHistory(history.length > 0, future.length > 0);
    if (!keepInspector) inspector();
    $('edit-selection').hidden = !selected;
    (document.querySelector('.right-panel') as HTMLElement).hidden = !selected;
    $('moment-options').hidden = !beamWorkspace && layer !== 'M';
    renderCanvas();
    if (mode === 'practice') {
        const previous = document.activeElement;
        const focusedId = previous && $('practice-panel').contains(previous) ? previous.id : '';
        renderPractice();
        if (focusedId) document.getElementById(focusedId)?.focus({ preventScroll: true });
    }
    session.updateStatus();
    if (!isCheckedWorkspace) renderWorked({ model, section: sectionT, practice: mode === 'practice', connected: session.connected,
        request: payload => session.request('/api/worked-solution', payload),
        selectSection: section => {
            sectionT = section;
            $<HTMLInputElement>('section-position').value = String(section * 1000);
            render();
        },
        reveal: () => { solutionRevealed = true; void record('reveal', '', stepDefinitions[solutionStep].units); } });
}
svg.addEventListener('click', event => {
    if (!isDrawingSandbox()) return;
    const caption = (event.target as Element).closest('[data-force-annotation]');
    const load = caption?.closest<SVGElement>('[data-point-force]');
    if (!load?.dataset.id || (tool !== 'select' && selected?.id !== load.dataset.id)) return;
    selected = {type:'load', id:load.dataset.id};
    controls.setFocus(false);
    render();
    focusSelectedEditor();
});
svg.addEventListener('pointerdown', event => {
    if (mode === 'insights')
        return;
    let target = event.target as Element;
    // Touch browsers may retarget a shaft press to the nearby draggable circle.
    // Use the physical contact point to distinguish the two editing gestures.
    if (event.pointerType === 'touch' && isDrawingSandbox()) {
        const contact = document.elementFromPoint(event.clientX,event.clientY);
        if (contact && svg.contains(contact) &&
            (target.closest('[data-rotate-force],[data-point-force]') || contact.closest('[data-rotate-force],[data-point-force]')))
            target = contact;
    }
    const p = world(event), object = target.closest<SVGElement>('[data-object]');
    if (event.button === 1 || event.button === 2) {
        drag = { kind: 'pan', x: event.clientX, y: event.clientY, cx: view.cx, cy: view.cy };
        svg.setPointerCapture(event.pointerId);
        return;
    }
    if (rotation) return;
    const handle = target.closest<SVGElement>('[data-rotate-force]');
    if (handle && isDrawingSandbox() && tool !== 'delete') {
        const load = model.loads.find(load => load.id === handle.dataset.rotateForce)!;
        const origin = position(model,load.member,load.t);
        const raw = Math.atan2(p.y-origin.y,p.x-origin.x)*180/Math.PI;
        const angle = wrap(pointAngle(load));
        rotation = {load,pointer:event.pointerId,offset:angle-raw,snap:angleSnap(angle,true),
            outward:pointHandle(load).outward,startX:event.clientX,startY:event.clientY,changed:false};
        svg.setPointerCapture(event.pointerId);
        event.preventDefault();
        return;
    }
    if (target.closest('[data-force-annotation]') && object && isDrawingSandbox() && (tool === 'select' || selected?.id === object.dataset.id)) {
        // A caption activates on click. Keep the drawing and scroll position
        // stable until release, especially for a tap over the phone editor.
        event.preventDefault();
        return;
    }
    if (tool === 'delete' && object) {
        selected = { type: object.dataset.object!, id: object.dataset.id! };
        removeSelected();
        return;
    }
    if (tool === 'select') {
        selected = object ? { type: object.dataset.object!, id: object.dataset.id! } : null;
        if (selected && ['node', 'support', 'load'].includes(selected.type)) {
            drag = { kind: selected.type, id: selected.id, before: clone(model), x: event.clientX, y: event.clientY, cx: view.cx, cy: view.cy };
            svg.setPointerCapture(event.pointerId);
        }
        if (selected?.type === 'member')
            currentMember = selected.id;
        render();
        return;
    }
    if (tool === 'member') {
        const snapped = snap(p);
        if (!start) {
            start = snapped;
            hover = snapped;
            renderCanvas();
            return;
        }
        if (Math.hypot(snapped.x - start.x, snapped.y - start.y) < 0.02) {
            toast('Choose a different end point.');
            return;
        }
        if (start.member && start.member === snapped.member) {
            toast('A member already occupies that span.');
            start = null;
            renderCanvas();
            return;
        }
        commit(() => {
            const a = ensureNode(start!), b = ensureNode(snapped);
            if (model.members.some(m => (m.a === a && m.b === b) || (m.a === b && m.b === a))) {
                toast('A member already connects these joints.');
                return;
            }
            const member = { id: id('M'), a, b, EA: 2000000, EI: 20000 };
            model.members.push(member);
            currentMember = member.id;
        });
        start = null;
        renderCanvas();
        return;
    }
    const attachment = attach(p);
    if (!attachment)
        return;
    if (tool === 'joint') {
        commit(() => {
            const nodeId = ensureNode({ ...position(model, attachment.member, attachment.t), ...attachment });
            selected = { type: 'node', id: nodeId };
        });
        return;
    }
    if (tool === 'distributed') {
        if (!start) {
            start = { ...position(model, attachment.member, attachment.t), ...attachment };
            hover = start;
            renderCanvas();
            return;
        }
        if (start.member !== attachment.member) {
            const owner = model.members.find(m=>m.id===attachment.member)!;
            const first = projection(start,owner);
            if (first.distance > 1e-9) { toast('Choose both load boundaries on the same member.'); return; }
            start = {...position(model,owner.id,first.t),member:owner.id,t:first.t};

        }
        if (Math.abs(start.t! - attachment.t) < 1e-5) {
            toast('Choose a nonzero load interval.');
            return;
        }
        const loadId = id('q');
        const editing = document.body.classList.contains('drawing-workspace');
        commit(() => {
            model.loads.push({ id: loadId, member: attachment.member, kind: 'distributed', t: Math.min(start!.t!, attachment.t), end: Math.max(start!.t!, attachment.t), fx: 0, fy: -5, mz: 0, qEnd: -5 });
            if (editing) selected = { type: 'load', id: loadId };
        });
        const placed = model.loads.find(l => l.id === loadId)!;
        toast('Load stations ' + stationLabel(placed.t) + ' to ' + stationLabel(placed.end) + (editing ? '. Edit the intensities and direction in Properties.' : '. Select the load to edit either boundary.'));
        start = null;
        renderCanvas();
        return;
    }
    commit(() => {
        if (['pin', 'roller', 'fixed', 'guided'].includes(tool)) {
            const existing = model.supports.find(s => s.member === attachment.member && Math.abs(s.t - attachment.t) < 1e-6);
            if (existing) {
                existing.kind = tool as Support['kind'];
                selected = { type: 'support', id: existing.id };
            }
            else {
                const support: Support = { id: id('S'), ...attachment, kind: tool as Support['kind'], angle: 90 };
                model.supports.push(support);
                selected = { type: 'support', id: support.id };
            }
            // Students place both fixed bases consecutively. Keep the drawing
            // surface available until they select an object for editing.
            if (portalExercise && tool === 'fixed') selected = null;
        }
        else {
            const load: Load = { id: id('L'), ...attachment, kind: tool as Load['kind'], end: 1, fx: 0, fy: -20, mz: 20, qEnd: -5 };
            model.loads.push(load);
            selected = { type: 'load', id: load.id };
        }
    });
});
function rotateToPointer(event: PointerEvent) {
    const gesture = rotation;
    if (!gesture || gesture.pointer !== event.pointerId) return;
    if (selected?.id !== gesture.load.id || !model.loads.includes(gesture.load)) { finishRotation(); return; }
    if (!gesture.changed && Math.hypot(event.clientX-gesture.startX,event.clientY-gesture.startY)<3) return;
    const origin = position(model,gesture.load.member,gesture.load.t);
    const p = world(event);
    const dx = p.x-origin.x, dy = p.y-origin.y;
    if (Math.hypot(dx,dy)*view.scale*(svg.getScreenCTM()?.a || 1)<6) return;
    const angle = gesture.snap(Math.atan2(dy,dx)*180/Math.PI + gesture.offset);
    if (Math.abs(wrap(angle-pointAngle(gesture.load)+180)-180)<1e-9) return;
    const first = !gesture.changed;
    gesture.changed = true;
    editModel(() => setPointForce(gesture.load,angle),first,false);
}
svg.addEventListener('pointermove', event => {
    if (rotation) {
        rotateToPointer(event);
        return;
    }
    // Re-rendering the SVG can detach the original pointer target. A released
    // button must end a drag even when the browser omits the expected up event.
    if (drag && event.buttons === 0) {
        endDrag();
    }
    const p = world(event);
    $('coordinates').textContent = `x = ${p.x.toFixed(2)} m, y = ${p.y.toFixed(2)} m`;
    if (drag?.kind === 'pan') {
        if (isDrawingSandbox()) autoFit = false;
        const pixelScale = svg.getScreenCTM()!.a;
        view.cx = drag.cx - (event.clientX - drag.x) / (pixelScale * view.scale);
        view.cy = drag.cy + (event.clientY - drag.y) / (pixelScale * view.scale);
        renderCanvas();
        return;
    }
    if (drag) {
        if (drag.kind === 'node') {
            const node = model.nodes.find(n => n.id === drag!.id)!;
            const next = snap(p, node.id);
            node.x = next.x;
            node.y = next.y;
        }
        else {
            const item = (drag.kind === 'support' ? model.supports : model.loads).find(i => i.id === drag!.id)!;
            const member = model.members.find(m => m.id === item.member)!;
            const projected = projection(p, member), step = Number($<HTMLInputElement>('grid-spacing').value) || 0.5;
            let t = $<HTMLInputElement>('snap').checked ? Math.round(projected.t * projected.length / step) * step / projected.length : projected.t;
            t = Math.max(0, Math.min(1, t));
            if ('kind' in item && item.kind === 'distributed') {
                const load = item as Load, width = load.end - load.t;
                t = Math.min(boundaryStation(projected.t, spanPixels(projected.length), $('snap').matches(':checked')), 1 - width);
                load.end = t + width;
            }
            item.t = t;
        }
        analysis = analyse(model);
        render();
        return;
    }
    hover = snap(p);
    if (tool === 'distributed') {
        const near = loadProjection(p);
        if (near && near.distance * view.scale < 30) {
            const t = boundaryStation(near.t,spanPixels(near.length),$<HTMLInputElement>('snap').checked);
            hover = { ...position(model, near.member,t), member:near.member,t };
            $('tool-hint').textContent = (start ? 'Second' : 'First') + ' boundary · station ' + stationLabel(t) + ' of the span (' +
                number(t*near.length) + ' m from the drawn start).';
        }
    }
    if (start || tool !== 'select')
        renderCanvas();
});
function finishRotation(event?: PointerEvent) {
    if (!rotation || (event && rotation.pointer !== event.pointerId)) return;
    const {pointer,changed} = rotation;
    rotation = undefined;
    if (changed) $('workspace-operation').hidden = true;
    if (svg.hasPointerCapture(pointer)) svg.releasePointerCapture(pointer);
    renderCanvas();
}
svg.addEventListener('pointerup',event => { rotateToPointer(event); finishRotation(event); });
svg.addEventListener('pointercancel',finishRotation);
svg.addEventListener('lostpointercapture',finishRotation);
window.addEventListener('blur',() => finishRotation());
function endDrag() {
    const completed = drag;
    drag = null;
    if (completed?.before && JSON.stringify(completed.before) !== JSON.stringify(model)) {
        checkpoint(completed.before);
        solutionRevealed = false;
        practiceResultsVisible = false;
        changed();
    }
}
window.addEventListener('pointerup', endDrag, true);
window.addEventListener('pointercancel', endDrag, true);
window.addEventListener('blur', endDrag);
svg.addEventListener('contextmenu', event => event.preventDefault());
function zoom(factor: number, anchor = { x: view.cx, y: view.cy }) {
    if (drag || rotation) return;
    if (isDrawingSandbox()) {
        autoFit = false;
        const fitScale = fitDrawing(model.nodes, canvasWidth, canvasHeight).scale;
        view = zoomDrawing(view, factor, anchor, fitScale);
    } else view.scale = Math.max(10, Math.min(500, view.scale * factor));
    renderCanvas();
}
svg.addEventListener('wheel', event => {
    event.preventDefault();
    if (event.deltaY) zoom(Math.exp(-event.deltaY * 0.001), world(event));
}, { passive: false });
function setMode(next: string) {
    mode = ['sandbox', 'practice', 'insights'].includes(next) ? next : 'sandbox';
    location.hash = mode;
    const wasDrawing = document.body.classList.contains('drawing-workspace');
    drawingWorkspace.activate(mode === 'sandbox' && !isPortalWorkspace && !portalExercise);
    if (wasDrawing && !document.body.classList.contains('drawing-workspace')) arrangeWorkspace();
    controls.showMode(mode);
    sizeDrawing();
    const sandboxTitle = portalExercise ? 'Portal frame exercise' : isPortalWorkspace ? 'Checked portal workspace' : activeExample?.title ?? 'Structural sandbox';
    $('page-title').textContent = mode === 'sandbox' ? sandboxTitle : mode === 'practice' ? 'Practice problems' : 'Review learning progress';
    $('page-description').innerHTML = mode === 'sandbox' && portalExercise ? `Draw the three-member portal, then predict every location where ${math('|M|')} is greatest on BC.` : mode === 'sandbox' ? 'Draw a structure or open a model to inspect its response.' : mode === 'practice' ? 'Build the model, submit a step, and examine the reasoning.' : 'Review submitted steps and the evidence behind recurring errors.';
    $('page-description').hidden = mode === 'sandbox' && !portalExercise;
    if (courseGuide) {
        courseGuide.host.hidden = mode !== 'sandbox' || (sandboxMethods && !activeExample);
        if (sandboxMethods) courseGuide.form.hidden = mode !== 'sandbox';
    }
    exampleName.hidden = !sandboxMethods || !activeExample || mode !== 'sandbox';
    const task = document.querySelector<HTMLElement>('.workspace-intro + .sandbox-course-task');
    if (task) task.hidden = mode !== 'sandbox';
    solutionAction.hidden = !sandboxMethods || mode !== 'sandbox';
    if (courseMethodPanel) courseMethodPanel.hidden = mode !== 'sandbox';
    $('practice-panel').hidden = mode !== 'practice';
    $('insights-panel').hidden = mode !== 'insights';
    $('portal-exercise').hidden = !portalExercise || mode === 'insights';
    (document.querySelector('.work-grid') as HTMLElement).hidden = mode === 'insights';
    (document.querySelector('.modelbar') as HTMLElement).hidden = mode === 'insights';
    if (mode === 'insights') void session.renderInsights();
    else render();
}
window.addEventListener('hashchange', () => { if (location.hash.slice(1) !== mode)
    setMode(location.hash.slice(1)); });
$<HTMLSelectElement>('moment-side').onchange = () => { side = $<HTMLSelectElement>('moment-side').value === 'tension' ? 'tension' : 'compression'; renderCanvas(); };
$<HTMLInputElement>('show-reactions').onchange = renderCanvas;
$<HTMLInputElement>('grid-spacing').onchange = renderCanvas;
$('zoom-in').onclick = () => zoom(1.25);
$('zoom-out').onclick = () => zoom(1 / 1.25);
$('fit').onclick = () => {
    if (isDrawingSandbox() && autoFit) autoFit = false;
    else fit();
    renderCanvas();
};
$('focus-workspace').onclick = () => {
    controls.setFocus($('focus-workspace').getAttribute('aria-pressed') !== 'true');
    renderCanvas();
};
function focusSelectedEditor() {
    const panel = document.querySelector<HTMLElement>('.inspector-panel')!;
    panel.scrollIntoView({block:'nearest'});
    const control = panel.querySelector<HTMLElement>('[data-property="magnitude"], [data-property="momentMagnitude"], .line-strengths input') ??
        panel.querySelector<HTMLElement>('[data-property]');
    control?.focus({preventScroll:true});
}
$('close-inspector').onclick = () => {
    selected = null;
    render();
    $('canvas').focus({ preventScroll: true });
};
$('help-button').onclick = () => showDialog($<HTMLDialogElement>('workspace-help'));
$('edit-selection').onclick = () => {
    controls.setFocus(false);
    focusSelectedEditor();
};
$('undo').onclick = () => { if (!history.length)
    return; future.push(clone(model)); model = history.pop()!; selected = null; start = null; changed(); };
$('redo').onclick = () => { if (!future.length)
    return; history.push(clone(model)); model = future.pop()!; selected = null; changed(); };
document.addEventListener('keydown', event => {
    if ($('workspace').inert || (event.target as HTMLElement).closest('dialog, input, select, textarea, [role=radio]')) return;
    if (event.key === 'Escape') {
        start = null;
        drag = null;
        controls.setFocus(false);
        renderCanvas();
    }
    if (event.key === 'Delete') removeSelected();
    if ((event.ctrlKey || event.metaKey) && (event.key === 'z' || event.key === 'y')) {
        event.preventDefault();
        $(event.key === 'z' ? 'undo' : 'redo').click();
    }
});
function replaceDrawing(next: Model) {
    if (freeDrawing && mode==='sandbox') {
        activity = 'model';
        courseSolution?.reset();
        if (courseMethodPanel) courseMethodPanel.open = false;
        paired = true;
        sectionT = 0.5;
        $<HTMLSelectElement>('frame-side').value = 'right';
        tool = next.members.length ? 'select' : 'member';
        controls.showTool(tool);
        if (next.members.length) $('tool-hint').textContent = 'Select an object to edit. Drag to move.';
    }
    commit(() => {
        model = next;
        selected = null;
        start = hover = null;
        currentMember = model.members[0]?.id || '';
        fit();
    });
}
$('load-preset').onclick = () => {
    const preset = $<HTMLSelectElement>('preset').value;
    replaceDrawing(preset === 'empty' ? { nodes:[], members:[], supports:[], loads:[] } : example(preset));
};
$<HTMLSelectElement>('section-member').onchange = () => { currentMember = $<HTMLSelectElement>('section-member').value; updateEvidenceBinding(); render(); };
const stationSlider = $<HTMLInputElement>('section-position');
// Pointer movement uses 1000 steps. An exact typed station can lie between them.
stationSlider.oninput = () => {
    sectionT = Math.round(stationSlider.valueAsNumber) / 1000;
    render();
};
$('export-model').onclick = () => download('cv2011-model.json', { version: model.loads.some(load => load.direction !== undefined) ? 3 : 2, model });
onTemporaryStorage(()=>$('export-model').click());
$('export-evidence').onclick = async () => {
    try {
        updateEvidenceBinding();
        const token = evidenceRequests.begin();
        const displayAtStart = JSON.stringify(model.loads.map(load => [load.id, load.label ?? null]));
        const rawAtStart = evidenceRawSource;
        const envelope = await createEvidenceEnvelope(model, evidenceQuery(), rawAtStart);
        if (!evidenceRequests.isCurrent(token) || rawAtStart !== evidenceRawSource || displayAtStart !== JSON.stringify(model.loads.map(load => [load.id, load.label ?? null]))) throw Error('The drawing or query changed; save a fresh snapshot.');
        download('cv2011-evidence-snapshot.json', envelope);
    } catch (error) { toast(`Could not save evidence snapshot: ${String(error)}`); }
};
$('import-model').onclick = () => $('model-file').click();
const modelFile = $<HTMLInputElement>('model-file');
let importRevision = 0;

async function openSelectedModel() {
    const file = modelFile.files?.[0];
    if (!file) return;
    const revision = ++importRevision;
    // Capture the File before clearing the picker so selecting it again retries the read.
    modelFile.value = '';
    setWorkspaceBusy(true, `Opening ${file.name}…`);
    try {
        if (file.size > 100000) throw Error('Model file is too large.');
        const source = await file.text();
        if (revision !== importRevision) return;
        const parsed = JSON.parse(source), candidate = parsed.model || parsed;
        if (parsed.version && parsed.version > 3) throw Error('This model uses a newer file format. Update Structural Explorer before opening it.');
        const checked = analyse(candidate);
        if (checked.status === 'invalid') {
            if (!isPortalWorkspace) throw Error(checked.message);
            parseDrawing(candidate);
        }
        commit(() => { model = candidate; selected = null; start = null; fit(); });
        try {
            if (JSON.stringify(parseDrawing(JSON.parse(source))) === JSON.stringify(parseDrawing(model))) evidenceRawSource = source;
        } catch { /* The ordinary importer accepts drawings outside the strict snapshot schema. */ }
        const member = model.members.find(item => item.id === currentMember);
        let geometry = '';
        if (member) {
            const a = position(model, member.id, 0), b = position(model, member.id, 1);
            geometry = ` ${member.id}: ${member.a} (${a.x}, ${a.y}) to ${member.b} (${b.x}, ${b.y}) m.`;
        }
        setWorkspaceBusy(false, `Opened ${file.name}.${geometry}`);
    } catch (error) {
        if (revision !== importRevision) return;
        setWorkspaceBusy(false, `Could not open ${file.name}. ${String(error)}`);
        toast(`Could not open model: ${String(error)}`);
    }
}
// Guided derivations currently cover a single horizontal, prismatic beam with
// one pin and one vertical roller. The sandbox accepts a wider model class.
function problem() {
    if (model.loads.some(load => load.direction !== undefined)) return null;
    if (model.members.length !== 1 || model.supports.length !== 2 || analysis.status !== 'stable')
        return null;
    const member = model.members[0], a = position(model, member.id, 0), b = position(model, member.id, 1);
    if (Math.abs(a.y - b.y) > 1e-8 || b.x <= a.x)
        return null;
    if (model.supports.filter(s => s.kind === 'pin').length !== 1 || model.supports.filter(s => s.kind === 'roller' && Math.abs(s.angle - 90) < 1e-8).length !== 1)
        return null;
    const supports = [...model.supports].sort((x, y) => x.t - y.t);
    if (supports[1].t - supports[0].t < 1e-6)
        return null;
    const reactions = [...analysis.reactions].sort((x, y) => x.x - y.x), length = b.x - a.x;
    const sample = sectionSample();
    if (!sample)
        return null;
    const left = reactions[0], right = reactions[1];
    return { left, right, length, section: sectionT * length, N: sample.N, V: sample.V, M: sample.M, deflection: sample.uy * 1000, supports };
}
const stepDefinitions: Record<string, {
    title: string;
    units: string;
    hint: string;
}> = {
    reaction_left: { title: 'Left vertical reaction', units: 'kN', hint: 'Take moments about the right support. Include each applied moment. Place the resultant of each line load at the centroid of its load diagram.' },
    reaction_right: { title: 'Right vertical reaction', units: 'kN', hint: 'Take moments about the left support. Use the distance between supports, which can differ from the beam length.' },
    normal: { title: 'Normal force at the cut', units: 'kN', hint: 'Isolate the left segment. Positive normal force acts away from the cut. Resolve all horizontal forces on this segment.' },
    shear: { title: 'Shear force at the cut', units: 'kN', hint: 'For a left segment, positive shear acts downward at its right cut. Include only the portion of each line load to the left of the cut.' },
    moment: { title: 'Moment at the cut', units: 'kN m', hint: 'Sum moments about the cut. Keep every load at its own lever arm. A positive applied moment contributes a negative jump in the sagging-positive moment diagram.' },
    deflection: { title: `Global vertical displacement ${math('u_y')} at the cut (upward +)`, units: 'mm', hint: `Integrate the moment equation ${math("EI\\,v''=M")} twice on each interval. Apply the displacement boundary conditions at both supports and continuity of displacement ${math('v')} and physical slope ${math("\\theta=v'")} at each continuous section. On this rightward horizontal beam, ${math('u_y=v')}. If using downward-positive virtual-work displacement ${math('\\Delta')}, enter ${math('u_y=-\\Delta')}.` },
};
function renderPractice() {
    const p = problem(), panel = $('practice-panel');
    if (!p) {
        panel.innerHTML = '<div class="panel-label">GUIDED SOLUTIONS</div><h2>Choose a supported beam problem</h2><p>Verified step checks in this release cover one horizontal member drawn left to right, one pin, and one vertical roller. Supports may lie inside the beam. Point loads, applied moments, and linearly varying line loads are supported. Use the sandbox for rigid-jointed frames.</p>';
        return;
    }
    const step = stepDefinitions[solutionStep];
    const view = practiceView!;
    const attempt = view.submission ? session.practiceAttempt(view.submission) : undefined;
    const questions = Object.keys(stepDefinitions);
    const options = questions.map((key, i) => {
        const title = key === 'deflection' ? 'Vertical displacement at the cut' : stepDefinitions[key].title;
        return `<option value="${key}" ${key === solutionStep ? 'selected' : ''}>${i + 1}. ${title}</option>`;
    }).join('');
    const result = attempt?.result;
    const grade = !attempt?.synced ? 'Saved on this device · awaiting verification' :
        result?.status === 'correct' ? 'Correct' : result?.status === 'incorrect' ? 'Check your prediction' : 'Verifier could not grade this expression';
    const unitLabel = (u: string) => u.replace(' m', '·m');
    const feedback = attempt ? `<div class="feedback" id="step-feedback" tabindex="-1" role="status"><strong>Your prediction: ${escape(attempt.answer)} ${escape(unitLabel(attempt.units))}</strong><p>${grade}</p>${attempt.synced && result ? '<p>' + escape(result.message) + '</p>' : ''}</div>` : '';
    const entry = `<form id="practice-entry"><label for="answer">Your prediction</label><div class="answer-row"><input id="answer" required placeholder="Value or expression"><select id="answer-units" aria-label="Answer units">${['kN','N','kN m','N m','mm','m'].map(u => `<option value="${u}">${unitLabel(u)}</option>`).join('')}</select></div><button class="primary" id="check-answer" ${view.pending ? 'disabled' : ''}>Submit prediction</button></form>`;
    const solution = practiceResultsVisible ? `<section aria-label="Worked solution"><h3>Calculated answer</h3><strong>${number(expectedValue(p), 5)} ${unitLabel(step.units)}</strong><p>${step.hint}</p><p class="small">This numerical value comes from the current drawing. The worked panel gives the scope of the structural model check.</p></section>` : '';
    panel.innerHTML = `<label for="practice-step">Practice question</label><select id="practice-step">${options}</select><h2>${step.title}</h2><p>Cut at ${math('x = ' + quantity(number(p.section), measureUnits.length))} from the member start. ${['normal','shear','moment'].includes(solutionStep) ? 'Use the right-hand limit at an interior point action.' : 'Upward is positive.'}</p>${feedback}${attempt ? '' : entry}${solution}
        ${!attempt && !hintUsed ? '<button id="hint">Hint</button>' : ''}
        ${hintUsed && !practiceResultsVisible ? '<p class="feedback">' + step.hint + '</p>' : ''}
        ${attempt && !practiceResultsVisible ? '<button class="primary" id="reveal">Show worked solution</button>' : ''}
        ${attempt ? '<button id="practice-retry">Revise prediction</button>' : ''}
        <details><summary>How this prediction is checked</summary><p>The course verifier grades your expression and units. Offline submissions stay in this browser until you connect and sync them from Insights.</p></details>`;
    const selector = $<HTMLSelectElement>('practice-step');
    selector.onchange = () => { solutionStep = selector.value; render(); $('practice-step').focus(); };
    if (attempt) {
        $('practice-retry').onclick = () => {
            view.submission = undefined;
            practiceResultsVisible = false;
            render(); $('answer').focus();
        };
        if (!practiceResultsVisible) $('reveal').onclick = async () => {
            practiceResultsVisible = solutionRevealed = true;
            const recorded = record('reveal', '', step.units);
            render();
            $('step-feedback').focus();
            // Activating the checker can reload the page. Finish recording this
            // reveal first, and abandon generation if the learner moved on.
            await recorded;
            if (practiceView !== view || mode !== 'practice' || !practiceResultsVisible) return;
            if (isCheckedWorkspace) document.getElementById('frame-generate')?.click();
            else if (session.connected) showWorkedSolution(solutionStep === 'deflection' ? 'integration' : 'sections');
        };
        return;
    }
    const answer = $<HTMLInputElement>('answer'), units = $<HTMLSelectElement>('answer-units');
    answer.value = view.answer; units.value = view.units;
    answer.oninput = () => { view.answer = answer.value; };
    units.onchange = () => { view.units = units.value; };
    if (!hintUsed) $('hint').onclick = () => {
        hintUsed = true; void record('hint', '', step.units); renderPractice(); $('answer').focus();
    };
    $<HTMLFormElement>('practice-entry').onsubmit = async event => {
        event.preventDefault();
        if (view.pending || !answer.value.trim()) return;
        view.answer = answer.value.trim(); view.units = units.value; view.pending = true;
        $<HTMLButtonElement>('check-answer').disabled = true;
        const saved = await record('submit', view.answer, view.units);
        view.pending = false; view.submission = saved.id;
        if (practiceView === view && mode === 'practice') { renderPractice(); $('step-feedback').focus(); }
    };
}
function expectedValue(p: NonNullable<ReturnType<typeof problem>>) { return { reaction_left: p.left.fy, reaction_right: p.right.fy, normal: p.N, shear: p.V, moment: p.M, deflection: p.deflection }[solutionStep]!; }
function record(event: string, answer: string, units: string): Promise<Attempt> {
    return session.record({ model, section: sectionT, step: solutionStep, side, hintUsed,
        // Revealing the full model exposes reactions and diagram values for
        // other questions and stations on the same drawing.
        solutionRevealed: solutionRevealed || practiceResultsVisible ||
            session.sawPracticeAid(model, Object.keys(stepDefinitions), 'reveal') }, event, answer, units);
}
// Components bind once. Model edits and navigation still share this controller.
const drawingWorkspace = createDrawingWorkspace(beamWorkspace, object => {
    tool = 'select';
    controls.showTool(tool);
    $('tool-hint').textContent = 'Select an object to edit. Drag to move.';
    start = null;
    selected = object;
    if (object?.type === 'member') currentMember = object.id;
    render();
}, () => {
    if (!selected) return;
    const attachment = selected.type === 'load' ? model.loads.find(load => load.id === selected!.id) :
        selected.type === 'support' ? model.supports.find(support => support.id === selected!.id) : undefined;
    if (attachment) {
        currentMember = attachment.member;
        sectionT = attachment.t;
        $<HTMLSelectElement>('frame-side').value = sectionT === 1 ? 'left' : 'right';
    } else if (selected.type === 'member') currentMember = selected.id;
    selected = null;
    if (beamWorkspace && activity==='model') solutionAction.click();
    else render();
    document.querySelector<HTMLElement>('#frame-side-label [tabindex="0"]')?.focus();
});
const controls = createWorkspaceControls({
    selectTool: next => {
        tool = next; start = null;
        // The floating inspector belongs to the previous selection. Clear it
        // before placing a new object so it cannot intercept the target click.
        if (next !== 'select' && selected) { selected = null; render(); }
        else renderCanvas();
    },
    selectLayer: next => { paired = false; layer = next; render(); },
    selectMode: setMode,
});
const session = createLearningSession({ notify: toast, onConnectionChange: render });
if (portalExercise) {
    $('portal-exercise-link').hidden = true;
    $('portal-exercise').hidden = false;
    momentExercise = createMomentExercise(() => model, member => {
        currentMember = member; sectionT = 0.5; render();
    }, render, () => session.portalHistory(model), boundaries => commit(() => {
        Object.assign(model.loads[0],boundaries);
    }), (event, answer, assisted) => {
        void session.record({model, section:sectionT, step:exerciseStep, side:'BC', hintUsed:false,
            solutionRevealed:assisted},event,answer,'m');
    });
}
restoreCheckerControls?.();
portalPanel = createPortalPanel(() => model, value => commit(() => {
    if (model.loads.length === 1) { model.loads[0].fy = value; model.loads[0].qEnd = value; }
}), value => { sectionT = value; render(); }, modelStorageKey, () => {
    preserveCheckerView();
    if (mode === 'practice' && practiceResultsVisible) tabStorage.setItem(modelStorageKey + '/practice-focus', '1');
}, (drawing, member, rows) => momentExercise?.checked(drawing,member,rows), message => momentExercise?.status(message));

if (beamWorkspace) updateDistance = distanceControl(value => {
    sectionT = value;
    render(true);
});

if (freeDrawing) {
    document.body.classList.add('free-drawing');
    freeDrawingHeader({
        kind:'beam', heading:$('page-title'), storage:modelStorageKey,
        actions:document.querySelector<HTMLElement>('.workspace-actions')!,
        commands:document.querySelector<HTMLElement>('.header-actions')!,
        read:()=>model, empty:()=>!model.nodes.length,
        start:()=>replaceDrawing({nodes:[],members:[],loads:[],supports:[]}),
        preset:$('load-preset'),
        restore:next=>{
            if (analyse(next).status==='invalid') throw Error('Invalid drawing');
            replaceDrawing(next);
            return true;
        },
    });
}
if (freeDrawing && bankBeam) practiceReturn(practiceId,document.querySelector<HTMLElement>('.workspace-intro')!,()=>replaceDrawing(clone(bankBeam)));
if (freeDrawing && !model.nodes.length) {
    tool = 'member';
    controls.showTool(tool);
}
if (!restoredPortalView) fit();
controls.showLayer(layer);
setMode(location.hash.slice(1) || (restoredPortalView ? mode : 'sandbox'));
modelFile.onchange = openSelectedModel;
if (modelFile.files?.length) void openSelectedModel();
else setWorkspaceBusy(false);
if (tabStorage.getItem(modelStorageKey + '/practice-focus')) {
    tabStorage.removeItem(modelStorageKey + '/practice-focus');
    if (mode === 'practice' && practiceResultsVisible) document.getElementById('step-feedback')?.focus();
}
void session.connect();
