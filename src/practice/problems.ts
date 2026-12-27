import { practiceOrder } from '../../web/practice-navigation.js';
import { withSketch } from './beam-sketches.js';
import { extension } from './extension.js';
import { transfer } from './transfer.js';
import { compression, tension } from '../../web/truss-notation.js';

const tex = String.raw;
const beam = 'CV2011 AY2016/17 S1, Q2';
const truss = 'CV2011 AY2014/15 S1, Q1(b)';
const quiz = 'CV2011 AY2026/27 S1, Quiz 1';
const load = tex`\mathrm{kN/m}`;
const force = tex`\mathrm{kN}`;
const moment = tex`\mathrm{kN\,m}`;

const metre = tex`\mathrm m`;

interface Answer {
    label: string;
    value: number;
    unit?: string;
    choices?: string[];
    retry: string;
}
interface Part {
    question: string;
    hint: string;
    answers?: Answer[];
    compare?: string;
    title: string;
    text: string;
    equations?: string[];
    diagram: string;
    caption?: string;
}
export interface Problem {
    id: string;
    week: number;
    difficulty: 'Easy' | 'Medium' | 'Difficult';
    assessment: 'quiz' | 'exam';
    title: string;
    topic: string;
    source: string;
    lesson: string;
    description: string;
    introduction: string;
    parts: Part[];
}

// Rate the unaided task independently of its source. For example, T4
// supplies the cut and asks for one force from a longer exam problem.
export const assessmentLabels = {quiz: 'Quiz level', exam: 'Exam level'} as const;

const existing: Problem[] = [
    {
        id: 'l2', week: 1, difficulty: 'Easy', assessment: 'quiz', title: 'Edge and interior beams',
        topic: 'Slab loading', lesson: 'example-1',
        source: 'Hibbeler, Structural Analysis, 9th ed. (2015), Problem 2–6, p. 70',
        description: 'A slab rests on three parallel beams A, B and C, each 6 m long and spaced 4 m apart. The downward surface load is 5 kN per square metre.',
        introduction: tex`A slab spans from beam $A$ to $B$ and from $B$ to $C$. The uniform surface load $p=5\,\mathrm{kN/m^2}$ includes the weight of the slab. Neglect the weight of the beams.`,
        parts: [
            {
                question: 'Sketch the tributary area of each beam. Find the width $b$ of each strip.',
                hint: 'Draw a line halfway between each pair of beams.',
                answers: [
                    { label: '$b_A$', unit: metre, value: 2, retry: 'Beam $A$ carries half the width between $A$ and $B$.' },
                    { label: '$b_B$', unit: metre, value: 4, retry: 'Include a strip on each side of $B$.' },
                ],
                title: 'Tributary areas',
                diagram: 'strips',
                caption: 'Tributary areas in 3D and in plan',
                text: 'The slab is shown lifted above the beams. Each edge beam carries half of one bay. The interior beam $B$ carries half of each bay.',
                equations: [
                    tex`b_A=b_C=\frac{4}{2}=2\,\mathrm m`,
                    tex`b_B=2+2=4\,\mathrm m`,
                ],
            },
            {
                question: 'Find the line load $w$ on beams $A$ and $B$.',
                hint: 'How much of the slab does each metre of beam support?',
                answers: [
                    { label: 'Edge beam $w_A$', unit: load, value: 10, retry: 'Multiply the surface load by the width of the strip for beam $A$.' },
                    { label: 'Interior beam $w_B$', unit: load, value: 20, retry: 'Include the slab on both sides of $B$.' },
                ],
                title: 'Line loads',
                diagram: 'line-loads',
                caption: 'Line loads on the three beams',
                text: 'Consider one metre of each beam. The strip over $B$ is twice as wide as the strip over $A$, so the line load $w=pb$ is twice as large.',
                equations: [
                    tex`w_A=w_C=pb_A=5(2)=10\,\mathrm{kN/m}`,
                    tex`w_B=pb_B=5(4)=20\,\mathrm{kN/m}`,
                ],
            },
            {
                question: 'Determine the total load $W$ on the three beams. Check it against the total load on the slab.',
                hint: 'Multiply the surface load by the area of the slab.',
                answers: [
                    { label: 'Total load $W$', unit: force, value: 240, retry: 'Multiply each line load by the beam length and add the three loads.' },
                ],
                title: 'Total load',
                diagram: 'slab-total',
                caption: 'Resultants at midspan and total load',
                text: 'Each uniform line load has a resultant $wL$ at midspan. Add the three resultants and check the total load $W$ against the surface load on the entire slab.',
                equations: [
                    tex`W_A=W_C=w_A L=10(6)=60\,\mathrm{kN}`,
                    tex`W_B=w_B L=20(6)=120\,\mathrm{kN}`,
                    tex`W=W_A+W_B+W_C=240\,\mathrm{kN}`,
                    tex`W=pA=5(8)(6)=240\,\mathrm{kN}`,
                ],
            },
        ],
    },
    {
        id: 'h5', week: 1, difficulty: 'Difficult', assessment: 'exam', title: 'Suspended span',
        topic: 'Compound beams', lesson: 'compound-beam', source: beam+'(b)',
        description: 'Pin at A and rollers at C, F and G. A clockwise applied moment acts at B. A point load acts halfway between internal hinges D and E. A uniform line load acts from E to G.',
        introduction: 'The beam has internal hinges at $D$ and $E$. The applied moment at $B$ acts clockwise. Take upward forces as positive.',
        parts: [
            {
                question: 'Separate the beam at the internal hinges. Draw a free-body diagram of each part and determine the hinge forces on $DE$.',
                hint: 'Take moments about $D$ for span $DE$ alone.',
                answers: [
                    { label: '$D_y$ on $DE$', unit: force, value: 2.5, retry: 'The load acts halfway between the hinges.' },
                    { label: '$E_y$ on $DE$', unit: force, value: 2.5, retry: 'The two hinge forces together balance the load on $DE$.' },
                ],
                title: 'Span $DE$',
                diagram: 'separate',
                caption: 'Equal and opposite forces at $D$ and $E$',
                text: 'Only the pin at $A$ can supply a horizontal reaction. Horizontal equilibrium of each part then gives zero horizontal force at each hinge. Each hinge pushes upwards on $DE$. The span $DE$ pushes downwards on the adjacent parts by the same amount.',
                equations: [
                    tex`\sum F_x=0:\quad A_x=0`,
                    tex`\sum M_D=0:\quad 3E_y-5(1.5)=0`,
                    tex`\sum F_y=0:\quad D_y+E_y-5=0`,
                    tex`D_y=E_y=2.5\,\mathrm{kN}`,
                ],
            },
            {
                question: 'Determine the support reactions at $A$ and $C$.',
                hint: 'Reverse the hinge force at $D$ in the free-body diagram of $AD$.',
                answers: [
                    { label: '$A_y$', unit: force, value: -11/6, retry: 'The pin can exert a downward force. Check the direction of the applied moment at $B$.' },
                    { label: '$C_y$', unit: force, value: 13/3, retry: 'Include the clockwise applied moment and the downward hinge force in the balance about $A$.' },
                ],
                title: 'Left part $AD$',
                diagram: 'left-beam',
                caption: 'Forces on $AD$',
                text: 'Take anticlockwise moments as positive. The negative value of $A_y$ means that the pin pushes down on the beam.',
                equations: [
                    tex`\sum M_A=0:\quad 3C_y-3-2.5(4)=0`,
                    tex`C_y=\tfrac{13}{3}\,\mathrm{kN}`,
                    tex`\sum F_y=0:\quad A_y+C_y-2.5=0`,
                    tex`A_y=-\tfrac{11}{6}\,\mathrm{kN}`,
                ],
            },
            {
                question: 'Determine the support reactions at $F$ and $G$.',
                hint: 'Where does the resultant of the line load act relative to $F$?',
                answers: [
                    { label: '$F_y$', unit: force, value: 33/4, retry: 'The hinge force and the line load both act downwards on $EG$.' },
                    { label: '$G_y$', unit: force, value: 1/4, retry: 'The resultant on $EG$ acts half a metre to the right of $F$.' },
                ],
                title: 'Right part $EG$',
                diagram: 'right-beam',
                caption: 'Resultant at the midpoint of $EG$',
                text: tex`The resultant of the line load is $6\,\mathrm{kN}$ downwards at the midpoint of $EG$. The hinge force at $E$ produces an anticlockwise moment about $F$.`,
                equations: [
                    tex`\sum M_F=0:\quad 2G_y+2.5(1)-6(0.5)=0`,
                    tex`G_y=0.25\,\mathrm{kN}`,
                    tex`\sum F_y=0:\quad F_y+G_y-2.5-6=0`,
                    tex`F_y=8.25\,\mathrm{kN}`,
                ],
            },
            {
                question: 'Check the support reactions using equilibrium of the whole beam.',
                hint: 'Take moments about $C$ to check the reactions independently.',
                compare: 'I checked equilibrium of the whole beam.',
                title: 'Whole beam',
                diagram: 'whole-beam',
                caption: 'External forces and applied moment',
                text: 'The hinge forces cancel in pairs. Include the applied moment when taking moments about $C$.',
                equations: [
                    tex`\sum F_y=-\tfrac{11}{6}+\tfrac{13}{3}+8.25+0.25-11=0`,
                    tex`\begin{aligned}\sum M_C={}&-3A_y-3-5(2.5)\\&-6(5.5)+5F_y+7G_y=0\end{aligned}`,
                ],
            },
        ],
    },
    {
        id: 's2', week: 2, difficulty: 'Easy', assessment: 'quiz', title: 'Truss stability', topic: 'Stability',
        lesson: 'truss-stability', source: quiz+', Q1(a)',
        description: 'Two trusses with four members each have a pin at A, a floor roller at B and a wall roller at C. In I the members AD and DB meet at an angle. In II they lie on a straight line.',
        introduction: 'The two trusses have the same supports. Only the position of joint $D$ differs.',
        parts: [
            {
                question: 'Count the unknown member forces and support reaction components in each truss. How many joint equilibrium equations can you write?',
                hint: 'Count one axial force per member. How many reaction components does each support provide?',
                answers: [
                    { label: 'Unknowns', value: 8, retry: 'Include the four member forces and all the support reactions.' },
                    { label: 'Equations', value: 8, retry: 'Write two force equations at each joint.' },
                ],
                title: 'Unknowns and equations',
                diagram: 'reactions',
                caption: 'Reaction components in truss I',
                text: 'Each truss has four members and four joints. The pin provides two reaction components and the rollers provide one each.',
                equations: [
                    tex`m+r=4+4=8`,
                    tex`2j=2(4)=8`,
                ],
            },
            {
                question: 'A downward point load $P$ acts at joint $D$. Draw a free-body diagram of joint $D$ for each truss. Can the members balance $P$?',
                hint: 'Draw each member force along the member. Which forces have a vertical component?',
                compare: 'I checked the vertical components at $D$ in both trusses.',
                title: 'Joint $D$',
                diagram: 'joint-d',
                text: 'In I, the horizontal components cancel. Each inclined member contributes the same upward component $Y$. In II, both members are horizontal. Their vertical components vanish, so they cannot balance $P$.',
                equations: [
                    tex`\text{I:}\quad \sum F_y=2Y-P=0`,
                    tex`\text{II:}\quad \sum F_y=-P\ne 0`,
                ],
            },
            {
                question: 'Which truss is unstable? Mark the direction in which $D$ can start to move. Why does the count in (a) give the same result for both trusses?',
                hint: 'Compare the directions of $AD$ and $DB$ in each truss.',
                answers: [
                    { label: 'Unstable truss', choices: ['I only', 'II only', 'Both', 'Neither'], value: 1, retry: 'Check whether the forces at $D$ can balance a downward load in each truss.' },
                ],
                title: 'Stability',
                diagram: 'motion',
                caption: 'Initial movement of $D$ in truss II',
                text: 'The pin fixes $A$. The wall roller and $AC$ hold $C$ in place. The floor roller and $BC$ hold $B$ in place. In I, the two inclined members also hold $D$ in place. Truss I is stable. In II, neither member restrains $D$ vertically. The joint can start to move downwards under $P$, so truss II is unstable. The count is the same because it takes no account of the member directions.',
            },
        ],
    },
    {
        id: 'j3', week: 2, difficulty: 'Medium', assessment: 'quiz', title: 'Unloaded joint', topic: 'Zero-force members',
        lesson: 'zero-force', source: quiz+', Q2',
        description: 'A simply supported truss has three upper joints F, G and H above B, C and D. Loads act on F and H. The two lower chords at B are horizontal.',
        introduction: 'The loads act at $F$ and $H$. Take tension as positive.',
        parts: [
            {
                question: 'Draw a free-body diagram of joint $B$. Determine the force in member $BF$ without calculating the support reactions.',
                hint: 'Which members at $B$ are horizontal?',
                answers: [
                    { label: '$F_{BF}$', unit: force, value: 0, retry: 'The load at $F$ acts at the other end of the member. Draw only the forces on $B$.' },
                ],
                title: 'Joint $B$',
                diagram: 'joint-b',
                text: 'Assume tension and draw each member force away from the joint. Only $BF$ can exert a vertical force at $B$.',
                equations: [
                    tex`\sum F_y=0:\quad F_{BF}=0`,
                    tex`\sum F_x=0:\quad F_{BC}-F_{BA}=0`,
                ],
            },
            {
                question: 'Identify the other zero-force members. Explain your choice using joint equilibrium.',
                hint: 'Look for other unloaded joints with two members in a straight line.',
                compare: 'I checked each zero-force member using joint equilibrium.',
                title: 'Joints $D$ and $G$',
                diagram: 'joint-dg',
                caption: 'Zero-force members and joints $D$ and $G$',
                text: 'At each unloaded joint $D$ and $G$, only the vertical member can exert a vertical force. The three dashed members therefore carry no force under these loads.',
                equations: [
                    tex`\sum F_y\big|_D=F_{DH}=0`,
                    tex`\sum F_y\big|_G=-F_{GC}=0`,
                ],
            },
            {
                question: tex`Apply an additional downward point load of $6\,\mathrm{kN}$ at $B$. Find the new force in $BF$ and state whether it is in tension or compression.`,
                hint: 'Include the additional point load in the free-body diagram of joint $B$.',
                answers: [
                    { label: '$F_{BF}$ with load', unit: force, value: 6, retry: 'The member must pull $B$ upwards to balance the additional load.' },
                ],
                title: 'Additional load',
                diagram: 'joint-loaded',
                caption: 'Additional point load at $B$',
                text: 'The point load at $B$ changes the force in $BF$. The member now pulls upwards on $B$ and is in tension. The dashed members $DH$ and $GC$ still carry no force.',
                equations: [
                    tex`\sum F_y=0:\quad F_{BF}-6=0`,
                    tension(tex`F_{BF}=6\,\mathrm{kN}`),
                ],
            },
        ],
    },
    {
        id: 'j7', week: 2, difficulty: 'Difficult', assessment: 'exam', title: 'Symmetric loads', topic: 'Method of joints',
        lesson: 'method-of-joints', source: truss,
        description: 'Six panels, each 3 m wide and 4 m high. Two 10 kN loads act at joints 5 and 9. Crossings without a circle are not joints.',
        introduction: 'Two equal loads act at joints $5$ and $9$. Only the circles mark joints. Use the method of joints and take tension as positive.',
        parts: [
            {
                question: 'Find the force in member $6$–$7$.',
                hint: 'Draw a free-body diagram of joint $7$. Which member can exert a vertical force?',
                answers: [
                    { label: '$F_{67}$', unit: force, value: 0, retry: 'No load acts at joint $7$. The other two members are horizontal.' },
                ],
                title: 'Joint $7$',
                diagram: 'joint-seven',
                caption: 'Forces at joint $7$',
                text: 'Start at joint $7$ on the dashed axis of symmetry. Both top members are horizontal. Only member $6$–$7$ can exert a vertical force.',
                equations: [
                    tex`\sum F_y=0:\quad -F_{67}=0`,
                ],
            },
            {
                question: 'Use symmetry and equilibrium at joint $6$ to find the force in member $3$–$6$.',
                hint: 'Compare the vertical components of the forces in the two diagonals at joint $6$.',
                answers: [
                    { label: '$F_{36}$', value: 0, unit: force, retry: 'At joint $6$, equal forces in the two diagonals have vertical components of the same sign. What balances them?' },
                ],
                title: 'Joint $6$',
                diagram: 'joint-six',
                text: tex`The diagonals at joint $6$ mirror each other about the dashed axis. The loading is symmetric, so $F_{36}=F_{6,11}$. Each diagonal rises $4\,\mathrm m$ over a horizontal distance of $6\,\mathrm m$. Assume tension in both.`,
                equations: [
                    tex`\sin\theta=\frac4{\sqrt{6^2+4^2}}=\frac2{\sqrt{13}}`,
                    tex`\sum F_y=0:\quad 2F_{36}\sin\theta+F_{67}=0`,
                    tex`F_{36}=F_{6,11}=0`,
                ],
            },
            {
                question: 'Find the forces in members $4$–$5$ and $3$–$4$. State whether each is in tension or compression.',
                hint: 'Start at joint $5$, then reverse the force in member $4$–$5$ at joint $4$.',
                answers: [
                    { label: '$F_{45}$', unit: force, value: -10, retry: 'The vertical member pushes upwards at joint $5$. Take compression as negative.' },
                    { label: '$F_{34}$', value: 12.5, unit: force, retry: 'At joint $4$, balance the vertical force from member $4$–$5$ with the vertical component of the diagonal.' },
                ],
                title: 'Joints $5$ and $4$',
                diagram: 'joint-four',
                caption: 'Forces at joints $5$ and $4$',
                text: 'Assume tension at joint $5$ and draw $F_{45}$ downwards. The negative result means compression. Member $4$–$5$ therefore pushes upwards on joint $5$ and downwards on joint $4$. Member $3$–$4$ pulls upwards on joint $4$.',
                equations: [
                    tex`\sum F_y\big|_5=-10-F_{45}=0`,
                    compression(tex`F_{45}=-10\,\mathrm{kN}`),
                    tex`\sum F_y\big|_4=\tfrac45F_{34}-10=0`,
                    tension(tex`F_{34}=12.5\,\mathrm{kN}`),
                ],
            },
            {
                question: 'Check vertical equilibrium at joint $4$. Find the horizontal component of the force in member $3$–$4$ and state its direction.',
                hint: 'Use the horizontal side of the $3$–$4$–$5$ direction triangle.',
                answers: [
                    { label: 'Magnitude', unit: force, value: 7.5, retry: 'Find the magnitude of the horizontal component of the force in member $3$–$4$.' },
                ],
                title: 'Check at joint $4$',
                diagram: 'components',
                caption: 'Components of $F_{34}$',
                text: 'The vertical components cancel. The diagonal pulls to the left, so the horizontal members together must exert an equal force to the right.',
                equations: [
                    tex`\sum F_y=12.5(4/5)-10=0`,
                    tex`\sum F_x=F_{46}-F_{24}-12.5(3/5)=0`,
                    tex`F_{46}-F_{24}=7.5\,\mathrm{kN}`,
                ],
            },
        ],
    },
    {
        id: 't4', week: 3, difficulty: 'Medium', assessment: 'quiz', title: 'Loss of symmetry', topic: 'Method of sections',
        lesson: 'truss-sections', source: truss,
        description: 'A pin at joint 1 and a roller at 12 support six 3 m panels. Equal downward loads now act at 5 and 7. The dashed cut crosses members 5–7, 3–6 and 4–6.',
        introduction: 'With equal loads at joints $5$ and $9$, member $3$–$6$ carries no force. Move the load at $9$ to $7$, as shown. Take tension as positive.',
        parts: [
            {
                question: 'Determine the support reactions for the new load positions.',
                hint: 'Take moments about joint $12$. How far is each load from this joint?',
                answers: [
                    { label: '$R_1$', value: 35/3, unit: force, retry: 'Measure both distances from joint $12$.' },
                    { label: '$R_{12}$', unit: force, value: 25/3, retry: 'The two vertical reactions together balance both loads.' },
                ],
                title: 'Support reactions',
                diagram: 'moved-loads',
                caption: 'Distances from joint $12$',
                text: 'The load at joint $7$ acts halfway between the supports. The other load is closer to joint $1$. The vertical reaction at $1$ is therefore larger.',
                equations: [
                    tex`\sum F_x=0:\quad R_{1x}=0`,
                    tex`\sum M_{12}=-18R_1+10(12)+10(9)=0`,
                    tex`R_1=\tfrac{35}3\,\mathrm{kN}`,
                    tex`\sum F_y=R_1+R_{12}-20=0`,
                    tex`R_{12}=\tfrac{25}3\,\mathrm{kN}`,
                ],
            },
            {
                question: 'Draw a free-body diagram of the part to the left of the cut. Use the method of sections to find the force in member $3$–$6$.',
                hint: 'Which of the three cut members can exert a vertical force?',
                answers: [
                    { label: '$F_{36}$', value: 5*Math.sqrt(13)/6, unit: force, retry: 'Use the direction triangle for member $3$–$6$. It spans two panels.' },
                ],
                title: 'Left part',
                diagram: 'cut',
                caption: 'Section and free body of the left part',
                text: 'Separate the two parts along the dashed section. Assume tension in the three cut members. Only member $3$–$6$ has a vertical component. On the left part, the diagonal pulls down and to the right. It now carries tension.',
                equations: [
                    tex`\sin\theta=\frac4{\sqrt{6^2+4^2}}=\frac2{\sqrt{13}}`,
                    tex`\sum F_y=\frac{35}{3}-10-\frac2{\sqrt{13}}F_{36}=0`,
                    tension(tex`F_{36}=\frac{5\sqrt{13}}6\approx3.00\,\mathrm{kN}`),
                ],
            },
            {
                question: 'Check the force in member $3$–$6$ using equilibrium of the right part.',
                hint: 'Reverse the direction of the force in the diagonal. Which load acts on this part?',
                compare: 'I checked vertical equilibrium on the right part.',
                title: 'Right part',
                diagram: 'right-cut',
                caption: 'Forces on the right of the cut',
                text: 'On the right part the diagonal pulls upwards. Its vertical component and the reaction at $12$ balance the load at $7$.',
                equations: [
                    tex`\sum F_y=\frac{25}3-10+\frac2{\sqrt{13}}\frac{5\sqrt{13}}6=0`,
                ],
            },
        ],
    },
    {
        id: 'm4', week: 4, difficulty: 'Medium', assessment: 'quiz', title: 'Overhanging beam', topic: 'Applied moments',
        lesson: 'applied-couple', source: quiz+', Q3',
        description: 'A pin at 0 m and a roller at 6 m support an 8 m beam. Downward point loads act at 2 m and 8 m. A clockwise applied moment acts at 4 m. A uniform line load acts on the overhang.',
        introduction: 'The pin at $A$ holds the beam down if it tends to lift. Take upward reactions and sagging moments as positive.',
        parts: [
            {
                question: 'Calculate the support reactions. Indicate their directions.',
                hint: 'The resultant of the line load on $BE$ acts at its midpoint.',
                answers: [
                    { label: '$A_y$', unit: force, value: -2, retry: 'Place the resultant of the line load at the midpoint of $BE$. A negative reaction acts downwards.' },
                    { label: '$B_y$', unit: force, value: 32, retry: 'Include the clockwise applied moment at $D$ when taking moments about $A$.' },
                ],
                title: 'Support reactions',
                diagram: 'overhang-body',
                caption: 'Resultant of the line load on $BE$',
                text: tex`The resultant of the line load is $6(2)=12\,\mathrm{kN}$ acting $7\,\mathrm m$ from $A$. Take anticlockwise moments as positive. The reaction at $A$ acts downwards and that at $B$ acts upwards.`,
                equations: [
                    tex`\sum F_x=0:\quad A_x=0`,
                    tex`\begin{aligned}\sum M_A={}&6B_y-8(2)-12\\&-12(7)-10(8)=0\end{aligned}`,
                    tex`B_y=32\,\mathrm{kN}`,
                    tex`\sum F_y=A_y+32-8-12-10=0`,
                    tex`A_y=-2\,\mathrm{kN}`,
                    tex`\begin{aligned}\sum M_B={}&2(6)+8(4)-12\\&-12(1)-10(2)=0\end{aligned}`,
                ],
            },
            {
                question: 'Find the shear force and bending moment just to the left and right of $D$.',
                hint: 'Draw a free-body diagram of the left segment for each cut. Which diagram includes the applied moment?',
                answers: [
                    { label: '$V(D^+)$', unit: force, value: -10, retry: 'Which forces to the left of the cut contribute to vertical equilibrium?' },
                    { label: '$M(D^-)$', unit: moment, value: -24, retry: 'Both downward forces on the left segment act to the left of the cut.' },
                    { label: '$M(D^+)$', unit: moment, value: -12, retry: 'Include the clockwise applied moment on the left of this cut.' },
                ],
                title: 'Cuts at $D$',
                diagram: 'couple',
                text: tex`The clockwise applied moment acts on the left segment only when the cut is to the right of $D$. The bending moment increases by $12\,\mathrm{kN\,m}$ across $D$. The shear force stays the same because there is no point load at $D$.`,
                equations: [
                    tex`\sum F_y=-2-8-V=0\quad\Rightarrow V=-10\,\mathrm{kN}`,
                    tex`\sum M_{D^-}=M(D^-)+2(4)+8(2)=0`,
                    tex`M(D^-)=-24\,\mathrm{kN\,m}`,
                    tex`\sum M_{D^+}=M(D^+)+24-12=0`,
                    tex`M(D^+)=-12\,\mathrm{kN\,m}`,
                ],
            },
            {
                question: 'Find the bending moment at $B$. How does the shear force change across the roller?',
                hint: 'Use the area under the shear force diagram to find the change in bending moment from $D$ to $B$.',
                answers: [
                    { label: '$M_B$', unit: moment, value: -32, retry: 'Start with the bending moment just to the right of $D$. Add the area under the shear force diagram up to $B$.' },
                ],
                title: 'Shear and moment diagrams',
                diagram: 'overhang-plots',
                caption: 'Jump in bending moment at $D$',
                text: tex`The shear force is $-2\,\mathrm{kN}$ from $A$ to $C$. It falls to $-10\,\mathrm{kN}$ at $C$ and rises by $32\,\mathrm{kN}$ at $B$. On the overhang, measure $s$ in metres from $B$. Plot positive bending moments on the compression side.`,
                equations: [
                    tex`M_B=-12-10(2)=-32\,\mathrm{kN\,m}`,
                    tex`V=22-6s,\qquad M=-32+22s-3s^2`,
                ],
            },
            {
                question: 'Check the shear force and bending moment at the free end $E$.',
                hint: 'Include the point load at $E$ when checking the shear force.',
                compare: 'I checked the shear force and bending moment at $E$.',
                title: 'Free end',
                diagram: 'end-plots',
                caption: 'Shear force and bending moment on $BE$',
                text: 'The shear force just inside the beam is $10\\,\\mathrm{kN}$. The tip load closes the shear force diagram at $E$. The area under the shear force diagram from $B$ to $E$ brings the bending moment back to zero.',
                equations: [
                    tex`V(E^-)-10=22-6(2)-10=0`,
                    tex`M_E=-32+\tfrac12(22+10)2=0`,
                ],
            },
        ],
    },
    {
        id: 'm7', week: 4, difficulty: 'Difficult', assessment: 'exam', title: 'Maximum bending moment', topic: 'Shear and moment diagrams',
        lesson: 'diagrams', source: beam+'(c–d)',
        description: 'Internal hinges at D and E, clockwise applied moment at B, point load halfway along DE, and a uniform line load of 5 kN/m on EG. Support reactions are supplied.',
        introduction: tex`The beam has internal hinges at $D$ and $E$. The vertical reactions are $A_y=-\tfrac{11}{6}\,\mathrm{kN}$, $C_y=\tfrac{13}{3}\,\mathrm{kN}$, $F_y=15\,\mathrm{kN}$ and $G_y=2.5\,\mathrm{kN}$. Take upward reactions and sagging moments as positive.`,
        parts: [
            {
                question: 'Find the shear force and bending moment from $A$ to $D$. What changes at $B$? Find the bending moment at $C$.',
                hint: 'What changes as you pass the applied moment at $B$?',
                answers: [
                    { label: '$M_C$', unit: moment, value: -2.5, retry: 'Include the jump in bending moment at $B$.' },
                ],
                title: 'Segment $AD$',
                diagram: 'left-plots',
                caption: 'Shear force and bending moment on $AD$',
                text: tex`Start at $M_A=0$. The clockwise applied moment increases the bending moment by $3\,\mathrm{kN\,m}$ at $B$. The shear force stays the same until the reaction at $C$ increases it to $2.5\,\mathrm{kN}$.`,
                equations: [
                    tex`M(B^-)=-\tfrac{11}6(2)=-\tfrac{11}3`,
                    tex`M(B^+)=-\tfrac{11}3+3=-\tfrac23`,
                    tex`M_C=-\tfrac23-\tfrac{11}6=-2.5\,\mathrm{kN\,m}`,
                    tex`M_D=-2.5+2.5(1)=0`,
                ],
            },
            {
                question: 'How does the shear force change between $D$ and $E$? Find the bending moment halfway between the hinges.',
                hint: 'The bending moment is zero at each hinge. Find the area under the shear force diagram over half the span.',
                answers: [
                    { label: '$M_{\\mathrm{mid}}$', unit: moment, value: 3.75, retry: 'Use the distance from $D$ to the point load.' },
                ],
                title: 'Suspended span',
                diagram: 'span-plots',
                caption: 'Shear force and bending moment on $DE$',
                text: tex`The point load reduces the shear force from $+2.5$ to $-2.5\,\mathrm{kN}$. The areas above and below the axis are equal, so the bending moment returns to zero at $E$.`,
                equations: [
                    tex`M_{\mathrm{mid}}=2.5(1.5)=3.75\,\mathrm{kN\,m}`,
                    tex`M_E=3.75-2.5(1.5)=0`,
                ],
            },
            {
                question: 'Consider $EG$. Find the bending moment at $F$ and the shear force just to its right.',
                hint: 'Find the shear force on either side of $F$. Use the area from $E$ to $F$ to find $M_F$.',
                answers: [
                    { label: '$M_F$', unit: moment, value: -5, retry: 'The shear force is negative throughout $EF$. Use the area of the trapezium.' },
                    { label: '$V(F^+)$', unit: force, value: 7.5, retry: 'Add the reaction at $F$ to the shear force just to its left.' },
                ],
                title: 'Segment $EG$',
                diagram: 'hinge-plots',
                caption: 'Signed area between $E$ and $F$',
                text: tex`The uniform line load reduces the shear force by $5\,\mathrm{kN}$ per metre. Start at $M_E=0$. The shaded area below the shear force axis gives the negative bending moment at $F$. Plot positive bending moments on the compression side.`,
                equations: [
                    tex`V(F^-)=-2.5-5(1)=-7.5\,\mathrm{kN}`,
                    tex`M_F=\tfrac12(-2.5-7.5)1=-5\,\mathrm{kN\,m}`,
                    tex`V(F^+)=-7.5+15=7.5\,\mathrm{kN}`,
                    tex`V(G^-)=7.5-5(2)=-2.5\,\mathrm{kN}`,
                    tex`V(G^+)=-2.5+2.5=0`,
                    tex`M_G=-5+\tfrac12(7.5-2.5)2=0`,
                ],
            },
            {
                question: 'Where between $F$ and $G$ is the positive bending moment greatest? Find its value.',
                hint: 'Where does the shear force change from positive to negative? Measure from $F$.',
                answers: [
                    { label: 'Distance from $F$', unit: tex`\mathrm m`, value: 1.5, retry: 'Set the shear force to zero within $FG$. Measure from the roller at $F$.' },
                    { label: 'Maximum on $FG$', unit: moment, value: .625, retry: 'Start with the negative bending moment at $F$. Add the area under the shear force diagram up to the point where the shear force is zero.' },
                ],
                title: 'Maximum bending moment on $FG$',
                diagram: 'peak-plots',
                caption: 'Zero shear force at the maximum bending moment',
                text: 'Measure $s$ in metres from $F$ towards $G$. The shear force changes from positive to negative, so the bending moment reaches a maximum. The shaded triangle gives the increase in bending moment from $F$ to this point.',
                equations: [
                    tex`V=7.5-5s=0\quad\Rightarrow s=1.5\,\mathrm m`,
                    tex`M=-5+7.5s-2.5s^2`,
                    tex`M(1.5)=-5+\tfrac12(1.5)(7.5)`,
                    tex`M(1.5)=0.625\,\mathrm{kN\,m}`,
                    tex`M(0)=-5,\qquad M(2)=0`,
                ],
            },
        ],
    },
];

const bank = [...existing,...transfer,...extension];
export const problems = practiceOrder.map(({id,week,number})=>{
    const problem = bank.find(item=>item.id===id);
    if (!problem || problem.week!==week) throw new Error('Check Practice order for '+id);
    return {...withSketch(problem),number};
});
