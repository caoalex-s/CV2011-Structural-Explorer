import type { Problem } from './problems.js';
import { compression, tension } from '../../web/truss-notation.js';

const tex=String.raw;
const kN=tex`\mathrm{kN}`;
const kNm=tex`\mathrm{kN\,m}`;
const metres=tex`\mathrm m`;
const number=(label:string,value:number,retry:string,unit=kN)=>({label,value,retry,unit});
const choose=(label:string,choices:string[],value:number,retry:string)=>({label,choices,value,retry});
const original='CV2011 · Original problem';
const sectionLoad=tex`The panels are $4\,\mathrm m$ wide. The downward point loads at $E$ and $F$ are $12$ and $6\,\mathrm{kN}$. Take tension as positive.`;
const reactions=[
    tex`\sum M_A=12D_y-12(4)-6(8)=0`,
    tex`D_y=8\,\mathrm{kN}\quad A_x=0`,
    tex`\sum F_y=A_y+8-18=0`,
    tex`A_y=10\,\mathrm{kN}`,
];

export const transfer:Problem[]=[
{
    id:'s1',week:1,difficulty: 'Easy', assessment: 'quiz',title:'Roller direction',topic:'Support conditions',lesson:'stability',
    source:original+' · Related reading in Hibbeler, 9th ed., Problem 2–15(b,c), p. 72',
    description:'Two six-metre beams with a pin at A and a central 8 kN point load. The roller at B bears on the floor in I and against a wall in II.',
    introduction:'The pin at $A$ is unchanged. The roller at $B$ bears on a smooth surface. Assume that the roller remains in contact as the motion starts.',
    parts:[
        {question:'Draw the reactions and count their unknown components in each case.',hint:'Draw the roller reaction perpendicular to its surface.',
         answers:[number('Unknowns in I',3,'Count both components at the pin.',''),number('Unknowns in II',3,'Turning the roller changes the direction of its reaction.','')],
         title:'Reactions',diagram:'s1-reactions',text:'The pin supplies two components. The roller supplies one. The roller reaction is vertical in I and horizontal in II.',
         equations:[tex`r=2+1=3\qquad D=r-3=0`]},
        {question:'Which beam is unstable? Sketch its possible motion.',hint:'Look at the lines of action of the reactions. Can any reaction resist rotation about $A$?',
         answers:[choose('Unstable beam',['I','II'],1,'Extend the reaction at $B$ back towards $A$.')],
         title:'Rotation about $A$',diagram:'s1-motion',text:'In II all three reaction lines pass through $A$. The point load can rotate the beam clockwise. At the start of this motion $B$ moves down the wall.',
         equations:[tex`\sum M_A=-8(3)=-24\,\mathrm{kN\,m}\ne0`]},
        {question:'Find both vertical reactions for the stable beam. Is it statically determinate?',hint:'Take moments about the pin.',
         answers:[number('$A_y$',4,'Use vertical equilibrium.'),number('$B_y$',4,'Use the full span as the lever arm.')],
         title:'Stable beam',diagram:'s1-solved',text:'In I the reaction at $B$ prevents rotation. The three independent equilibrium equations give all three reactions.',
         equations:[tex`\sum M_A=6B_y-8(3)=0`,tex`\sum F_y=A_y+B_y-8=0`,tex`A_y=B_y=4\,\mathrm{kN}\qquad A_x=0`]},
    ],
},
{
    id:'j1',week:2,difficulty: 'Easy', assessment: 'quiz',title:'Roof trusses',topic:'Truss classification',lesson:'classification',
    source:original+' · Related reading in Hibbeler, 9th ed., §3.2 and Problem 3–32, p. 133 (classification)',
    description:'Roof supported by parallel trusses, followed by three planar arrangements. Only circles mark joints.',
    introduction:'Purlins run along the roof and rest on successive trusses. In the three arrangements below, only circles mark joints. Each truss has a pin and a roller.',
    parts:[
        {question:'Where should the purlins bear for the truss members to carry axial force alone? What changes if a purlin bears between joints?',hint:'Isolate one member of the upper chord.',
         answers:[choose('Load position',['At a joint','Between joints'],0,'A transverse load between the ends bends the member.')],
         title:'Load path',diagram:'j1-roof',text:'The roof transfers load to the purlins and then to the truss joints. A member with forces only at its two pinned ends carries axial force. A transverse point load between the joints also causes bending.'},
        {question:'Classify each arrangement as simple, compound or complex. Explain how the first two can be assembled.',hint:'Start from a triangle. Can you add one joint and two members at a time?',
         answers:['I','II','III'].map((label,index)=>choose('Truss '+label,['Simple','Compound','Complex'],index,'Trace the triangles and identify the connections between them.')),
         title:'Assembly',diagram:'j1-families',text:'In I add one joint and two members to the first triangle. In II three links join two rigid triangles. Two links are parallel and the third is inclined. III has no triangle from which to start either construction. It is complex.'},
        {question:'For II count the members, joints and support reaction components. Is the count alone sufficient to establish stability?',hint:'Include the three links in the member count.',
         answers:[number('Members $m$',9,'Include two triangles and three links.',''),number('Joints $j$',6,'Count each circle once.',''),choose('Does the count prove stability?',['Yes','No'],1,'Consider the directions of the links and reactions.')],
         title:'Compound truss',diagram:'j1-links',text:'The three link lines are neither all parallel nor concurrent. They restrain relative motion of the two triangles. The pin and roller prevent overall motion. The stable truss is statically determinate.',
         equations:[tex`m+r-2j=9+3-2(6)=0`]},
    ],
},
{
    id:'t3',week:3,difficulty: 'Easy', assessment: 'quiz',title:'Upper chord',topic:'Method of sections',lesson:'moment-centres',
    source:original,description:'Parallel chords with three equal panels. The upper chord EF is 3 m above AD. A is pinned and D is on a roller.',
    introduction:sectionLoad,
    parts:[
        {question:'Find the vertical reactions.',hint:'Take moments about $A$.',
         answers:[number('$A_y$',10,'The larger load is nearer $A$.'),number('$D_y$',8,tex`Use lever arms of $4\,\mathrm{m}$ and $8\,\mathrm{m}$.`)],
         title:'Whole truss',diagram:'t3-body',text:'The horizontal reaction is zero because both point loads are vertical.',equations:reactions},
        {question:'Choose a section for $EF$. Draw the retained part. Which moment centre eliminates the other two cut forces?',hint:'Extend the other two cut members to their intersection.',
         compare:'I checked which cut forces pass through my moment centre.',title:'Moment centre',diagram:'t3-cut',text:'One section crosses $BC$, $BF$ and $EF$. Keep $A,B,E$. Both $BC$ and $BF$ pass through $B$, so their forces have zero moment about $B$.'},
        {question:'Find the signed force in $EF$. Check it from the opposite side.',hint:'The lever arm of the upper chord is the height of the truss.',
         answers:[number('$F_{EF}$',-40/3,'Assume tension on the left part. Taking moments about $B$ gives a negative force.')],
         title:'Upper chord force',diagram:'t3-check',text:'The load at $E$ passes through $B$. The assumed tensile force points right on the left part and left on the right part.',
         equations:[tex`\sum M_B=-10(4)-3F_{EF}=0`,compression(tex`F_{EF}=-40/3\,\mathrm{kN}`),tex`\sum M_B=8(8)-6(4)+3F_{EF}=0`]},
    ],
},
{
    id:'t5',week:3,difficulty: 'Medium', assessment: 'quiz',title:'Inclined chord',topic:'Moment centres',lesson:'inclined-members',
    source:original+' · Related reading in Hibbeler, 9th ed., Problem 3–31, p. 132',
    description:'Joint E lies 3 m above B and F lies 5 m above C. Each panel spans 4 m. A is pinned and D is on a roller.',
    introduction:sectionLoad,
    parts:[
        {question:'Calculate the support reactions. Would lowering $F$ to the level of $E$ change them?',hint:'Which dimensions enter the moment of a vertical force?',
         answers:[number('$A_y$',10,'Measure horizontally from $D$.'),number('$D_y$',8,'Measure horizontally from $A$.')],
         title:'Support reactions',diagram:'t5-body',text:'Moving $F$ vertically leaves both load lines unchanged. The reactions stay the same.',equations:reactions},
        {question:'Cut $BC$, $BF$ and $EF$. Locate the moment centre $O$ that eliminates the two chord forces. Measure $x_O$ from $A$, positive to the right.',hint:'Extend the chord lines. How far must the upper chord run horizontally to fall to the lower chord?',
         answers:[number('$x_O$',-2,'The intersection lies to the left of $A$.',metres)],
         title:'Chord intersection',diagram:'t5-extend',text:'The upper chord rises two metres over four metres. Extend it from $E$ down to the line of $BC$. Point $O$ is a construction point. There is no joint there.',
         equations:[tex`\frac{3}{4-x_O}=\frac{2}{4}`,tex`x_O=-2\,\mathrm m`]},
        {question:'Take moments about $O$ to find the signed force in $BF$.',hint:'Only the vertical component at $B$ has a moment about $O$.',
         answers:[number('$F_{BF}$',52*Math.sqrt(41)/30,'The rise of $BF$ is $5\\,\\mathrm{m}$. Its horizontal projection is $4\\,\\mathrm{m}$.')],
         title:'Diagonal force',diagram:'t5-cut',text:'Retain $A,B,E$. The vertical component of the diagonal has a lever arm of six metres about $O$.',
         equations:[tex`\sin\theta=5/\sqrt{4^2+5^2}`,tex`\sum M_O=10(2)-12(6)+6F_{BF}\sin\theta=0`,tension(tex`F_{BF}=52\sqrt{41}/30\,\mathrm{kN}`)]},
    ],
},
{
    id:'t6',week:3,difficulty: 'Difficult', assessment: 'exam',title:'K-truss',topic:'Joints and sections',lesson:'joint-and-section',
    source:original,description:'A K-truss with 4 m panels. M is halfway between B and L on the 6 m vertical. Downward point loads of 6 and 12 kN act at B and C.',
    introduction:'The vertical $BL$ is divided equally at $M$. Take tension as positive.',
    parts:[
        {question:'Calculate the reactions. Isolate joint $B$ and determine $F_{BM}$.',hint:'At joint $B$ the two lower chord members are horizontal.',
         answers:[number('$A_y$',8,'Take moments about $D$.'),number('$D_y$',10,'Use both load positions.'),number('$F_{BM}$',6,'Only $BM$ has a vertical component at $B$.')],
         title:'Joint $B$',diagram:'t6-joint',text:'Horizontal equilibrium gives $A_x=0$. At $B$ the vertical member balances the point load.',
         equations:[tex`\sum M_A=12D_y-6(4)-12(8)=0`,tex`\sum F_y=A_y+10-18=0`,tex`\sum F_y\big|_B=F_{BM}-6=0`,tension(tex`F_{BM}=6\,\mathrm{kN}`)]},
        {question:'Draw a section to find $F_{BC}$ directly. Which joint should you leave out of the retained part?',hint:'Compare the cut members with and without $M$ on the left.',
         answers:[number('$F_{BC}$',16/3,'Keep $A,B,L$. Take moments about $L$.')],
         title:'Lower chord',diagram:'t6-cut',text:'Keep $A,B,L$ and leave $M$ on the right. The forces in $LM$, $BM$ and $LK$ pass through $L$. The load at $B$ also passes through $L$.',
         equations:[tex`\sum M_L=-8(4)+6F_{BC}=0`,tension(tex`F_{BC}=16/3\,\mathrm{kN}`)]},
        {question:'Use the same retained part to find $F_{LK}$. Check the horizontal force balance.',hint:'Choose a centre on the lower chord and on the vertical through $M$.',
         answers:[number('$F_{LK}$',-16/3,'The top chord pushes left on $L$.')],
         title:'Upper chord',diagram:'t6-check',text:'Taking moments about $B$ eliminates both vertical forces and the lower chord force. The two chord forces are equal in magnitude and opposite in direction.',
         equations:[tex`\sum M_B=-8(4)-6F_{LK}=0`,compression(tex`F_{LK}=-16/3\,\mathrm{kN}`),tex`\sum F_x=16/3-16/3=0`]},
    ],
},
{
    id:'t7',week:3,difficulty: 'Difficult', assessment: 'quiz',title:'Pin and link',topic:'Compound trusses',lesson:'compound-trusses',
    source:original+' · Related problem in CV2011 AY2016/17 S1, Q1(c)',description:'Two triangles ABC and CDE meet at the pin C and are connected by BD. B and D are 4 m above the supports.',
    introduction:'The triangles share pin $C$. The point load at $C$ acts on the right part. Take tension as positive and use positive axes to the right and upwards.',
    parts:[
        {question:'Find the support reactions.',hint:'Use the complete truss before separating the triangles.',
         answers:[number('$A_y$',12,'Take moments about $E$.'),number('$E_y$',8,'The load at $B$ acts $3\\,\\mathrm{m}$ from $A$.')],
         title:'External forces',diagram:'t7-body',text:'The pin forces and the link forces are internal to the whole truss.',
         equations:[tex`\sum M_A=12E_y-8(3)-12(6)=0`,tex`E_y=8\,\mathrm{kN}\quad A_x=0`,tex`\sum F_y=A_y+8-20=0`,tex`A_y=12\,\mathrm{kN}`]},
        {question:'Separate the triangles and find the force in link $BD$.',hint:'Take moments about the common pin to eliminate both pin components.',
         answers:[number('$F_{BD}$',-12,'Draw the assumed tensile force to the right at $B$. Its lever arm is $4\\,\\mathrm{m}$.')],
         title:'Link force',diagram:'t7-cut',text:'Keep triangle $ABC$. Assume that $BD$ pulls to the right at $B$. The negative result means that the link pushes to the left.',
         equations:[tex`\sum M_C=-12(6)+8(3)-4F_{BD}=0`,compression(tex`F_{BD}=-12\,\mathrm{kN}`)]},
        {question:'Determine the force components at $C$ on the left triangle. Check equilibrium on the right.',hint:'Reverse both components at the pin. Include the point load at $C$ only once.',
         answers:[number('$C_x$',12,'Balance the horizontal link force.'),number('$C_y$',-4,'Include the reaction at $A$ and the point load at $B$.')],
         title:'Pin forces',diagram:'t7-check',text:'On the left the pin pushes right and down. On the right it pushes left and up. The right part also carries the applied point load at $C$.',
         equations:[tex`\sum F_x=C_x-12=0`,tex`\sum F_y=12-8+C_y=0`,tex`C_x=12\,\mathrm{kN}\quad C_y=-4\,\mathrm{kN}`,tex`\sum F_x=12-12=0`,tex`\sum F_y=8+4-12=0`]},
    ],
},
{
    id:'m3',week:4,difficulty: 'Medium', assessment: 'quiz',title:'Line load and point load',topic:'Section equations',lesson:'mixed-load',
    source:original+' · Related problem in CV2011 AY2016/17 S2, Q2(a)',
    description:'Pin A and roller B span 8 m. The first 4 m carry 2 kN/m. A 12 kN point load acts at 6 m.',
    introduction:'Measure $x$ from $A$ in metres. Assume constant $EI$.',
    parts:[
        {question:'Sketch the deflected beam before calculating. Mark the intervals for the section equations and predict the shapes of $V$ and $M$.',hint:'Which two stations change the loading? Replace the line load by its resultant only for the whole beam.',
         answers:[number('Intervals',3,'Mark the end of the line load and the point load.',''),number('$A_y$',9,'Take moments about $B$.'),number('$B_y$',11,'The resultant acts $2\\,\\mathrm{m}$ from $A$.')],
         title:'Reactions',diagram:'m3-body',text:'The first $4\\,\\mathrm m$ carry a total load of $8\\,\\mathrm{kN}$. Its resultant acts halfway along this length.',
         equations:[tex`\sum M_A=8B_y-8(2)-12(6)=0`,tex`B_y=11\,\mathrm{kN}\quad A_x=0`,tex`\sum F_y=A_y+11-8-12=0`,tex`A_y=9\,\mathrm{kN}`,tex`\sum M_B=8(6)+12(2)-9(8)=0`]},
        {question:'Derive $V(x)$ and $M(x)$ for each interval. What changes at $C$ and $D$?',hint:'On the first interval the line load on the retained length has magnitude $2x$.',
         answers:[number('$V(C)$',1,'Subtract the entire line load from the left reaction.'),number('$M(C)$',20,'The resultant acts $2\\,\\mathrm{m}$ to the left of $C$.',kNm)],
         title:'Section equations',diagram:'m3-cut',text:'For a cut in $AC$, vertical and moment equilibrium give the first two equations. Beyond $C$ the whole line load acts on the left part. Include the point load only beyond $D$. Use kilonewtons and metres.',
         equations:[tex`\sum F_y=9-2x-V=0`,tex`\sum M_{\rm cut}=M-9x+2x(x/2)=0`,tex`AC:\ V=9-2x,\quad M=9x-x^2`,tex`CD:\ V=1,\quad M=x+16`,tex`DB:\ V=-11,\quad M=88-11x`]},
        {question:'Where does the shear force change sign? Find the greatest bending moment and check it by superposition.',hint:'Find the change of sign of the shear force. Consider each load separately at that section.',
         answers:[number('$x$ at maximum',6,'Check the shear force on either side of $D$.',metres),number('Maximum $M$',22,'Add the two contributions at $D$.',kNm)],
         title:'Superposition',diagram:'m3-check',text:tex`At $C$ the slope of the shear force diagram changes. At $D$ the shear force jumps from positive to negative. The bending moment is continuous at both stations and reaches its maximum at $D$. The two loads separately give left reactions of $6$ and $3\,\mathrm{kN}$.`,
         equations:[tex`M_q(D)=6(6)-8(4)=4\,\mathrm{kN\,m}`,tex`M_P(D)=3(6)=18\,\mathrm{kN\,m}`,tex`M_D=4+18=22\,\mathrm{kN\,m}`]},
    ],
},
];
