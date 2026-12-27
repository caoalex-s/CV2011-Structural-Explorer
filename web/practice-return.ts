import { practiceOrder, practiceSetHash } from './practice-navigation.js';

// Practice edits use their own autosave. Make it easy to recover the
// question's original loading without replacing a student's free drawing.
export function practiceReturn(id:string,before:HTMLElement,restart:()=>void) {
    const bar=document.createElement('div');
    bar.className='bank-return';
    const link=document.createElement('a');
    const problem=id.split('-')[0];
    const item=practiceOrder.find(entry=>entry.id===problem)!;
    const hash=practiceSetHash(new URLSearchParams(location.search).get('set'),item.week);
    link.href='./practice/'+problem+'/'+hash;
    link.textContent='← Problem '+item.number;
    for (const home of document.querySelectorAll<HTMLAnchorElement>('a[href$="practice/"]')) home.hash=hash;
    const reset=document.createElement('button');
    reset.type='button';
    reset.textContent='Restart problem';
    reset.onclick=restart;
    bar.append(link,reset);
    if(problem==='j7'||problem==='t4') bar.append('Joints 1–12 correspond to A–L. Member 3–6 is CF.');
    if(problem==='j3') bar.append(id==='j3'?'Unloaded joint B':'Additional 6 kN at B');
    if(problem==='l2') bar.append(id==='l2'?'Interior beam B':'Edge beam A or C');
    before.before(bar);
}
