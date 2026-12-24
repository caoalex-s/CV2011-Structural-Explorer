/** Both truss exercises share the same course links and learning-record controls. */
export function showTrussNavigation(exercise: 'simple-beams' | 'ideal-planar-truss' | 'week04-truss-sections') {
    const nav = document.querySelector<HTMLElement>('.topbar nav')!;
    const brand = document.querySelector<HTMLAnchorElement>('.topbar .brand')!;
    brand.href = './#sandbox';
    nav.innerHTML = '<a href="learn/">Course</a><a href="./#sandbox">Sandbox</a>'
        + '<a href="?exercise=ideal-planar-truss">Ideal planar truss</a>'
        + '<a href="?exercise=week04-truss-sections">Method of sections</a>';
    if (exercise === 'simple-beams') nav.innerHTML = '<a href="learn/">Course</a><a href="./#sandbox">Sandbox</a><a href="?exercise=simple-beams">Simple beams</a>';
    nav.querySelector('a[href="?exercise=' + exercise + '"]')!.setAttribute('aria-current', 'page');
    document.querySelector('.header-actions')!.innerHTML =
        '<button id="replay">Local replay</button><button id="settings-button">Session</button><button id="instructor">Learning insights</button>';
}

/** Keep the question beside its drawing and the untouched example after the
 * student's work. Move the existing elements so form and replay handlers stay live. */
export function arrangeTrussWorkspace(guide: { host: HTMLElement; form: HTMLFormElement }) {
    const workspace = document.getElementById('workspace')!;
    const heading = workspace.querySelector('h1')!;
    const intro = workspace.querySelector('.exercise-intro')!;
    const back = guide.host.querySelector('.lesson-return');
    const task = guide.host.querySelector('.sandbox-course-task');
    const nav = document.querySelector('.topbar nav')!;
    const actions = document.querySelector('.header-actions')!;
    const examples = document.createElement('details');
    examples.className = 'truss-examples';
    examples.innerHTML = '<summary>Course examples</summary><div></div>';
    const links = examples.querySelector('div')!;
    links.append(guide.form, ...Array.from(nav.children).slice(2));
    nav.children[1].setAttribute('aria-current','page');
    document.querySelector<HTMLAnchorElement>('.topbar .brand')!.href = 'learn/';
    if (back) {
        heading.before(back);
        workspace.querySelector('.course-reference')!.remove();
    }
    heading.after(examples);
    if (task) {
        if (document.body.classList.contains('section-workspace')) task.remove();
        else intro.after(task);
    }
    const history = document.getElementById('history')!;
    if (!guide.host.children.length) guide.host.remove();
    else history.before(guide.host);
    history.before(actions);
    const grid = workspace.querySelector('.work-grid');
    if (!grid) return;
    const drawing = grid.querySelector('.canvas-column')!;
    const editor = grid.querySelector('aside')!;
    const method = workspace.querySelector('.sandbox-course-method')!;
    const toolbar = workspace.querySelector('.modelbar')!;
    const prediction = document.getElementById('prediction')!.parentElement!;
    drawing.id = 'truss-model';
    editor.id = 'truss-tools';
    drawing.insertAdjacentHTML('beforeend','<a class="truss-jump" href="#truss-tools">Edit the truss ↓</a>');
    editor.append(toolbar);
    editor.insertAdjacentHTML('beforeend','<a class="truss-jump" href="#truss-model">Back to the drawing ↑</a>');
    grid.prepend(drawing);
    drawing.after(method);
    grid.after(prediction);
    prediction.classList.add('truss-prediction');
}
