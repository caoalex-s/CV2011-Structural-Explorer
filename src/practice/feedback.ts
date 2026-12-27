import type { Problem } from './problems.js';

type Answer = NonNullable<Problem['parts'][number]['answers']>[number];
type Prompt = { value:number; text:string; diagram?:string; memberSign?:boolean };
const tex=String.raw;

// Match a specific result, without claiming to know how the student got it.
// Keys are the part and field names in the form. All other errors retain
// the problem author's prompt. Never send the entered text to the renderer.
const prompts: Record<string,Prompt[]> = {
    's3(b)0': [{value:8,text:'Which end did you measure from? Use the distance between the point load and $A$.'}],
    's4(b)1': [{value:8,text:'The reaction is the hypotenuse of the force triangle. How do you combine perpendicular components?'}],
    'h6(b)0': [{value:0,text:'Check which part you kept. The upward hinge force on $HC$ acts downwards on $ABH$.'}],
    'j8(c)0': [{value:-6,text:'The reaction balances the vertical component of the diagonal. Resolve the force using the panel dimensions.'}],
    'j9(b)0': [{value:0,text:'The joint carries an external point load. Which member can balance it?',diagram:'hint-j9'}],
    't8(c)0': [{value:32/3,text:'Take moments about $F$. The point load at $E$ has a different moment arm from the reaction at $A$.'}],
    't9(b)0': [{value:20,text:'This is the magnitude of the end diagonal force. Isolate the left part and compare the two external vertical forces.'}],
    'm8(a)1': [{value:2,text:'This distance is measured from the deeper end. The question asks for the distance from $A$.'}],
    'm9(c)0': [{value:15,text:'The applied moment affects moment equilibrium. Does it enter vertical force equilibrium?',diagram:'hint-m9'}],
    'm10(c)1': [{value:12,text:'This is the support reaction. Include the line load between the support and the cut.'}],
    'm11(c)2': [{value:4,text:'Compare the peak on $HC$ with the moment under the point load on $AB$.'}],
    'l2(a)0': [{value:4,text:'This is the full bay width. Where does the strip for $A$ end?',diagram:'hint-l2'}],
    'l2(a)1': [{value:2,text:'The two dashed lines bound the strip for $B$. Include the slab on both sides of the beam.',diagram:'hint-l2'}],
    'l2(b)0': [{value:5,text:tex`The surface load is in $\mathrm{kN/m^2}$. Use $w_A=p b_A$ to find the line load.`}],
    'l2(c)0': [{value:40,text:'This is the sum of the line loads. What length does each load act over? Use $W=(w_A+w_B+w_C)L$.'}],
    's1(a)1': [{value:2,text:'A smooth wall still exerts a reaction. Draw its direction perpendicular to the wall.'}],
    's1(b)0': [{value:0,text:tex`Consider rotation about $A$. Which roller reaction has no moment about the pin?`,diagram:'hint-s1'}],
    'h5(a)0': [{value:5,text:tex`Both hinges support the span. Write $\sum M_E=0$ for $DE$ alone.`,diagram:'hint-h5'}],
    'h5(b)1': [{value:10/3,text:tex`Include the clockwise applied moment at $B$ in $\sum M_A=0$. It has units of $\mathrm{kN\,m}$.`}],
    'j1(a)0': [{value:1,text:'Isolate the upper chord between two pins. A transverse load between them produces bending. Where can you apply it to keep the member in axial force alone?',diagram:'j1-roof'}],
    'j1(c)0': [{value:6,text:'The two triangles have six members in total. Which members join one triangle to the other?',diagram:'j1-connection'}],
    's2(a)0': [{value:4,text:'Count the reaction components as well as the member forces. Each arrow represents one reaction component.',diagram:'hint-s2'}],
    's2(c)0': [{value:3,text:tex`The count is the same in both trusses. Isolate joint $D$ in II. Which force could balance $P$ in $\sum F_y=0$?`}],
    'j3(a)0': [{value:12,text:tex`The point load acts at $F$. Isolate $B$ and write $\sum F_y=0$ using only the forces on that joint.`,diagram:'hint-j3'}],
    'j3(c)0': [{value:0,text:tex`The new load acts directly on $B$. The two horizontal members cannot balance it. Write $\sum F_y=0$ again.`,diagram:'hint-j3'}],
    'j7(c)1': [{value:10,text:tex`The vertical component is $F_{34}(4/5)$. Which side represents the full force?`,diagram:'hint-j7'}],
    'j7(d)0': [{value:10,text:tex`For the horizontal component, use the horizontal leg of the triangle, $|F_{34}|(3/5)$.`,diagram:'hint-j7'}],
    't3(c)0': [{value:0,text:tex`Take moments about $B$. The two other cut forces pass through $B$. What balances the moment of $A_y$?`,diagram:'hint-t3'}],
    't4(b)0': [{value:0,text:'Moving the load from joint $9$ to $7$ breaks the symmetry. Which part of the vertical load must the diagonal carry?'},
        {value:5/3,text:tex`This is the vertical component. Use the ratio of the rise to the inclined length to recover $F_{36}$.`,diagram:'hint-t4'}],
    't5(b)0': [{value:2,text:'The distance is right. The coordinate is measured from $A$, positive to the right. Is $O$ to the left or the right?',diagram:'hint-t5'},
        {value:6,text:'The horizontal distance from $E$ to $O$ starts above $B$. The coordinate starts at $A$. Locate both origins.'}],
    't5(c)0': [{value:52/6,text:tex`The moment equation gives the vertical component at $B$. Use $F_y=F_{BF}\sin\theta$ and the rise of $BF$.`}],
    't6(a)2': [{value:0,text:tex`Joint $B$ carries a point load. Which member can supply the vertical force in $\sum F_y=0$?`,diagram:'hint-t6'}],
    't6(b)0': [{value:32/3,text:'Measure the perpendicular distance from $L$ to the line of $BC$. Does the half-height or the full height enter the moment equation?'}],
    't7(c)1': [{value:8,text:tex`The load at $C$ acts on the right part. For the left part, use $\sum F_y=A_y-8+C_y=0$.`}],
    'm3(a)0': [{value:2,text:'A new interval begins where the line load ends and another where the point load acts. Mark both stations.'}],
    'm3(c)1': [{value:18,text:'This is the contribution from the point load alone. Add the bending moment from the line load at the same section.'},
        {value:20,text:'At $C$ the shear force is still positive. Where does it change sign?'}],
    'm4(a)1': [{value:30,text:tex`In $\sum M_A=0$, include the clockwise applied moment at $D$ as well as the moments of the forces.`}],
    'm4(b)2': [{value:-24,text:tex`An applied moment changes $M$ across $D$. Draw the two cut faces and use $\sum M_D=0$.`,diagram:'couple'},
        {value:-36,text:'Check the sense of the clockwise applied moment and the positive bending moment on each cut face.',diagram:'couple'}],
    'm7(b)0': [{value:0,text:'The hinges are at $D$ and $E$. Is there a hinge at the midpoint?',diagram:'hint-m7'}],
    'm7(d)0': [{value:.5,text:'Which support did you measure from? The distance starts at $F$ and increases towards $G$.'}],
    'm7(d)1': [{value:5,text:tex`The largest $|M|$ on the beam occurs at $F$. Find the positive maximum inside $FG$ where $V=0$.`},
        {value:3.75,text:'This is the peak on $DE$. On $FG$, find the section where the shear force changes sign.'},
        {value:5.625,text:tex`The area under the shear force diagram gives $\Delta M$. Add the signed bending moment at $F$.`}],
};

export function feedbackFor(id:string, name:string, answer:Answer) {
    const key=id+name;
    const choices=[...(prompts[key]??[])];
    if (answer.choices || !answer.value || choices.some(choice=>choice.value===-answer.value)) return choices;
    const label=answer.label;
    let text='The magnitude is correct. Check the sign against the positive direction in your free-body diagram.';
    if (label.startsWith('$F_{')) {
        choices.push({value:-answer.value,memberSign:true,
            text:'The magnitude is correct. Draw the member force away from the joint. Does equilibrium require a pull or a push?'});
        return choices;
    } else if (label.startsWith('$M') || label.startsWith('Maximum')) {
        text='The magnitude is correct. Sketch the bent beam. Sagging gives positive bending moment and hogging gives negative bending moment.';
    } else if (label.startsWith('$V')) {
        text=tex`The magnitude is correct. For the left part, draw positive shear downwards at the cut and write $\sum F_y=0$.`;
    } else if (label.includes('_y') || label.startsWith('$R_')) {
        text=tex`The magnitude is correct. Take upwards as positive. Which direction satisfies $\sum F_y=0$ on your free body?`;
    } else if (label==='Magnitude' || id==='l2' || !answer.unit || label.startsWith('Distance')) {
        text='Check the sign. This entry asks for a positive quantity.';
    }
    choices.push({value:-answer.value,text});
    return choices;
}
