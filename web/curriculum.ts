/** The AY 2026–27 course outline sets the teaching order. Examples use the
 * lecture and tutorial methods and the Explorer's internal-force convention. */
import { sectionSteps } from './truss-section-steps.js';
import { jointCantilever } from './week02-joints.js';
import { tension, compression } from './truss-notation.js';
import { balance, check, type Balance } from './beam-equilibrium.js';
import { weekOneCases } from './week01-workshop.js';
import { week04WorkshopCases } from './week04-workshop.js';

// Keep the full course outline visible while limiting pilot navigation.
export const lastPilotWeek = 4;

export interface WorkedExample {
    title: string;
    problem: string;
    steps: { title: string; text: string; balances?: Balance[]; equations?: string[] }[];
    sandbox: { id: string; task: string; anchor?: string; exercise?: 'ideal-planar-truss' | 'week04-truss-sections' };
}

interface CourseWeek {
    week: number;
    title: string;
    methods: string;
    source?: string;
    examples: WorkedExample[];
    activities?: { label: string; path: string }[];
}

const beamActivity = { label: 'Explore beam reactions and diagrams', path: 'learn/beam-basics/' };
const beamCut = { label: 'Practise at a point load', path: '?exercise=simple-beams' };
const joints = { label: 'Build and analyse an ideal truss', path: '?exercise=ideal-planar-truss' };
const firstTriangle: WorkedExample = {
    title: 'Axial forces in a triangular truss',
    sandbox: { id: 'week02-triangle', anchor: 'truss-introduction', exercise: 'ideal-planar-truss',
        task: 'Assume tension at joint $C$. What does a negative result tell you about the direction of the force?' },
    problem: 'A triangular truss spans 8 m and rises 3 m at midspan. A downward force of 12 kN acts at the top joint $C$. Which members are in compression?',
    steps: [
        { title: 'Unknowns and equilibrium equations', text: 'The three bars form a rigid triangle. The pin and roller prevent rigid-body motion. The three member forces and three external reaction components can therefore be found from the six joint equations.',
            equations: [String.raw`m+r-2j=3+3-2(3)=0.`] },
        { title: 'Equilibrium of joint C', text: String.raw`Symmetry gives upward reactions $A_y=B_y=6\,\mathrm{kN}$ and equal diagonal forces $F_{AC}=F_{BC}=F$. Horizontal equilibrium gives $A_x=0$. Each diagonal is $5\,\mathrm m$ long. Its direction triangle has horizontal leg $4$ and vertical leg $3$. Assuming tension, both diagonal forces have downward components at $C$.`,
            balances: [balance('F_y', '-12-2(3/5)F', compression(String.raw`F=-10\,\mathrm{kN}`))] },
        { title: 'Equilibrium of joint A', text: 'The negative sign indicates compression in both diagonals. Member $AC$ pushes joint $A$ to the left. The bottom chord pulls it to the right and carries tension.',
            balances: [balance('F_x', 'F_{AB}-(4/5)(10)', tension(String.raw`F_{AB}=8\,\mathrm{kN}`))] },
    ],
};

const additionalSpan: WorkedExample = {
    title: 'Extra practice · Two support arrangements',
    sandbox: { id: 'support-equilibrium', anchor: 'beam-equilibrium', task: 'Find the reactions. Replace the pin with a roller and add a third roller at midspan. Which movement remains possible?' },
    problem: String.raw`An $8\,\mathrm m$ beam has a pin at $A$, a vertical roller at $B$, and a downward force of $24\,\mathrm{kN}$ at $2\,\mathrm m$ from $A$. Check stability and find the reactions. Would three vertical rollers also give a stable beam?`,
    steps: [
        { title: 'Check the restraints before solving', text: 'The pin restrains both translations. The separated roller prevents rigid-body rotation about the pin. The single planar component has three independent reaction components and is statically determinate.' },
        { title: 'Draw the whole-beam free body', text: String.raw`Show rightward $A_x$ and upward $A_y$ and $B_y$, together with the applied load. Take anticlockwise moments about $A$ to eliminate the two pin reactions. Then use horizontal and vertical equilibrium.`,
            balances: [balance('M_A', '8B_y-24(2)', String.raw`B_y=6\,\mathrm{kN}`), balance('F_x','A_x'),
                balance('F_y','A_y+6-24', String.raw`A_y=18\,\mathrm{kN}`), check('M_B','24(6)-18(8)')] },
        { title: 'Test the alternative arrangement', text: 'Three vertical rollers also contribute three reaction components. Their parallel directions leave a horizontal rigid-body translation free. The arrangement is unstable despite the reaction count.' },
    ],
};

export const curriculum: CourseWeek[] = [
    {
        week: 1, title: 'Structural idealisation, stability, and equilibrium',
        methods: 'Identify the rigid parts of a beam or frame, check for free motion, and determine the reactions.',
        source: 'Week 01 idealisation, stability and equilibrium of beams and frames.',
        activities: [beamActivity],
        examples: [...weekOneCases, {
            title: 'Slab loading',
            sandbox: { id: 'tributary-load', anchor: 'example-1', task: 'Change the converted line load and inspect how the reactions change.' },
            problem: String.raw`A one-way slab transfers a uniform surface load of $4\,\mathrm{kN/m^2}$ to parallel beams at $2\,\mathrm m$ centres. An internal beam spans $6\,\mathrm m$ and weighs $1\,\mathrm{kN/m}$. Idealise the beam and determine its line load and total load.`,
            steps: [
                { title: 'Identify the load path', text: String.raw`The slab spans between adjacent beams. The internal beam receives the slab load from half the spacing on each side, giving a tributary width of $2\,\mathrm m$. The beam transfers this load to its end supports.` },
                { title: 'Choose the model and convert the load', text: 'Model the span as a line member with simple supports if the connections provide no effective moment restraint. Multiply the slab pressure by the tributary width and add the beam self-weight once.',
                    equations: [String.raw`w=(4)(2)+1=9\,\mathrm{kN/m},\qquad W=wL=54\,\mathrm{kN}.`] },
                { title: 'Locate the resultant', text: String.raw`The resultant acts at the centroid of the uniform load diagram, $3\,\mathrm m$ from either end. Use it for external equilibrium and retain the distributed load when analysing a cut within the span. The reactions and internal forces from the analysis are inputs to the subsequent design checks.` },
            ],
        }, {
            title: 'Reactions in a compound beam',
            sandbox: { id: 'compound-beam', anchor: 'compound-beam', task: 'Move the load along $BC$. How does the force transmitted through the hinge change as the load approaches $C$?' },
            problem: String.raw`A horizontal beam is fixed at $A$, hinged internally at $B$ and supported by a vertical roller at $C$. Both $AB$ and $BC$ are $2\,\mathrm m$ long. A downward force of $6\,\mathrm{kN}$ acts at the midpoint of $BC$. Check stability and static determinacy, then find the support reactions and the forces at $B$.`,
            steps: [
                { title: 'Stability', text: String.raw`The fixed support holds $AB$ in place. The position of $B$ is therefore fixed, although $BC$ can rotate relative to $AB$ at the hinge. The roller at $C$ prevents $BC$ from rotating about $B$. The beam is stable.` },
                { title: 'Hinge forces and reactions', text: String.raw`Draw the three reactions at $A$ and one at $C$. Show equal and opposite horizontal and vertical forces at $B$ on the two free bodies. Each pair counts once. The hinge transfers no couple. There are six unknowns and six independent equilibrium equations. The beam is therefore statically determinate.`,
                    equations: [String.raw`n=2,\quad r=3+1+2=6.`, String.raw`D=6-3(2)=0.`] },
                { title: 'Secondary part', text: String.raw`The free body of $AB$ has five unknowns. On $BC$ the only unknowns are $B_x,B_y$ and $C_y$. Taking moments about $B$ eliminates both hinge forces.`,
                    balances: [balance('M_B','2C_y-6(1)',String.raw`C_y=3\,\mathrm{kN}`),
                        balance('F_y','B_y+3-6',String.raw`B_y=3\,\mathrm{kN}`), balance('F_x','B_x')] },
                { title: 'Primary part', text: String.raw`The $3\,\mathrm{kN}$ force that acts upwards on $BC$ acts downwards on $AB$. Its moment about $A$ is clockwise. The fixed support supplies an upward reaction and an anticlockwise moment.`,
                    balances: [balance('F_y','A_y-3',String.raw`A_y=3\,\mathrm{kN}`), balance('F_x','A_x'),
                        balance('M_A','M_A-3(2)',String.raw`M_A=6\,\mathrm{kN\,m}`)] },
                { title: 'Check on the whole beam', text: 'The two forces at $B$ cancel when the parts are combined. Taking moments about $A$ checks the support moment against the original load and the roller reaction.',
                    balances: [check('M_A','6+3(4)-6(3)'), check('F_y','3+3-6')] },
            ],
        }, additionalSpan],
    },
    {
        week: 2, title: 'Planar trusses and the method of joints',
        methods: 'Idealise and classify a truss, check stability and static determinacy, then use joint equilibrium to identify zero-force members and determine axial forces.',
        // Course source: Simple, compound and complex trusses, joint equilibrium and member forces.
        activities: [joints],
        examples: [firstTriangle, jointCantilever, {
            title: 'Stability of a rectangular panel',
            sandbox: { id: 'braced-truss', anchor: 'truss-stability', exercise: 'ideal-planar-truss', task: 'Remove AC, then restore it and rotate the roller reaction at B. Identify the motion in each case.' },
            problem: String.raw`A rectangular panel $ABCD$ is $4\,\mathrm m$ wide and $3\,\mathrm m$ high. Label the corners anticlockwise from the bottom left. A diagonal joins $A$ to $C$. There is a pin at $A$, a vertical roller reaction at $B$ and a horizontal force of $4\,\mathrm{kN}$ to the right at $C$. Classify the truss and check its stability and static determinacy.`,
            steps: [
                { title: 'Recognise a simple truss', text: String.raw`Start with triangle $ABC$. Add joint $D$ with the two non-collinear members $AD$ and $CD$. The diagonal keeps the panel from changing shape. The pin at $A$ prevents translation and the vertical reaction at $B$ prevents rotation about $A$.` },
                { title: 'Count the force unknowns and equations', text: String.raw`There are five axial forces and three support reactions. Each of the four joints gives two force equations. With the geometry and restraints checked, the truss is stable and statically determinate.`,
                    equations: [String.raw`m+r-2j=5+3-2(4)=0.`] },
                { title: 'Change one restraint at a time', text: String.raw`Remove $AC$ and the panel can shear into a parallelogram. This is internal instability. Restore $AC$ and turn the reaction at $B$ horizontal. Its line of action now passes through $A$. The count stays at zero, but the entire truss can rotate about $A$. This is external instability.` },
            ],
        }, {
            title: 'Forces in a three-member triangular truss',
            sandbox: { id: 'triangle-truss', anchor: 'method-of-joints', exercise: 'ideal-planar-truss', task: 'Edit the load at C, then use the free bodies of joints A and B to find the bar forces.' },
            problem: String.raw`Joints $A$ and $B$ are $6\,\mathrm m$ apart and level. Joint $C$ is $4\,\mathrm m$ above their midpoint. Connect $AB$, $AC$, and $BC$, with a pin at $A$ and a vertical roller at $B$. A load of $8\,\mathrm{kN}$ acts downward at $C$. Determine all member forces.`,
            steps: [
                { title: 'Support reactions', text: String.raw`The pin prevents translation and the roller prevents rotation about $A$. Use metres and kilonewtons. Take moments about $A$ to eliminate both pin reactions.`,
                    balances: [balance('M_A','6B_y-8(3)','B_y=4'),balance('F_y','A_y+4-8','A_y=4'),balance('F_x','A_x','A_x=0'),check('M_B','8(3)-4(6)')] },
                { title: 'Joint A', text: String.raw`Each diagonal is $5\,\mathrm m$ long. Assume tension. Only $AC$ has a vertical component among the two members.`,
                    balances: [balance('F_y',String.raw`4+\tfrac45 F_{AC}`,compression('F_{AC}=-5')),balance('F_x',String.raw`F_{AB}+\tfrac35(-5)`,tension('F_{AB}=3'))] },
                { title: 'Joint B', text: 'Member $AB$ pulls to the left at $B$. Its signed axial force is the same at both ends.',
                    balances: [balance('F_y',String.raw`4+\tfrac45 F_{BC}`,compression('F_{BC}=-5')),check('F_x',String.raw`-3-\tfrac35(-5)`)] },
                { title: 'Joint C', text: String.raw`Both diagonals are in compression. Each pushes upwards on $C$ with a vertical component of $4\,\mathrm{kN}$. The bottom chord is in tension.`,
                    balances: [check('F_x','3-3'),check('F_y','4+4-8')] },
            ],
        }, {
            title: 'Zero-force member at a chord joint',
            sandbox: { id: 'zero-force-truss', anchor: 'zero-force', exercise: 'ideal-planar-truss', task: 'Find the zero-force member, then apply a load at D to test when that result changes.' },
            problem: String.raw`An unloaded, unsupported joint $D$ connects to exactly three bars. Bars $AD$ and $DB$ lie on the same horizontal line, and $DC$ is vertical. Determine the force in $DC$.`,
            steps: [
                { title: 'Resolve forces perpendicular to the two collinear bars', text: String.raw`Only $DC$ acts vertically at $D$. Assume tension in all three bars. The two bottom chord forces are equal.`,
                    balances: [balance('F_y','F_{DC}','F_{DC}=0'),balance('F_x','-F_{AD}+F_{DB}','F_{DB}=F_{AD}')] },
                { title: 'Keep the member in the structural model', text: 'The zero result follows from equilibrium at this joint under its current loads. A load at the joint or another connected member could change the result.' },
            ],
        }, {
            title:'Common pin',
            sandbox:{id:'compound-pin',anchor:'determinacy',exercise:'ideal-planar-truss',
                task:'Separate the two parts at $H$. Which reaction can you find from the right part alone?'},
            problem: String.raw`The left truss rests on a pin at $A$ and a roller at $B$. The right truss shares $H$ and rests on a roller at $C$. Loads of $8\,\mathrm{kN}$ and $6\,\mathrm{kN}$ act downwards at $D$ and $E$. Determine the reactions.`,
            steps:[
                {title:'Right part',text:'The forces transmitted by the common pin pass through $H$. Take moments about $H$ on the right part.',
                    balances:[balance('M_H','4C_y-6(2)','C_y=3')]},
                {title:'Whole truss',text:'Take moments about the pin at $A$. The negative reaction at $A$ acts downwards.',
                    balances:[balance('M_A','2B_y+3(8)-8(2)-6(6)','B_y=14'),balance('F_y','A_y+14+3-8-6','A_y=-3'),balance('F_x','A_x','A_x=0'),check('M_B','3(2)+3(6)-6(4)')]},
            ],
        }],
    },
    {
        week: 3, title: 'Method of sections',
        methods: 'Choose a cut and a moment centre. Combine sections with joint equilibrium in K-trusses and compound trusses.',
        examples: [{
            title: 'Method of sections',
            sandbox: { id: 'truss-section', anchor: 'moment-centres', exercise: 'week04-truss-sections', task: 'Cut through BC, GC, and GF. Compare moment centres to find which force can be solved first.' },
            problem: String.raw`The lower chord has joints $A$, $G$, $F$ and $E$ from left to right at 2 m intervals. Joints $B$, $C$ and $D$ are 2 m above $G$, $F$ and $E$, respectively. Retain $A$, $B$ and $G$ to the left of a cut through $BC$, $GC$ and $GF$. The only external force on this part is a downward load at $A$ of $1\,\mathrm{kN}$. Find the forces in $BC$, $GC$, and $GF$ by a cut, then use those results to find the force in $BG$.`,
            steps: sectionSteps('G'),
        }, {
            title:'K-truss',
            sandbox:{id:'k-truss',anchor:'joint-and-section',exercise:'ideal-planar-truss',
                task:'Keep $A,B,L$ and take moments about $L$. Then add $M$ to the retained joints. Can the same equation still isolate $BC$?'},
            problem:String.raw`Each panel spans $4.5\,\mathrm m$ and the depth is $6\,\mathrm m$. Loads of $6$, $7.5$, and $9\,\mathrm{kN}$ act downwards at $B,C,D$. Find $F_{BC}$.`,
            steps:[
                {title:'Support reactions',text:'Take moments about $A$. Use metres and kilonewtons.',
                    balances:[balance('M_A',String.raw`27G_y-6(4.5)-7.5(9)\\-9(13.5)`,'G_y=8'),balance('F_y','A_y+8-22.5','A_y=14.5'),balance('F_x','A_x','A_x=0')]},
                {title:'Section equilibrium',text:'The lines of $LK$, $ML$ and $MB$ pass through $L$. Including $M$ brings $MC$ into the cut. Its line misses $L$.',
                    balances:[balance('M_L','6F_{BC}-14.5(4.5)',tension('F_{BC}=10.875'))]},
            ],
        }, {
            title:'Roof truss',
            sandbox:{id:'roof-truss',anchor:'applications',exercise:'ideal-planar-truss',
                task:'Compare a cut through $UV$, $UC$ and $BC$ with equilibrium at joint $E$.'},
            problem:String.raw`A central load of $12\,\mathrm{kN}$ acts at $V$. Each panel is $3\,\mathrm m$ wide and $4\,\mathrm m$ deep. Find the forces in $UV$, $UC$, $BC$ and $WE$.`,
            steps:[
                {title:'Support reactions',text:'Take moments about the pin and check about the roller.',
                    balances:[balance('M_A','12E_y-12(6)','E_y=6'),balance('F_y','A_y+6-12','A_y=6'),balance('F_x','A_x','A_x=0'),check('M_E','12(6)-6(12)')]},
                {title:'Section',text:String.raw`Retain $ABU$. The direction of $UC$ is $(3,-4)/5$.`,
                    balances:[balance('F_y',String.raw`6-\tfrac45 F_{UC}`,tension('F_{UC}=7.5')),balance('M_C','-6(6)-4F_{UV}',compression('F_{UV}=-9')),balance('M_U','-6(3)+4F_{BC}',tension('F_{BC}=4.5')),check('F_x','-9+4.5+4.5')]},
                {title:'End joint',text:'Only $WE$ has a vertical component at $E$.',
                    balances:[balance('F_y',String.raw`6+\tfrac45 F_{WE}`,compression('F_{WE}=-7.5'))]},
            ],
        }],
    },
    {
        week: 4, title: 'Beam internal forces and diagrams',
        methods: 'Cut a beam to find the internal forces, combine load cases, and relate the diagrams to the deflected shape.',
        source: 'Beam internal forces and diagrams.',
        activities: [beamCut],
        examples: [{
            title: 'The two limits at a point load',
            sandbox: { id: 'beam-internal-forces', anchor: 'example-2', task: 'At midspan, compare the left and right limits of the shear force $V$ and bending moment $M$.' },
            problem: String.raw`An $8\,\mathrm m$ simply supported beam carries a central downward force of $20\,\mathrm{kN}$. Find the signed normal force $N$, shear force $V$, and bending moment $M$ immediately to either side of the load.`,
            steps: [
                { title: 'Support reactions', text: String.raw`The two vertical reactions are each $10\,\mathrm{kN}$ by symmetry and vertical equilibrium. For the retained left segment, the positive normal force $N$ acts to the right, the positive shear force $V$ acts downwards, and the positive bending moment $M$ acts counterclockwise.`,
                    balances: [
                      balance('F_x', 'A_x'),
                      balance('M_A', '8B_y-20(4)', String.raw`B_y=10\,\mathrm{kN}`),
                      balance('F_y', 'A_y+10-20', String.raw`A_y=10\,\mathrm{kN}`),
                      check('M_B', '20(4)-10(8)'),
                    ] },
                { title: 'One-sided limits', text: String.raw`Horizontal equilibrium gives a normal force $N=0$ on both sides of the load. The retained left segment includes the force only for the section immediately to its right. The shear force $V$ therefore decreases by $20\,\mathrm{kN}$. The bending moment $M$ remains continuous because the lever arm tends to zero.`,
                    balances: [
                      balance('F_x', 'N'),
                      balance('F_y', '10-V^-', String.raw`V^-=10\,\mathrm{kN}`),
                      balance('F_y', '10-20-V^+', String.raw`V^+=-10\,\mathrm{kN}`),
                      balance('M_cut', 'M-10(4)', String.raw`M^-=M^+=40\,\mathrm{kN\,m}`),
                    ] },
            ],
        }, ...week04WorkshopCases],
    },
    {
        week: 5, title: 'Beam shear and moment functions',
        methods: 'Cut through a distributed load and construct diagrams from the load, shear, and moment relations.',
        source: 'Lecture 9 on shear and moment functions, Lecture 10 on diagrams, and Tutorials 5 and 6.',
        activities: [{ label: 'Open this uniform-load beam', path: '?lesson=uniform-load-beam#sandbox' }],
        examples: [{
            title: 'A simply supported beam under a uniform load',
            sandbox: { id: 'uniform-load-beam', task: 'Move the cut through the span. Locate the point where shear is zero and check the moment there.' },
            problem: String.raw`A $6\,\mathrm m$ simply supported beam carries a downward load of $4\,\mathrm{kN/m}$ along its full span. Derive $V(x)$ and $M(x)$ and mark their key values on the diagrams. Use $x$ in metres from the left support.`,
            steps: [
                { title: 'Determine the reactions', text: String.raw`Replace the full load by its resultant of $24\,\mathrm{kN}$ acting at the midpoint. Whole-beam equilibrium gives vertical reactions of $12\,\mathrm{kN}$ each.` },
                { title: 'Cut and keep the retained load', text: String.raw`On the left free body, the retained load is $4x$ and acts a distance $x/2$ from the cut. Use vertical equilibrium for $V$ and take moments about the cut for $M$.`,
                    equations: [String.raw`12-4x-V=0,\qquad V(x)=12-4x.`,
                        String.raw`M-12x+(4x)(x/2)=0,\qquad M(x)=12x-2x^2.`] },
                { title: 'Read the diagrams', text: String.raw`Shear decreases linearly from $+12$ to $-12\,\mathrm{kN}$, consistent with $\mathrm dV/\mathrm dx=-w$ for downward-positive $w$. Moment is zero at the supports. It reaches $18\,\mathrm{kN\,m}$ at $x=3\,\mathrm m$, where $\mathrm dM/\mathrm dx=V=0$ and the shear changes sign.` },
            ],
        }],
    },
    {
        week: 6, title: 'Internal-force diagrams for rigid frames',
        methods: 'Use whole-frame equilibrium and resolve section forces in member axes.',
        source: 'Lecture 11 on frame internal forces and the Explorer’s determinate portal example.',
        activities: [{ label: 'Open this pin-and-roller portal', path: '?lesson=determinate-portal#sandbox' }],
        examples: [{
            title: 'A portal supported by a pin and a roller',
            sandbox: { id: 'determinate-portal', task: 'Inspect each member in its local axes and compare the two cuts at the point load on BC.' },
            problem: String.raw`The frame has rigid joints at $B(0,3)$ and $C(4,3)$, with a pin at $A(0,0)$ and a vertical roller at $D(4,0)$. Coordinates are in metres. A $6\,\mathrm{kN}$ force acts rightward at $B$ and a $12\,\mathrm{kN}$ force acts downward at the midpoint of $BC$. Determine the member diagrams.`,
            steps: [
                { title: 'Balance the whole frame', text: String.raw`The rightward load at $B$ and the downward load on $BC$ both produce clockwise moments about $A$. Take moments about $A$, then use both force equations.`,
                    equations: [String.raw`4D_y-3(6)-2(12)=0,\qquad D_y=10.5\,\mathrm{kN}.`,
                        String.raw`A_x=-6\,\mathrm{kN},\qquad A_y=1.5\,\mathrm{kN}.`] },
                { title: 'Retain the left column and part of BC', text: String.raw`Measure $x$ rightward from $B$. The horizontal forces cancel, but their vertical separation contributes $18\,\mathrm{kN\,m}$ to the bending moment. Include the downward force only on the second interval.`,
                    equations: [String.raw`N=0,\quad
                        V=\begin{cases}1.5,&0<x<2,\\-10.5,&2<x<4,\end{cases}\qquad
                        M=\begin{cases}18+1.5x,&0<x<2,\\18+1.5x-12(x-2),&2<x<4.\end{cases}`] },
                { title: 'Complete the columns and check the joints', text: String.raw`For $AB$ directed upward from $A$, the cut gives $N=-1.5\,\mathrm{kN}$, $V=6\,\mathrm{kN}$, and $M=6s$ in kilonewton metres at distance $s$ from $A$. For $CD$ directed downwards, the roller and member are aligned. Its diagram gives $N=-10.5\,\mathrm{kN}$, $V=0$, and $M=0$. On $BC$, the moment is $18\,\mathrm{kN\,m}$ at $B$, $21\,\mathrm{kN\,m}$ at the load on both faces, and zero at $C$.` },
            ],
        }],
    },
    {
        week: 7, title: 'Pin-connected frames and internal hinges',
        methods: 'Split the frame at a hinge and use the zero hinge moment to find reactions.',
        source: 'Lecture 11 on two-force members and three-hinged frames, and Tutorial 7.',
        activities: [{ label: 'Open this three-hinged portal', path: '?lesson=three-hinged-portal#sandbox' }],
        examples: [{
            title: 'A three-hinged portal',
            sandbox: { id: 'three-hinged-portal', task: 'Inspect the moment at C from both connected members. Compare it with the moments at the rigid corners.' },
            problem: String.raw`A portal rises $3\,\mathrm m$ from pin $A$ to rigid corner $B$, runs $6\,\mathrm m$ horizontally to rigid corner $D$, and descends to pin $E$. The top member has a hinge $C$ at midspan. A $12\,\mathrm{kN}$ downward force acts $1.5\,\mathrm m$ from $B$. Find the reactions and draw the member-force diagrams.`,
            steps: [
                { title: 'Use the whole frame for the vertical reactions', text: String.raw`The two pins contribute four reaction components. Taking moments about $A$ eliminates three components because the horizontal reaction at $E$ acts through the base line.`,
                    equations: [String.raw`6E_y-12(1.5)=0,\qquad E_y=3\,\mathrm{kN},\qquad A_y=9\,\mathrm{kN}.`] },
                { title: 'Take moments about the hinge on the left free body', text: String.raw`Cut at $C$. The hinge transmits two force components and no couple. Taking moments about $C$ eliminates its two force components. Whole-frame horizontal equilibrium then gives the other horizontal reaction.`,
                    equations: [String.raw`3A_x-3(9)+1.5(12)=0,\qquad A_x=3\,\mathrm{kN},\qquad E_x=-3\,\mathrm{kN}.`] },
                { title: 'Construct the four member diagrams', text: String.raw`Use member directions from $A$ toward $E$. On $AB$, $N=-9\,\mathrm{kN}$ and $V=-3\,\mathrm{kN}$, giving $M$ linear from 0 to $-9\,\mathrm{kN\,m}$. On $BC$, $N=-3\,\mathrm{kN}$, with $V=+9$ before and $-3\,\mathrm{kN}$ after the load. Its moment passes through $-9$, $+4.5$, and $0\,\mathrm{kN\,m}$ at $B$, the load, and $C$. On $CD$, $N=-3\,\mathrm{kN}$ and $V=-3\,\mathrm{kN}$, giving $M$ linear from 0 to $-9\,\mathrm{kN\,m}$. On $DE$, $N=-3\,\mathrm{kN}$ and $V=+3\,\mathrm{kN}$, giving $M$ linear from $-9\,\mathrm{kN\,m}$ to zero.` },
            ],
        }],
    },
    {
        week: 8, title: 'Deflected shapes and elastic curves',
        methods: 'Use support conditions, tangent directions, and the sign of curvature to sketch the shape.',
        source: 'Part 2 Lecture 2.1 on beam deflection and curvature.',
        activities: [{ label: 'Explore this cantilever’s deflected shape', path: '?lesson=tip-loaded-cantilever#sandbox' }],
        examples: [{
            title: 'Sketch the deflected shape of a tip-loaded cantilever',
            sandbox: { id: 'tip-loaded-cantilever', task: 'Compare the bending-moment diagram with the deflected shape. Reverse the load to test the curvature sign.' },
            problem: String.raw`A horizontal cantilever is fixed at $A$ and extends $2\,\mathrm m$ rightward to free end $B$. A downward force of $6\,\mathrm{kN}$ acts at $B$. Sketch the elastic curve and mark the slope at $A$, the tip motion, and any point of contraflexure.`,
            steps: [
                { title: 'Mark the fixed-end conditions', text: String.raw`The fixed support prevents vertical displacement and rotation. The elastic curve starts at $A$ with a horizontal tangent. There is no displacement or rotation restraint at $B$.` },
                { title: 'Read the sign of curvature from the moment', text: String.raw`Retain the free-end side of a cut at distance $x$ from $A$. The downward tip force produces hogging throughout the span. For small slopes and positive flexural rigidity $EI$, the curvature has the same sign as the bending moment.`,
                    equations: [String.raw`M(x)=-6(2-x)\,\mathrm{kN\,m},\qquad
                        \frac{\mathrm d^2 v}{\mathrm d x^2}=\frac{M(x)}{EI}.`] },
                { title: 'Draw the curve', text: String.raw`The curve bends downward from its horizontal tangent at $A$. Its slope becomes more clockwise toward $B$ and the tip moves downward. The curvature reaches zero at the free end without changing sign, giving no point of contraflexure within the span.` },
            ],
        }],
    },
    {
        week: 9, title: 'Integration, Macaulay brackets, and superposition',
        methods: 'Integrate the moment or load equation, apply boundary and continuity conditions, and add load cases.',
        source: 'Part 2 Lectures 2.2 to 2.4 and Tutorials 8 and 9. Lecture 2.4 presents Macaulay’s method as optional.',
        examples: [{
            title: 'Midspan displacement by double integration',
            sandbox: { id: 'beam-integration', task: 'Move the cut across the load. Compare displacement and slope on the two intervals.' },
            problem: String.raw`An $8\,\mathrm m$ simply supported beam with constant $EI=20\,000\,\mathrm{kN\,m^2}$ carries a downward midspan load of $20\,\mathrm{kN}$. Determine the elastic curve and the midspan displacement. Take displacement $v$ as positive upward.`,
            steps: [
                { title: 'Write the moment for each interval', text: String.raw`Each vertical reaction is $10\,\mathrm{kN}$. Taking $x$ from the left support, the cut gives $M=10x$ up to the load and $M=10x-20(x-4)$ beyond it. The beam is continuous at the load, with continuous displacement and slope.` },
                { title: 'Integrate the moment equation twice', text: String.raw`Integrate $EI\,\mathrm d^2v/\mathrm dx^2=M$ in the two intervals. Continuity of the slope $\theta$ at $x=4$ gives $C_3=C_1$ because the point-load term and its first derivative vanish there. Continuity of displacement $v$ then gives $C_4=C_2$.`,
                    equations: [String.raw`EI\,v_1=\frac{5}{3}x^3+C_1x+C_2,\qquad 0\le x\le 4.`,
                        String.raw`EI\,v_2=\frac{5}{3}x^3-\frac{10}{3}(x-4)^3+C_3x+C_4,\qquad 4\le x\le 8.`] },
                { title: 'Combine the intervals using Macaulay brackets', text: String.raw`The bracket $\langle x-4\rangle^n$ is zero for $x<4$ and equals $(x-4)^n$ for $x\ge4$. Integrating the bracketed moment equation gives both intervals with one pair of constants.`,
                    equations: [String.raw`EI\,\theta=5x^2-10\langle x-4\rangle^2+C_1,`,
                        String.raw`EI\,v=\frac{5}{3}x^3-\frac{10}{3}\langle x-4\rangle^3+C_1x+C_2.`] },
                { title: 'Apply the support conditions', text: String.raw`The supports impose $v(0)=v(8)=0$. These conditions determine $C_2=0$ and $C_1=-80\,\mathrm{kN\,m^2}$. Evaluating at midspan gives $10.67\,\mathrm{mm}$ downward. The slope is zero there by symmetry.`,
                    equations: [String.raw`v(4)=\frac{(5/3)(4^3)-80(4)}{20\,000}\,\mathrm m
                        \approx -10.67\,\mathrm{mm}.`] },
            ],
        }, {
            title: 'Add a uniform load using the load equation and superposition',
            sandbox: { id: 'beam-superposition', task: 'Read the combined displacement at midspan. Remove one load at a time and compare the contributions.' },
            problem: String.raw`Add a uniform downward load of magnitude $w=2\,\mathrm{kN/m}$ to the same beam. Find the new midspan displacement.`,
            steps: [
                { title: 'Solve the uniform-load case', text: String.raw`Use a signed upward-positive load in the load equation, giving $EI\,\mathrm d^4v/\mathrm dx^4=-w$. Integrate four times. The supports impose zero displacement and zero bending moment at both ends. In the resulting elastic curve, $L=8\,\mathrm m$.`,
                    equations: [String.raw`EI\,v_w(x)=-\frac{wx^4}{24}+\frac{wLx^3}{12}-\frac{wL^3x}{24}.`,
                        String.raw`v_w(L/2)=-\frac{5wL^4}{384EI}\approx -5.33\,\mathrm{mm}.`] },
                { title: 'Add the signed displacements', text: String.raw`The support conditions and stiffness are the same for both load cases. In the small-displacement linear-elastic model, superposition gives $v(4)=-16.00\,\mathrm{mm}$, or $16.00\,\mathrm{mm}$ downward.` },
            ],
        }],
    },
    {
        week: 10, title: 'Moment-area theorems',
        methods: 'Use the signed area of the moment-curvature diagram and its first moment about the target point.',
        source: 'Part 2 Lectures 2.5 and 2.6 and Tutorial 10.',
        examples: [{
            title: 'Midspan displacement from the tangent at the left support',
            sandbox: { id: 'beam-moment-area', task: 'Compare the deflected shape with the moment diagram and evaluate the tangent deviation at the cut.' },
            problem: String.raw`For the $8\,\mathrm m$ beam with a midspan load of $20\,\mathrm{kN}$ and $EI=20\,000\,\mathrm{kN\,m^2}$, find the left support slope and the midspan displacement using the two moment-area theorems.`,
            steps: [
                { title: 'Use the first theorem to determine the slope', text: String.raw`Call the midpoint $C$. The signed $M/EI$ diagram from $A$ to $C$ is a triangle with peak $40/EI$. Its area gives $\theta_C-\theta_A$. Symmetry gives $\theta_C=0$, which implies a downward tangent at $A$.`,
                    equations: [String.raw`\theta_C-\theta_A=\frac{\tfrac12(4)(40)}{EI}=\frac{80}{EI},
                        \qquad\theta_A=-0.00400\,\mathrm{rad}.`] },
                { title: 'Use the second theorem for tangent deviation', text: String.raw`The centroid of the triangle is $4/3\,\mathrm m$ to the left of the target $C$. Multiply the signed area by this distance to find the height of $C$ above the tangent drawn from $A$.`,
                    equations: [String.raw`t_{C/A}=\frac{80}{EI}\left(\frac43\right)
                        \approx +5.33\,\mathrm{mm}.`] },
                { title: 'Convert deviation to displacement', text: String.raw`At $C$, the tangent from $A$ lies $16.00\,\mathrm{mm}$ below the original beam axis. Combine the tangent height and the deviation to obtain the absolute displacement.`,
                    equations: [String.raw`v_C=(4\,\mathrm m)\theta_A+t_{C/A}
                        \approx -10.67\,\mathrm{mm}.`] },
            ],
        }, {
            title: 'Tangent deviation on either side of an internal hinge',
            sandbox: { id: 'hinged-beam-moment-area', task: 'Inspect the hinge from both members. Compare their vertical displacements and slopes.' },
            problem: String.raw`A beam is fixed at $A$, has an internal hinge at $B$ at $2\,\mathrm m$ from $A$, and ends at a vertical roller $C$ at $4\,\mathrm m$ from $A$. A downward force of $6\,\mathrm{kN}$ acts at the midpoint of $BC$. Both segments have $EI=12\,000\,\mathrm{kN\,m^2}$. Find the displacement of $B$ and the slopes on its two sides.`,
            steps: [
                { title: 'Start with the supported segment', text: String.raw`The $BC$ free body gives an upward hinge force of $3\,\mathrm{kN}$ and an upward reaction of $3\,\mathrm{kN}$ at $C$. The opposite hinge force acts downward on $AB$. Its hogging moment diagram is a triangle with value $-6\,\mathrm{kN\,m}$ at $A$ and zero at $B$.` },
                { title: 'Use the tangent at A on the left segment', text: String.raw`At the fixed end $A$, both the displacement and slope are zero. The first theorem gives the slope from the signed area of the left $M/EI$ triangle. The second theorem gives the displacement at the target $B$, at distance $4/3\,\mathrm m$ from the triangle centroid.`,
                    equations: [String.raw`\theta_{B^-}=\frac{-6}{EI}=-0.000500\,\mathrm{rad},\qquad
                        v_B=\frac{(-6)(4/3)}{EI}\approx-0.667\,\mathrm{mm}.`] },
                { title: 'Start a new tangent on the right segment', text: String.raw`The two segments share $v_B$. The right $M/EI$ triangle has area $3/EI$ and its centroid is $1\,\mathrm m$ from $C$. Its tangent deviation is $t_{C/B^+}=3/EI$. Apply $v_C=0$ to the tangent from the right side of $B$. The two slope values differ because the hinge permits relative rotation.`,
                    equations: [String.raw`0=v_B+(2\,\mathrm m)\theta_{B^+}+t_{C/B^+},\qquad
                        \theta_{B^+}\approx+0.000208\,\mathrm{rad}.`] },
            ],
        }],
    },
    {
        week: 11, title: 'Work, strain energy, and virtual work',
        methods: 'Relate the work of a gradually applied load to strain energy and choose a virtual action for a requested component.',
        source: 'Part 2 Lectures 2.7 and 2.8 and Tutorial 11.',
        examples: [{
            title: 'The cantilever tip displacement by conservation of energy',
            sandbox: { id: 'cantilever-energy', task: 'Change the tip force. Compare how the strain energy and displacement vary.' },
            problem: String.raw`A $2\,\mathrm m$ cantilever with $EI=12\,000\,\mathrm{kN\,m^2}$ carries a gradually applied downward tip force $P=6\,\mathrm{kN}$. Find the tip displacement considering bending.`,
            steps: [
                { title: 'Calculate the bending strain energy', text: String.raw`The section cut gives $M(x)=-P(L-x)$ at distance $x$ from the fixed end. Integrate its square to obtain the bending strain energy $U$.`,
                    equations: [String.raw`U=\int_0^L\frac{M^2}{2EI}\,\mathrm dx=\frac{P^2L^3}{6EI}.`] },
                { title: 'Equate external work and strain energy', text: String.raw`During gradual loading the load rises linearly from zero with the displacement. For downward-positive $\Delta$, the work is $P\Delta/2$. Equating the work and strain energy gives the downward tip displacement.`,
                    equations: [String.raw`\frac12 P\Delta=U,\qquad
                        \Delta=\frac{PL^3}{3EI}\approx1.33\,\mathrm{mm}.`] },
                { title: 'Choose a virtual action for another response', text: 'The real load does work through the displacement at its own point and in its own direction. To obtain a different displacement component, use a virtual unit force at the requested point and in the requested direction. Use a virtual unit couple for a rotation.' },
            ],
        }],
    },
    {
        week: 12, title: 'Virtual work for trusses and beams',
        methods: 'Analyse the real and unit-load systems, then sum the member or interval contributions.',
        source: 'Part 2 Lectures 2.8 and 2.9 and Tutorials 11 and 12.',
        examples: [{
            title: 'Vertical displacement of a truss joint',
            sandbox: { id: 'truss-virtual-work', exercise: 'ideal-planar-truss', task: 'Choose the joint and displacement direction, then compare the real and unit-load bar forces.' },
            problem: String.raw`Use the triangular truss from Week 3. All bars have $EA=20\,000\,\mathrm{kN}$. Find the vertical displacement of $C$ under the $8\,\mathrm{kN}$ downward force. Then add a thermal elongation of $2\,\mathrm{mm}$ in $AC$ and an initial fabrication shortening of $1\,\mathrm{mm}$ in $BC$.`,
            steps: [
                { title: 'Obtain real and virtual axial forces', text: String.raw`The method of joints gives $F_{AB}=+3\,\mathrm{kN}$ and $F_{AC}=F_{BC}=-5\,\mathrm{kN}$ in the real system. Replace the force by a unit force downward at $C$ in the virtual system. Normalised virtual forces are $n_{AB}=3/8$ and $n_{AC}=n_{BC}=-5/8$, with tension positive.` },
                { title: 'Sum the virtual work of the elastic extensions', text: String.raw`Use lengths $L_{AB}=6\,\mathrm m$ and $L_{AC}=L_{BC}=5\,\mathrm m$. Each product involves the signed force in the same member in the two systems.`,
                    equations: [String.raw`\Delta_{\mathrm{load}}=\sum_i\frac{F_i n_i L_i}{EA}
                        =\frac{3(3/8)(6)+2(-5)(-5/8)(5)}{20\,000}\,\mathrm m
                        =1.90\,\mathrm{mm}.`] },
                { title: 'Add thermal and fabrication changes of length', text: 'For this determinate truss, use the prescribed signed length changes directly. Multiply each by that member’s normalised virtual force. Positive displacement acts downward.',
                    equations: [String.raw`\Delta_C=1.90+(-5/8)(2)+(-5/8)(-1)=1.275\,\mathrm{mm}
                        \quad\text{downward}.`] },
            ],
        }, {
            title: 'Beam deflection from real and virtual moment diagrams',
            sandbox: { id: 'beam-virtual-work', task: 'Move the cut to place the virtual unit force at a different point and compare its bending contribution.' },
            problem: String.raw`Use the familiar $8\,\mathrm m$ simply supported beam with a $20\,\mathrm{kN}$ downward midspan force and $EI=20\,000\,\mathrm{kN\,m^2}$. Use virtual work to find the midspan displacement.`,
            steps: [
                { title: 'Draw the real and virtual moment diagrams', text: String.raw`Place a downward unit force at midspan in the virtual system. From the left support to midspan, the real moment is $M=10x$ in kilonewton metres and the normalised virtual moment is $m=x/2$ in metres. The right halves mirror the left halves.` },
                { title: 'Integrate the moment products', text: 'Use the same coordinate and sagging-positive sign in both systems. Integrate over the left half and double its contribution. The positive result acts in the direction of the virtual force.',
                    equations: [String.raw`\Delta_{\downarrow}=2\int_0^4\frac{(10x)(x/2)}{20\,000}\,\mathrm dx
                        \approx 10.67\,\mathrm{mm}.`] },
                { title: 'Check by multiplying diagram areas and ordinates', text: String.raw`On the left half, $m$ varies linearly. The area of the real $M$ triangle is $80\,\mathrm{kN\,m^2}$. Its centroid is at $x=8/3\,\mathrm m$, where $m=4/3\,\mathrm m$. Multiplying the area by that ordinate, doubling, and dividing by $EI$ recovers the same displacement.` },
            ],
        }],
    },
    {
        week: 13, title: 'Virtual work for frames and other strain energies',
        methods: 'Find frame displacement or rotation by summing bending, axial, and shear contributions where relevant.',
        source: 'Part 2 Lectures 2.9 and 2.10 and Tutorial 12.',
        activities: [{ label: 'Inspect the frame’s bending and axial response', path: '?lesson=right-angle-cantilever#sandbox' }],
        examples: [{
            title: 'Displacement and rotation of a right-angle cantilever',
            sandbox: { id: 'right-angle-cantilever', task: 'Compare the column and arm contributions to displacement at C. Compare the bending and axial result with the result including shear strain.' },
            problem: String.raw`A cantilever frame rises $3\,\mathrm m$ from fixed end $A$ to rigid corner $B$, then extends $2\,\mathrm m$ rightward to free end $C$. A force of $10\,\mathrm{kN}$ acts downward at $C$. Use $EI=20\,000\,\mathrm{kN\,m^2}$, $EA=300\,000\,\mathrm{kN}$, $GA=120\,000\,\mathrm{kN}$, and a shear form factor $K=1.2$. Find the downward displacement and rotation at $C$.`,
            steps: [
                { title: 'Analyse the real and unit-force frames', text: String.raw`Cut each member in its local axes. The vertical leg $AB$ has constant moment $-20\,\mathrm{kN\,m}$ and compressive normal force $-10\,\mathrm{kN}$. In the arm $BC$ at distance $x$ from $B$, the moment is $-10(2-x)\,\mathrm{kN\,m}$ and the shear force is $+10\,\mathrm{kN}$. A downward unit force at $C$ produces the same diagram shapes with ordinates divided by $10$. The other axial and shear contributions are zero.` },
                { title: 'Add bending, axial, and shear contributions', text: String.raw`The bending integral includes both members. Axial compression contributes on $AB$ and shear strain contributes on $BC$. The moment, normal force, and shear force are $M$, $N$, and $V$. Their virtual counterparts $m$, $n$, and $\nu$ are obtained by dividing the virtual internal actions by the virtual unit force.`,
                    equations: [String.raw`\Delta_{\downarrow}=\sum_{\mathrm{members}}\int
                        \left(\frac{Mm}{EI}+\frac{Nn}{EA}+\frac{K V\nu}{GA}\right)\mathrm dx.`,
                        String.raw`\Delta_{\mathrm b}=\frac{3(20)(2)+\int_0^2 10(2-x)^2\,\mathrm dx}{20\,000}\,\mathrm m
                        \approx7.333\,\mathrm{mm}.`,
                        String.raw`\Delta_{\mathrm a}=\frac{3(10)(1)}{300\,000}\,\mathrm m=0.100\,\mathrm{mm},
                        \quad \Delta_{\mathrm s}=\frac{2(1.2)(10)(1)}{120\,000}\,\mathrm m=0.200\,\mathrm{mm}.`] },
                { title: 'Use a separate unit couple for rotation', text: String.raw`The total downward displacement is approximately $7.633\,\mathrm{mm}$. To obtain rotation, replace the virtual force by a counterclockwise unit couple at $C$. It produces constant positive virtual bending in both members with zero virtual axial force and shear. The negative result means the tip rotates clockwise.`,
                    equations: [String.raw`\theta_C=\frac{3(-20)+\int_0^2 -10(2-x)\,\mathrm dx}{20\,000}
                        =-0.00400\,\mathrm{rad}.`] },
            ],
        }],
    },
];
