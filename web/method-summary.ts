import { escapeHtml } from './ui.js';
import { showChoices, symbolChoice, workspaceDialog } from './workspace-choices.js';

function axisLabel(name: string) {
    return escapeHtml(name).replace(/\(([xy])\)/, (_,axis: string)=>'('+symbolChoice(axis)+')');
}

/** The original fields stay in the calculation form. Show the choices
 * together so a change applies immediately to the same drawing and cut. */
export function methodSummary(form: HTMLFormElement, describe: () => string, inline = false) {
    if (inline) {
        form.classList.add('direct-methods');
        const update = () => {
            for (const select of form.querySelectorAll('select')) {
                if (select.parentElement?.hidden || select.closest('[data-virtual-inputs]')) continue;
                showChoices(select,select.name,select.name==='axis' ? axisLabel : undefined);
            }
        };
        form.addEventListener('input',()=>queueMicrotask(update));
        return {update, change:undefined};
    }
    const row = document.createElement('div');
    row.className = 'method-summary';
    const description = document.createElement('span');
    const {dialog,trigger:change} = workspaceDialog('Solution options');
    change.textContent = 'Change';
    change.setAttribute('aria-label','Change solution options');
    row.append(description,change);
    form.prepend(row);
    for (const field of form.querySelectorAll(':scope > label, :scope > [data-truss-cut], :scope > [data-virtual-inputs]'))
        dialog.append(field);
    form.append(dialog);
    const names: Record<string,string> = {method:'Method', portion:'Retain', axis:'Section',
        side:'Retain', centre:'Moment centre', direction:'Response'};
    function update() {
        description.textContent = describe();
        if (!dialog.open) return;
        for (const field of dialog.querySelectorAll('select')) {
            if (field.parentElement?.hidden) continue;
            if (field.name==='centre') showChoices(field,names.centre,symbolChoice);
            else if (field.name==='axis') showChoices(field,names.axis,axisLabel);
            else showChoices(field,names[field.name]);
        }
    }
    change.addEventListener('click', update);
    form.addEventListener('invalid',event=>{
        if (dialog.contains(event.target as Node) && !dialog.open) change.click();
    },true);
    form.addEventListener('input',()=>queueMicrotask(update));
    form.addEventListener('submit',()=>dialog.close());
    return {update,change};
}
