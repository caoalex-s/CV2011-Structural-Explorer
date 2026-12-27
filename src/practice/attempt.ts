import { setupSketch } from './sketch-editor.js';
import { matchesPracticeSet } from '../../web/practice-navigation.js';
import { newAttempt, parseAnswer, readAttempt, saveAttempt, strongest, summary } from './progress.js';
import type { Problem } from './problems.js';

// Filtered sets have stable URLs. The page still works as a standalone link.
const page=document.querySelector<HTMLElement>('[data-problem]')!;
const items: Pick<Problem,'id'|'title'|'week'|'assessment'>[]=JSON.parse(page.dataset.items!);
const filter=location.hash.slice(1);
const subset=items.filter(item=>matchesPracticeSet(filter,'week-'+item.week,item.assessment));
const position=subset.findIndex(item=>item.id===page.dataset.problem);
if (position>=0) {
    const current=subset[position];
    const level=current.assessment==='quiz'?'Quiz':'Exam';
    const label=filter.startsWith('week-') ? 'Week 0'+current.week+(filter.endsWith(current.assessment)?' · '+level:'') : level+' level';
    const directory=document.body.dataset.base+'practice/';
    const back=directory+location.hash;
    const previous=subset[position-1], following=subset[position+1];
    for (const pager of page.querySelectorAll('.bank-pager')) {
        const home=pager.querySelector<HTMLAnchorElement>('[data-back]')!;
        home.href=back;
        home.textContent=label+' · '+(position+1)+' of '+subset.length;
        home.setAttribute('aria-label','Back to '+label+', problem '+(position+1)+' of '+subset.length);
        const prev=pager.querySelector<HTMLAnchorElement>('[data-previous]')!;
        prev.hidden=!previous;
        if (previous) {
            prev.href=directory+previous.id+'/'+location.hash;
            prev.setAttribute('aria-label','Previous problem, '+previous.title);
        }
        const next=pager.querySelector<HTMLAnchorElement>('[data-next]')!;
        next.href=following?directory+following.id+'/'+location.hash:back;
        next.textContent=following?'Next →':'Finish →';
        next.setAttribute('aria-label',following?'Next problem, '+following.title:'Finish set');
    }
    document.querySelector<HTMLAnchorElement>('.site-header [aria-current=page]')!.href=back;
    // The Course link already carries the set before this module loads.
    for (const link of page.querySelectorAll<HTMLAnchorElement>('.practice-models a')) {
        const url=new URL(link.href);
        url.searchParams.set('set',filter);
        link.href=url.href;
    }
    for (const link of page.querySelectorAll<HTMLAnchorElement>('#solution a:not(.practice-models a)')) {
        if (subset.some(item=>link.pathname===directory+item.id+'/')) link.hash=filter;
    }
}

const form=page.querySelector<HTMLFormElement>('#attempt')!;
const outcome=document.getElementById('outcome')!;
const reset=form.querySelector<HTMLButtonElement>('[type=reset]')!;
const entries=Array.from(form.querySelectorAll<HTMLElement>('.entry'));
const parts=Array.from(form.querySelectorAll<HTMLElement>('.part-results'));
const toggles=page.querySelectorAll<HTMLButtonElement>('button[aria-controls]');
const progress=page.querySelector<HTMLElement>('.part-progress')!;
const warning=page.querySelector<HTMLElement>('.storage-warning')!;
const id=page.dataset.problem!;
let state=newAttempt(entries.length,parts.length);

function updateProgress(save=true) {
    parts.forEach((part,index)=>{
        const review=part.querySelector<HTMLInputElement>('[data-review]');
        const done=review ? review.checked : !part.querySelector('.entry:not([data-correct=true])');
        state.complete[index]=done;
        part.toggleAttribute('data-complete',done);
        const letter=part.querySelector('.part-letter')!;
        letter.setAttribute('aria-label','Part '+letter.textContent+(done?', complete':''));
    });
    const result=summary(state);
    progress.hidden=result.status==='new';
    progress.textContent=result.label;
    reset.hidden=!state.updated && !save;
    if (save) {
        state.updated=Date.now();
        state.filter=position>=0?filter:'';
        warning.hidden=saveAttempt(id,state);
    }
}

// As with hints, the level of help applies to subsequent answers only.
const sketch=page.querySelector<HTMLElement>('.beam-sketch');
const restoreSketch=sketch && setupSketch(sketch,(drawing,help)=>{
    state.sketch=drawing;
    state.help=strongest(state.help,help);
    updateProgress();
    return warning.hidden;
});

function reveal(button:HTMLButtonElement,open:boolean) {
    const panel=document.getElementById(button.getAttribute('aria-controls')!)!;
    panel.hidden=!open;
    button.setAttribute('aria-expanded',String(open));
    const solution=panel.id==='solution';
    button.textContent=solution ? (open?'Hide worked solution':'Show worked solution') : (open?'Hide hints':'Hints');
    if (!open) return;
    // Reading a solution is not an attempt. Only later edits use this help level.
    state.help=strongest(state.help,solution?'solution':'hint');
    updateProgress();
    if (solution) document.getElementById('solution-title')!.focus();
}
for(const button of toggles)button.onclick=()=>reveal(button,button.getAttribute('aria-expanded')!=='true');

function clear(entry:HTMLElement) {
    delete entry.dataset.correct;
    entry.querySelector<HTMLElement>('.entry-tip')!.hidden=true;
    entry.querySelectorAll('input').forEach(input=>input.removeAttribute('aria-invalid'));
    outcome.textContent='';
}

function mark(entry:HTMLElement,raw:string) {
    const value=parseAnswer(raw);
    const tolerance=Number(entry.dataset.tolerance);
    const matches=(expected:string)=>Math.abs(value-Number(expected))<=tolerance;
    const correct=matches(entry.dataset.value!);
    const valid=Number.isFinite(value);
    entry.dataset.correct=String(correct);
    entry.querySelectorAll('input').forEach(input=>input.setAttribute('aria-invalid',String(!correct)));
    const tip=entry.querySelector<HTMLElement>('.entry-tip')!;
    tip.hidden=correct;
    if (!correct) {
        const specific=[...tip.querySelectorAll<HTMLElement>('[data-match]')].find(item=>matches(item.dataset.match!));
        const selected=specific ?? tip.querySelector(valid?'[data-retry]':'[data-invalid]');
        for (const child of tip.children) (child as HTMLElement).hidden=child!==selected;
    }
    return {correct,valid};
}

form.oninput=event=>{
    const input=event.target as HTMLInputElement;
    outcome.textContent='';
    if (input.matches('[data-review]')) {
        const index=parts.indexOf(input.closest<HTMLElement>('.part-results')!);
        state.reviews[index]=input.checked?state.help:null;
    } else {
        const entry=input.closest<HTMLElement>('.entry')!;
        const answer=state.answers[entries.indexOf(entry)];
        answer.raw=input.value;
        answer.checked=false;
        answer.help=strongest(state.help,answer.help);
        clear(entry);
    }
    updateProgress();
};
form.onreset=()=>{
    state=newAttempt(entries.length,parts.length);
    restoreSketch?.();
    entries.forEach(clear);
    toggles.forEach(button=>reveal(button,false));
    parts.forEach(part=>{
        const review=part.querySelector<HTMLInputElement>('[data-review]');
        if (review) review.checked=false;
    });
    warning.hidden=saveAttempt(id);
    updateProgress(false);
};
form.onsubmit=event=>{
    event.preventDefault();
    let attempted=0;
    let hits=0;
    let invalid=false;
    entries.forEach((entry,index)=>{
        const answer=state.answers[index];
        if (!answer.raw.trim()) {
            clear(entry);
            return;
        }
        attempted++;
        answer.checked=true;
        const result=mark(entry,answer.raw);
        if (result.correct) hits++;
        else if (!result.valid) invalid=true;
        else answer.help=strongest(answer.help,'feedback');
    });
    updateProgress();
    if (!attempted) {
        outcome.textContent='Enter a result to check.';
    } else if (invalid) {
        outcome.textContent='Enter a number or a fraction without units.';
    } else if (hits===entries.length) {
        outcome.textContent=state.complete.every(Boolean)
            ? 'Correct. Compare your working with the solution.'
            : 'Correct. Complete the remaining checks and tick each box when you have finished.';
    } else if (hits===attempted) {
        outcome.textContent='Correct so far. Continue with the remaining parts.';
    } else {
        outcome.textContent=hits+' of '+attempted+' correct. Check the marked results.';
    }
};

function restore() {
    state=readAttempt(id,entries.length,parts.length) ?? newAttempt(entries.length,parts.length);
    restoreSketch?.(state.sketch);
    entries.forEach((entry,index)=>{
        clear(entry);
        const answer=state.answers[index];
        for (const input of entry.querySelectorAll('input')) {
            if (input.type==='radio') input.checked=answer.raw===input.value;
            else input.value=answer.raw;
        }
        if (answer.checked && answer.raw.trim()) mark(entry,answer.raw);
    });
    parts.forEach((part,index)=>{
        const review=part.querySelector<HTMLInputElement>('[data-review]');
        if (review) review.checked=state.reviews[index]!==null;
    });
    updateProgress(false);
}
restore();
window.addEventListener('pageshow',event=>{
    if (event.persisted && warning.hidden) restore();
});
if (new URLSearchParams(location.search).has('resume')) {
    const next=parts.find(part=>!part.hasAttribute('data-complete'));
    if (next) {
        next.tabIndex=-1;
        next.focus({preventScroll:true});
        next.scrollIntoView({block:'center'});
    }
}
