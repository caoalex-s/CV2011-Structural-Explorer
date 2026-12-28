import { tabStorage } from './workspace-storage.js';
import { exampleGallery } from './example-gallery.js';
import { allWeeks } from './free-drawing.js';
import { groupCommands, selectionPreference, symbolChoice, exampleLibrary, restoreSelect, showChoices, workspaceDialog } from './workspace-choices.js';
import { nodeLabels, position, type Model, type Sample } from './engine.js';
import { memberLabel, type Selection } from './model-view.js';
import { loadKindNames, loadLabels, loadLabelLatex, loadLabelText } from './load-labels.js';
import { math, measureUnits, quantity } from './math.js';
import { element, escapeHtml, formatNumber, formatSectionResult, sectionValue } from './ui.js';

/** Keep the native listbox for assistive technology, keyboard navigation and
 * type-ahead. Its visible rows share the same order and selection, with KaTeX
 * for the parts of the label that denote structural quantities or points. */
function objectList(select: (object: Selection | null) => void) {
    const choice = document.createElement('div');
    choice.className = 'object-choice';
    choice.innerHTML = '<label for="drawing-object">Edit object</label>' +
        '<select id="drawing-object" class="visually-hidden" size="5"></select>' +
        '<div class="object-rows" aria-hidden="true"></div>';
    const picker = choice.querySelector('select')!;
    const rows = choice.querySelector<HTMLElement>('.object-rows')!;
    let objects: (Selection | null)[] = [];
    let signature = '';
    picker.onchange = () => select(objects[picker.selectedIndex] ?? null);
    rows.onclick = event => {
        const row = (event.target as Element).closest<HTMLElement>('[data-index]');
        if (!row) return;
        picker.focus({ preventScroll:true });
        picker.selectedIndex = Number(row.dataset.index);
        picker.dispatchEvent(new Event('change', { bubbles:true }));
    };

    function update(model: Model, selected: Selection | null) {
        const nodes = nodeLabels(model);
        const loads = loadLabels(model);
        const entries = [
            { object:null, name:'Overview', render:()=>'Overview' },
            ...model.loads.map(load => {
                const symbol = loads.get(load.id)!;
                const kind = loadKindNames[load.kind];
                return { object:{ type:'load', id:load.id }, name:loadLabelText(symbol)+' · '+kind,
                    render:()=>math(loadLabelLatex(symbol))+' · '+kind };
            }),
            ...model.members.map(member => {
                const name = memberLabel(model,member);
                return { object:{ type:'member', id:member.id }, name:'Member '+name,
                    render:()=>'Member '+symbolChoice(name) };
            }),
            ...model.nodes.map(node => {
                const name = nodes.get(node.id)!;
                return { object:{ type:'node', id:node.id }, name:'Joint '+name, render:()=>'Joint '+math(name) };
            }),
            ...model.supports.map(support => {
                const member = model.members.find(m=>m.id===support.member)!;
                const name = memberLabel(model,member);
                const station = 't = '+formatNumber(support.t);
                const prefix = support.kind+' support · ';
                return { object:{ type:'support', id:support.id }, name:prefix+name+' at '+station,
                    render:()=>escapeHtml(prefix)+symbolChoice(name)+' at '+math(station) };
            }),
        ];
        // A moving cut or a change of selection need not re-typeset the list.
        const next = JSON.stringify(entries.map(({object,name})=>[object,name]));
        if (signature !== next) {
            signature = next;
            objects = entries.map(entry=>entry.object);
            picker.replaceChildren(...entries.map(({object,name})=>
                new Option(name,object ? object.type+':'+object.id : '')));
            rows.replaceChildren(...entries.map((entry,index)=>{
                const row = document.createElement('div');
                row.dataset.index = String(index);
                row.innerHTML = entry.render();
                return row;
            }));
        }
        const index = objects.findIndex(object=>object?.type===selected?.type && object?.id===selected?.id);
        picker.selectedIndex = Math.max(0,index);
        const active = rows.children[picker.selectedIndex] as HTMLElement;
        if (active.classList.contains('selected') && !picker.matches(':focus')) return;
        rows.querySelector('.selected')?.classList.remove('selected');
        active.classList.add('selected');
        // Scroll only this list. Selecting an object on the drawing must not move the page.
        if (active.offsetTop < rows.scrollTop) rows.scrollTop = active.offsetTop;
        else if (active.offsetTop+active.offsetHeight > rows.scrollTop+rows.clientHeight)
            rows.scrollTop = active.offsetTop+active.offsetHeight-rows.clientHeight;
    }
    return { choice, update };
}

// Move the existing controls with their listeners intact. Mark their original
// places so the practice and instructor views keep their normal document order.
export function createDrawingWorkspace(useActivities: boolean, select: (object: Selection | null) => void, inspectCut: () => void) {
    const rail = document.createElement('aside');
    rail.className = 'drawing-rail';
    rail.setAttribute('aria-label', 'Drawing inspection');
    const editor = document.createElement('section');
    editor.className = 'selection-editor';
    editor.setAttribute('aria-label', 'Object editor');
    const list = objectList(select);
    editor.append(list.choice);
    const dimensions = document.createElement('div');
    dimensions.className = 'lesson-lengths';
    editor.append(dimensions);
    const cutLink = document.createElement('button');
    cutLink.type = 'button';
    cutLink.className = 'inspect-object-cut';
    cutLink.onclick = inspectCut;
    const library = workspaceDialog('Examples');
    const workspace = workspaceDialog('Workspace');
    let restoreCommands: () => void;
    const preferences = document.createElement('section');
    preferences.className = 'drawing-preferences';
    preferences.innerHTML = '<h3>Drawing</h3>';
    preferences.append(selectionPreference('Show object list'));
    // Checking can reload the page. Keep its panel visible for the rest of
    // that browser session when a student explicitly enables it.
    const checks = document.createElement('label');
    checks.className = 'check';
    checks.innerHTML = '<input type="checkbox"> Show computational verification in Analyse';
    const showChecks = checks.querySelector('input')!;
    const checksKey = 'cv2011-show-verification';
    showChecks.checked = tabStorage.getItem(checksKey)==='yes';
    showChecks.onchange = ()=>{
        document.body.classList.toggle('show-verification',showChecks.checked);
        tabStorage.setItem(checksKey,showChecks.checked ? 'yes' : 'no');
    };
    workspace.dialog.append(preferences,checks);
    const title = document.createElement('div');
    title.className = 'drawing-title';
    const viewName = document.createElement('span');
    viewName.className = 'view-name';
    const settings = document.createElement('div');
    settings.id = 'drawing-view-settings';
    function describeView(analysing: boolean, paired: boolean, layer: string) {
        const names: Record<string,string> = {M:'Bending moment',V:'Shear force',N:'Normal force',
            displacement:'Deflected shape',none:'Structure and loads'};
        viewName.textContent = !analysing ? 'Structure and loads' :
            paired ? 'Shear force and bending moment' : names[layer];
        showChoices(element('moment-side'),'Moment plotted on',['Compression','Tension']);
    }
    const modelOptions = document.createElement('div');
    modelOptions.className = 'model-options';
    const analysisOptions = document.createElement('div');
    analysisOptions.className = 'analysis-options';
    const momentLabel = document.createElement('span');
    momentLabel.className = 'moment-side-label';
    momentLabel.innerHTML = math('+M')+' on';
    const history = document.createElement('div');
    history.className = 'drawing-history';
    const emptyActions = document.createElement('div');
    emptyActions.className = 'empty-drawing-actions';
    emptyActions.innerHTML = '<button type="button">Draw member</button> <button type="button">Open beam example</button>';
    emptyActions.children[0].addEventListener('click', () => document.querySelector<HTMLButtonElement>('[data-tool="member"]')!.click());
    emptyActions.children[1].addEventListener('click', () => {
        element<HTMLSelectElement>('preset').value = 'beam';
        element('load-preset').click();
    });
    const cutReadout = document.createElement('div');
    cutReadout.className = 'cut-readout';
    cutReadout.setAttribute('aria-live','polite');
    const sectionTitle = document.createElement('h3');
    sectionTitle.textContent = 'Section response';
    const origins = new Map<Element, Comment>();
    const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;
    function move(node: HTMLElement, parent: HTMLElement, before: ChildNode | null = null) {
        const marker = document.createComment('workspace control');
        node.before(marker);
        origins.set(node, marker);
        parent.insertBefore(node, before);
    }
    const toolbox = element<HTMLDetailsElement>('drawing-toolbox');
    const directory = find('.exercise-directory') as HTMLDetailsElement;
    const directoryMenu = find('.exercise-directory .exercise-links');
    const files = find('.model-files') as HTMLDetailsElement;
    const freeBody = element<HTMLDetailsElement>('section-free-body');
    const snap = find('.drawing-settings') as HTMLDetailsElement;
    const examples = directoryMenu.querySelector<HTMLFormElement>('form');
    const starters = document.createElement('section');
    starters.className = 'starter-list';
    starters.innerHTML = '<h3>Starter models</h3>';
    const models = element<HTMLSelectElement>('preset');
    for (const option of models.options) {
        const launch = document.createElement('button');
        launch.type = 'button';
        launch.textContent = option.text;
        launch.dataset.preset = option.value;
        launch.onclick = ()=>{
            library.dialog.close();
            models.value = option.value;
            element('load-preset').click();
        };
        starters.append(launch);
    }
    const standalone = !new URLSearchParams(location.search).has('lesson') && !allWeeks();
    if (examples && standalone) {
        starters.querySelector('h3')!.remove();
        starters.querySelector('[data-preset=empty]')!.remove();
        exampleGallery(library.dialog,examples,starters);
    } else {
        library.dialog.append(starters);
        if (examples) library.dialog.append(exampleLibrary(examples));
    }
    workspace.dialog.addEventListener('click',event=>{
        if ((event.target as Element).closest('.header-actions :is(button,a)')) workspace.dialog.close();
    },true);
    const compact = matchMedia('(max-width:750px)');
    let active = false;
    function arrangeInspector() {
        if (!active) return;
        const below = title;
        if (compact.matches) {
            below.after(cutReadout, editor, find('.section-response'), find('.canvas-header'));
        } else {
            below.after(find('.canvas-header'));
            cutReadout.remove();
            rail.insertBefore(find('.section-response'), rail.querySelector('.support-reactions'));
            rail.prepend(editor);
        }
    }
    compact.addEventListener('change', arrangeInspector);
    const compactNames: Record<string,string> = {
        select:'Select',member:'Member',joint:'Add joint',pin:'Pin',roller:'Roller',fixed:'Fixed',
        guided:'Guided',...loadKindNames,delete:'Delete',
    };
    for (const button of toolbox.querySelectorAll<HTMLButtonElement>('[data-tool]')) {
        const tool = button.dataset.tool!;
        button.title = tool === 'force' || tool === 'moment' || tool === 'distributed'
            ? loadKindNames[tool]
            : button.lastChild?.textContent?.trim() || compactNames[tool];
        button.setAttribute('aria-label',button.title);
        button.dataset.caption = compactNames[button.dataset.tool!];
        button.querySelector('span')?.setAttribute('aria-hidden','true');
    }
    // A family button resumes the last tool even after its choices close.
    // Keep its symbol, tooltip and accessible description tied to that tool.
    const families = [
        {name:'Support', kinds:['pin','roller','fixed','guided']},
        {name:'Load', kinds:['force','moment','distributed']},
    ];
    const tools = element('tools');
    const familyControls = families.map(({name,kinds}) => {
        const buttons = kinds.map(kind=>tools.querySelector<HTMLButtonElement>('[data-tool="'+kind+'"]')!);
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'tool-family';
        trigger.dataset.caption = name;
        trigger.setAttribute('aria-label',name);

        const choices = document.createElement('div');
        choices.className = 'tool-variants';
        choices.setAttribute('role','group');
        choices.setAttribute('aria-label',name+' type');
        let last = buttons[0];
        trigger.onclick = () => last.click();
        function sync() {
            const chosen = buttons.find(button=>button.classList.contains('active'));
            if (chosen) last = chosen;
            if (trigger.dataset.currentTool !== last.dataset.tool) {
                trigger.dataset.currentTool = last.dataset.tool;
                trigger.replaceChildren(last.querySelector('span')!.cloneNode(true));
                trigger.title = last.title;
                trigger.setAttribute('aria-description',last.title);
            }
            choices.hidden = !chosen;
            trigger.setAttribute('aria-expanded',String(!!chosen));
            trigger.setAttribute('aria-pressed',String(!!chosen));
        }
        return {buttons,trigger,choices,sync};
    });
    const observeTool = new MutationObserver(()=>familyControls.forEach(family=>family.sync()));
    function activate(enabled: boolean) {
        if (enabled === active) return;
        active = enabled;
        document.body.classList.toggle('drawing-workspace', active);
        document.body.classList.toggle('show-verification',active && showChecks.checked);
        find('.topbar .brand').setAttribute('href', active ? 'learn/' : '#sandbox');
        const sandbox = find('.topbar [data-mode="sandbox"]');
        if (active) sandbox.setAttribute('aria-current', 'page');
        else sandbox.removeAttribute('aria-current');
        if (!active) {
            restoreCommands();
            observeTool.disconnect();
            for (const {trigger,choices} of familyControls) {
                trigger.remove();
                choices.remove();
            }
            for (const [node, marker] of origins) marker.replaceWith(node);
            origins.clear();
            editor.remove();
            for (const surface of [library,workspace]) {
                surface.dialog.close();
                surface.dialog.remove();
                surface.trigger.remove();
            }
            for (const id of ['frame-side','section-member','moment-side']) {
                const field = document.getElementById(id);
                if (field instanceof HTMLSelectElement) restoreSelect(field);
            }
            directory.hidden = false;
            snap.open = false;
            snap.hidden = false;
            analysisOptions.remove();
            momentLabel.remove();
            freeBody.open = true;
            emptyActions.remove(); document.body.classList.remove('empty-drawing');
            rail.remove(); settings.remove(); cutReadout.remove(); title.remove(); sectionTitle.remove();
            for (const disclosure of [directory, files, toolbox]) disclosure.open = !matchMedia('(max-width:750px)').matches;
            return;
        }
        const panel = find('.canvas-panel');
        directory.hidden = true;
        move(find('.modelbar'),find('.workspace-actions'),directory);
        find('.workspace-actions').append(library.trigger, workspace.trigger);
        document.body.append(library.dialog,workspace.dialog);
        // Retain exercise links and the model commands with their original handlers.
        for (const link of directoryMenu.querySelectorAll<HTMLElement>(':scope > a,:scope > span'))
            if (!standalone) move(link,library.dialog);
        const actions = find('.header-actions');
        move(actions,workspace.dialog);
        const firstAction = actions.firstElementChild;
        for (const command of document.querySelectorAll<HTMLElement>('.sandbox-course-notes .lesson-banner :is(button,a)'))
            move(command,actions,firstAction);
        for (const button of files.querySelectorAll<HTMLButtonElement>('button')) move(button, actions, firstAction);
        for (const {buttons,trigger,choices,sync} of familyControls) {
            buttons[0].before(trigger);
            tools.append(choices);
            for (const button of buttons) {
                move(button,choices);
                observeTool.observe(button,{attributes:true,attributeFilter:['class']});
            }
            sync();
        }
        panel.prepend(emptyActions);
        title.append(viewName,history);
        move(element('undo'),history);
        move(element('redo'),history);
        const viewControls = find('.zoom-controls');
        move(viewControls,title);
        move(element('focus-workspace'),viewControls);
        move(find('.response-toolbar'),panel,emptyActions);
        move(find('.left-panel'),panel,emptyActions);
        element('diagram-comparison').after(settings,title);
        move(find('.display-options'),settings);
        // The activity controls use the same fields and handlers as the
        // original workspace. Non-activity views retain their preferences.
        if (useActivities) {
            viewName.after(modelOptions);
            move(snap.querySelector('.check')!,modelOptions);
            move(snap.querySelector('.field')!,modelOptions);
            snap.hidden = true;
            find('.response-toolbar').append(analysisOptions);
            element('moment-options').prepend(momentLabel);
        } else move(snap,preferences);
        const responseOptions = useActivities ? analysisOptions : preferences;
        move(element('show-reactions').closest('label')!,responseOptions);
        move(element('moment-options'),responseOptions);
        move(element('workspace-conventions'),element('workspace-help'),element('course-conventions'));
        toolbox.open = snap.open = true;
        find('.work-grid').append(rail);
        move(find('.right-panel'), editor);
        editor.append(cutLink);
        const nav = find('.topbar nav');
        for (const mode of ['practice','insights']) move(nav.querySelector('[data-mode="' + mode + '"]')!, actions);
        restoreCommands = groupCommands(actions);
        const response = find('.section-response');
        move(response, rail);
        response.prepend(sectionTitle);
        const note = document.getElementById('frame-overview-convention');
        if (note) move(note, element('worked-panel'));
        freeBody.open = false;
        move(freeBody, panel);
        move(find('.support-reactions'), rail);
        arrangeInspector();
        directory.open = files.open = false;
    }
    function update(model: Model, selected: Selection | null, sample: Sample | undefined, stationMath: string[], face: string) {
        if (!active) return;
        const side = document.getElementById('frame-side');
        if (side instanceof HTMLSelectElement) showChoices(side,'Limit at cut',['Right','Left']);
        const member = element<HTMLSelectElement>('section-member');
        showChoices(member,'Inspect member',symbolChoice);
        const reactions = document.body.matches('.lesson-attempt.lesson-reactions');
        const modelling = document.body.classList.contains('beam-modelling');
        dimensions.hidden = !(reactions || modelling) || !!selected || !model.members.length;
        editor.hidden = !modelling && !selected && dimensions.hidden && !!document.querySelector('.beam-activities:not([hidden])');
        list.choice.hidden = !modelling && !selected && !dimensions.hidden;
        if (!dimensions.hidden) {
            const length = (value: number) => quantity(formatNumber(value),measureUnits.length);
            const labels = loadLabels(model);
            dimensions.innerHTML = '<h2>Dimensions</h2>' + model.members.map(member => {
                const a = position(model,member.id,0), b = position(model,member.id,1);
                const span = Math.hypot(b.x-a.x,b.y-a.y);
                const name = memberLabel(model,member);
                const distances = model.loads.filter(load=>load.member===member.id).map(load=>{
                    const range = load.kind==='distributed' ? [load.t,load.end] : [load.t];
                    if (range.every(t=>t===0 || t===1)) return '';
                    const interval = range.map(t=>math(length(t*span))).join(' to ');
                    return '<p>'+math(loadLabelLatex(labels.get(load.id)!))+ ' · '+interval+' from '+math(nodeLabels(model).get(member.a)!)+'</p>';
                }).join('');
                return '<p>'+math(name.replace(' ','\\,')+'='+length(span))+'</p>'+distances;
            }).join('');
        }
        cutLink.hidden = reactions || !selected || selected.type === 'node';
        cutLink.textContent = selected?.type === 'member' ? 'Inspect member cut' :
            model.loads.some(load => selected?.type === 'load' && load.id === selected.id && load.kind === 'distributed')
                ? 'Inspect cut at load start' : 'Inspect cut here';
        document.body.classList.toggle('empty-drawing', model.members.length === 0);
        cutReadout.hidden = !sample;
        if (sample) {
            const sign = (value: number) => (sectionValue(value) > 0 ? '+' : '') + formatSectionResult(value);
            const shear = math('V = ' + quantity(sign(sample.V), measureUnits.force));
            const moment = math('M = ' + quantity(sign(sample.M), measureUnits.moment));
            cutReadout.innerHTML = [...stationMath, ...(face ? [`<span>${face}</span>`] : []), shear, moment].join(' ');
        }
        list.update(model,selected);
    }
    return { activate, update, describeView };
}
