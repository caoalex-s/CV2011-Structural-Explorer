import { drawingKey } from './drawing-view.js';
import { loadLabels } from './load-labels.js';
import { symbolLabel } from './symbols.js';
import { position, type Model } from './engine.js';
import { memberLabel } from './model-view.js';
import { math, measureUnits, numberLatex, quantity } from './math.js';

// Copy the fitted geometry only. Load labels have already been placed to
// avoid one another. Omit reactions, response diagrams and editor handles.
function structure(model?: Model) {
    const canvas = document.querySelector<SVGSVGElement>(model ? '#canvas' : '#truss-canvas')!;
    const figure = document.createElement('figure');
    figure.className = 'study-model';
    const drawing = document.createElementNS('http://www.w3.org/2000/svg','svg');
    drawing.setAttribute('role','img');
    drawing.setAttribute('aria-label','Structure and applied loads');
    const parts = model ? canvas.querySelectorAll('[data-object],[data-station]') : canvas.children;
    for (const part of parts) drawing.append(part.cloneNode(true));
    drawing.querySelectorAll('.hit,.node-hit,.attachment-ring,[data-edge],[data-node],[data-cut-preview],[data-joint-selection]').forEach(el=>el.remove());
    if (model) {
        // Keep the symbols on the drawing. The key below supplies the values.
        const labels = loadLabels(model);
        for (const group of drawing.querySelectorAll<SVGGElement>('[data-object=load]')) {
            const label = labels.get(group.dataset.id!);
            const text = group.querySelector('text');
            if (text && label) text.innerHTML = symbolLabel(label);
        }
    }
    // The illustration must never participate in selection or model editing.
    for (const el of drawing.querySelectorAll('*')) {
        for (const attr of el.getAttributeNames())
            if (attr === 'id' || attr.startsWith('data-')) el.removeAttribute(attr);
        el.classList.remove('clickable','drawing-selection');
    }
    figure.append(drawing);
    if (model) {
        const spans = model.members.map(member=>{
            const a = position(model,member.id,0), b = position(model,member.id,1);
            const value = quantity(numberLatex(Math.hypot(a.x-b.x,a.y-b.y)),measureUnits.length);
            return math(memberLabel(model,member)+'='+value);
        });
        figure.insertAdjacentHTML('beforeend','<figcaption>'+spans.join(' ')+'</figcaption>'+drawingKey(model,[]));
    }
    return { figure, fit() {
        if (model) {
            const factor = drawing.getBBox().width/420;
            const size = Math.max(16,Math.min(36,15*factor));
            drawing.querySelectorAll('text').forEach(text=>text.style.fontSize=size+'px');
        }
        const box = drawing.getBBox();
        const pad = 22;
        drawing.setAttribute('viewBox',[box.x-pad, box.y-pad, box.width+2*pad, box.height+2*pad].join(' '));
    }};
}

/** Keep the calculation in reading order. Consecutive balances can refer to
 * one free body, including the live beam cut that the editor owns. */
export function presentSteps(output: HTMLElement, model?: Model) {
    const children = Array.from(output.children) as HTMLElement[];
    if (!children.some(child=>child.dataset.studyStep)) {
        startReading(output.querySelector<HTMLElement>('.joint-route,.selected-joint,h3,h4') ?? output);
        return;
    }

    const reader = document.createElement('div');
    reader.className = 'study-reader';
    const figureSelector = '#section-free-body,.truss-free-body,[data-study-figure],[data-reaction-body]';
    let passage: HTMLElement | undefined;
    let step: HTMLElement | undefined;
    for (const child of children) {
        if (!step || child.dataset.studyStep) {
            const sharesFigure = (child.hasAttribute('data-use-cut') && passage?.querySelector('#section-free-body,.truss-free-body'))
                || (child.hasAttribute('data-use-reactions') && passage?.querySelector('[data-reaction-body]'));
            if (!passage || !sharesFigure) {
                passage = document.createElement('section');
                passage.className = 'study-passage';
                passage.innerHTML = '<div class="study-figures"></div><div class="study-calculation"></div>';
                reader.append(passage);
            }
            step = document.createElement('section');
            step.className = 'study-step';
            passage.querySelector('.study-calculation')!.append(step);
        }
        if (child.matches(figureSelector)) {
            passage!.querySelector('.study-figures')!.append(child);
        } else if (child instanceof HTMLDetailsElement && child.dataset.studyStep) {
            const title = document.createElement('h3');
            const summary = child.querySelector('summary')!;
            title.append(...summary.childNodes);
            summary.remove();
            step.append(title,...child.childNodes);
        } else {
            if (child.matches('h3[data-study-step]') && child.firstChild instanceof Text)
                child.firstChild.data = child.firstChild.data.replace(/^\d+\.\s*/, '');
            step.append(child);
        }
    }
    output.replaceChildren(reader);
    const first = reader.querySelector<HTMLElement>('.study-figures')!;
    if (!first.childElementCount) {
        const whole = structure(model);
        first.append(whole.figure);
        whole.fit();
    }
    startReading(reader);
}

function startReading(start: HTMLElement) {
    start.tabIndex = -1;
    start.focus({preventScroll:true});
    start.scrollIntoView({block:'start',behavior:'instant'});
}
