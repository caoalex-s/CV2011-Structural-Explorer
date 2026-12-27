import { exampleGallery } from './example-gallery.js';
import { allWeeks } from './free-drawing.js';
import { groupCommands, selectionPreference, exampleLibrary, workspaceDialog } from './workspace-choices.js';
/** Both truss exercises share the same course links and learning-record controls. */
export function showTrussNavigation(exercise: 'simple-beams' | 'ideal-planar-truss' | 'week04-truss-sections') {
    const nav = document.querySelector<HTMLElement>('.topbar nav')!;
    const brand = document.querySelector<HTMLAnchorElement>('.topbar .brand')!;
    brand.href = './#sandbox';
    const modules = '<a href="learn/">Course</a><a href="practice/">Practice</a><a href="./#sandbox">Sandbox</a>';
    nav.innerHTML = modules
        + '<a href="?exercise=ideal-planar-truss">Ideal planar truss</a>'
        + '<a href="?exercise=week04-truss-sections">Method of sections</a>';
    if (exercise === 'simple-beams') nav.innerHTML = modules + '<a href="?exercise=simple-beams">Simple beams</a>';
    nav.querySelector('a[href="?exercise=' + exercise + '"]')!.setAttribute('aria-current', 'page');
    document.querySelector('.header-actions')!.innerHTML =
        '<button id="replay">Local replay</button><button id="settings-button">Session</button><button id="instructor">Learning insights</button>';
}

/** Keep the question beside its drawing and the untouched example after the
 * student's work. Move the existing elements so form and replay handlers stay live. */
export function arrangeTrussWorkspace(guide: { host: HTMLElement; form: HTMLFormElement }, useActivities = false) {
    const workspace = document.getElementById('workspace')!;
    const heading = workspace.querySelector('h1')!;
    const intro = workspace.querySelector('.exercise-intro')!;
    const back = guide.host.querySelector('.lesson-return');
    const task = guide.host.querySelector('.sandbox-course-task');
    const nav = document.querySelector('.topbar nav')!;
    const actions = document.querySelector('.header-actions')!;
    const examples = workspaceDialog('Examples');
    const commands = workspaceDialog('Workspace');
    const links = document.createElement('div');
    links.className = 'workspace-actions';
    links.append(examples.trigger,commands.trigger);
    const destinations = Array.from(nav.querySelectorAll('a[href^="?exercise="]'));
    if (useActivities && !back && !task && !allWeeks()) {
        for (const link of destinations) link.remove();
        exampleGallery(examples.dialog, guide.form);
    } else examples.dialog.append(exampleLibrary(guide.form), ...destinations);
    guide.form.remove();
    commands.dialog.append(actions);
    actions.addEventListener('click',()=>commands.dialog.close(),true);
    document.body.append(examples.dialog,commands.dialog);
    nav.querySelector('a[href="./#sandbox"]')!.setAttribute('aria-current','page');
    document.querySelector<HTMLAnchorElement>('.topbar .brand')!.href = 'learn/';
    if (back) {
        heading.before(back);
        workspace.querySelector('.course-reference')!.remove();
    }
    heading.after(links);
    if (task) {
        if (document.body.classList.contains('section-workspace')) task.remove();
        else intro.after(task);
    }
    const history = document.getElementById('history')!;
    if (!guide.host.children.length) guide.host.remove();
    else history.before(guide.host);

    const grid = workspace.querySelector('.work-grid');
    if (!grid) return;
    const drawing = grid.querySelector('.canvas-column')!;
    const editor = grid.querySelector('aside')!;
    const method = workspace.querySelector('.sandbox-course-method')!;
    const toolbar = workspace.querySelector('.modelbar')!;
    const prediction = document.getElementById('prediction')!.parentElement!;
    drawing.id = 'truss-model';
    editor.id = 'truss-tools';
    if (useActivities) {
        commands.dialog.querySelector('header')!.after(selectionPreference('Show joint lists'));
        actions.prepend(...toolbar.children);
        groupCommands(actions);
        toolbar.remove();
    } else editor.append(toolbar);
    grid.prepend(drawing);
    drawing.after(method);
    grid.after(prediction);
    prediction.classList.add('truss-prediction');
}

export type TrussActivity = 'model' | 'analyse' | 'solve';

export function trussActivities(before: Element, change: (key:TrussActivity)=>void) {
    const group = document.createElement('div');
    group.className = 'beam-activities truss-activities';
    group.setAttribute('role','group');
    group.setAttribute('aria-label','Sandbox activity');
    const labels = {model:'Model',analyse:'Analyse',solve:'Solve'};
    function select(key:TrussActivity) {
        document.body.dataset.trussActivity = key;
        for (const button of group.querySelectorAll('button'))
            button.setAttribute('aria-pressed',String(button.dataset.activity===key));
    }
    for (const key of ['model','analyse','solve'] as const) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.activity = key;
        button.textContent = labels[key];
        button.onclick = ()=>{
            const pinned = group.getBoundingClientRect().top<=1;
            if (document.body.dataset.trussActivity!==key) {
                select(key);
                change(key);
            }
            if (pinned) before.scrollIntoView({block:'start'});
        };
        group.append(button);
    }
    before.before(group);
    select('model');
    return {select, pending(value:boolean) {
        for (const button of group.querySelectorAll('button')) button.disabled = value && button.dataset.activity!=='model';
    }};
}
