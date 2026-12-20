/** The worksheet beam cases use metres and kilonewtons, with constant EI. */
import type { WorkedExample } from './curriculum.js';
import { example, type Load, type Model } from './engine.js';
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

export const week04Workshop = {
    midspan: {
        title: 'Workshop worked example · Midspan load',
        problem: String.raw`$A$ pin and roller support a $6\,\mathrm m$ beam with an $8\,\mathrm{kN}$ downward force at midspan. Find the shear force $V$ and bending moment $M$ on each side of the load.`,
        sandbox: { id: 'week04-midspan', anchor: 'concentrated-load', task: String.raw`Compare the shear force $V$ immediately to the left and right of midspan. What is the rotation $\theta$ there?` },
        station: 0.5,
        create: () => lessonBeam({ span: 6, load: 8, position: 0.5 }),
        steps: [
            { title: 'Equilibrium of the beam', text: String.raw`Taking moments about $A$ gives $6B_y=8(3)$. The vertical reaction $B_y=4\,\mathrm{kN}$ acts upwards. Vertical equilibrium gives the same reaction $A_y=4\,\mathrm{kN}$ at the pin. Horizontal equilibrium gives the reaction $A_x=0$. Taking moments about $B$ checks the vertical reactions.`,
                equations: [String.raw`\sum M_B=8(3)-4(6)=0.`] },
            { title: 'Equilibrium of the left segment', text: String.raw`For a distance $x$ in metres from $A$, the shear force $V=4\,\mathrm{kN}$ and the bending moment $M=4x\,\mathrm{kN\,m}$ to the left of midspan. To the right, the shear force $V=-4\,\mathrm{kN}$ and the bending moment $M=(24-4x)\,\mathrm{kN\,m}$. The lever arm of the applied force tends to zero at midspan. Both expressions therefore give a bending moment $M=12\,\mathrm{kN\,m}$ there.`,
                equations: [String.raw`0<x<3:\quad 4-V=0,\quad M-4x=0.`,
                    String.raw`3<x<6:\quad 4-8-V=0,`,
                    String.raw`M-4x+8(x-3)=0.`] },
        ],
    },
    concentrated: {
        title: 'Worksheet 1 · Off-centre point load',
        problem: String.raw`$A$ $12\,\mathrm{kN}$ downward force acts at $C$, $2\,\mathrm m$ from $A$ on a simply supported $6\,\mathrm m$ beam. Sketch its response and locate the greatest magnitudes of shear force $|V|$, bending moment $|M|$, and deflection $|v|$.`,
        sandbox: { id: 'week04-concentrated', anchor: 'concentrated-load', task: String.raw`Compare the two limits at $x=2\,\mathrm{m}$. Where does the rotation $\theta$ change sign on the deflected beam?` },
        station: 1 / 3,
        create: () => lessonBeam({ span: 6, load: 12, position: 1 / 3 }),
        steps: [
            { title: 'Reactions and section positions', text: String.raw`Taking moments about $A$ gives $6B_y=12(2)$. The upward reactions are $B_y=4\,\mathrm{kN}$ and $A_y=8\,\mathrm{kN}$. Horizontal equilibrium gives the reaction $A_x=0$. Taking moments about $B$ checks the vertical reactions.`,
                equations: [String.raw`\sum M_B=12(4)-8(6)=0.`] },
            { title: 'Section equilibrium', text: String.raw`The left segment carries the applied force only for $x>2\,\mathrm{m}$. The lever arm of the applied force about the cut is $x-2$ in metres.`,
                equations: [String.raw`0<x<2:\quad 8-V=0,\quad M-8x=0.`,
                    String.raw`2<x<6:\quad 8-12-V=0,\quad M-8x+12(x-2)=0.`] },
            { title: 'Maximum moment and deflection', text: String.raw`The shear force $V$ changes from $+8\,\mathrm{kN}$ on $AC$ to $-4\,\mathrm{kN}$ on $CB$. The bending moment $M$ therefore reaches its maximum of $+16\,\mathrm{kN\,m}$ at $C$. The greatest downward deflection occurs farther towards $B$, where the rotation $\theta=0$.` },
        ],
    },
    distributed: {
        title: 'Worksheet 2 · Uniformly loaded cantilever',
        problem: String.raw`$A$ $3\,\mathrm m$ cantilever fixed at $A$ carries a downward uniform load of $6\,\mathrm{kN/m}$. Find the section actions from equilibrium of the retained right segment.`,
        sandbox: { id: 'week04-distributed', anchor: 'distributed-load', task: String.raw`At $x=2\,\mathrm{m}$, the right segment carries the last metre of the uniform load. Where does its resultant act?` },
        station: 2 / 3,
        create: () => cantilever(uniform(6)),
        steps: [
            { title: 'Resultant on the right segment', text: String.raw`For the whole beam, the vertical reaction $A_y=18\,\mathrm{kN}$ acts upwards and the reaction moment $M_A=27\,\mathrm{kN\,m}$ acts counterclockwise. For a cut at a distance $x$ metres from $A$, only the last $3-x$ metres of loading act on the right segment. The resultant $W_x=6(3-x)\,\mathrm{kN}$ acts downwards at a distance $(3-x)/2$ from the cut.` },
            { title: 'Equilibrium of the right segment', text: String.raw`On the exposed face, the positive shear force $V$ acts upwards and the positive bending moment $M$ acts clockwise. Vertical equilibrium gives the shear force $V=6(3-x)\,\mathrm{kN}$. Taking moments about the cut gives the bending moment $M=-3(3-x)^2\,\mathrm{kN\,m}$.`,
                equations: [String.raw`\sum F_y=V-6(3-x)=0,`,
                    String.raw`\sum M_{\rm cut}=-M-6(3-x)\frac{3-x}{2}=0.`] },
        ],
    },
    equivalent: {
        title: 'Worksheet 2(d) · Equivalent point load',
        problem: String.raw`Replace the uniform load on the $3\,\mathrm m$ cantilever by an $18\,\mathrm{kN}$ downward force at midspan. Compare the reactions and the section actions at $x=2\,\mathrm m$.`,
        sandbox: { id: 'week04-equivalent', anchor: 'distributed-load', task: String.raw`Compare the support reactions with those for the uniformly loaded cantilever. Which loads act on the right segment at $x=2\,\mathrm{m}$?` },
        station: 2 / 3,
        create: () => cantilever(point(18, 0.5)),
        steps: [
            { title: 'Support reactions', text: String.raw`The two loads have the same resultant and line of action. In both cases, the vertical reaction $A_y=18\,\mathrm{kN}$ acts upwards and the reaction moment $M_A=27\,\mathrm{kN\,m}$ acts counterclockwise.` },
            { title: 'Internal actions at the cut', text: String.raw`At $x=2\,\mathrm{m}$ the concentrated force lies outside the right segment. The shear force $V$ and bending moment $M$ are therefore zero. Under uniform loading, the last metre carries 6 kN, giving a shear force $V=6\,\mathrm{kN}$ and a bending moment $M=-3\,\mathrm{kN\,m}$.` },
        ],
    },
    tip: {
        title: 'Worksheet 3 · Tip load alone',
        problem: String.raw`$A$ downward force of $8\,\mathrm{kN}$ acts at the tip of a $3\,\mathrm m$ cantilever fixed at $A$. Find the section actions and use them as one component of the combined loading.`,
        sandbox: { id: 'week04-tip', anchor: 'superposition', task: String.raw`At $x=2\,\mathrm{m}$, what are the signed contributions of the tip force to the shear force $V$ and bending moment $M$?` },
        station: 2 / 3,
        create: () => cantilever(point(8, 1)),
        steps: [
            { title: 'Equilibrium of the right segment', text: String.raw`Every cut within the span leaves the tip force on the right segment. With the distance $x$ from $A$ in metres, the shear force $V=8\,\mathrm{kN}$ and the bending moment $M=-8(3-x)\,\mathrm{kN\,m}$. At $x=2\,\mathrm{m}$, the bending moment $M=-8\,\mathrm{kN\,m}$.` },
        ],
    },
    superposition: {
        title: 'Worksheet 3 · Uniform load and tip load',
        problem: String.raw`Combine a $6\,\mathrm{kN/m}$ downward uniform load and an $8\,\mathrm{kN}$ downward tip force on the same $3\,\mathrm m$ cantilever. Find the signed section actions at $x=2\,\mathrm m$.`,
        sandbox: { id: 'week04-superposition', anchor: 'superposition', task: String.raw`At $x=2\,\mathrm{m}$, compare each combined value with the sum of the corresponding contributions.` },
        station: 2 / 3,
        create: () => cantilever(uniform(6), point(8, 1)),
        steps: [
            { title: 'Contributions at the same section', text: String.raw`At $x=2\,\mathrm{m}$, the uniform load contributes a shear force $V=+6\,\mathrm{kN}$ and a bending moment $M=-3\,\mathrm{kN\,m}$. The corresponding contributions of the tip force are $+8\,\mathrm{kN}$ and $-8\,\mathrm{kN\,m}$.` },
            { title: 'Equilibrium under both loads', text: String.raw`On the right segment, the two forces act downwards at distances of 0.5 m and 1 m from the cut. Vertical equilibrium gives a shear force $V=14\,\mathrm{kN}$. Taking moments about the cut gives a bending moment $M=-[8(1)+6(0.5)]=-11\,\mathrm{kN\,m}$.` },
        ],
    },
    mixed: {
        title: 'Worksheet 4 · Part-span load and point force',
        problem: String.raw`An $8\,\mathrm m$ simply supported beam carries $30\,\mathrm{kN/m}$ on its left half and a $90\,\mathrm{kN}$ downward force at midspan. Locate the maximum bending moment $M$ and interpret the curvature $\kappa$ on both sides.`,
        sandbox: { id: 'week04-mixed', anchor: 'independent-practice', task: String.raw`At midspan, the shear force $V$ changes sign. Does the curvature $\kappa$ also change sign?` },
        station: 0.5,
        create: () => {
            const model = example();
            model.loads = [uniform(30, 0.5), point(90, 0.5)];
            return model;
        },
        steps: [
            { title: 'Beam and section equilibrium', text: String.raw`The uniform load has a resultant of $120\,\mathrm{kN}$ acting $2\,\mathrm{m}$ from $A$. The upward reactions are $A_y=135\,\mathrm{kN}$ and $B_y=75\,\mathrm{kN}$. For a distance $x$ in metres from $A$, the left segment carries $30x\,\mathrm{kN}$ before midspan and both complete loads beyond midspan.` },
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
        title: 'A point force and an applied couple',
        problem: String.raw`$A$ 6 m simply supported beam carries 12 kN downwards at 2 m and a clockwise couple of 6 kN m at 4 m. Which diagram jumps at each action?`,
        sandbox: { id: 'week04-couple', anchor: 'applied-couple', task: String.raw`Compare the two limits of the bending moment $M$ at $x=4\,\mathrm{m}$. How would reversing the couple change the jump?` },
        create: () => simpleSpan(point(12, 1 / 3), couple(-6, 2 / 3)), station: 2 / 3,
        steps: [
            { title: 'Contribution of the couple', text: String.raw`The clockwise couple contributes $-6\,\mathrm{kN\,m}$ about every point. It enters the moment equation about $A$ and contributes no vertical force. The two upward reactions must therefore sum to 12 kN.`,
                equations: [String.raw`6B_y-12(2)-6=0,\quad B_y=5\,\mathrm{kN},\quad A_y=7\,\mathrm{kN}.`] },
            { title: 'Sections on either side of the force', text: String.raw`On the first 2 m, the shear force $V=7\,\mathrm{kN}$ and the bending moment $M=7x\,\mathrm{kN\,m}$ for $x$ in metres. At the applied force, the shear force $V$ decreases by 12 kN. The lever arm of the force vanishes there, giving the same bending moment $M=14\,\mathrm{kN\,m}$ on either side.`,
                equations: [String.raw`2<x<4:\quad V=7-12=-5,\quad M=7x-12(x-2)=24-5x.`] },
            { title: 'Sections on either side of the couple', text: String.raw`For $x>4\,\mathrm{m}$, the clockwise couple enters the moment equation for the left segment. The bending moment $M$ increases by 6 kN m across the couple, while the shear force $V$ remains at $-5\,\mathrm{kN}$. At $B$, the bending moment $M$ returns to zero.`,
                equations: [String.raw`M-7x+12(x-2)-6=0,\qquad M=30-5x.`, String.raw`M(4^-)=4\,\mathrm{kN\,m},\qquad M(4^+)=10\,\mathrm{kN\,m}.`] },
        ],
    },
    triangle: {
        title: 'A triangular load on a simply supported beam',
        problem: String.raw`On a 6 m span the downward intensity increases from zero at $A$ to 18 kN/m at $B$. Find the shear force $V$ and bending moment $M$ at a cut $x$ metres from $A$.`,
        sandbox: { id: 'week04-triangle', anchor: 'triangular-load', task: String.raw`For a cut at midspan, where does the resultant of the retained triangle act? Check your answer using the right segment.` },
        create: () => simpleSpan({ ...uniform(0), qEnd: -18 }), station: 0.5,
        steps: [
            { title: 'Resultant and support reactions', text: String.raw`The area of the triangular load diagram gives a resultant of 54 kN. The centroid lies one third of the span from $B$, at a distance of 4 m from $A$. Taking moments about $A$ gives the reaction $B_y$, and vertical equilibrium gives the reaction $A_y$.`,
                equations: [String.raw`6B_y=54(4),\quad B_y=36\,\mathrm{kN},\quad A_y=18\,\mathrm{kN}.`] },
            { title: 'Resultant on the left segment', text: String.raw`For a distance $x$ in metres from $A$, similar triangles give the load intensity $q(x)=18x/6=3x$ in kN/m. The greatest intensity on the left segment occurs at the cut. The resultant $W_x$ therefore acts at a distance $x/3$ from the cut.`,
                equations: [String.raw`W_x=\tfrac12 x(3x)=\tfrac32 x^2,\quad 18-W_x-V=0,\quad M-18x+W_x(x/3)=0.`] },
            { title: 'Midspan and support values', text: String.raw`At $x=3\,\mathrm{m}$, the resultant $W_x=13.5\,\mathrm{kN}$ acts 1 m from the cut. This gives a shear force $V=+4.5\,\mathrm{kN}$ and a bending moment $M=+40.5\,\mathrm{kN\,m}$. Just inside $B$, the shear force $V=-36\,\mathrm{kN}$ balances the roller reaction and the bending moment $M=0$.`,
                equations: [String.raw`V=18-\tfrac32 x^2,\qquad M=18x-\tfrac12 x^3.`] },
        ],
    },
    rightFixed: {
        title: 'A cantilever fixed at the right',
        problem: String.raw`$A$ 4 m cantilever is free at $A$ on the left and fixed at $B$ on the right. At $A$ a 3 kN force acts downwards and a 4 kN m couple acts counterclockwise. The downward load rises from zero at $A$ to 8 kN/m at $B$.`,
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
            { title: 'Equilibrium of the left segment', text: String.raw`The positive shear force $V$ acts downwards and the positive bending moment $M$ acts counterclockwise. Both downward forces produce counterclockwise moments about the cut. The applied couple acts in the same direction.`,
                equations: [String.raw`-3-x^2-V=0,\qquad M+4+3x+x^2(x/3)=0.`, String.raw`V=-3-x^2,\qquad M=-4-3x-x^3/3.`] },
            { title: 'End values and support reactions', text: String.raw`Just inside $A$, the shear force $V=-3\,\mathrm{kN}$ and the bending moment $M=-4\,\mathrm{kN\,m}$. The full triangular load gives a resultant of 16 kN acting $4/3$ m from $B$. The vertical reaction $B_y=19\,\mathrm{kN}$ acts upwards and the reaction moment has magnitude $112/3\,\mathrm{kN\,m}$ clockwise. The beam hogs throughout the span.` },
        ],
    },
} satisfies Record<string, WorkshopCase>;

function overhang(start: number): Model {
    const beam = simpleSpan({ ...uniform(8, start + 1 / 3), t: start }, point(4, 1));
    beam.supports[1].t = 2 / 3;
    return beam;
}

function pairedLoads(second: number) {
    return simpleSpan(point(12, 1 / 3), { ...point(second, 2 / 3), id: 'P2' });
}

// The two triangles in (g) and the two parts of the trapezoid in (h)
// stay separate in the drawing to expose each contribution to V and M.
export const superpositionPractice: WorkshopCase[] = [
    {
        title: '3(e) · Equal loads',
        problem: String.raw`Add a second 12 kN load at $D$, 4 m from $A$. What shape does the bending moment diagram take between $C$ and $D$?`,
        sandbox: { id: 'week04-equal', anchor: 'practice-e', task: String.raw`Reflect the first load about midspan. At midspan, which internal action changes sign under reflection?` },
        create: () => pairedLoads(12), station: 0.5,
        steps: [{ title: 'Constant bending moment', text: String.raw`On $CD$, the two loads contribute shear forces of $-4$ and $+4\,\mathrm{kN}$. The combined shear force $V$ is zero throughout this interval. The bending moment $M$ therefore remains at its maximum of $+24\,\mathrm{kN\,m}$ from $C$ to $D$.` }],
    },
    {
        title: '3(f) · Unequal loads',
        problem: String.raw`Halve the load at $D$ to 6 kN. Does the bending moment $M$ increase or decrease from $C$ to $D$?`,
        sandbox: { id: 'week04-unequal', anchor: 'practice-f', task: String.raw`On $CD$, only the second contribution to the shear force $V$ halves. What is the sign of the slope of the bending moment diagram?` },
        create: () => pairedLoads(6), station: 0.5,
        steps: [{ title: 'Decrease in bending moment', text: String.raw`On $CD$, the shear force $V=-4+2=-2\,\mathrm{kN}$. The signed area over 2 m is $-4\,\mathrm{kN\,m}$. The bending moment $M$ therefore decreases from its maximum of $+20\,\mathrm{kN\,m}$ at $C$ to $+16\,\mathrm{kN\,m}$ at $D$. What would happen to the slope if the loads were interchanged?` }],
    },
    {
        title: '3(g) · Opposing triangular profiles',
        problem: String.raw`One downward load decreases from 6 to 0 kN/m and the other increases from 0 to 6 kN/m across 6 m. Why do the two cubic moment curves give a quadratic sum?`,
        sandbox: { id: 'week04-triangles', anchor: 'practice-g', task: String.raw`Add the two load intensities at the same section. At midspan, which internal action changes sign under reflection?` },
        create: () => simpleSpan({ ...uniform(6), qEnd: 0 }, { ...uniform(0), id: 'q2', qEnd: -6 }), station: 0.5,
        steps: [{ title: 'Symmetry at midspan', text: String.raw`At midspan, reflection reverses the shear force $V$ and preserves the bending moment $M$. The shear forces of $-1.5$ and $+1.5\,\mathrm{kN}$ cancel, while each load contributes a bending moment of $+13.5\,\mathrm{kN\,m}$. The combined load intensity $q=6\,\mathrm{kN/m}$ is uniform. The shear force $V$ therefore varies linearly and the bending moment $M$ varies quadratically.` }],
    },
    {
        title: '3(h) · Trapezoidal load',
        problem: String.raw`The intensity rises from 2 to 8 kN/m over a 3 m cantilever. Which two familiar load diagrams can you add?`,
        sandbox: { id: 'week04-trapezoid', anchor: 'practice-h', task: String.raw`A horizontal line at 2 kN/m divides the load into two parts. Where does the resultant of each part act?` },
        create: () => cantilever(uniform(2), { ...uniform(0), id: 'q2', qEnd: -6 }), station: 0,
        steps: [{ title: 'Uniform and triangular components', text: String.raw`The uniform load gives 6 kN at 1.5 m from $A$. The triangular load increases towards $B$ and gives 9 kN at 2 m from $A$. Just inside $A$, the shear force $V=6+9=15\,\mathrm{kN}$ and the bending moment $M=-6(1.5)-9(2)=-27\,\mathrm{kN\,m}$.` }],
    },
    {
        title: '3(i) · Position of maximum bending moment',
        problem: String.raw`Add 8 kN/m over the full span in Problem 1. Does the maximum bending moment $M$ still occur at $C$?`,
        sandbox: { id: 'week04-moving-peak', anchor: 'practice-i', task: String.raw`What are the signs of the shear force $V$ on either side of $C$? If both values are positive, where does the bending moment $M$ stop increasing?` },
        create: () => simpleSpan(point(12, 1 / 3), uniform(8)), station: 2.5 / 6,
        steps: [{ title: 'Maximum bending moment beyond C', text: String.raw`The vertical reaction $A_y=32\,\mathrm{kN}$ acts upwards. At $C$, the shear force $V$ decreases from $+16$ to $+4\,\mathrm{kN}$ and the bending moment $M$ continues to increase. Beyond $C$, the shear force $V=32-12-8x$ vanishes at $x=2.5\,\mathrm{m}$. The triangular area adds $1\,\mathrm{kN\,m}$ to the bending moment $M=48\,\mathrm{kN\,m}$ at $C$, giving a maximum of $+49\,\mathrm{kN\,m}$.` }],
    },
    {
        title: '3(j)(i) · Downward tip load',
        problem: String.raw`Combine 6 kN/m over the cantilever with 6 kN downwards at $B$. Which fibres are in tension?`,
        sandbox: { id: 'week04-downward', anchor: 'practice-down', task: String.raw`On the right segment, do both loads produce moments in the same direction about the cut?` },
        create: () => cantilever(uniform(6), point(6, 1)), station: 1 / 3,
        steps: [{ title: 'Hogging along the span', text: String.raw`Both loads produce clockwise moments about the cut on the right segment. Just inside the fixed end, the shear force $V=+24\,\mathrm{kN}$ and the bending moment $M=-45\,\mathrm{kN\,m}$. The bending moment $M$ remains negative up to the free end, placing the upper fibres in tension.` }],
    },
    {
        title: '3(j)(ii) · Reversed tip load',
        problem: String.raw`Reverse the 6 kN tip force. Where does sagging begin? Where does the bending moment $M$ reach its maximum positive value?`,
        sandbox: { id: 'week04-reversed', anchor: 'practice-up', task: String.raw`For a retained length $s=3-x$, how do the lever arms of the tip force and the distributed load resultant compare?` },
        create: () => cantilever(uniform(6), point(-6, 1)), station: 2 / 3,
        steps: [{ title: 'Change in curvature and maximum positive moment', text: String.raw`For a retained length $s=3-x$ in metres, the shear force $V=6s-6$ in kN and the bending moment $M=6s-3s^2$ in kN m. At $x=1\,\mathrm{m}$, the bending moment $M$ changes from negative to positive and the beam changes from hogging to sagging. At $x=2\,\mathrm{m}$, the shear force $V$ changes sign and the bending moment $M$ reaches its maximum positive value of $+3\,\mathrm{kN\,m}$. The largest magnitude occurs at the wall, where $M=-9\,\mathrm{kN\,m}$.` }],
    },
    {
        title: '3(k) · Roller at B',
        problem: String.raw`Support the beam at $A$ and at $B$, 4 m from $A$. Apply 8 kN/m over the first 2 m and 4 kN at the free end $D$, 6 m from $A$. Must the bending moment $M$ at $B$ vanish?`,
        sandbox: { id: 'week04-overhang', anchor: 'practice-k', task: String.raw`The overhang $BD$ carries only the tip force. In the Sandbox, compare the start of $BD$ with the end of $CB$.` },
        create: () => overhang(0),
        station: 2 / 3,
        steps: [{ title: 'Bending moment over the roller', text: String.raw`On $BD$, the shear force $V=+4\,\mathrm{kN}$ gives a signed area of $+8\,\mathrm{kN\,m}$. The bending moment $M$ is zero at $D$, giving $M(B)=-8\,\mathrm{kN\,m}$ at the roller. On $CB$, the shear force $V=-6\,\mathrm{kN}$ reduces the bending moment from $+4\,\mathrm{kN\,m}$ at $C$ to zero at a distance of $8/3\,\mathrm{m}$ from $A$ and then to $-8\,\mathrm{kN\,m}$ at $B$.` }],
    },
];

export const threeLoads: WorkshopCase = {
    title: 'Three loads on the same cantilever',
    problem: String.raw`Reduce the downward tip load to 4 kN. Keep the 6 kN/m uniform load and add a downward triangular load decreasing from 6 kN/m at $A$ to zero at $B$. Which load contributes most to the wall moment?`,
    sandbox: { id: 'week04-three-loads', anchor: 'three-loads', task: String.raw`Compare the three contributions at $A$ and at $x=2\,\mathrm{m}$. How much of the triangular load acts on each right segment?` },
    create: () => cantilever(point(4, 1), uniform(6), { ...uniform(6), id: 'q2', qEnd: 0 }), station: 0,
    steps: [
        { title: 'Lever arms about the fixed end', text: String.raw`The tip force acts 3 m from $A$. The uniform and triangular loads give resultants of 18 kN and 9 kN acting 1.5 m and 1 m from $A$, respectively. The uniform load therefore makes the largest contribution to the bending moment $M$ at the fixed end.`,
            equations: [String.raw`V(0^+)=4+18+9=31\,\mathrm{kN}.`, String.raw`M(0^+)=-4(3)-18(1.5)-9(1)=-48\,\mathrm{kN\,m}.`] },
        { title: 'Equilibrium at a general section', text: String.raw`Let $s=3-x$ denote the length of the right segment in metres. The triangular component has a maximum load intensity $q=2s\,\mathrm{kN/m}$ at the cut. Its resultant $W_x=s^2\,\mathrm{kN}$ acts at a distance $s/3$ from the cut.`,
            equations: [String.raw`V=4+6s+s^2,\qquad M=-4s-3s^2-s^3/3.`] },
    ],
};

export const optionalPractice: WorkshopCase[] = [
    {
        title: '3(j)(iii) · A larger upward force',
        problem: String.raw`Increase the upward force at $B$ to 12 kN. Keep the 6 kN/m uniform load. Does any part of the 3 m cantilever still hog?`,
        sandbox: { id: 'week04-larger-tip', anchor: 'practice-larger-tip', task: String.raw`Factor the bending moment $M$ in terms of the retained length $s$. Where does the shear force $V$ vanish?` },
        create: () => cantilever(uniform(6), point(-12, 1)), station: 1 / 3,
        steps: [{ title: 'Position of maximum bending moment', text: String.raw`For a retained length $s=3-x$ in metres, the shear force $V=6s-12$ in kN and the bending moment $M=3s(4-s)$ in kN m. The bending moment $M$ is positive for $0<s\leq3$, and the beam sags throughout the span. The maximum bending moment moves from $x=2\,\mathrm{m}$ to $x=1\,\mathrm{m}$, where the shear force $V$ vanishes and $M=+12\,\mathrm{kN\,m}$.` }],
    },
    {
        title: '3(l) · Uniform load on CB',
        problem: String.raw`Keep the 4 kN load at $D$. Move the 8 kN/m load from $AC$ to $CB$, between 2 m and 4 m from $A$. Which reaction increases? Does the bending moment $M$ at $B$ change?`,
        sandbox: { id: 'week04-moved-load', anchor: 'practice-moved-load', task: String.raw`Which lever arm about $A$ has changed? Compare the loads on the overhang $BD$ in the two cases.` },
        create: () => overhang(1 / 3), station: 2 / 3,
        steps: [{ title: 'Support reactions and overhang moment', text: String.raw`The uniform load now has a resultant of 16 kN acting 3 m from $A$. The reaction $B_y$ increases to 18 kN and the reaction $A_y$ decreases to 2 kN. The overhang still carries only the 4 kN tip force. The bending moment $M$ at $B$ therefore remains $-8\,\mathrm{kN\,m}$.`,
            equations: [String.raw`4B_y=16(3)+4(6),\qquad M(B)=-4(2)=-8\,\mathrm{kN\,m}.`] }],
    },
];

export const week04WorkshopCases: WorkshopCase[] = [
    ...Object.values(week04Workshop), ...Object.values(beamExamples), threeLoads, ...superpositionPractice, ...optionalPractice,
];
