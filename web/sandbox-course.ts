import { workspaceDialog } from './workspace-choices.js';
import { practiceTruss } from './truss-practice.js';
import { slabCase } from './slab-load.js';
import { readPlace, readingPath } from './reading-place.js';
import { balanceParts } from './beam-equilibrium.js';
/** Course navigation and the reference derivation shared by all sandbox editors. */
import { curriculum, lastPilotWeek, type WorkedExample } from './curriculum.js';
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

// Match the question to the selected lesson view. The reference below
// still uses the textbook loading, even after a student edits the drawing.
function exampleTask(example: WorkedExample, query: URLSearchParams) {
    const { id, task } = example.sandbox;
    if (id === 'week04-mixed')
        return 'Compare the shear immediately to the left and right of $C$. Does it change sign? What does the bending moment tell you about the curvature there?';
    const joint = query.get('joint');
    if (id === 'week02-cantilever' && joint && /^[A-Z]$/.test(joint) && query.get('method') !== 'sections')
        return 'Isolate joint $' + joint + '$. Which forces are already known? Draw the remaining forces in tension and check both components of equilibrium.';
    if (id === 'tributary-load') {
        const slab = slabCase(query.toString());
        return String.raw`At $${slab.spacing}\,\mathrm m$ centres the initial beam load is $w=4(${slab.spacing})+1=${slab.line}\,\mathrm{kN/m}$. What is the reaction at each support?`;
    }
    if (id === 'k-truss' && query.get('keep') === 'ABLM')
        return 'Keep $A,B,L,M$. Take moments about $L$. Which unknowns remain? Remove $M$ from the retained joints and try again.';
    if (id === 'zero-force-truss' && query.has('lower'))
        return 'Resolve vertically at $D$. What happens to $F_{DC}$ if you reverse the load at $D$?';
    if (id === 'braced-truss' && query.has('panel'))
        return 'Count the unknowns and equations. Which movement, if any, can occur without stretching the bars?';
    if (id === 'week02-cantilever' && query.get('method') === 'sections')
        return 'Cut $BC$, $GC$ and $GF$. Take moments about $C$ to find $F_{GF}$. Check your result using the other side.';
    return task;
}

/** Keep the reference problem available while reporting when the drawing has changed. */
export function mountSandboxCourse(original?: object, placement?: { picker: HTMLElement; before: HTMLElement }) {
    const active = sandboxExample(location.search);
    const host = document.createElement('section');
    host.className = 'sandbox-course';
    host.setAttribute('aria-label', 'Course examples in the sandbox');
    const options = curriculum.map(unit => '<optgroup ' + (unit.week > lastPilotWeek ? 'disabled ' : '') + 'label="Week ' + unit.week + ' · ' + escapeHtml(unit.title) + '">' +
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
    let changedMessage = placement ? 'Drawing edited' : 'The current drawing differs from the original example.';
    let reference: ReturnType<typeof workspaceDialog> | undefined;
    const place = active && new URLSearchParams(location.search).has('fromCourse')
        ? readPlace(active.example.sandbox.id) : undefined;
    if (active) {
        const query = new URLSearchParams(location.search);
        const practice = practiceTruss(active.example.sandbox.id, query);
        if (practice) changedMessage = 'The drawing has changed. Restart the lesson example to restore the independent problem.';
        const anchor = practice?.id ?? active.example.sandbox.anchor ?? 'example-' + (active.index + 1);
        const week = practice?.week ?? active.week;
        const lessonPath = place ? readingPath(place, active.example.sandbox.id) : 'learn/week-' + week + '/#' + anchor;
        if (active.week <= 4 || place?.week === 1) {
            const back = document.createElement('a');
            back.href = lessonPath;
            back.className = 'lesson-return';
            back.textContent = '← Return to ' + (place?.section ?? 'Week ' + String(week).padStart(2, '0'));
            host.append(back);
        }
        const slab = active.example.sandbox.id === 'tributary-load';
        const task = practice?.task ?? exampleTask(active.example, query);
        host.insertAdjacentHTML('beforeend','<p class="sandbox-course-task">'+courseProse(task)+'</p>'+
            '<span class="sandbox-course-state small" role="status" hidden></span>');
        // Keep the original loading separate from the solution generated for an
        // edited model. Independent problems do not offer the textbook answer.
        if (!practice) {
            const content = '<p>'+courseProse(active.example.problem)+'</p><ol>'+referenceSolution(active.example)+'</ol>'+
                '<a href="'+escapeHtml(lessonPath)+'">Open the Week '+(place?.week ?? active.week)+' lesson</a>';
            if ((place?.week ?? active.week)<=4) {
                reference = workspaceDialog(slab ? 'Reference solution at 2 m spacing' : 'Original worked solution');
                reference.dialog.classList.add('sandbox-course-reference');
                reference.dialog.insertAdjacentHTML('beforeend',content);
                reference.trigger.classList.add('open-reference');
                reference.trigger.textContent = slab ? 'Solution at 2 m spacing' : 'View original solution';
                host.append(reference.trigger);
                document.body.append(reference.dialog);
            } else {
                host.insertAdjacentHTML('beforeend','<details class="sandbox-course-reference"><summary>Original worked solution</summary>'+
                    content+'</details>');
            }
        }
        state = host.querySelector('.sandbox-course-state');
    }
    const task = host.querySelector<HTMLElement>('.sandbox-course-task');
    const originalTask = task?.innerHTML;
    const id = active?.example.sandbox.id;
    const params = new URLSearchParams(location.search);
    const practice = id && practiceTruss(id,params);
    // Preserve the comparison after the student makes the requested load edit.
    const geometry = (model: object) => JSON.stringify(model,(key,value)=>
        ['fx','fy','mz','qEnd'].includes(key) ? undefined : value);
    const initialGeometry = original && geometry(original);
    let question = originalTask;
    // An edit may remove the joint, support or load named in the textbook.
    // Keep the original text with the reference, never as a claim about a new model.
    function editedQuestion(drawing: object) {
        if (geometry(drawing) === initialGeometry) {
            if (id === 'week04-mixed') return exampleTask(active!.example,params);
            if (practice) {
                switch (practice.id) {
                    case 'independent-cantilever': return 'Compare the force in $GF$ for both loadings. Which other member forces changed?';
                    case 'independent-roof': return 'Compare the sign of the force in $UC$ and check the three cut forces.';
                    case 'independent-panel': return 'Which members still carry zero force? Check the direction of the force in $AC$.';
                    case 'independent-lateral': return 'Compare the reactions and diagonal forces. Check equilibrium at $A$ and $B$.';
                }
            }
            if (id === 'zero-force-truss') return 'Resolve vertically at $D$. How does the load affect $F_{DC}$?';
        }
        if (id === 'braced-truss') return 'Count the restraints. Can the joints move without changing any member length?';
        if (active?.example.sandbox.exercise === 'ideal-planar-truss')
            return 'Which member forces changed? Choose a free body and check equilibrium for the edited truss.';
        if (active?.week === 1 && place?.week !== 4)
            return 'Do the restraints prevent rigid motion? If equilibrium suffices, determine the reactions for the edited structure.';
        return 'Compare the shear and moment on either side of the selected section. Which actions account for any jump?';
    }
    const snapshot = original && JSON.stringify(original);
    return {
        host,
        reference,
        form,
        place,
        selectJoint(joint: string) {
            if (!task || !active || practice || id !== 'week02-cantilever' || !params.has('joint') ||
                params.get('method') === 'sections' || !joint) return;
            const selection = new URLSearchParams(params);
            selection.set('joint',joint);
            const next = courseProse(exampleTask(active.example, selection));
            if (next !== question) task.innerHTML = question = next;
        },
        update(drawing: object) {
            if (!state || !snapshot) return;
            const message = JSON.stringify(drawing) === snapshot ? '' : changedMessage;
            reference?.trigger.classList.toggle('changed-example',!!message);
            if (state.textContent !== message) state.textContent = message;
            state.hidden = !message;
            if (task && originalTask && active && active.week <= 4) {
                const next = message ? courseProse(editedQuestion(drawing)) : originalTask;
                if (next !== question) task.innerHTML = question = next;
            }
        },
    };
}
