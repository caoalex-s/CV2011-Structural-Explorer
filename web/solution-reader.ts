import { drawingKey } from './drawing-view.js';
import { loadLabelLatex, loadLabels } from './load-labels.js';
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

type Step = { title: string; symbol?: string; copy: HTMLElement; picture?: HTMLElement };

// The individual steps and continuous view share a single live free body.
export function presentSteps(output: HTMLElement, model?: Model) {
    const children = Array.from(output.children) as HTMLElement[];
    if (!children.some(el=>el.dataset.studyStep)) return;
    const steps: Step[] = [];
    for (const child of children) {
        const title = child.dataset.studyStep;
        if (title && child.matches('h3') && child.firstChild instanceof Text)
            child.firstChild.data = child.firstChild.data.replace(/^\d+\.\s*/, '');
        if (title || !steps.length) {
            const copy = document.createElement('section');
            copy.className = 'study-step';
            steps.push({ title: title || 'Loads', symbol:child.dataset.loadSymbol, copy });
        }
        const step = steps.at(-1)!;
        if (child.matches('#section-free-body,.truss-free-body,[data-study-figure]')) {
            // The canvas updates the live panel's hidden state on resize.
            // Hide a wrapper to keep that state independent of navigation.
            step.picture = document.createElement('div');
            step.picture.append(child);
        } else {
            step.copy.append(child);
        }
    }
    const reader = document.createElement('div');
    reader.className = 'study-reader';
    const nav = document.createElement('div');
    nav.className = 'study-nav';
    nav.setAttribute('role','group');
    nav.setAttribute('aria-label','Worked solution steps');
    const figures = document.createElement('div');
    figures.className = 'study-figures';
    const whole = structure(model);
    figures.append(whole.figure);
    const text = document.createElement('div');
    text.className = 'study-calculation';
    const cut = steps.find(step=>step.picture?.querySelector('#section-free-body,.truss-free-body,figure[data-study-figure]'));
    const buttons = steps.map(({title,symbol,copy,picture},i)=>{
        const button = document.createElement('button');
        button.type = 'button';
        button.innerHTML = '<span>'+(i+1)+'</span>';
        if (symbol) button.insertAdjacentHTML('beforeend',math(loadLabelLatex(symbol)));
        else button.append(' '+title);
        button.onclick = () => show(i);
        nav.append(button);
        if (picture) figures.append(picture);
        text.append(copy);
        return button;
    });
    const all = document.createElement('button');
    all.type = 'button';
    all.textContent = 'All steps';
    all.onclick = () => show(-1);
    nav.append(all);
    nav.hidden = steps.length < 2;
    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'study-next';
    text.append(next);
    reader.append(nav,figures,text);
    output.replaceChildren(reader);
    whole.fit();

    function show(index: number) {
        // A step can refer back to the previous free body. In the continuous
        // view place the picture at the first calculation that uses it.
        const continuous = index === -1;
        reader.classList.toggle('study-all',continuous);
        all.setAttribute('aria-pressed',String(continuous));
        let active: HTMLElement = whole.figure;
        steps.forEach(({copy,picture},i)=>{
            buttons[i].setAttribute('aria-pressed',String(i===index));
            copy.hidden = !continuous && i!==index;
            const first = copy.firstElementChild;
            if (first instanceof HTMLDetailsElement && first.dataset.studyStep && (continuous || i===index))
                first.open = true;
            if (continuous) {
                copy.querySelectorAll<HTMLDetailsElement>(':scope > details').forEach(el=>el.open=true);
            }
            if (picture) {
                if (continuous) copy.prepend(picture);
                else figures.append(picture);
                picture.hidden = false;
            }
            if (i===index) {
                const reuse = copy.querySelector(':scope > [data-use-cut]');
                active = picture ?? (reuse && cut?.picture ? cut.picture : whole.figure);
            }
        });
        for (const figure of figures.children) (figure as HTMLElement).hidden = figure!==active;
        next.hidden = continuous || index===steps.length-1;
        if (!next.hidden) {
            const target = steps[index+1];
            if (target.symbol) next.innerHTML = math(loadLabelLatex(target.symbol))+' →';
            else next.textContent = target.title+' →';
            next.onclick = () => {
                show(index+1);
                buttons[index+1].focus({preventScroll:true});
                nav.scrollIntoView({block:'start'});
            };
        }
    }
    show(0);
    // A newly generated solution can expand from the drawing column into
    // the full row. Bring the start of the calculation into view.
    const start = matchMedia('(max-width:750px)').matches ? reader : output.closest('.sandbox-course-method')!;
    start.scrollIntoView({block:'start',behavior:'instant'});
}
