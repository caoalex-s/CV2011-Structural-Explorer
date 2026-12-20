/** Course navigation and the reference derivation shared by all sandbox editors. */
import { curriculum, type WorkedExample } from './curriculum.js';
import { math } from './math.js';
import { escapeHtml } from './ui.js';

export function sandboxExamplePath(example: WorkedExample): string {
    const query = new URLSearchParams({ lesson: example.sandbox.id });
    if (example.sandbox.exercise) query.set('exercise', example.sandbox.exercise);
    return '?' + query + '#sandbox';
}

export function sandboxExample(search: string) {
    const params = new URLSearchParams(search);
    // Older bookmarks opened the introductory truss from Week 01.
    const lesson = params.get('lesson');
    const id = lesson === 'week01-triangle' ? 'week02-triangle' : lesson;
    for (const unit of curriculum) {
        const index = unit.examples.findIndex(example => example.sandbox.id === id &&
            (example.sandbox.exercise ?? null) === params.get('exercise'));
        if (index >= 0) return { week: unit.week, index, example: unit.examples[index] };
    }
    return undefined;
}

function courseProse(text: string): string {
    return text.split(/\$([^$]+)\$/).map((part, index) => index % 2 ? math(part) : escapeHtml(part)).join('');
}

export function referenceSolution(example: WorkedExample): string {
    return example.steps.map(step =>
        '<li><h3>' + escapeHtml(step.title) + '</h3><p>' + courseProse(step.text) + '</p>' +
            (step.equations ?? []).map(tex => '<div class="worked-equation">' + math(tex, true) + '</div>').join('') + '</li>',
    ).join('');
}

function courseWeekPicker(active: ReturnType<typeof sandboxExample>) {
    const picker = document.createElement('div');
    picker.className = 'sandbox-week-picker';
    picker.innerHTML = `<label>Course week <select name="week">${curriculum.map(unit =>
        `<option value="${unit.week}">Week ${unit.week}</option>`).join('')}</select></label>
        <p class="sandbox-week-topic" aria-live="polite"></p><ul class="sandbox-example-links"></ul>`;
    const week = picker.querySelector('select')!;
    const topic = picker.querySelector('p')!;
    const examples = picker.querySelector('ul')!;
    week.value = String(active?.week ?? curriculum[0].week);
    function showWeek() {
        const unit = curriculum[week.selectedIndex];
        topic.textContent = unit.title;
        examples.replaceChildren(...unit.examples.map(example => {
            const item = document.createElement('li');
            const link = document.createElement('a');
            link.href = sandboxExamplePath(example);
            link.textContent = example.title;
            if (example === active?.example) link.setAttribute('aria-current', 'page');
            item.append(link);
            return item;
        }));
    }
    week.addEventListener('change', showWeek);
    showWeek();
    if (!active) return picker;
    const saved = document.createElement('a');
    saved.className = 'sandbox-saved-drawing';
    saved.href = './#sandbox';
    saved.textContent = 'Return to saved sandbox';
    picker.append(saved);
    return picker;
}

/** Keep the reference problem available while reporting when the drawing has changed. */
export function mountSandboxCourse(original?: object, placement?: { picker: HTMLElement; before: HTMLElement }) {
    const active = sandboxExample(location.search);
    const host = document.createElement('section');
    host.className = 'sandbox-course';
    host.setAttribute('aria-label', 'Course examples in the sandbox');
    const picker = courseWeekPicker(active);
    if (placement) {
        placement.picker.prepend(picker);
        placement.before.before(host);
        host.classList.add('sandbox-course-notes');
    } else {
        const directory = document.createElement('details');
        directory.innerHTML = '<summary>Course examples</summary>';
        directory.append(picker);
        host.append(directory);
        const workspace = document.getElementById('workspace')!;
        (workspace.querySelector('.workspace-intro') ?? workspace.firstElementChild)?.after(host);
    }
    let state: HTMLElement | null = null;
    if (active) {
        const lessonPath = 'learn/week-' + active.week + '/#' + (active.example.sandbox.anchor ?? 'example-' + (active.index + 1));
        const reference = '<p class="sandbox-course-task">' + courseProse(active.example.sandbox.task) +
            '</p><p class="sandbox-course-state small" role="status" hidden></p>' +
            '<details class="sandbox-course-reference"><summary>' +
            (placement ? 'Original worked solution' : 'Worked solution for the original problem') + '</summary><p>' +
            courseProse(active.example.problem) + '</p><ol>' + referenceSolution(active.example) + '</ol></details>' +
            '<p><a href="' + lessonPath + '">Return to the Week ' + active.week + ' lesson</a></p>';
        host.insertAdjacentHTML('beforeend', placement
            ? '<details><summary>Example notes</summary>' + reference + '</details>' : reference);
        state = host.querySelector('.sandbox-course-state');
    }
    const snapshot = original && JSON.stringify(original);
    return {
        host,
        picker,
        update(drawing: object) {
            if (!state || !snapshot) return;
            const message = JSON.stringify(drawing) === snapshot ? '' :
                'Drawing edited. The worked solution below uses the original example values.';
            if (state.textContent !== message) state.textContent = message;
            state.hidden = !message;
        },
    };
}
