import { courseColors, forceSymbol, openJoint, supportSymbol, symbolLabel } from '../../web/symbols.js';
import { practiceTrussModel } from '../../web/practice-models.js';

const {member,force,ink,reaction}=courseColors;
const accent='#984b33';
const label=(x:number,y:number,text:string,color=ink)=>
    `<text x="${x}" y="${y}" fill="${color}" text-anchor="middle">${symbolLabel(text)}</text>`;
const line=(x:number,y:number,u:number,v:number,color=member,dash='')=>
    `<path d="M${x} ${y}L${u} ${v}" stroke="${color}" stroke-width="3" stroke-dasharray="${dash}"/>`;

export function supportView(wall:boolean,axes:string,pin:string) {
    const arrow=(x:number,vertical:boolean)=>{
        const gap=(vertical && (!wall || x===60)) || (!vertical && wall && x===275)?31:5;
        return forceSymbol(x,80,vertical?0:(x===60?1:-1),vertical?1:0,reaction,'',28,gap);
    };
    return line(60,80,275,80)+supportSymbol('pin',60,80)+supportSymbol('roller',275,80,wall?-90:0)
        +forceSymbol(167.5,80,0,-1,force,'',41,3)+label(167.5,26,'8 kN',force)
        +label(40,66,'A')+label(271,59,'B')
        +(pin.includes('x')?arrow(60,false):'')+(pin.includes('y')?arrow(60,true):'')
        +(axes.includes('x')?arrow(275,false):'')+(axes.includes('y')?arrow(275,true):'');
}

export function jointView(loaded:boolean,direction:string) {
    const horizontal=forceSymbol(176,84,-1,0,member,'',72,7,true)
        +forceSymbol(176,84,1,0,member,'',72,7,true);
    const vertical=direction==='zero'?label(176,43,'0',member):
        direction?forceSymbol(176,84,0,direction==='up'?1:-1,member,'',49,7,direction==='up'):'';
    const load=loaded?forceSymbol(176,84,0,-1,force,'',48,7,true)+label(216,132,'12 kN',force):'';
    return horizontal+vertical+load+openJoint(176,84)+label(194,74,'B')
        +label(94,63,'F_BA')+label(258,63,'F_BC')+label(215,29,'F_BD');
}

// Use the same joints and bars as the editable model. A bar is cut when
// exactly one of its ends belongs to the retained free body.
const upperChord=practiceTrussModel('t3')!;
export const joints=upperChord.joints;
export const sectionSymbols=[...joints.map(j=>j.id),...upperChord.bars.map(pair=>pair.join(''))];
const joint=(id:string)=>joints.find(p=>p.id===id)!;
const crosses=(keep:string,a:string,b:string)=>keep.includes(a)!==keep.includes(b);

export function sectionCheck(keep:string,centre:string) {
    if (!keep.length || keep.length===joints.length) return 'Select the joints on one side of the section.';
    if (!crosses(keep,'E','F')) return 'Does your section pass through the upper chord $EF$?';
    if (!joints.some(p=>p.id===centre)) return 'Select a moment centre.';
    const origin=joint(centre);
    // A zero cross product places the centre on the line of action,
    // including its extension beyond the actual member.
    function through(a:string,b:string) {
        const p=joint(a), q=joint(b);
        return (q.x-p.x)*(origin.y-p.y)===(q.y-p.y)*(origin.x-p.x);
    }
    if (through('E','F')) return 'The force in $EF$ has no moment about this joint. Choose a centre away from its line of action.';
    for (const [a,b] of upperChord.bars) {
        if (!crosses(keep,a,b) || a+b==='EF') continue;
        if (!through(a,b)) return 'The cut force in $'+a+b+'$ still has a moment about $'+centre+'$. Choose another moment centre.';
    }
    return '';
}

export function sectionView(keep:string,centre:string) {
    const screen=(id:string)=>{
        const p=joint(id);
        return {x:32+24*p.x,y:176-24*p.y};
    };
    let drawing=supportSymbol('pin',32,176)+supportSymbol('roller',320,176);
    for (const [a,b] of upperChord.bars) {
        const p=screen(a),q=screen(b);
        const cut=crosses(keep,a,b);
        drawing+=line(p.x,p.y,q.x,q.y,cut?accent:keep.includes(a)?force:member,cut?'6 4':'');
        if (cut) {
            const x=(p.x+q.x)/2,y=(p.y+q.y)/2;
            const length=Math.hypot(p.x-q.x,p.y-q.y);
            const dx=9*(p.y-q.y)/length,dy=9*(q.x-p.x)/length;
            drawing+=line(x-dx,y-dy,x+dx,y+dy,accent);
        }
    }
    for (const {id,fy} of joints) {
        const {x,y}=screen(id);
        if (fy) {
            const length=-fy*5;
            drawing+=forceSymbol(x,y,0,fy,force,'',length,10)+label(x,y-length-17,-fy+' kN',force);
        }
        if (id===centre) drawing+=`<circle cx="${x}" cy="${y}" r="16" stroke="${accent}" stroke-width="2" fill="none"/>`;
        drawing+=openJoint(x,y)+label(x+(fy?-23:0),y+(fy?-10:('AD'.includes(id)?-20:32)),id);
    }
    return drawing;
}

type SaveDecision=(selections:string[],checked:boolean)=>void;
export function setupDecision(root:HTMLElement,save:SaveDecision) {
    const kind=root.dataset.decision!;
    const diagrams=root.querySelectorAll<SVGElement>('svg');
    const buttons=root.querySelectorAll<HTMLButtonElement>('[data-choice]');
    const summary=root.querySelector<HTMLElement>('[data-summary]')!;
    const explanation=root.querySelector<HTMLElement>('[data-explanation]')!;
    const rows=Array.from(root.querySelectorAll<HTMLElement>('[data-result-row]'))
        .sort((a,b)=>Number(a.dataset.resultRow)-Number(b.dataset.resultRow));
    const balance=root.querySelector<HTMLElement>('.balance')!;
    root.hidden=false;
    // Clone the same typeset symbols used in the problem. The only dynamic
    // names are joints and members of this truss, all known at build time.
    const symbols=new Map(Array.from(root.querySelectorAll<HTMLTemplateElement>('template[data-symbol]'),
        template=>[template.dataset.symbol!,template.content]));
    function sectionText(target:HTMLElement,text:string) {
        const fragments=text.split(/\$([^$]+)\$/).map((part,i)=>{
            if (i%2===0) return part;
            return symbols.get(part)?.cloneNode(true) ?? part;
        });
        target.replaceChildren(...fragments);
    }
    const modeButtons=root.querySelectorAll<HTMLButtonElement>('[data-mode]');
    const blank=()=>kind==='s1'?['','','']:['',''];
    let selection=blank();
    let mode=0;

    const verdicts={correct:'Correct',incorrect:'Incorrect',missing:'Unanswered',pending:'Not checked'};
    type Verdict=keyof typeof verdicts;
    function showResult(index:number,result?:Verdict) {
        const row=rows[index];
        const label=row.querySelector<HTMLElement>('.answer-verdict')!;
        label.hidden=!result;
        if (kind==='t3') row.hidden=!result;
        label.textContent=result?verdicts[result]:'';
        if (result) {
            label.dataset.verdict=result;
            row.dataset.result=result;
        } else {
            delete label.dataset.verdict;
            delete row.dataset.result;
        }
    }
    function clearResults(changed?:number) {
        explanation.textContent='';
        summary.textContent='';
        summary.removeAttribute('data-complete');
        balance.hidden=true;
        // The moment centre depends on the cut. Changing the centre alone
        // cannot invalidate the retained joints or change the other diagrams.
        rows.forEach((_,i)=>{
            if (changed===undefined || i===changed || (kind==='t3' && changed===0)) showResult(i);
        });
    }
    function paint() {
        if (kind==='t3') diagrams[0].innerHTML=sectionView(selection[0],selection[1]);
        else diagrams.forEach((svg,i)=>svg.innerHTML=kind==='s1'?supportView(i===1,selection[i],selection[2]):jointView(i===0,selection[i]));
        modeButtons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===mode)));
        for (const button of buttons) {
            const i=kind==='t3'?mode:Number(button.dataset.row);
            const value=button.dataset.choice!;
            button.setAttribute('aria-pressed',String(kind==='t3'?selection[i].includes(value):selection[i]===value));
            if (kind==='t3') {
                button.classList.toggle('kept',selection[0].includes(value));
                button.classList.toggle('centre',selection[1]===value);
                button.setAttribute('aria-label',(mode?'Moment centre ':'Retain joint ')+value);
            }
        }
        const description=root.querySelector<HTMLElement>('[data-selected]');
        if (description) {
            const names=(s:string)=>s.split('').map(id=>'$'+id+'$').join(', ')||'—';
            sectionText(description,'Retained joints · '+names(selection[0])+'    Moment centre · '+names(selection[1]));
        }
    }
    modeButtons.forEach((button,i)=>button.onclick=()=>{ mode=i; paint(); });
    for (const button of buttons) button.onclick=()=>{
        const i=kind==='t3'?mode:Number(button.dataset.row);
        const value=button.dataset.choice!;
        if (kind==='t3' && i===0) {
            selection[0]=selection[0].includes(value)?selection[0].replace(value,''):selection[0]+value;
        } else selection[i]=selection[i]===value?'':value;
        clearResults(i);
        paint();
        save([...selection],false);
    };
    root.querySelector<HTMLButtonElement>('[data-check-choice]')!.onclick=()=>{
        const results:Verdict[]=[];
        if (kind==='t3') {
            const [keep,centre]=selection;
            // Test whether any available centre works before attributing a
            // mistake to the student's choice of centre.
            const possible=joints.some(point=>!sectionCheck(keep,point.id));
            const problem=sectionCheck(keep,centre);
            results.push(!keep?'missing':possible?'correct':'incorrect');
            results.push(!centre?'missing':!possible?'pending':problem?'incorrect':'correct');
            if (!possible && crosses(keep,'E','F')) {
                explanation.textContent='No joint eliminates the other cut forces. Change the retained joints.';
            } else sectionText(explanation,problem);
        } else {
            const expected=kind==='s1'?['y','x','xy']:['up','zero'];
            selection.forEach((choice,i)=>results.push(!choice?'missing':choice===expected[i]?'correct':'incorrect'));
        }
        results.forEach((result,i)=>showResult(i,result));
        const correct=results.filter(result=>result==='correct').length;
        const missing=results.filter(result=>result==='missing').length;
        balance.hidden=correct!==results.length;
        summary.toggleAttribute('data-complete',!balance.hidden);
        summary.textContent=missing===results.length?'No answers selected':
            correct+' of '+results.length+' correct'+(missing?' · '+missing+' unanswered':'');
        // Hints can push the check row below a narrow viewport. Keep the
        // whole exercise in view when possible, otherwise keep the count.
        const target=root.offsetHeight<window.innerHeight-48 ? root : summary.parentElement!;
        target.scrollIntoView({block:'nearest',behavior:'instant'});
        if (missing<results.length) save([...selection],true);
    };
    return (saved?:string[])=>{
        selection=blank();
        mode=0;
        clearResults();
        // Only known button values reach the diagram renderer.
        if (saved?.length===selection.length && saved.every(s=>typeof s==='string')) {
            const allowed=kind==='s1'?['','x','y','xy']:['','up','down','zero'];
            if (kind==='t3'?/^[A-F]{0,6}$/.test(saved[0]) && /^[A-F]?$/.test(saved[1]):saved.every(s=>allowed.includes(s)))
                selection=[...saved];
        }
        paint();
    };
}
