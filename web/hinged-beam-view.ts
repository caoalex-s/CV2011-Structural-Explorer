/** Free bodies for the Week 01 beam with a movable point load.
 * Use the current geometry and keep the assumed arrows independent of the solution. */
import type { courseStatics } from './course-statics.js';
import { angleVector, type Model } from './engine.js';
import { courseColors, forceSymbol, horizontalDimension, symbolLabel } from './symbols.js';

type StaticsResult = NonNullable<ReturnType<typeof courseStatics>>;

export function hingedBeamView(model: Model, result: StaticsResult): string {
    const { hinge, roller, primaryLabel: a, origin } = result;
    if (!hinge || !roller || model.members.length !== 2 || model.loads.length !== 1 ||
        model.loads[0].kind !== 'force' || hinge.secondLoads.length !== 1) return '';
    const b = hinge.label, c = hinge.secondLabel;
    const [load] = hinge.secondLoads;
    const left = hinge.point.x - origin.x;
    const right = roller.point.x - hinge.point.x;
    // Other configurations retain the general two-body equations. A schematic
    // with a vertical load between the hinge and roller would misrepresent them.
    if (![a, b, c].every(label => /^[A-Z]+$/.test(label)) ||
        model.nodes.some(node => node.y !== origin.y) || left <= 0 || right <= 0 ||
        !model.nodes.some(node => node.x === origin.x) || !model.nodes.some(node => node.x === roller.point.x) ||
        angleVector(roller.support.angle).y !== 1 || load.fx !== 0 || load.fy >= 0 ||
        load.point.x < hinge.point.x || load.point.x > roller.point.x) return '';

    const { member, reaction, force } = courseColors;
    const text = (x: number, y: number, label: string) =>
        `<text x="${x}" y="${y}">${symbolLabel(label)}</text>`;
    const round = (value: number) => Number(value.toPrecision(5));
    const start = 68, scale = 224 / Math.max(left,right);
    const endAB = start + scale * left, endBC = start + scale * right;
    const distance = load.point.x - hinge.point.x;
    const loadX = start + scale * distance;
    const line = (y: number, end: number) => `<path d="M${start} ${y}H${end}" stroke="${member}" stroke-width="3"/>`;
    const dimension = (from: number, to: number, length: number, y: number) =>
        horizontalDimension(from,to,y,round(length) + ' m');
    // Near an end the written load position supplies the short moment arm.
    const bcDimensions = Math.min(loadX-start,endBC-loadX) < 52 ?
        dimension(start,endBC,right,120) :
        dimension(start,loadX,distance,120) + dimension(loadX,endBC,right-distance,120);
    const arrow = (x: number, y: number, fx: number, fy: number, colour: string, outward = false) =>
        forceSymbol(x, y, fx, fy, colour, '', 32, 5, outward);
    const location = load.point.x === hinge.point.x ? `at ${b}` : load.point.x === roller.point.x ?
        `at ${c}` : `${round(load.point.x - hinge.point.x)} m from ${b} towards ${c}`;
    const description = `${round(-load.fy)} kN downwards, ${location}.`;
    return `<figure data-study-figure style="margin:1em 0">
        <svg role="img" viewBox="0 0 360 262" aria-label="Free bodies of ${b}${c} and ${a}${b}. ${description}"
             style="display:block;width:100%;max-width:26rem;margin:auto;background:white;fill:${member};text-anchor:middle;font-size:15px">
          ${line(68,endBC)}
          ${arrow(loadX,68,0,-1,force)}${text(loadX,21,round(-load.fy) + ' kN')}
          ${arrow(start,68,1,0,force)}${text(38,57,b + '_x')}
          ${arrow(start,68,0,1,force)}${text(45,100,b + '_y')}
          ${arrow(endBC,68,0,1,reaction)}${text(endBC+23,100,c + '_y')}
          ${text(81,87,b)}${text(endBC-13,87,c)}${bcDimensions}
          ${line(199,endAB)}
          ${arrow(start,199,1,0,reaction)}${text(23,186,a + '_x')}
          ${arrow(start,199,0,1,reaction)}${text(45,231,a + '_y')}
          <path d="M91 185 A27 27 0 0 0 47 181" stroke="${reaction}" stroke-width="2" fill="none"/>
          <path d="M44 186l2 -11l7 5Z" fill="${reaction}"/>
          ${text(68,157,'M_' + a)}
          ${arrow(endAB,199,-1,0,force)}${text(endAB+30,188,b + '_x')}
          ${arrow(endAB,199,0,-1,force,true)}${text(endAB+23,231,b + '_y')}
          ${text(81,218,a)}${text(endAB-13,218,b)}${dimension(start,endAB,left,252)}
        </svg>
        <figcaption>Free bodies of ${b}${c} and ${a}${b}.</figcaption>
        </figure><p>${description}</p>`;
}
