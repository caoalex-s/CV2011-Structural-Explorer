import { readPlace, readingPath } from './reading-place.js';
import { balanceParts } from './beam-equilibrium.js';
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
            (step.balances ?? []).map(row => '<div class="reference-balance">' +
                (row.check ? '<strong>Check</strong>' : '') +
                balanceParts(row).map(part => math(part)).join('') + '</div>').join('') +
            (step.equations ?? []).map(tex => '<div class="worked-equation">' + math(tex, true) + '</div>').join('') + '</li>',
    ).join('');
}

/** Keep the reference problem available while reporting when the drawing has changed. */
export function mountSandboxCourse(original?: object, placement?: { picker: HTMLElement; before: HTMLElement }) {
    const active = sandboxExample(location.search);
    const host = document.createElement('section');
    host.className = 'sandbox-course';
    host.setAttribute('aria-label', 'Course examples in the sandbox');
    const options = curriculum.map(unit => '<optgroup label="Week ' + unit.week + ' · ' + escapeHtml(unit.title) + '">' +
        unit.examples.map(example => '<option value="' + escapeHtml(sandboxExamplePath(example)) + '">' +
            escapeHtml(example.title) + '</option>').join('') + '</optgroup>').join('');
    host.innerHTML = '<form class="sandbox-course-picker"><label>Course example <select name="example">' +
        '<option value="./#sandbox">Free drawing</option>' + options +
        '</select></label><button type="submit">Open course example</button></form>';
    const form = host.querySelector('form')!;
    const picker = host.querySelector('select')!;
    const open = host.querySelector('button')!;
    const current = active ? sandboxExamplePath(active.example) : './#sandbox';
    picker.value = current;
    open.disabled = true;
    picker.onchange = () => { open.disabled = picker.value === current; };
    form.onsubmit = event => { event.preventDefault(); if (picker.value !== current) location.assign(picker.value); };
    if (placement) {
        placement.picker.prepend(form);
        placement.before.before(host);
        host.classList.add('sandbox-course-notes');
    } else {
        const workspace = document.getElementById('workspace')!;
        (workspace.querySelector('.workspace-intro') ?? workspace.firstElementChild)?.after(host);
    }
    let state: HTMLElement | null = null;
    const place = active && new URLSearchParams(location.search).has('fromCourse')
        ? readPlace(active.example.sandbox.id) : undefined;
    if (active) {
        const anchor = active.example.sandbox.anchor ?? 'example-' + (active.index + 1);
        const lessonPath = place ? readingPath(place, active.example.sandbox.id) : 'learn/week-' + active.week + '/#' + anchor;
        if (active.week <= 4 || place?.week === 1) {
            const back = document.createElement('a');
            back.href = lessonPath;
            back.className = 'lesson-return';
            back.textContent = '← Return to ' + (place?.section ?? 'Week ' + String(active.week).padStart(2, '0'));
            host.append(back);
        }
        const reference = '<p class="sandbox-course-task">' + courseProse(active.example.sandbox.task) +
            '</p><p class="sandbox-course-state small" role="status" hidden></p>' +
            '<details class="sandbox-course-reference"><summary>' +
            (placement ? 'Original worked solution' : 'Worked solution for the original problem') + '</summary><p>' +
            courseProse(active.example.problem) + '</p><ol>' + referenceSolution(active.example) + '</ol>' +
            '<a href="' + escapeHtml(lessonPath) + '">Open the Week ' +
            (place?.week ?? active.week) + ' lesson</a></details>';
        host.insertAdjacentHTML('beforeend', placement
            ? '<details><summary>Example notes</summary>' + reference + '</details>' : reference);
        state = host.querySelector('.sandbox-course-state');
    }
    const snapshot = original && JSON.stringify(original);
    return {
        host,
        form,
        place,
        update(drawing: object) {
            if (!state || !snapshot) return;
            const message = JSON.stringify(drawing) === snapshot ? '' :
                'Drawing edited. The worked solution below uses the original example values.';
            if (state.textContent !== message) state.textContent = message;
            state.hidden = !message;
        },
    };
}
