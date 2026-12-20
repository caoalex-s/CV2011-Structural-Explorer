import type { WorkedExample } from './curriculum.js';
import { rigidParts } from './week01-stability.js';
import { weekOneModels, type WeekOneId } from './week01-models.js';

// The reference calculation and the interactive drawing start from the same
// geometry. The explanation below applies to the original worksheet case only.
function study(id: WeekOneId, title: string, problem: string, task: string, reasoning: string,
    steps: WorkedExample['steps'] = []): WorkedExample {
    const { n, external, hinges, r, D } = rigidParts(weekOneModels[id]())!;
    const sandbox = { id, task, anchor: id };
    // Problem 1 introduces the unknowns before Section 1.3 defines D.
    if (id === 'week01-frame' || id === 'week01-hinged-frame') {
        return { title, problem, sandbox, steps: [
            { title: 'Rigid parts and unknowns', text: reasoning,
                equations: [String.raw`n=${n},\qquad r=${hinges.length ? '3+2+2' : '2+1'}=${r}.`] },
        ] };
    }
    return {
        title, problem, sandbox,
        steps: [{
            title: 'Rigid parts and unknowns',
            text: hinges.length
                ? String.raw`The supports supply $${external}$ reaction components. Each internal hinge transmits two force components. The equal and opposite forces on the two free bodies contribute one unknown per direction.`
                : String.raw`The structure forms one rigid part. The $${external}$ unknowns are the reaction components at the supports.`,
            equations: [String.raw`n=${n},\quad r=${external}${hinges.length ? '+2(' + hinges.length + ')' : ''},\quad D=${r}-3(${n})=${D}.`],
        }, { title: 'Stability and static determinacy', text: reasoning }, ...steps],
    };
}

// Problem 5 names each unknown in the same step as the count. Reaction
// calculations are optional and follow the classification in the lesson.
function compoundStudy(id: 'week01-compound-a' | 'week01-compound-b', title: string,
    problem: string, task: string, reasoning: string, unknowns: string): WorkedExample {
    const { n, external, hinges, r, D } = rigidParts(weekOneModels[id]())!;
    return { title, problem, sandbox: { id, task, anchor: id }, steps: [
        { title: 'Rigid parts and unknowns', text: unknowns,
            equations: [String.raw`n=${n},\quad r=${external}+2(${hinges.length})=${r}.`,
                String.raw`D=${r}-3(${n})=${D}.`] },
        { title: 'Stability and static determinacy', text: reasoning },
    ] };
}

export const weekOneCases = [
    study('week01-frame', '1(b) · Rigid portal',
        'Draw the free body of the portal with a pin at $A$ and a roller at $B$. How many rigid parts does the frame contain?',
        'Do the corners allow the beam to rotate relative to the columns?',
        'The two rigid corners keep the three members together as one rigid part. The pin at $A$ supplies $A_x$ and $A_y$. The roller at $B$ supplies $B_y$.'),
    study('week01-hinged-frame', '1(c) · Portal with an internal hinge',
        'Separate the frame at $H$. Which forces appear on both free bodies?',
        'The fixed base at $A$ supplies a moment. Can the hinge at $H$ transmit a moment?',
        'Separate the two parts at $H$. The fixed base supplies $A_x$, $A_y$ and $M_A$, and the pin supplies $B_x$ and $B_y$. Each force at the hinge acts in opposite directions on the two parts. The four arrows therefore represent only two unknowns, $H_x$ and $H_y$.'),
    study('week01-bracket', '2(b) · Rigid canopy',
        'A column fixed at $A$ supports a canopy. The connection at $H$ is rigid. Can the roof rotate independently of the column?',
        'Which angle would have to change for the roof to rotate while the column remains stationary?',
        'The fixed base prevents both translations and rotation of the column. The rigid elbow maintains the angle between the column and roof. The canopy is stable and statically determinate.'),
    study('week01-hinged-canopy', '2(b) · Hinged canopy',
        'Replace the rigid elbow by a hinge at $H$. Sketch a possible movement of the roof.',
        'The column holds $H$ in position. What prevents the roof from rotating about $H$?',
        'The hinge transmits horizontal and vertical forces and permits relative rotation. The roof can rotate about $H$ while the column remains stationary. This mechanism makes the canopy unstable.'),
    study('week01-two-rollers', '3(a) · Two rollers',
        'Draw the reactions and identify a possible rigid-body motion.',
        'Both reactions are vertical. Which translation can they prevent?',
        'The reactions $A_y$ and $B_y$ prevent vertical translation and rotation. The beam can translate horizontally without moving either support vertically. It is unstable.'),
    study('week01-pin-roller', '3(b) · Pin and roller',
        'Compare the pin and roller with the three rollers in Problem 3(d). Which reaction prevents horizontal translation?',
        'Consider rotation of the whole beam about $A$. What movement would occur at $B$?',
        'The reactions $A_x$ and $A_y$ prevent both translations at the pin. Rotation about $A$ would move $B$ vertically, which the roller prevents. The beam is stable and statically determinate.'),
    study('week01-propped', '3(c) · Fixed end and roller',
        'The left end is fixed and the right end rests on a roller. Which restraint could be removed without introducing a free motion?',
        'Consider the cantilever after removing the roller at $B$.',
        'The fixed end supplies $A_x$, $A_y$ and $M_A$. These three reactions prevent all three rigid-body motions. The roller adds one vertical reaction. The beam is stable and statically indeterminate to degree one. The additional condition is zero vertical deflection at $B$.'),
    study('week01-three-rollers', '3(d) · Three rollers',
        'All three rollers act on a continuous beam. Does the middle support change the number of rigid parts?',
        'Compare the directions of the reactions with those in Problem 3(b).',
        'The beam remains continuous over $C$. The reactions $A_y$, $C_y$ and $B_y$ are all vertical, allowing horizontal translation. The beam is unstable even though the count $D=0$.'),
    study('week01-portal', '4(a) · Two pins and rigid corners',
        'Both bases are pinned. Can the columns rotate independently?',
        'A rigid corner maintains the angle between the beam and the column.',
        'The two pins fix the positions of two distinct points on one rigid part. The portal is stable. Four support reactions and three equilibrium equations make it statically indeterminate to degree one.'),
    study('week01-hinged-portal', '4(b) · Two pins and a hinge',
        'Insert an internal hinge at $H$. Can both parts rotate about their bases while keeping the hinge together?',
        'Each part would move $H$ perpendicular to the line from its base to $H$. Compare the two directions.',
        'The lines $AH$ and $BH$ have different directions. The only motion of $H$ perpendicular to both lines is zero. The frame is stable and statically determinate.'),
    study('week01-sway', '4(c) · Pin, roller, and hinge',
        'Replace the pin at $B$ by a roller. Sketch a possible movement of the frame.',
        'As the left part rotates about $A$, can the right base move to accommodate the motion of $H$?',
        'The roller at $B$ permits horizontal translation. The two parts can rotate while maintaining the connection at $H$. The resulting mechanism makes the portal unstable.'),
    compoundStudy('week01-compound-a', '5(a) · Hinges at D and E',
        'Why do we separate the beam at $D$ and $E$ but keep it continuous across $C$ and $F$?',
        'Which supports prevent each end portion from rotating? What restrains horizontal translation?',
        'The pin at $A$ prevents translation and the roller at $C$ prevents rotation of $AD$ about $A$. Hence $D$ cannot move. The rollers at $F$ and $G$ prevent vertical translation and rotation of $EG$, but on its own $EG$ could still slide horizontally. Can $E$ move horizontally when we connect $DE$? The distance between $D$ and $E$ must remain constant. Since $D$ cannot move and $E$ cannot move vertically, $DE$ prevents this sliding. Both ends of $DE$ are now restrained against translation. The beam is stable and, since $D=0$, statically determinate.',
        'The beam continues across $C$ and $F$. The rollers allow the beam to rotate at these supports, but the portions on either side rotate together. Separating the beam at $D$ and $E$ gives three rigid parts $AD$, $DE$ and $EG$. The supports supply $A_x,A_y,C_y,F_y$ and $G_y$. At each hinge, the two opposing arrows in each direction represent one unknown. The two hinges therefore add $D_x,D_y,E_x$ and $E_y$.'),
    compoundStudy('week01-compound-b', '5(b) · Hinges at C and E',
        'If you place the 20 kN force at $C$ on $AC$, what should you draw at $C$ on $CE$?',
        'Start at the fixed end $F$. Which point on the middle part is now restrained?',
        'The fixed support at $F$ holds $EF$ in place. Hence $E$ cannot move, although $CE$ can rotate relative to $EF$ at the hinge. The roller at $D$ prevents this rotation of $CE$ about $E$. This fixes the position of $C$, and the roller at $B$ prevents rotation of $AC$ about $C$. The beam is stable and, since $D=0$, statically determinate.',
        'Separate the beam at $C$ and $E$ to obtain $AC$, $CE$ and $EF$. The supports supply $B_y,D_y,F_x,F_y$ and $M_F$. The hinges add $C_x,C_y,E_x$ and $E_y$. Include the 20 kN force at $C$ on $AC$ only. On $CE$, reverse the arrows for $C_x$ and $C_y$. When we put the two parts together, the hinge forces cancel and the applied 20 kN force remains.'),
    study('week01-reactions', 'Worked example · Reactions of a 6 m beam',
        'A 12 kN force acts downwards at $C$, 2 m from $A$ on a 6 m span. Which support carries the larger vertical reaction? Draw the free body and take moments about $A$.',
        'Taking moments about $A$ eliminates both components of the pin reaction.',
        'The pin fixes the position of $A$ and the roller prevents rotation about $A$. The beam is stable and statically determinate.',
        [{ title: 'Moments about A', text: 'Replace the pin by $A_x$ and $A_y$ and the roller by $B_y$. The 12 kN force at $C$ produces a clockwise moment about $A$. The reaction $B_y$ acts 6 m from $A$.',
            equations: [String.raw`\sum M_A=6B_y-12(2)=0,\quad B_y=4\,\mathrm{kN}.`] },
        { title: 'Force equilibrium', text: 'The two vertical reactions balance the 12 kN load. No applied force acts horizontally.',
            equations: [String.raw`\sum F_y=A_y+4-12=0,\quad A_y=8\,\mathrm{kN}.`,
                String.raw`\sum F_x=A_x=0.`] },
        { title: 'Independent check', text: 'The reaction at $A$ is twice the reaction at $B$. The load is twice as far from $B$ as it is from $A$. Taking moments about $B$ checks the reaction at $A$.',
            equations: [String.raw`\sum M_B=12(4)-8(6)=0.`] }]),
    study('week01-overhang', '6 · Overhanging beam',
        'The roller at $B$ is 6 m from $A$. The 8 kN and 4 kN forces act 3 m and 9 m from $A$, respectively. Find the reactions by taking moments about $A$ first. Check your answer by taking moments about $B$.',
        'The lever arm of the 4 kN force about $A$ includes the overhang. Which direction does this force turn the beam about $B$?',
        'The beam continues across the roller at $B$. The pin at $A$ restrains translation and the roller 6 m away prevents rotation about $A$. The beam is stable and statically determinate.',
        [{ title: 'Moments about A', text: 'Both applied forces produce clockwise moments about $A$. The upward reaction $B_y$ produces an anticlockwise moment.',
            equations: [String.raw`\sum M_A=6B_y-8(3)-4(9)=0,\quad B_y=10\,\mathrm{kN}.`] },
        { title: 'Force equilibrium', text: 'The applied forces have no horizontal component. The vertical reactions together carry the full 12 kN.',
            equations: [String.raw`\sum F_y=A_y+10-8-4=0,\quad A_y=2\,\mathrm{kN}.`,
                String.raw`\sum F_x=A_x=0.`] },
        { title: 'Moments about B', text: 'The two forces now act on opposite sides of $B$. Their moments have opposite signs.',
            equations: [String.raw`\sum M_B=-2(6)+8(3)-4(3)=0.`] }]),
    study('week01-four-hinges', '7 · Four internal hinges',
        'Separate the beam at $B$, $D$, $G$, and $H$. Assume each roller restrains vertical movement in either direction.',
        'Which part has two separated rollers? Trace the horizontal restraint from the fixed end.',
        'The fixed end holds $H$. The rollers at $E$ and $F$ prevent vertical translation and rotation of $DG$, while $GH$ restrains it horizontally. The supports at $C$ and $A$ then restrain the two parts to the left in succession. The beam is stable and statically determinate under the stated contact assumption.'),
    study('week01-three-hinges', '8 · Three internal hinges',
        'The bases at $A$ and $D$ are fixed. Can the upper parts move while the hinges at $E$, $F$, and $G$ remain connected?',
        'Compare the directions of $EF$ and $GF$. Which direction of motion at $F$ would each part permit?',
        'The fixed lower columns hold $E$ and $G$ in position. The lines $EF$ and $GF$ are not collinear. The hinge at $F$ cannot move perpendicular to both lines at once. The frame is stable and statically determinate.'),
    study('week01-side-frame', '9 · Hinged side frame',
        'Only the end of $FG$ is hinged at $G$. How many rigid parts meet at $G$?',
        'Follow the continuous column from $A$ to $C$ through $G$.',
        'The pin at $B$ and the roller at $A$ restrain the main portal. The column $AC$ remains continuous at $G$. The side frame $EFG$ can only rotate about $G$, and the roller at $E$ prevents this rotation. The assembly is stable and statically determinate.'),
    study('week01-corner', '10 · Corner hinge',
        'Separate the portal at $D$. Which horizontal force belongs to each free body?',
        'Keep $AC$ and $CD$ together. Reverse both hinge force arrows on the second free body.',
        'The rigid corner at $C$ leaves two parts, $ACD$ and $DB$. The base pins restrain $A$ and $B$. The lines $AD$ and $BD$ are not collinear, which prevents a free motion at $D$. The frame is stable and statically determinate. Each column carries its own 20 kN force. The pin reactions are $A_x,A_y,B_x,B_y$. At $D$ the forces $D_x$ and $D_y$ on $ACD$ reverse direction on $DB$.'),
];
