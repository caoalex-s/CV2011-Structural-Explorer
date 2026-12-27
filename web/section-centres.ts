import { joint, type Drawing } from './ideal-truss.js';

// The two lines are infinite. Their intersection is a construction point,
// never a structural joint or an extra unknown in the equilibrium model.
export function sectionCentres(drawing:Drawing, retained:Set<string>) {
    const points = new Map(drawing.joints.map(p=>[p.id,p]));
    const cut = drawing.bars.filter(([a,b])=>retained.has(a)!==retained.has(b));
    const choices: {key:string;lines:string[];point:ReturnType<typeof joint>}[] = [];
    const id = points.has('O') ? 'O_*' : 'O';
    for(const [index,first] of cut.entries()) {
        const [a,b]=first.map(name=>points.get(name)!);
        const dx=b.x-a.x, dy=b.y-a.y;
        for(const second of cut.slice(index+1)) {
            const [c,d]=second.map(name=>points.get(name)!);
            const ux=d.x-c.x, uy=d.y-c.y;
            const determinant=dx*uy-dy*ux;
            if(!determinant) continue;
            const t=((c.x-a.x)*uy-(c.y-a.y)*ux)/determinant;
            // Half-unit coordinates give an integer determinant in half-unit
            // space. Preserve its denominator for exact moment coefficients.
            const point=Object.assign(joint(id,a.x+t*dx,a.y+t*dy),{
                denominator:8*Math.abs(determinant),
            });
            const same=(p:{x:number;y:number})=>Math.hypot(p.x-point.x,p.y-point.y)<1e-8;
            if(drawing.joints.some(same)||choices.some(item=>same(item.point))) continue;
            const lines=[first.join(''),second.join('')];
            choices.push({key:'@'+lines.join('-'),lines,point});
        }
    }
    return choices;
}
