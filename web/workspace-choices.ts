import { showDialog } from './ui.js';
import { headerIcons } from './workspace-icons.js';
import { math } from './math.js';

/** Member names can contain a space between multi-letter joint names. */
export function symbolChoice(name: string) {
    return math(name.replace(' ','\\,'));
}

/** A compact choice strip backed by the original form field. The select
 * retains its name, validation and change handlers. Keep one tab stop per
 * group and allow arrow keys to move between enabled choices. */
export function showChoices(field: HTMLSelectElement, name: string, labels?: string[] | ((name: string, value: string) => string)) {
    let group = field.nextElementSibling as HTMLElement | null;
    if (!group?.classList.contains('workspace-choices')) {
        group = document.createElement('span');
        group.className = 'workspace-choices';
        group.setAttribute('role','radiogroup');
        group.setAttribute('aria-label',name);
        field.after(group);
        field.hidden = true;
        // Browser validation cannot focus a hidden select. Direct students
        // to the first missing choice, including a missing bar endpoint.
        if (field.required) {
            group.setAttribute('aria-required','true');
            field.oninvalid = event => {
                event.preventDefault();
                group!.setAttribute('aria-invalid','true');
                if (field.form?.querySelector(':invalid') === field)
                    group!.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
            };
        }
    }
    if (field.validity.valid) group.removeAttribute('aria-invalid');
    const options = Array.from(field.options);
    const enabled = options.filter(o=>!o.disabled && !o.hidden && !!o.value);
    // Only short, mutually exclusive settings fit in a segmented control.
    const segmented = field.matches('#moment-side, #frame-side, [name=portion], [name=side], [name=centre], #joint-edit [name=support]');
    group.classList.toggle('choice-strip',segmented && enabled.length>=2 && enabled.length<=4);
    const chosen = enabled.find(o=>o.selected) ?? enabled[0];
    const signature = JSON.stringify(options.map(o=>[o.text,o.value,o.disabled,o.hidden]));
    if (group.dataset.options !== signature) {
        group.dataset.options = signature;
        group.replaceChildren();
        let heading = '';
        for (const option of options) {
            if (!option.value || option.hidden) continue;
            const family = option.parentElement instanceof HTMLOptGroupElement ? option.parentElement.label : '';
            if (family && family!==heading) {
                heading = family;
                const title = document.createElement('strong');
                title.textContent = heading;
                group.append(title);
            }
            const item = document.createElement('span');
            item.setAttribute('role','radio');
            item.dataset.value = option.value;
            if (typeof labels === 'function') {
                item.innerHTML = labels(option.text,option.value);
                item.setAttribute('aria-label',option.text);
            } else item.textContent = labels?.[option.index] ?? option.text;
            group.append(item);
        }
    }
    function choose(value: string) {
        if (field.disabled || value===field.value) return;
        const option = Array.from(field.options).find(o=>o.value===value);
        if (!option || option.disabled) return;
        field.value = value;
        field.dispatchEvent(new Event('input',{bubbles:true}));
        field.dispatchEvent(new Event('change',{bubbles:true}));
        // Selecting a joint rebuilds its form synchronously.
        let current: HTMLElement | null = field;
        if (!field.isConnected) {
            const property = field.dataset.property;
            const locator = property ? `[data-property="${CSS.escape(property)}"]` : `[aria-label="${CSS.escape(name)}"]`;
            current = field.id ? document.getElementById(field.id) : document.querySelector('#inspector select'+locator);
        }
        if (current instanceof HTMLSelectElement) {
            showChoices(current,name,labels);
            current.nextElementSibling?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({preventScroll:true});
        }
    }
    for (const item of group.querySelectorAll<HTMLElement>('[role=radio]')) {
        const option = options.find(o=>o.value===item.dataset.value)!;
        item.setAttribute('aria-checked',String(option.selected));
        item.setAttribute('aria-disabled',String(field.disabled || option.disabled));
        item.tabIndex = option===chosen && !field.disabled ? 0 : -1;
        item.onclick = event => {
            event.preventDefault();
            choose(option.value);
        };
        item.onkeydown = event => {
            const index = enabled.indexOf(option);
            const next = { ArrowLeft:index-1, ArrowRight:index+1, ArrowUp:index-1, ArrowDown:index+1,
                Home:0, End:enabled.length-1, Enter:index, ' ':index }[event.key];
            if (next===undefined || !enabled.length) return;
            event.preventDefault();
            choose(enabled[(next+enabled.length)%enabled.length].value);
        };
    }
}

export function restoreSelect(field: HTMLSelectElement) {
    if (field.nextElementSibling?.classList.contains('workspace-choices')) {
        field.nextElementSibling.remove();
        field.hidden = false;
    }
}

/** Direct selection is the default. The list remains useful for overlapping
 * objects, and keyboard users can navigate it without changing this preference. */
export function selectionPreference(label: string) {
    const field = document.createElement('label');
    field.className = 'check';
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.id = 'show-object-list';
    toggle.onchange = ()=>document.body.classList.toggle('show-object-list',toggle.checked);
    field.append(toggle,label);
    return field;
}

/** Keep occasional commands in two short, labelled columns. Restore the
 * original nodes before switching from the sandbox to a different activity. */
export function groupCommands(actions: Element) {
    const commands = Array.from(actions.children);
    const learning = '.drawing-scope,#settings-button,#instructor,#help-button,#replay,[data-mode],a[href*="portal-checker"]';
    actions.classList.add('workspace-commands');
    for (const title of ['Model','Learning']) {
        const group = document.createElement('section');
        const heading = document.createElement('h3');
        heading.textContent = title;
        group.append(heading,...commands.filter(item=>item.matches(learning)===(title==='Learning')));
        actions.append(group);
    }
    return () => {
        actions.replaceChildren(...commands);
        actions.classList.remove('workspace-commands');
    };
}

/** Keep the visible text as the accessible name, even when an icon is present. */
export function workspaceButton(title: string) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'open-workspace-dialog';
    button.textContent = title;
    const icon = headerIcons.get(title);
    if (icon) button.insertAdjacentHTML('afterbegin',icon);
    return button;
}

/** A separate, keyboard accessible surface for occasional tasks. */
export function workspaceDialog(title: string) {
    const dialog = document.createElement('dialog');
    dialog.className = 'workspace-dialog';
    dialog.setAttribute('aria-label',title);
    const header = document.createElement('header');
    const heading = document.createElement('h2');
    heading.textContent = title;
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Close';
    close.onclick = ()=>dialog.close();
    header.append(heading,close);
    dialog.append(header);
    const trigger = workspaceButton(title);
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.onclick = ()=>showDialog(dialog);
    return {dialog,trigger};
}

/** A course example is a destination, so students can follow its link
 * directly instead of selecting an option and confirming it. */
export function exampleLibrary(form: HTMLFormElement) {
    const library = document.createElement('nav');
    library.className = 'example-library';
    const select = form.querySelector('select')!;
    for (const group of [select,...Array.from(select.querySelectorAll('optgroup'))]) {
        const section = document.createElement('section');
        if (group instanceof HTMLOptGroupElement) {
            const title = document.createElement('h3');
            title.textContent = group.label;
            section.append(title);
        }
        for (const item of group.querySelectorAll<HTMLOptionElement>(':scope > option')) {
            const link = document.createElement('a');
            link.href = item.value;
            link.textContent = item.text;
            if (item.selected) link.setAttribute('aria-current','page');
            section.append(link);
        }
        library.append(section);
    }
    return library;
}
