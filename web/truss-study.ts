import { answerVerdict } from './ui.js';
import { solve, type Drawing } from './ideal-truss.js';
import { math, numberLatex, quantity, measureUnits } from './math.js';
import { signedMember, compressionSymbol, tensionSymbol } from './truss-notation.js';
import { retainedSection } from './truss-course-statics.js';
import { sectionFreeBody } from './truss-section-sketch.js';
import { directionTriangle } from './truss-directions.js';
import { jointFreeBody } from './joint-free-body.js';

type Result = ReturnType<typeof solve>;
type Section = {keep: Set<string>; centre: string};
const forceName = (name: string) => 'F_{'+name+'}';
const forceValue = (value: number) => quantity(numberLatex(value,5),measureUnits.force);

export function classifyTruss(drawing: Drawing, result: Result) {
    const m = drawing.bars.length, j = drawing.joints.length, r = result.columns.length-m;
    const count = math('m+r-2j='+m+'+'+r+'-2('+j+')='+(m+r-2*j));
    const state = result.motions.length ? 'Unstable' : result.redundancy ?
        'Stable and indeterminate to degree '+math(String(result.redundancy)) : 'Stable and determinate';
    return '<h2>'+state+'</h2><p>'+count+'</p>';
}

// The first columns describe member directions, the remaining columns
// describe reactions. Use the entries at this end of each bar so the
// two joints see equal and opposite actions, including under load reversal.
export function jointDiagram(drawing: Drawing, result: Result, id: string, trial: boolean) {
    const i = drawing.joints.findIndex(j=>j.id===id);
    if (i<0 || !result.forces) return '';
    const point = drawing.joints[i];
    const actions = result.forces.flatMap((force,k)=>{
        const dx = force.entries[2*i], dy = force.entries[2*i+1];
        if (!dx && !dy) return [];
        const bar = k<drawing.bars.length;
        const scale = bar && trial ? 1 : force.value/force.length;
        const projections: [number,number] | undefined = bar ? [dx,dy] : undefined;
        const label = bar ? forceName(force.name) : force.name[1]==='r' ? 'R_'+id : id+'_'+force.name[1];
        return [{label,x:dx*scale,y:dy*scale,projections}];
    });
    const unknowns = actions.filter(a=>trial && a.projections);
    const known = actions.filter(a=>!trial || !a.projections);
    if (point.fx || point.fy) known.push({label:'P_'+id,x:point.fx,y:point.fy,projections:undefined});
    return jointFreeBody(id,unknowns,known);
}

export function analyseJoint(drawing: Drawing, result: Result, id: string) {
    const forces = result.forces;
    if (!forces) return '';
    const members: string[] = [], reactions: string[] = [];
    forces.forEach((force,k)=>{
        const bar = k<drawing.bars.length;
        if (bar && !drawing.bars[k].includes(id)) return;
        const symbol = bar ? forceName(force.name) : force.name[1]==='r' ? 'R_'+force.name[0] :
            force.name[0]+'_'+force.name[1];
        const equation = symbol+'='+forceValue(force.value);
        (bar ? members : reactions).push('<li>'+math(bar ? signedMember(equation,force.value) : equation)+'</li>');
    });
    return '<div class="truss-joint-results">'+jointDiagram(drawing,result,id,false)+
        '<div><h3>Members at '+math(id)+'</h3><ul>'+members.join('')+
        '</ul><h3>Support reactions</h3><ul>'+reactions.join('')+'</ul></div></div>';
}

export function momentHint(section: NonNullable<ReturnType<typeof retainedSection>>) {
    const centre = section.section.centre;
    const through = section.cutForces.filter(f=>
        Math.abs((f.point.x-centre.x)*f.y-(f.point.y-centre.y)*f.x)<1e-9);
    const rest = section.cutForces.filter(f=>!through.includes(f));
    const names = (forces: typeof through)=> math(forces.map(f=>f.display??f.label).join(', '));
    const eliminate = through.length===1 ? 'The line of action of '+names(through)+' passes through '+math(centre.id)+'. ' :
        through.length ? 'The lines of action of '+names(through)+' pass through '+math(centre.id)+'. ' : '';
    return eliminate+'Use '+math('\\sum M_{'+centre.id+'}=0')+'. '+
        (rest.length===1 ? 'Only '+names(rest)+' has a nonzero moment arm among the cut forces.' :
        rest.length>1 ? 'This equation contains '+names(rest)+'. Try a centre at the intersection of two lines of action.' :
        'Every cut force passes through this centre. Choose another centre.');
}

export function sectionStudy(drawing: Drawing, section: Section) {
    return retainedSection(drawing,[...section.keep],section.centre,true);
}

export function sectionDiagram(drawing: Drawing, outcome: NonNullable<ReturnType<typeof retainedSection>>) {
    return sectionFreeBody(drawing,outcome.retained,outcome.section.centre,outcome.cutForces,outcome.section.known);
}

export function checkForce(value: number, expected: number) {
    if (!Number.isFinite(value)) return answerVerdict('missing')+' Enter a signed force.';
    const tolerance = Math.max(1e-9,.005*Math.abs(expected));
    if (Math.abs(value-expected)<=tolerance) return answerVerdict('correct');
    if (Math.abs(value+expected)<=tolerance) {
        const state = expected<0 ? math(compressionSymbol)+' Compression pushes on the joint. Use a negative force.'
            : math(tensionSymbol)+' Tension pulls on the joint. Use a positive force.';
        return answerVerdict('incorrect')+' Check the sign. The magnitude is correct. '+state;
    }
    return answerVerdict('incorrect')+' Check the force components and the equilibrium equations.';
}

export function jointHint(drawing: Drawing, joint: string) {
    const point = drawing.joints.find(j=>j.id===joint)!;
    const members = drawing.bars.filter(pair=>pair.includes(joint)).map(pair=>{
        const other = drawing.joints.find(j=>j.id!==joint && pair.includes(j.id))!;
        return {name:pair.join(''), x:other.x-point.x, y:other.y-point.y};
    });
    const equilibrium = 'At '+math(joint)+', use '+math('\\sum F_x=0')+' and '+math('\\sum F_y=0')+'. ';
    if (point.support==='free' && members.length===3) {
        for (const [index,a] of members.entries()) {
            const b = members[(index+1)%3], third = members[(index+2)%3];
            if (a.x*b.y!==b.x*a.y || a.x*third.y===a.y*third.x) continue;
            const axis = a.y===0 ? 'y' : a.x===0 ? 'x' : '\\perp';
            const load = a.x*point.fy!==a.y*point.fx;
            return 'Members '+math(a.name)+' and '+math(b.name)+' are collinear. Resolve perpendicular to them. '+
                'In '+math('\\sum F_{'+axis+'}=0')+', only '+math(forceName(third.name))+
                (load ? ' and the applied load contribute.' : ' can contribute. Can it balance on its own?');
        }
    }
    if (point.support==='free' && members.length===2 && !point.fx && !point.fy)
        return equilibrium+'Can two non-collinear forces balance each other at an unloaded joint?';
    return equilibrium+(members.length>2 ?
        'Solve neighbouring joints until at most two independent member forces remain unknown.' :
        'Resolve each inclined force using the horizontal and vertical projections of the member.');
}

// Keep the trial independent of the worked solution. In a partial section
// only the force isolated by the chosen moment equation can be checked.
export function forceAttempt(host: HTMLElement, drawing: Drawing, method: string, joint: string, cut?: Section) {
    host.replaceChildren();
    host.hidden = true;
    if (!drawing.joints.length || !['joints','sections'].includes(method)) return;
    const result = solve(drawing);
    if (!result.forces) return;
    const section = method==='sections' && cut ? sectionStudy(drawing,cut) : undefined;
    if (method==='sections' && !section) return;
    const targets = result.forces.slice(0,drawing.bars.length).filter((f,i)=>section ?
        section.section.unknowns.some(u=>u.display===forceName(f.name)) : drawing.bars[i].includes(joint));
    const hint = section ? momentHint(section) : jointHint(drawing,joint);
    const triangles = targets.map(force=>{
        const i = drawing.joints.findIndex(j=>section ?
            cut!.keep.has(j.id) && force.name.includes(j.id) : j.id===joint);
        return directionTriangle(forceName(force.name),force.entries[2*i],force.entries[2*i+1]);
    }).join('');
    const figure = section ? sectionDiagram(drawing,section) : jointDiagram(drawing,result,joint,true);
    if (!targets.length && !section) return;
    host.hidden = false;
    const fields = targets.map(f=>'<label>'+math(forceName(f.name))+
        '<input type="number" step="any" autocomplete="off" data-force="'+f.name+'"></label>').join('');
    host.innerHTML = (targets.length ?
        '<p>Member forces in '+math('\\mathrm{kN}')+' · '+math(tensionSymbol)+' positive · '+math(compressionSymbol)+' negative</p>'+
        '<div class="attempt-fields">'+fields+'<button type="button">Check</button></div><div role="status"></div>' :
        '<p>This cut and moment centre do not isolate a member force.</p>')+
        '<details><summary>Hint</summary><p>'+hint+'</p>'+figure+triangles+'</details>';
    if (!targets.length) return;
    const feedback = host.querySelector<HTMLElement>('[role=status]')!;
    const fieldsByIndex = host.querySelectorAll('input');
    const check = host.querySelector('button')!;
    check.hidden = true;
    check.onclick = ()=>{
        feedback.innerHTML = targets.map((f,i)=>'<p>'+math(forceName(f.name))+' · '+
            checkForce(fieldsByIndex[i].valueAsNumber,f.value)+'</p>').join('');
    };
    host.oninput = event=>{
        event.stopPropagation();
        check.hidden = !Array.from(fieldsByIndex).some(field=>field.value!=='');
        feedback.replaceChildren();
    };
    host.onkeydown = event=>{
        if (event.key==='Enter' && event.target instanceof HTMLInputElement) {
            event.preventDefault();
            check.click();
        }
    };
}
