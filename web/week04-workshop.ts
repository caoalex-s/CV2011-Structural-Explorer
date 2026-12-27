/** The worksheet beam cases use metres and kilonewtons, with constant EI. */
import {
    balance, check, midspanReactions, offsetReactions, uniformReactions,
    mixedReactions, mixedFirstCut, mixedSecondCut, combinedTipCut,
} from './beam-equilibrium.js';
import type { WorkedExample } from './curriculum.js';
import { example, nodeLabels, position, type Load, type Model } from './engine.js';
import { lessonBeam } from './lesson-beam.js';

function point(load: number, station: number): Load {
    return { id: 'P1', member: 'AB', kind: 'force', t: station, end: 1, fx: 0, fy: -load, mz: 0, qEnd: 0 };
}

function uniform(intensity: number, end = 1): Load {
    return { id: 'q1', member: 'AB', kind: 'distributed', t: 0, end, fx: 0, fy: -intensity, mz: 0, qEnd: -intensity };
}

function cantilever(...loads: Load[]): Model {
    const model = example('cantilever');
    model.nodes[1].x = 3;
    model.loads = loads;
    return model;
}

export interface WorkshopCase extends WorkedExample {
    station: number;
    create: () => Model;
}

/** Station letters shared by the loading sketches and response plots.
 * The overhang uses A–C–B–D in physical order, with the roller at B.
 */
export function beamStations(model: Model) {
    const roller = model.supports.find(support => support.t > 0 && support.t < 1);
    const interior = model.loads.filter(load => load.kind !== 'distributed' && load.t > 0 && load.t < 1);
    if (roller) {
        const line = model.loads.find(load => load.kind === 'distributed')!;
        const c = line.t === 0 ? line.end : line.t;
        return [{ name: 'C', t: c }, { name: 'B', t: roller.t }];
    }
    return interior.sort((a, b) => a.t - b.t).map((point, i) => ({ name: i === 0 ? 'C' : 'D', t: point.t }));
}

// Station letters belong to the original actions, even after dragging them.
// They are annotations only. Splitting the member would change the cut and
// member coordinates used in the worked solution.
export function workshopStations(original: Model, model: Model) {
    if (original.members.length !== 1 || model.members.length !== 1) return [];
    const member = original.members[0];
    const current = model.members[0];
    if (member.id !== current.id || member.a !== current.a || member.b !== current.b) return [];
    const used = new Set(nodeLabels(model).values());
    const stations: { name: string; t: number; x: number; y: number }[] = [];
    for (const { name, t } of beamStations(original)) {
        const source = original.loads.find(load => load.kind !== 'distributed' && load.t === t);
        if (!source || used.has(name)) continue;
        const load = model.loads.find(item => item.id === source.id && item.kind === source.kind && item.member === member.id);
        if (!load || load.t <= 0 || load.t >= 1 || stations.some(item => item.t === load.t)) continue;
        stations.push({ name, t: load.t, ...position(model, member.id, load.t) });
        used.add(name);
    }
    return stations;
}

export const week04Workshop = {
    midspan: {
        title: 'Midspan load',
        problem: String.raw`A pin and roller support a $6\,\mathrm m$ beam with an $8\,\mathrm{kN}$ downward force at midspan. Find the shear force $V$ and bending moment $M$ on each side of the load.`,
        sandbox: { id: 'week04-midspan', anchor: 'concentrated-load', task: String.raw`Compare the shear force $V$ immediately to the left and right of midspan. What is the rotation $\theta$ there?` },
        station: 0.5,
        create: () => lessonBeam({ span: 6, load: 8, position: 0.5 }),
        steps: [
            { title: 'Beam equilibrium', text: String.raw`Take moments about $A$ to determine $B_y$. Use moments about $B$ to check $A_y$.`,
                balances: midspanReactions },
            { title: 'Left segment', text: String.raw`For $0<x<3$, only the pin reaction acts on the left segment. Measure $x$ in metres from $A$.`,
                balances: [
                  balance('F_y', '4-V', 'V=4'),
                  balance('M_cut', '-4x+M', 'M=4x'),
                ] },
            { title: 'Right of midspan', text: 'For $3<x<6$, include the downward force with lever arm $x-3$.',
                balances: [balance('F_y', '4-8-V', 'V=-4'), balance('M_cut', '-4x+8(x-3)+M', 'M=24-4x')] },
        ],
    },
    concentrated: {
        title: 'Off-centre point load',
        problem: String.raw`A $12\,\mathrm{kN}$ downward force acts at $C$, $2\,\mathrm m$ from $A$ on a simply supported $6\,\mathrm m$ beam. Sketch its response and locate the greatest magnitudes of shear force $|V|$, bending moment $|M|$, and deflection $|v|$.`,
        sandbox: { id: 'week04-concentrated', anchor: 'concentrated-load', task: String.raw`Compare the two limits at $x=2\,\mathrm{m}$. Where does the rotation $\theta$ change sign on the deflected beam?` },
        station: 1 / 3,
        create: () => lessonBeam({ span: 6, load: 12, position: 1 / 3 }),
        steps: [
            { title: 'Reactions', text: String.raw`Take moments about $A$ to find $B_y$. The load acts twice as far from $B$ as from $A$.`,
                balances: offsetReactions },
            { title: 'Section equilibrium', text: String.raw`For $0<x<2$, the cut lies between $A$ and the applied force. Measure $x$ in metres from $A$.`,
                balances: [
                  balance('F_y', '8-V', 'V=8'),
                  balance('M_cut', '-8x+M', 'M=8x'),
                ] },
            { title: 'Beyond the force', text: 'For $2<x<6$, include the force with lever arm $x-2$.',
                balances: [balance('F_y', '8-12-V', 'V=-4'), balance('M_cut', '-8x+12(x-2)+M', 'M=24-4x')] },
            { title: 'Moment and deflection', text: String.raw`The shear force $V$ changes from $+8\,\mathrm{kN}$ on $AC$ to $-4\,\mathrm{kN}$ on $CB$. The bending moment $M$ therefore reaches its maximum of $+16\,\mathrm{kN\,m}$ at $C$. The greatest downward deflection occurs farther towards $B$, where the rotation $\theta=0$.` },
        ],
    },
    distributed: {
        title: 'Uniformly loaded cantilever',
        problem: String.raw`A $3\,\mathrm m$ cantilever fixed at $A$ carries a downward uniform load of $6\,\mathrm{kN/m}$. Find the section actions from equilibrium of the retained right segment.`,
        sandbox: { id: 'week04-distributed', anchor: 'distributed-load', task: String.raw`At $x=2\,\mathrm{m}$, the right segment carries the last metre of the uniform load. Where does its resultant act?` },
        station: 2 / 3,
        create: () => cantilever(uniform(6)),
        steps: [
            { title: 'Resultant', text: String.raw`For a cut at a distance $x$ metres from $A$, only the last $3-x$ metres of loading act on the right segment. The resultant $W_x=6(3-x)\,\mathrm{kN}$ acts downwards at a distance $(3-x)/2$ from the cut.` },
            { title: 'Right segment', text: String.raw`On the right segment, positive shear acts upwards and positive bending moment acts clockwise.`,
                balances: [
                  balance('F_y', 'V-6(3-x)', 'V=6(3-x)'),
                  balance('M_cut', '-M-6(3-x)(3-x)/2', 'M=-3(3-x)^2'),
                ] },
        ],
    },
    equivalent: {
        title: 'Equivalent point load',
        problem: String.raw`Replace the uniform downward load of $6\,\mathrm{kN/m}$ on the $3\,\mathrm m$ cantilever by an $18\,\mathrm{kN}$ downward force at midspan. Compare the reactions and the section actions at $x=2\,\mathrm m$.`,
        sandbox: { id: 'week04-equivalent', anchor: 'distributed-load', task: String.raw`Compare the support reactions with those for the uniformly loaded cantilever. Which loads act on the right segment at $x=2\,\mathrm{m}$?` },
        station: 2 / 3,
        create: () => cantilever(point(18, 0.5)),
        steps: [
            { title: 'Support reactions', text: String.raw`The uniform load and its equivalent force have the same resultant and line of action.`,
                balances: uniformReactions },
            { title: 'Internal actions', text: String.raw`At $x=2\,\mathrm{m}$ the point load lies outside the right segment. The shear force $V$ and bending moment $M$ are therefore zero. Under uniform loading, the last metre carries $6\,\mathrm{kN}$, giving a shear force $V=6\,\mathrm{kN}$ and a bending moment $M=-3\,\mathrm{kN\,m}$.`,
                balances: [
                  balance('F_y', 'V'),
                  balance('M_cut', '-M', 'M=0'),
                ] },
        ],
    },
    tip: {
        title: 'Tip load alone',
        problem: String.raw`A downward force of $8\,\mathrm{kN}$ acts at the tip of a $3\,\mathrm m$ cantilever fixed at $A$. Find the section actions and use them as one component of the combined loading.`,
        sandbox: { id: 'week04-tip', anchor: 'superposition', task: String.raw`At $x=2\,\mathrm{m}$, what are the signed contributions of the point load to the shear force $V$ and bending moment $M$?` },
        station: 2 / 3,
        create: () => cantilever(point(8, 1)),
        steps: [
            { title: 'Right segment', text: String.raw`Every cut within the span leaves the point load on the right segment. With the distance $x$ from $A$ in metres, the shear force $V=8\,\mathrm{kN}$ and the bending moment $M=-8(3-x)\,\mathrm{kN\,m}$. At $x=2\,\mathrm{m}$, the bending moment $M=-8\,\mathrm{kN\,m}$.`,
                balances: [
                  balance('F_y', 'V-8', 'V=8'),
                  balance('M_cut', '-M-8(3-x)', 'M=-8(3-x)'),
                ] },
        ],
    },
    superposition: {
        title: 'Uniform load and tip load',
        problem: String.raw`Combine a $6\,\mathrm{kN/m}$ downward uniform load and an $8\,\mathrm{kN}$ downward point load at the free end of a $3\,\mathrm m$ cantilever fixed at the left end. Find the signed section actions at $x=2\,\mathrm m$.`,
        sandbox: { id: 'week04-superposition', anchor: 'superposition', task: String.raw`At $x=2\,\mathrm{m}$, compare each combined value with the sum of the corresponding contributions.` },
        station: 2 / 3,
        create: () => cantilever(uniform(6), point(8, 1)),
        steps: [
            { title: 'Contributions', text: String.raw`At $x=2\,\mathrm{m}$, the uniform load contributes a shear force $V=+6\,\mathrm{kN}$ and a bending moment $M=-3\,\mathrm{kN\,m}$. The corresponding contributions of the point load are $+8\,\mathrm{kN}$ and $-8\,\mathrm{kN\,m}$.` },
            { title: 'Combined loading', text: String.raw`The uniform load contributes $6\,\mathrm{kN}$ at $0.5\,\mathrm{m}$ from the cut. The point load acts $1\,\mathrm{m}$ from the cut.`,
                balances: combinedTipCut },
        ],
    },
    mixed: {
        title: 'Part-span loading',
        problem: String.raw`An $8\,\mathrm m$ simply supported beam carries $30\,\mathrm{kN/m}$ on its left half and a $90\,\mathrm{kN}$ downward force at midspan. Locate the maximum bending moment $M$ and interpret the curvature $\kappa$ on both sides.`,
        sandbox: { id: 'week04-mixed', anchor: 'mixed-load', task: String.raw`At midspan, the shear force $V$ changes sign. Does the curvature $\kappa$ also change sign?` },
        station: 0.5,
        create: () => {
            const model = example();
            model.loads = [uniform(30, 0.5), point(90, 0.5)];
            return model;
        },
        steps: [
            { title: 'Equilibrium', text: String.raw`The uniform load has a resultant of $120\,\mathrm{kN}$ acting $2\,\mathrm{m}$ from $A$.`,
                balances: mixedReactions },
            { title: 'First cut', text: 'For $0<x<4$, the loaded length is $x$ metres.', balances: mixedFirstCut },
            { title: 'Second cut', text: 'For $4<x<8$, include both complete loads.', balances: mixedSecondCut },
            { title: 'Curvature at midspan', text: String.raw`The shear force $V$ decreases from $+15$ to $-75\,\mathrm{kN}$ at $x=4\,\mathrm{m}$. The bending moment $M$ reaches $+300\,\mathrm{kN\,m}$ there and remains positive on both sides. The curvature $\kappa$ is therefore positive on both sides of midspan.` },
        ],
    },
} satisfies Record<string, WorkshopCase>;

function simpleSpan(...loads: Load[]): Model {
    const beam = example();
    beam.nodes[1].x = 6;
    beam.loads = loads;
    return beam;
}

function couple(moment: number, station: number): Load {
    return { ...point(0, station), id: 'M1', kind: 'moment', mz: moment };
}

// Additional worked beams use different loads from the tutorial questions.
export const beamExamples = {
    couple: {
        title: 'Point load and applied moment',
        problem: String.raw`A $6\,\mathrm{m}$ simply supported beam carries $12\,\mathrm{kN}$ downwards at $2\,\mathrm{m}$ and a clockwise applied moment of $6\,\mathrm{kN\,m}$ at $4\,\mathrm{m}$. Which diagram jumps at each action?`,
        sandbox: { id: 'week04-couple', anchor: 'applied-couple', task: String.raw`Compare the two limits of the bending moment $M$ at $x=4\,\mathrm{m}$. How would reversing the applied moment change the jump?` },
        create: () => simpleSpan(point(12, 1 / 3), couple(-6, 2 / 3)), station: 2 / 3,
        steps: [
            { title: 'Applied moment', text: String.raw`The clockwise applied moment contributes $-6\,\mathrm{kN\,m}$ about every point. It enters the moment equation about $A$ and contributes no vertical force. The two upward reactions must therefore sum to $12\,\mathrm{kN}$.`,
                balances: [
                  balance('F_x', 'A_x'),
                  balance('M_A', '6B_y-12(2)-6', String.raw`B_y=5\,\mathrm{kN}`),
                  balance('F_y', 'A_y+5-12', String.raw`A_y=7\,\mathrm{kN}`),
                  check('M_B', '12(4)-7(6)-6'),
                ] },
            { title: 'Shear jump', text: String.raw`On the first $2\,\mathrm{m}$, the shear force $V=7\,\mathrm{kN}$ and the bending moment $M=7x\,\mathrm{kN\,m}$ for $x$ in metres. At the applied force, the shear force $V$ decreases by $12\,\mathrm{kN}$. The lever arm of the force vanishes there, giving the same bending moment $M=14\,\mathrm{kN\,m}$ on either side. For $2<x<4$, include the point load.`,
                balances: [
                  balance('F_y', '7-12-V', 'V=-5'),
                  balance('M_cut', '-7x+12(x-2)+M', 'M=24-5x'),
                ] },
            { title: 'Moment jump', text: String.raw`For $x>4\,\mathrm{m}$, the clockwise applied moment enters the moment equation for the left segment. The bending moment $M$ increases by $6\,\mathrm{kN\,m}$ across the applied moment, while the shear force $V$ remains at $-5\,\mathrm{kN}$. At $B$, the bending moment $M$ returns to zero.`,
                balances: [
                  balance('M_cut', '-7x+12(x-2)-6+M', 'M=30-5x'),
                ],
                equations: [String.raw`\begin{aligned}M(4^-)&=4\,\mathrm{kN\,m},\\M(4^+)&=10\,\mathrm{kN\,m}.\end{aligned}`] },
        ],
    },
    triangle: {
        title: 'Triangular load',
        problem: String.raw`On a $6\,\mathrm{m}$ simply supported beam the downward intensity increases linearly from zero at $A$ to $18\,\mathrm{kN/m}$ at $B$. Find the shear force $V$ and bending moment $M$ at a cut $x$ metres from $A$.`,
        sandbox: { id: 'week04-triangle', anchor: 'triangular-load', task: String.raw`For a cut at midspan, where does the resultant of the retained triangle act? Check your answer using the right segment.` },
        create: () => simpleSpan({ ...uniform(0), qEnd: -18 }), station: 0.5,
        steps: [
            { title: 'Resultant and reactions', text: String.raw`The area of the triangular load diagram gives a resultant of $54\,\mathrm{kN}$. The centroid lies one third of the span from $B$, at a distance of $4\,\mathrm{m}$ from $A$. Taking moments about $A$ gives the reaction $B_y$, and vertical equilibrium gives the reaction $A_y$.`,
                balances: [
                  balance('F_x', 'A_x'),
                  balance('M_A', '6B_y-54(4)', String.raw`B_y=36\,\mathrm{kN}`),
                  balance('F_y', 'A_y+36-54', String.raw`A_y=18\,\mathrm{kN}`),
                  check('M_B', '54(2)-18(6)'),
                ] },
            { title: 'Retained load', text: String.raw`At a cut $x$ metres from $A$, similar triangles give $q(x)=18x/6=3x$ in $\mathrm{kN/m}$. The resultant $W_x=\tfrac12 x(3x)=\tfrac32 x^2$ in $\mathrm{kN}$ acts a distance $x/3$ from the cut.`,
                balances: [
                  balance('F_y', '18-W_x-V'),
                  balance('M_cut', '-18x+W_x(x/3)+M'),
                ] },
            { title: 'Midspan and supports', text: String.raw`At $x=3\,\mathrm{m}$, the resultant $W_x=13.5\,\mathrm{kN}$ acts $1\,\mathrm{m}$ from the cut. This gives a shear force $V=+4.5\,\mathrm{kN}$ and a bending moment $M=+40.5\,\mathrm{kN\,m}$. Just inside $B$, the shear force $V=-36\,\mathrm{kN}$ balances the roller reaction and the bending moment $M=0$.`,
                equations: [String.raw`V=18-\tfrac32 x^2,\qquad M=18x-\tfrac12 x^3.`] },
        ],
    },
    rightFixed: {
        title: 'Right-fixed cantilever',
        problem: String.raw`A $4\,\mathrm{m}$ cantilever is free at $A$ on the left and fixed at $B$ on the right. At $A$ a $3\,\mathrm{kN}$ force acts downwards and a $4\,\mathrm{kN\,m}$ applied moment acts anticlockwise. The downward load rises from zero at $A$ to $8\,\mathrm{kN/m}$ at $B$.`,
        sandbox: { id: 'week04-right-fixed', anchor: 'right-fixed', task: String.raw`Which actions remain on the left segment as the cut approaches the free end $A$?` },
        create: () => {
            const beam = cantilever(point(3, 0), couple(4, 0), { ...uniform(0), qEnd: -8 });
            beam.nodes[1].x = 4;
            beam.supports[0].t = 1;
            return beam;
        },
        station: 0.5,
        steps: [
            { title: 'Free-end segment', text: String.raw`The left segment excludes the unknown reactions at $B$. For a distance $x$ in metres from $A$, the load intensity at the cut is $q=2x\,\mathrm{kN/m}$. The resultant $W_x=x^2\,\mathrm{kN}$ acts at a distance $x/3$ to the left of the cut.` },
            { title: 'Left segment', text: String.raw`The positive shear force $V$ acts downwards and the positive bending moment $M$ acts anticlockwise. Both downward forces produce anticlockwise moments about the cut. The applied moment acts in the same direction.`,
                balances: [
                  balance('F_y', '-3-x^2-V', 'V=-3-x^2'),
                  balance('M_cut', 'M+4+3x+x^2(x/3)', 'M=-4-3x-x^3/3'),
                ] },
            { title: 'End actions', text: String.raw`Just inside $A$, the shear force $V=-3\,\mathrm{kN}$ and the bending moment $M=-4\,\mathrm{kN\,m}$. The full triangular load gives a resultant of $16\,\mathrm{kN}$ acting $4/3\,\mathrm{m}$ from $B$. The vertical reaction $B_y=19\,\mathrm{kN}$ acts upwards and the reaction moment has magnitude $112/3\,\mathrm{kN\,m}$ clockwise. The beam hogs throughout the span.`,
                balances: [
                  balance('F_x', 'B_x'),
                  balance('F_y', 'B_y-3-16', String.raw`B_y=19\,\mathrm{kN}`),
                  balance('M_B', String.raw`M_B+4+3(4)+16(\tfrac43)`, String.raw`M_B=-\tfrac{112}{3}\,\mathrm{kN\,m}`),
                  check('M_A', String.raw`4+19(4)-16(\tfrac83)-\tfrac{112}{3}`),
                ] },
        ],
    },
} satisfies Record<string, WorkshopCase>;

function overhang(start: number): Model {
    const beam = simpleSpan({ ...uniform(8, start + 1 / 3), t: start }, point(4, 1));
    beam.supports[1].t = 2 / 3;
    return beam;
}

function pairedLoads(second: number, first = 12) {
    return simpleSpan(point(first, 1 / 3), { ...point(second, 2 / 3), id: 'P2' });
}

// The two triangles in (g) and the two parts of the trapezoid in (h)
// stay separate in the drawing to expose each contribution to V and M.
export const superpositionPractice: WorkshopCase[] = [
    {
        title: 'Equal loads',
        problem: String.raw`A simply supported beam spans $6\,\mathrm{m}$ from $A$ to $B$. Downward forces of $12\,\mathrm{kN}$ act at $C$ and $D$, $2\,\mathrm{m}$ and $4\,\mathrm{m}$ from $A$, respectively. What shape does the bending moment diagram take between $C$ and $D$?`,
        sandbox: { id: 'week04-equal', anchor: 'practice-e', task: String.raw`Reflect the first load about midspan. At midspan, which internal action changes sign under reflection?` },
        create: () => pairedLoads(12), station: 0.5,
        steps: [
            { title: 'Reactions', text: String.raw`Two equal loads give upward reactions of $12\,\mathrm{kN}$ at each support. On $AC$ the shear force $V=+12\,\mathrm{kN}$ raises the bending moment from zero to $M(C)=12(2)=24\,\mathrm{kN\,m}$. On $DB$ the shear force $V=-12\,\mathrm{kN}$ brings it back to zero.`,
                balances: [
                  check('F_y', '12+12-12-12'),
                  check('M_B', '12(4)+12(2)-12(6)'),
                ] },
            { title: 'Constant bending moment', text: String.raw`On $CD$, the two loads contribute shear forces of $-4$ and $+4\,\mathrm{kN}$. The combined shear force $V$ is zero throughout this interval. The bending moment $M$ therefore remains at its maximum of $+24\,\mathrm{kN\,m}$ from $C$ to $D$.` }],
    },
    {
        title: 'Unequal loads',
        problem: String.raw`A $6\,\mathrm{m}$ simply supported beam carries $12\,\mathrm{kN}$ downwards at $C$, $2\,\mathrm{m}$ from $A$, and $6\,\mathrm{kN}$ downwards at $D$, $4\,\mathrm{m}$ from $A$. Does the bending moment $M$ increase or decrease from $C$ to $D$?`,
        sandbox: { id: 'week04-unequal', anchor: 'practice-f', task: String.raw`What is the sign of the shear force $V$ on $CD$? Does the bending moment increase or decrease from $C$ to $D$?` },
        create: () => pairedLoads(6), station: 0.5,
        steps: [
            { title: 'Reactions', text: String.raw`The force at $C$ contributes $8$ and $4\,\mathrm{kN}$ to the reactions at $A$ and $B$. Halving the force at $D$ halves its contributions to $2$ and $4\,\mathrm{kN}$. The upward reactions are therefore $10$ and $8\,\mathrm{kN}$. Crossing each load reduces the shear force by its magnitude, giving $+10$, $-2$, and $-8\,\mathrm{kN}$ on the three intervals.`,
                balances: [
                  check('F_y', '10+8-12-6'),
                  check('M_B', '12(4)+6(2)-10(6)'),
                ] },
            { title: 'Moment gradient', text: String.raw`On $CD$, the shear force $V=-4+2=-2\,\mathrm{kN}$. The signed area over $2\,\mathrm{m}$ is $-4\,\mathrm{kN\,m}$. The bending moment $M$ therefore decreases from its maximum of $+20\,\mathrm{kN\,m}$ at $C$ to $+16\,\mathrm{kN\,m}$ at $D$. Interchanging the loads reverses the slope on $CD$.` }],
    },
    {
        title: 'Interchanged point loads',
        problem: String.raw`A $6\,\mathrm{m}$ simply supported beam carries $6\,\mathrm{kN}$ at $C$ and $12\,\mathrm{kN}$ at $D$. Both forces act downwards at $2\,\mathrm{m}$ and $4\,\mathrm{m}$ from $A$, respectively. Which way does the moment diagram slope between the loads?`,
        sandbox: { id: 'week04-interchanged', anchor: 'interchanged', task: String.raw`The larger force acts at $D$. What is the vertical reaction at $A$? How would it change if the forces at $C$ and $D$ were interchanged?` },
        create: () => pairedLoads(12, 6), station: 0.5,
        steps: [
            { title: 'Reflection', text: String.raw`The upward reactions at $A$ and $B$ are $8$ and $10\,\mathrm{kN}$, respectively. From left to right the shear force $V$ takes the values $+8$, $+2$, and $-10\,\mathrm{kN}$. The moment diagram now rises from $C$ to $D$.`,
                balances: [
                  check('F_y', '8+10-6-12'),
                  check('M_B', '6(4)+12(2)-8(6)'),
                ] },
            { title: 'Signed area', text: String.raw`The bending moment at $C$ is $M(C)=8(2)=16\,\mathrm{kN\,m}$. The positive shear area adds $2(2)=4\,\mathrm{kN\,m}$ at $D$. The maximum bending moment moves to $D$ and retains its value of $20\,\mathrm{kN\,m}$.` },
        ],
    },
    {
        title: 'Opposing triangles',
        problem: String.raw`Two downward loads vary linearly along a $6\,\mathrm{m}$ simply supported beam. From left to right, one decreases from $6$ to $0\,\mathrm{kN/m}$ and the other increases from $0$ to $6\,\mathrm{kN/m}$. Why do the two cubic moment curves give a quadratic sum?`,
        sandbox: { id: 'week04-triangles', anchor: 'practice-g', task: String.raw`Add the two load intensities at the same section. At midspan, which internal action changes sign under reflection?` },
        create: () => simpleSpan({ ...uniform(6), qEnd: 0 }, { ...uniform(0), id: 'q2', qEnd: -6 }), station: 0.5,
        steps: [
            { title: 'Reactions', text: String.raw`At $A$, midspan $C$, and $B$, the two intensities add to $6+0$, $3+3$, and $0+6\,\mathrm{kN/m}$. Each triangular load has a resultant of $18\,\mathrm{kN}$. The load peaking at $A$ gives upward reactions of $12$ and $6\,\mathrm{kN}$ at $A$ and $B$. Reflection interchanges these reactions. Each support therefore carries $18\,\mathrm{kN}$.`,
                balances: [
                  check('F_y', '18+18-36'),
                  check('M_B', '36(3)-18(6)'),
                ] },
            { title: 'Symmetry at midspan', text: String.raw`At midspan, reflection reverses the shear force $V$ and preserves the bending moment $M$. The shear forces of $-1.5$ and $+1.5\,\mathrm{kN}$ cancel, while each load contributes a bending moment of $+13.5\,\mathrm{kN\,m}$. The combined load intensity $q=6\,\mathrm{kN/m}$ is uniform. The cubic terms cancel. With $x$ in metres the combined shear force $V=18-6x$ in $\mathrm{kN}$ vanishes at midspan. The bending moment $M=18x-3x^2$ in $\mathrm{kN\,m}$ reaches its maximum of $+27\,\mathrm{kN\,m}$ there.` }],
    },
    {
        title: 'Trapezoidal load',
        problem: String.raw`On a $3\,\mathrm{m}$ cantilever the downward load intensity increases linearly from $2\,\mathrm{kN/m}$ at the fixed end $A$ to $8\,\mathrm{kN/m}$ at the free end $B$. Which two familiar load diagrams can you add?`,
        sandbox: { id: 'week04-trapezoid', anchor: 'practice-h', task: String.raw`A horizontal line at $2\,\mathrm{kN/m}$ divides the load into two parts. Where does the resultant of each part act?` },
        create: () => cantilever(uniform(2), { ...uniform(0), id: 'q2', qEnd: -6 }), station: 0,
        steps: [
            { title: 'Diagram shapes', text: String.raw`Split the load at $2\,\mathrm{kN/m}$. The rectangle contributes a linear shear diagram and a quadratic moment diagram. The triangle adds a quadratic shear term and a cubic moment term. The intensity increases towards $B$, where the slope of the shear diagram is steepest.` },
            { title: 'Load components', text: String.raw`At a cut just inside $A$, retain the right segment. The uniform load gives $6\,\mathrm{kN}$ at $1.5\,\mathrm{m}$ and the triangle gives $9\,\mathrm{kN}$ at $2\,\mathrm{m}$.`,
                balances: [
                  balance('F_y', 'V-6-9', 'V=15'),
                  balance('M_cut', '-M-6(1.5)-9(2)', 'M=-27'),
                ] }],
    },
    {
        title: 'Maximum moment',
        problem: String.raw`A $6\,\mathrm{m}$ simply supported beam carries a $12\,\mathrm{kN}$ downward force at $C$, $2\,\mathrm{m}$ from $A$. Add a uniform downward load of $8\,\mathrm{kN/m}$ over the full span. Does the maximum bending moment $M$ still occur at $C$?`,
        sandbox: { id: 'week04-moving-peak', anchor: 'practice-i', task: String.raw`What are the signs of the shear force $V$ on either side of $C$? If both values are positive, where does the bending moment $M$ stop increasing?` },
        create: () => simpleSpan(point(12, 1 / 3), uniform(8)), station: 2.5 / 6,
        steps: [
            { title: 'Reactions', text: String.raw`The uniform load contributes an upward reaction of $24\,\mathrm{kN}$ at each end. Adding $8$ and $4\,\mathrm{kN}$ from the point load gives $A_y=32\,\mathrm{kN}$ and $B_y=28\,\mathrm{kN}$. At $C$, the uniform load contributes $V=24-8(2)=+8\,\mathrm{kN}$ and $M=24(2)-4(2)^2=32\,\mathrm{kN\,m}$.`,
                balances: [
                  check('F_y', '32+28-48-12'),
                  check('M_B', '48(3)+12(4)-32(6)'),
                ] },
            { title: 'Maximum moment', text: String.raw`At $C$, the shear force $V$ decreases from $+16$ to $+4\,\mathrm{kN}$ and the bending moment $M$ continues to increase. Beyond $C$, the shear force $V=32-12-8x$ vanishes at $x=2.5\,\mathrm{m}$. The triangular area adds $1\,\mathrm{kN\,m}$ to the bending moment $M=48\,\mathrm{kN\,m}$ at $C$, giving a maximum of $+49\,\mathrm{kN\,m}$.`,
                balances: [
                  balance('F_y', '32-12-8x-V', 'V=20-8x'),
                  balance('M_cut', '-32x+12(x-2)+4x^2+M', 'M=20x+24-4x^2'),
                ] }],
    },
    {
        title: 'Downward tip load',
        problem: String.raw`A $3\,\mathrm{m}$ cantilever is fixed at $A$. A uniform load of $6\,\mathrm{kN/m}$ acts downwards over the full length and a $6\,\mathrm{kN}$ force acts downwards at the free end $B$. Which fibres are in tension?`,
        sandbox: { id: 'week04-downward', anchor: 'practice-down', task: String.raw`On the right segment, do both loads produce moments in the same direction about the cut?` },
        create: () => cantilever(uniform(6), point(6, 1)), station: 1 / 3,
        steps: [
            { title: 'Right segment', text: String.raw`Let $s=3-x$ be the length in metres to the right of the cut. The point load contributes $+6\,\mathrm{kN}$ to the shear force and $-6s\,\mathrm{kN\,m}$ to the bending moment. The combined shear force decreases from $+24$ to $+6\,\mathrm{kN}$. The moment diagram rises throughout the span and ends at zero.`,
                balances: [
                  balance('F_y', 'V-6s-6', 'V=6s+6'),
                  balance('M_cut', '-M-6s(s/2)-6s', 'M=-3s^2-6s'),
                ] },
            { title: 'Hogging along the span', text: String.raw`Both loads produce clockwise moments about the cut on the right segment. Just inside the fixed end, the shear force $V=+24\,\mathrm{kN}$ and the bending moment $M=-45\,\mathrm{kN\,m}$. The bending moment $M$ remains negative up to the free end, placing the upper fibres in tension.` }],
    },
    {
        title: 'Reversed tip load',
        problem: String.raw`A $3\,\mathrm{m}$ cantilever fixed at $A$ carries a uniform downward load of $6\,\mathrm{kN/m}$ and a $6\,\mathrm{kN}$ upward force at its free end $B$. Where does sagging begin? Where does the bending moment $M$ reach its maximum positive value?`,
        sandbox: { id: 'week04-reversed', anchor: 'practice-up', task: String.raw`For a retained length $s=3-x$, how do the lever arms of the point load and the resultant of the line load compare?` },
        create: () => cantilever(uniform(6), point(-6, 1)), station: 2 / 3,
        steps: [
            { title: 'Point load', text: String.raw`Let $s=3-x$ be the retained length in metres. Reversing the point load changes its contribution to the shear force from $+6$ to $-6\,\mathrm{kN}$. The uniform load still contributes $+18\,\mathrm{kN}$ at $A$. The combined shear force decreases from $+12\,\mathrm{kN}$ at $A$ to $-6\,\mathrm{kN}$ just inside $B$. At $A$ the two bending moments add to $-27+18=-9\,\mathrm{kN\,m}$.`,
                balances: [
                  balance('F_y', 'V-6s+6', 'V=6s-6'),
                  balance('M_cut', '-M-6s(s/2)+6s', 'M=6s-3s^2'),
                ] },
            { title: 'Curvature and moment', text: String.raw`For a retained length $s=3-x$ in metres, the shear force $V=6s-6$ in $\mathrm{kN}$ and the bending moment $M=6s-3s^2$ in $\mathrm{kN\,m}$. At $x=1\,\mathrm{m}$, the bending moment $M$ changes from negative to positive and the beam changes from hogging to sagging. At $x=2\,\mathrm{m}$, the shear force $V$ changes sign and the bending moment $M$ reaches its maximum positive value of $+3\,\mathrm{kN\,m}$. The largest magnitude occurs at the wall, where $M=-9\,\mathrm{kN\,m}$.` }],
    },
    {
        title: 'Overhang',
        problem: String.raw`A $6\,\mathrm{m}$ beam has a pin at $A$ and a roller at $B$, $4\,\mathrm{m}$ from $A$. A uniform load of $8\,\mathrm{kN/m}$ acts downwards from $A$ to $C$ over the first $2\,\mathrm{m}$. A $4\,\mathrm{kN}$ force acts downwards at the free end $D$. Must the bending moment $M$ at $B$ vanish?`,
        sandbox: { id: 'week04-overhang', anchor: 'practice-k', task: String.raw`Work backwards from $M(D)=0$ using the signed shear area on $BD$. In the Sandbox, compare the start of $BD$ with the end of $CB$.` },
        create: () => overhang(0),
        station: 2 / 3,
        steps: [
            { title: 'Reactions', text: String.raw`The uniform load alone gives upward reactions of $12$ and $4\,\mathrm{kN}$ at $A$ and $B$. For the tip load alone, $\sum M_A=0$ gives $4B_y-4(6)=0$, and $\sum F_y=0$ gives $A_y=4-6=-2\,\mathrm{kN}$. Adding the two cases gives $10\,\mathrm{kN}$ upwards at each support. The shear force decreases from $+10$ to $-6\,\mathrm{kN}$ over $AC$ and jumps to $+4\,\mathrm{kN}$ at $B$.`,
                balances: [
                  check('F_y', '10+10-16-4'),
                  check('M_B', '16(3)-4(2)-10(4)'),
                ] },
            { title: 'Moment at the roller', text: String.raw`On $BD$, the shear force $V=+4\,\mathrm{kN}$ gives a signed area of $+8\,\mathrm{kN\,m}$. The bending moment $M$ is zero at $D$, giving $M(B)=-8\,\mathrm{kN\,m}$ at the roller. On $CB$, the shear force $V=-6\,\mathrm{kN}$ reduces the bending moment from $+4\,\mathrm{kN\,m}$ at $C$ to zero at a distance of $8/3\,\mathrm{m}$ from $A$ and then to $-8\,\mathrm{kN\,m}$ at $B$. The beam sags up to the zero crossing and hogs from there to $D$.`,
                balances: [
                  balance('M_B', '-M(B)-4(2)', 'M(B)=-8'),
                ] }],
    },
];

export const threeLoads: WorkshopCase = {
    title: 'Three loads',
    problem: String.raw`A $3\,\mathrm{m}$ cantilever fixed at $A$ carries a $4\,\mathrm{kN}$ downward point load at the free end and a uniform downward line load of $6\,\mathrm{kN/m}$. Add a downward triangular load decreasing from $6\,\mathrm{kN/m}$ at $A$ to zero at $B$. Which load contributes most to the wall moment?`,
    sandbox: { id: 'week04-three-loads', anchor: 'three-loads', task: String.raw`Compare the three contributions at $A$ and at $x=2\,\mathrm{m}$. How much of the triangular load acts on each right segment?` },
    create: () => cantilever(point(4, 1), uniform(6), { ...uniform(6), id: 'q2', qEnd: 0 }), station: 0,
    steps: [
        { title: 'Lever arms', text: String.raw`The point load acts $3\,\mathrm{m}$ from $A$. The uniform and triangular loads give resultants of $18\,\mathrm{kN}$ and $9\,\mathrm{kN}$ acting $1.5\,\mathrm{m}$ and $1\,\mathrm{m}$ from $A$, respectively. The uniform load therefore makes the largest contribution to the bending moment $M$ at the fixed end.`,
            balances: [
              balance('F_y', 'V-4-18-9', String.raw`V(0^+)=31\,\mathrm{kN}`),
              balance('M_cut', '-M-4(3)-18(1.5)-9(1)', String.raw`M(0^+)=-48\,\mathrm{kN\,m}`),
            ] },
        { title: 'Section equilibrium', text: String.raw`Let $s=3-x$ denote the length of the right segment in metres. The triangular component has a maximum load intensity $q=2s\,\mathrm{kN/m}$ at the cut. Its resultant $W_x=s^2\,\mathrm{kN}$ acts at a distance $s/3$ from the cut.`,
            balances: [
              balance('F_y', 'V-4-6s-s^2', 'V=4+6s+s^2'),
              balance('M_cut', String.raw`-M-4s-6s(s/2)\\-s^2(s/3)`, 'M=-4s-3s^2-s^3/3'),
            ] },
        { title: 'Section check', text: String.raw`The last metre carries the point load, a uniform load of $6\,\mathrm{kN}$, and a triangular load of $1\,\mathrm{kN}$. Their lever arms are $1\,\mathrm{m}$, $0.5\,\mathrm{m}$, and $1/3\,\mathrm{m}$. Thus $V=4+6+1=11\,\mathrm{kN}$ and $M=-4-3-1/3=-22/3\,\mathrm{kN\,m}$. Just inside $B$ only the point load contributes to the shear force. The bending moment tends to zero.`,
            balances: [
              check('F_y', '11-4-6-1'),
              check('M_cut', String.raw`\tfrac{22}{3}-4(1)-6(0.5)-\tfrac13`),
            ] },
    ],
};

export const optionalPractice: WorkshopCase[] = [
    {
        title: 'Increased point load',
        problem: String.raw`A $3\,\mathrm{m}$ cantilever fixed at $A$ carries a uniform downward load of $6\,\mathrm{kN/m}$. Increase the upward force at the free end $B$ from $6$ to $12\,\mathrm{kN}$. Does any part of the cantilever still hog?`,
        sandbox: { id: 'week04-larger-tip', anchor: 'practice-larger-tip', task: String.raw`Factor the bending moment $M$ in terms of the retained length $s$. Where does the shear force $V$ vanish?` },
        create: () => cantilever(uniform(6), point(-12, 1)), station: 1 / 3,
        steps: [
            { title: 'Limiting point load', text: String.raw`For an upward point load $P$ in $\mathrm{kN}$ the bending moment at the wall is $M(0)=3P-27$ in $\mathrm{kN\,m}$. At $P=9\,\mathrm{kN}$ the wall moment vanishes and the beam sags at every interior section. For $P=12\,\mathrm{kN}$ the wall values are $V=+6\,\mathrm{kN}$ and $M=+9\,\mathrm{kN\,m}$.`,
                balances: [
                  balance('M_cut', '-M(0)+3P-18(1.5)', 'M(0)=3P-27'),
                ] },
            { title: 'Maximum moment', text: String.raw`For a retained length $s=3-x$ in metres, the shear force $V=6s-12$ in $\mathrm{kN}$ and the bending moment $M=3s(4-s)$ in $\mathrm{kN\,m}$. The bending moment $M$ is positive for $0<s\leq3$, and the beam sags throughout the span. The maximum bending moment moves from $x=2\,\mathrm{m}$ to $x=1\,\mathrm{m}$, where the shear force $V$ vanishes and $M=+12\,\mathrm{kN\,m}$.`,
                balances: [
                  balance('F_y', 'V-6s+12', 'V=6s-12'),
                  balance('M_cut', '-M-6s(s/2)+12s', 'M=3s(4-s)'),
                ] }],
    },
    {
        title: 'Shifted uniform load',
        problem: String.raw`A beam has a pin at $A$, a roller at $B$ $4\,\mathrm{m}$ from $A$, and a $4\,\mathrm{kN}$ downward load at the free end $D$ $6\,\mathrm{m}$ from $A$. Move the uniform downward load of $8\,\mathrm{kN/m}$ from $AC$ to $CB$, between $2\,\mathrm{m}$ and $4\,\mathrm{m}$ from $A$. Which reaction increases? Does the bending moment $M$ at $B$ change?`,
        sandbox: { id: 'week04-moved-load', anchor: 'practice-moved-load', task: String.raw`Which lever arm about $A$ has changed? Compare the loads on the overhang $BD$ in the two cases.` },
        create: () => overhang(1 / 3), station: 2 / 3,
        steps: [
            { title: 'Reflection', text: String.raw`Reflect only the uniform load on $AB$ about $C$. Its upward reactions at $A$ and $B$ change from $12$ and $4\,\mathrm{kN}$ to $4$ and $12\,\mathrm{kN}$. The point load still contributes $-2$ and $+6\,\mathrm{kN}$. The combined shear force is $+2\,\mathrm{kN}$ on $AC$ and falls linearly to $-14\,\mathrm{kN}$ just before $B$.` },
            { title: 'Reactions and moment', text: String.raw`The uniform load now has a resultant of $16\,\mathrm{kN}$ acting $3\,\mathrm{m}$ from $A$. The reaction $B_y$ increases to $18\,\mathrm{kN}$ and the reaction $A_y$ decreases to $2\,\mathrm{kN}$. The overhang still carries only the $4\,\mathrm{kN}$ point load. The bending moment $M$ at $B$ therefore remains $-8\,\mathrm{kN\,m}$.`,
                balances: [
                  balance('M_A', '4B_y-16(3)-4(6)', String.raw`B_y=18\,\mathrm{kN}`),
                  balance('F_y', 'A_y+18-16-4', String.raw`A_y=2\,\mathrm{kN}`),
                  check('M_B', '16(1)-4(2)-2(4)'),
                  balance('M_B', '-M(B)-4(2)', String.raw`M(B)=-8\,\mathrm{kN\,m}`),
                ] }],
    },
];

export const week04WorkshopCases: WorkshopCase[] = [
    ...Object.values(week04Workshop), ...Object.values(beamExamples), threeLoads, ...superpositionPractice, ...optionalPractice,
];
