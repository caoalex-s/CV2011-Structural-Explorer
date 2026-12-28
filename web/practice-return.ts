import { lessonText } from './lesson-content.js';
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
    const trial=new URLSearchParams(location.search).has('try');
    link.href='./practice/'+problem+'/'+(trial?'?fromModel=1':'')+hash;
    if (trial) {
        // Editing a model gives no answers. Opening the results or a worked
        // solution affects only responses written after the student returns.
        const key='cv2011-trial:'+location.pathname+':'+problem;
        const record=(level:'model'|'solution')=>{
            try {
                if (sessionStorage.getItem(key)!=='solution') sessionStorage.setItem(key,level);
            } catch { /* Return via the link still works without tab storage. */ }
            if (level==='solution' || !link.search.includes('help=solution'))
                link.search='?fromModel=1&help='+level;
        };
        document.addEventListener('click',event=>{
            const action=(event.target as Element).closest<HTMLElement>('[data-activity]');
            if (action && action.dataset.activity!=='model') record('model');
        });
        document.addEventListener('practice-solution',()=>record('solution'));
    }
    link.textContent='← Problem '+item.number;
    for (const home of document.querySelectorAll<HTMLAnchorElement>('a[href$="practice/"]')) home.hash=hash;
    const reset=document.createElement('button');
    reset.type='button';
    reset.textContent='Restart problem';
    reset.onclick=restart;
    bar.append(link,reset);
    let note='';
    if (problem==='j7' || problem==='t4') note='Joints $1$–$12$ correspond to $A$–$L$. Member $3$–$6$ is $CF$.';
    if (problem==='j3') note=id==='j3'?'Unloaded joint $B$':String.raw`Additional $6\,\mathrm{kN}$ at $B$`;
    if (problem==='l2') note=id==='l2'?'Interior beam $B$':'Edge beam $A$ or $C$';
    if (note) {
        const caption=document.createElement('span');
        caption.innerHTML=lessonText(note);
        bar.append(caption);
    }
    before.before(bar);
}
