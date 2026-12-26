/** Project a solver's infinitesimal motion onto the undeformed drawing.
 * Use one displacement scale for every joint. Each velocity is measured in
 * world axes (up positive), whereas the SVG ordinate increases downwards. */
type Point = { x:number; y:number };
type Velocity = { ux:number; uy:number };
type Joint = Point & Velocity & { id:string };

export function motionPattern(joints: Joint[]) {
    const peak = Math.max(0,...joints.map(v=>Math.hypot(v.ux,v.uy)));
    if (peak < 1e-10 || !Number.isFinite(peak)) return;
    const origin = joints[0];
    const tolerance = peak * 1e-6;
    if (joints.every(v=>Math.hypot(v.ux-origin.ux,v.uy-origin.uy) < tolerance)) {
        const direction = Math.abs(origin.uy)<tolerance ? 'Horizontal ' : Math.abs(origin.ux)<tolerance ? 'Vertical ' : '';
        return { peak, name:direction ? direction+'translation' : 'Translation' };
    }
    // A rigid rotation gives the same angular velocity for all pairs.
    const distance = (p: Point) => Math.hypot(p.x-origin.x,p.y-origin.y);
    const far = joints.reduce((a,b)=>distance(a)>distance(b) ? a : b);
    const omega = ((far.x-origin.x)*(far.uy-origin.uy) - (far.y-origin.y)*(far.ux-origin.ux)) / distance(far)**2;
    const rigid = joints.every(v=>Math.hypot(v.ux-origin.ux+omega*(v.y-origin.y),
        v.uy-origin.uy-omega*(v.x-origin.x)) < tolerance);
    return { peak, name:rigid ? 'Rigid-body rotation' : 'Relative motion between parts' };
}

export function permittedMotion(joints: Joint[], members: readonly (readonly [string,string])[],
    screen: (p:Point)=>Point, amplitude: number) {
    const pattern = motionPattern(joints);
    if (!pattern) return;
    const displaced = new Map<string,Point>();
    const arrows: string[] = [];
    for (const joint of joints) {
        const {x,y} = screen(joint);
        const dx = amplitude*joint.ux/pattern.peak, dy = -amplitude*joint.uy/pattern.peak;
        displaced.set(joint.id,{x:x+dx,y:y+dy});
        const length = Math.hypot(dx,dy);
        if (length < 2) continue;
        const head = Math.min(7,length*.35);
        arrows.push(`<path transform="translate(${x} ${y}) rotate(${Math.atan2(dy,dx)*180/Math.PI})"
            d="M0 0H${length}m-${head} -${head/2}l${head} ${head/2}-${head} ${head/2}"/>`);
    }
    const lines = members.map(([first,last])=>{
        const a = displaced.get(first), b = displaced.get(last);
        return a && b ? `M${a.x} ${a.y}L${b.x} ${b.y}` : '';
    });
    const markup = `<g class="permitted-motion" pointer-events="none" stroke="var(--red)" fill="none" stroke-width="2.4">
        <title>${pattern.name}. One possible small motion, exaggerated.</title>
        <path d="${lines.join(' ')}" stroke-dasharray="7 5"/>${arrows.join('')}</g>`;
    return { name:pattern.name, markup };
}
