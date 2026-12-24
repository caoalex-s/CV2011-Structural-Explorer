import { courseColors, forceSymbol, openJoint, symbolLabel } from './symbols.js';
import { math } from './math.js';

interface JointAction {
    label: string;
    display?: string;
    x: number;
    y: number;
    projections?: [number, number];
}

/** Keep the shaft on the member axis even when a known compression
 * reverses the force. Separate collinear external loads from bar arrows. */
export function jointFreeBody(id: string, unknowns: JointAction[], known: JointAction[]) {
    const directions: {x: number; y: number}[] = [];
    const labels: {x: number; y: number}[] = [];
    const actions = [...unknowns,...known].filter(f => Math.hypot(f.x,f.y)>1e-9)
        .sort((a,b) => Number(!!b.projections) - Number(!!a.projections));
    const shapes = actions.map(action => {
        const member = action.projections;
        const [dx,dy] = member ?? [action.x, action.y];
        const length = Math.hypot(dx,dy);
        let x = dx/length, y = -dy/length;
        const proximity = (sign: number) => directions.reduce((max,v) =>
            Math.max(max,sign*(v.x*x+v.y*y)), -1);
        if (!member && proximity(1) > proximity(-1)) { x = -x; y = -y; }
        const along = x*action.x-y*action.y > 0;
        const external = !member && !action.label.startsWith('P_');
        const color = external ? courseColors.reaction : courseColors.force;
        const offset = directions.filter(v => v.x*x+v.y*y > .998).length;
        directions.push({x,y});
        const label = (action.display ?? action.label).replace(/[{}]/g,'');
        const distance = 81 + 40*offset;
        const lx = x*distance;
        let ly = y*distance;
        // Vertically stagger neighbouring labels while leaving their axes exact.
        const shift = y < 0 ? -18 : 18;
        while (labels.some(p => Math.abs(p.x-lx)<45 && Math.abs(p.y-ly)<18)) ly += shift;
        labels.push({x:lx,y:ly});
        return forceSymbol(0,0,action.x,action.y,color,'',offset ? 30 : 55,offset ? 70+40*(offset-1) : 6,along) +
            '<text x="'+lx+'" y="'+(ly+4)+'" text-anchor="middle">'+symbolLabel(label)+'</text>';
    });
    if (!shapes.length) return '';
    const left = Math.min(-106,...labels.map(p=>p.x-27)), right = Math.max(106,...labels.map(p=>p.x+27));
    const top = Math.min(-32,...labels.map(p=>p.y-18)), bottom = Math.max(32,...labels.map(p=>p.y+18));
    const names = unknowns.map(f=>f.display??f.label);
    const note = names.length ? 'Assume tension in '+math(names.join(', '))+'.' : 'Use the known force directions.';
    return '<figure class="joint-body"><svg role="img" viewBox="'+[left,top,right-left,bottom-top].join(' ')+
        '" aria-label="Forces at joint '+id+'">'+shapes.join('')+openJoint(0,0)+'</svg><figcaption>Joint '+
        math(id)+'. '+note+'</figcaption></figure>';
}
