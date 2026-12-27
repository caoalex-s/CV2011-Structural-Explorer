import { analyse, evaluateSection, position } from '../../web/engine.js';
import { practiceBeamModel, practiceTrussModel } from '../../web/practice-models.js';
import { courseColors, forceSymbol, horizontalDimension, momentSymbol, openJoint, supportSymbol, symbolLabel } from '../../web/symbols.js';

const { member, force, ink, muted, reaction } = courseColors;
const ochre = '#87610d';
const path = (d: string, color = member, width = 3, fill = 'none') =>
    `<path d="${d}" stroke="${color}" stroke-width="${width}" fill="${fill}"/>`;
const label = (x:number, y:number, text:string, color = ink) =>
    `<text x="${x}" y="${y}" text-anchor="middle" fill="${color}">${symbolLabel(text)}</text>`;
const arrow = (x:number, y:number, fx:number, fy:number, length=42, color=force, away=false) =>
    forceSymbol(x,y,fx,fy,color,'',length,5,away);
const pin = (x:number,y:number) => supportSymbol('pin',x,y);
const roller = (x:number,y:number) => supportSymbol('roller',x,y);
const repeat = (n:number, draw:(i:number)=>string) => Array.from({length:n},(_,i)=>draw(i)).join('');
const svg = (body:string,height:number,width=660) =>
    `<svg class="${width>=600?'broad':width>=480?'medium':'compact'}${height>600?' stacked-plot':''}" viewBox="0 0 ${width+6} ${height+10}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" font-size="19"><g transform="translate(3 5)">${body}</g></svg>`;

function distributed(start:number,end:number,y:number,text:string,labelX=(start+end)/2) {
    const intervals = Math.max(2,Math.round((end-start)/24));
    return path(`M${start} ${y-47}H${end}`,force,1.5)
        + repeat(intervals+1,i=>arrow(start+(end-start)*i/intervals,y,0,-1))
        + label(labelX,y-58,text,force);
}

const accent = '#96513b';
const guide = (d:string, color=muted) =>
    `<path d="${d}" stroke="${color}" stroke-width="1.5" stroke-dasharray="6 5" fill="none"/>`;
const highlight = (x:number,y:number,r=17) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${accent}" stroke-width="2.5"/>`;

// Oblique projection of the same 8 m by 6 m floor in both views. The
// bearing lines stay fixed when the slab is raised to reveal the beams.
function floorView(lifted:boolean) {
    const lift=lifted?84:0;
    const point=(x:number,y:number,z:number) => `${40+44*x+17*y},${224-16*y-z}`;
    const face=(vertices:string[],fill:string,stroke=member) =>
        path('M'+vertices.join('L')+'Z',stroke,1.3,fill);
    const beams=repeat(3,i=>{
        const x=4*i;
        const l=x-.14, r=x+.14;
        return face([point(r,0,0),point(r,6,0),point(r,6,-30),point(r,0,-30)],'#38566b')
            +face([point(l,0,0),point(r,0,0),point(r,6,0),point(l,6,0)],'#7e96a5')
            +face([point(l,0,0),point(r,0,0),point(r,0,-30),point(l,0,-30)],member)
            +label(40+44*x,281,'ABC'[i],member);
    });
    const top=lift+12;
    const slab=face([point(0,0,lift),point(8,0,lift),point(8,0,top),point(0,0,top)],'#c5d3d3')
        +face([point(8,0,lift),point(8,6,lift),point(8,6,top),point(8,0,top)],'#9fb4b8')
        +face([point(0,0,top),point(8,0,top),point(8,6,top),point(0,6,top)],lifted?'#f8edcd':'#e8f0f0')
        +(lifted?face([point(2,0,top),point(6,0,top),point(6,6,top),point(2,6,top)],'#c9e4de',force):'');
    const bearings=repeat(3,i=>guide('M'+point(4*i,0,top)+'L'+point(4*i,6,top),member)
        +(lifted?guide('M'+point(4*i,0,lift)+'L'+point(4*i,0,0)):''));
    const loading=label(267,55,'5 kN/m²',force)+repeat(3,j=>repeat(4,i=>
        arrow(40+44*(1+i*2)+17*(1+2*j),212-16*(1+2*j),0,-1,39)));
    const sizes=horizontalDimension(40,216,321,'4 m')+horizontalDimension(216,392,321,'4 m')
        +path('M423 261l102 -96 M417 255l12 12 M519 159l12 12',muted,1.3)
        +'<g transform="translate(497 233) rotate(-43.26)">'+label(0,0,'6 m',muted)+'</g>';
    return svg(beams+slab+bearings+(lifted?'':loading+sizes),lifted?294:337,540);
}

function stripPlan() {
    return svg(path('M55 44H391V296H55Z',muted,1.3,'#f8edcd')
        +path('M139 44H307V296H139Z',force,1,'#c9e4de')
        +repeat(3,i=>path(`M${55+i*168} 44v252`,member,5)+label(55+i*168,31,'ABC'[i]))
        +path('M403 44h12V296h-12 M415 44h6 M415 296h6',muted,1)+label(449,178,'6 m')
        +dimensionChain([55,139,307,391],335,['2','4','2']),352,480);
}

// Keep the two configurations at one scale. Each panel can move to its
// own row on a phone without shrinking the joint and component labels.
function pair(left:string,right:string) {
    return '<div class="diagram-pair">'+left+right+'</div>';
}

function mechanism(showMotion=false) {
    const truss=(flat:boolean)=>{
        const y=flat?178:143;
        return svg('<g transform="translate(43 0)">'
          +pin(0,178)+roller(232,178)+supportSymbol('roller',190,45,-90)
          +path(`M0 178L190 45L232 178L116 ${y}Z`)
          +openJoint(0,178)+openJoint(232,178)+openJoint(190,45)+openJoint(116,y)
          +label(-15,169,'A')+label(247,169,'B')+label(184,29,'C')+label(showMotion && flat?94:116,y+27,'D')
          +label(116,showMotion?265:238,flat?'II':'I',muted)
          +(showMotion?highlight(116,y,12)+(flat?arrow(116,y,0,-1,53,accent,true):''):'')
          +'</g>',showMotion?278:251,320);
    };
    return pair(truss(false),truss(true));
}

function jointD() {
    const forces=(flat:boolean)=>{
        const rise=flat?0:35;
        const length=Math.hypot(116,rise)-5;
        return svg(openJoint(165,110)+label(145,98,'D')
            + arrow(165,110,0,-1,61)+label(165,28,'P',force)
            + arrow(165,110,116,rise,length)+label(63,86,'F_AD',force)
            + arrow(165,110,-116,rise,length)+label(267,86,'F_DB',force)
            +(flat ? label(165,155,'Y = 0',accent)
                : guide('M49 110H281')+arrow(49,105,0,1,35,accent)+arrow(281,105,0,1,35,accent)
                +label(30,140,'Y',accent)+label(300,140,'Y',accent))
            +label(165,189,flat?'II':'I',muted),201,330);
    };
    return pair(forces(false),forces(true));
}

// Dashed members have zero axial force for this loading only.
function panelTruss(state:'given'|'initial'|'added'='given') {
    const added=state==='added';
    const zero = state==='given'?'':[195,330,465].map(x=>
        x===195 && added ? path('M195 79V200',force,5) :
        path('M'+x+' 79V200','#fff',7)+guide('M'+x+' 79V200',accent)
        +label(x+18,147,'0',accent)).join('');
    const bars=path('M60 207H600L465 72H195L60 207 M195 207V72L330 207L465 72V207 M330 72V207');
    return svg(pin(60,207)+roller(600,207)+bars+zero
       +repeat(5,i=>openJoint(60+i*135,207)+label(60+i*135+(i===1&&added?-21:0), i===0||i===4?190:235,'ABCDE'[i]))
       +repeat(3,i=>openJoint(195+i*135,72)+label(175+i*135,61,'FGH'[i]))
       +arrow(195,72,0,-1)+arrow(465,72,0,-1)+label(195,22,'12 kN',force)+label(465,22,'8 kN',force)
       +(added?arrow(195,207,0,-1,54,force,true)+label(255,261,'6 kN',force):'')
       +(state!=='given'?'':horizontalDimension(60,600,270,'4 × 3 m')+label(591,117,'3 m',muted)
       +path('M542 72H628V207H618 M622 72h12 M622 207h12',muted,1)),state==='initial'?249:285);
}

// The crossing of the long diagonal with a vertical has no joint.
const numberedBars = 'M55 205H595L505 85H145Z M145 205V85L235 205V85 M145 85L325 205V85 M325 205L505 85V205 M505 85L415 205V85';
const lowerJoints=[1,2,4,6,8,10,12];
const upperJoints=[3,5,7,9,11];

function numberedTruss(moved:boolean,focus:number[]=[]) {
    const second=moved?325:415;
    const locator=focus.length>0;
    const joints=(numbers:number[],y:number)=>numbers.map((n,i)=>{
        const x=55+90*(i+(y===85?1:0));
        const selected=focus.includes(n);
        const mark=selected?highlight(x,y,14):'';
        const name=locator&&!selected?'':label(x+(n===1?-19:n===12?21:y===85?-19:0),
            y===85?65:n===1||n===12?194:selected?245:238,String(n),selected?accent:ink);
        return openJoint(x,y)+mark+name;
    }).join('');
    const axis=locator?guide('M325 32V207'):'';
    const measures=horizontalDimension(55,595,274,'6 × 3 m')
        +path('M519 85H631V205H621 M625 85h12 M625 205h12',muted,1)+label(600,139,'4 m',muted);
    const targets=focus.includes(6)?path('M145 85L325 205L505 85',force,5)
        : focus.includes(7)?path('M325 85V205',force,5)
        : focus.includes(4)?path('M145 85L235 205V85',force,5):'';
    return svg(pin(55,205)+roller(595,205)+axis+path(numberedBars)+targets
      +joints(lowerJoints,205)+joints(upperJoints,85)
      +arrow(235,85,0,-1,48)+arrow(second,85,0,-1,48)
      +label(235,24,'10 kN',force)+label(second,24,'10 kN',force)
      +(locator?'':measures)+(moved?guide('M280 51V239',accent):''),locator?260:290);
}

// Same joints and loading scale. Leave a gap across the actual section
// to show which three cut forces belong on each retained free body.
function splitTruss() {
    const half=(right:boolean)=>{
        const top=right?[7,9,11]:[3,5], bottom=right?[6,8,10,12]:[1,2,4];
        const geometry=right?'M280 85H505L595 205H280 M280 175L325 205V85 M325 205L505 85V205 M505 85L415 205V85'
            :'M280 85H145L55 205H280 M145 205V85L235 205V85 M145 85L280 175';
        const nodes=top.map(n=>openJoint(145+90*upperJoints.indexOf(n),85)).join('')
            +bottom.map(n=>openJoint(55+90*lowerJoints.indexOf(n),205)).join('');
        const x=right?325:235;
        return `<g transform="translate(${right?58:-37} 0)">`
            +path(geometry)+path(right?'M280 175L325 205':'M145 85L280 175',force,5)+nodes
            +arrow(x,85,0,-1,44)+label(x,25,'10 kN',force)
            +label(x+(right?18:-18),73,right?'7':'5')
            +label(x,234,right?'6':'4')+(right?'':label(127,71,'3'))
            +guide('M280 54V230',accent)
            +(right?roller(595,205):pin(55,205))+'</g>';
    };
    return svg('<g transform="translate(11 0)">'+half(false)+half(true)+'</g>',251,696);
}

function diagonalComparison(moved:boolean) {
    const x=moved?325:415;
    return svg(path(numberedBars)+pin(55,205)+roller(595,205)
        +path('M145 85L325 205',moved?force:'#fff',6)
        +(moved?'':path('M235 85V205')+guide('M145 85L325 205',accent))
        +lowerJoints.map((n,i)=>openJoint(55+i*90,205)).join('')
        +upperJoints.map((n,i)=>openJoint(145+i*90,85)).join('')
        +arrow(235,85,0,-1,48)+arrow(x,85,0,-1,48)
        +label(235,24,'10 kN',force)+label(x,24,'10 kN',force)
        +label(127,71,'3')+label(216,71,'5')+label(306,71,'7')+label(396,71,'9')
        +label(325,236,'6')+label(325,276,moved?'F_36 ≈ 3.00 kN':'F_36 = 0',moved?force:accent),294);
}

function beamDrawing(compound:boolean, heavy:boolean, dimensioned:boolean) {
    const y=100;
    const points=compound?[50,162,218,274,442,498,610]:[50,190,330,470,610];
    const names=compound?'ABCDEFG':'ACDBE';
    const dimensions=compound?['2','1','1','1.5','1.5','1','2']:['2','2','2','2'];
    const stations=compound?[50,162,218,274,358,442,498,610]:points;
    const loads=compound
        ? momentSymbol(162,y,-1,force,'',24)+label(146,48,'3 kN m',force)
          +openJoint(274,y,6)+openJoint(442,y,6)+arrow(358,y,0,-1)+label(358,42,'5 kN',force)
          +distributed(442,610,y-3,heavy?'5 kN/m':'2 kN/m')
        : momentSymbol(330,y,-1,force,'',24)+label(330,48,'12 kN m',force)
          +arrow(190,y,0,-1)+label(190,42,'8 kN',force)
          +distributed(470,610,y,'6 kN/m')+arrow(610,y,0,-1,43,force,true)+label(563,142,'10 kN',force);
    return pin(50,y)+(compound?roller(218,y)+roller(498,y)+roller(610,y):roller(470,y))
        +path('M50 100H610',member,4)+loads
        +points.map((p,i)=>label(!compound&&i===4?p+20:p,(compound?[83,149,83,127,127,149,149]:[83,127,149,149,127])[i],names[i])).join('')
        +(dimensioned?dimensions.map((d,i)=>horizontalDimension(stations[i],stations[i+1],191,d+' m')).join(''):'');
}

function separated() {
    const up=(x:number)=>arrow(x,88,0,1,46,reaction);
    const down=(x:number)=>arrow(x,232,0,-1,46,reaction,true);
    const sides=path('M45 232H265 M430 232H595',member,4)
        +pin(45,232)+roller(210,232)+roller(485,232)+roller(595,232)
        +momentSymbol(155,232,-1,force,'',22)+label(155,183,'3 kN m',force)
        +distributed(430,595,232,'2 kN/m')
        +label(45,214,'A')+label(155,281,'B')+label(201,215,'C')
        +label(510,277,'F')+label(595,295,'G');
    const middle=path('M265 88H430',member,4)+vertical(347.5,88,'5 kN');
    const pairs=[265,430].map((x,i)=>{
        const side=i?1:-1;
        return guide(`M${x} 97V223`)+openJoint(x,88)+openJoint(x,232)
            +up(x)+down(x)+label(x+side*20,77,'DE'[i])+label(x-side*21,223,'DE'[i])
            +label(x+side*52,129,'2.5 kN',ochre)+label(x,310,'2.5 kN',ochre);
    }).join('');
    return svg(sides+middle+pairs,325,648);
}

function joint(name:string) {
    const at=(x:number,y:number,dx:number,dy:number,l=75)=>arrow(x,y,dx,dy,l,force,true);
    const six=name==='joint-six';
    const run=six?180:90;
    // Use the same tension assumption at joint 5 as in its equation.
    // The solved compression then pushes down on joint 4.
    const atFive=(x:number,solved:boolean)=>openJoint(x,112)
        +label(x-18,97,'5')
        +at(x,112,-1,0,96)+at(x,112,1,0,96)
        +label(x-94,97,'F_53')+label(x+94,97,'F_57')
        +arrow(x,112,0,-1,43)+label(x+55,69,'10 kN',force)
        +(solved?arrow(x,112,0,1,43)+label(x+55,161,'10 kN',force)
            :at(x,112,0,-1,43)+label(x+39,161,'F_45',force))
        +label(x,27,solved?'Compression':'Assumed tension',muted);
    const upperJoint=six?'':atFive(163,false)+atFive(493,true);
    return svg(upperJoint + '<g transform="translate(0 '+(six?0:190)+')">'
        +openJoint(226,150)+at(226,150,-1,0,114)+at(226,150,1,0,114)
        +label(104,134,six?'F_64':'F_42')+label(348,134,six?'F_68':'F_46')
        +at(226,150,-run,120,118)+label(109,53,six?'F_36':'F_34',force)
        +(six?at(226,150,run,120,118)+'<text x="342" y="53" fill="#2F6F73" class="svg-variable">F<tspan font-size="75%" baseline-shift="sub">6,11</tspan></text>'
             :at(226,150,0,-1,58)+label(275,208,'10 kN',force))
        +label(207,178,six?'6':'4')
        +path(`M600 168h-${run}v-120Z`,muted,1.4)
        +path(`M${600-run} 48L600 168`,force,2.4)
        +label(600-run/2,193,six?'6':'3')+label(578-run,114,'4')
        +label(643-run/2,91,six?'√52':'5',force)+'</g>',six ? 224 : 425);
}

function retainedTruss() {
    return svg(path('M80 195H330 M80 195L180 62H330 M180 195V62L280 195V62 M180 62L330 161.75')
      +openJoint(80,195)+openJoint(180,195)+openJoint(280,195)+openJoint(180,62)+openJoint(280,62)
      +label(62,190,'1')+label(180,221,'2')+label(280,221,'4')+label(161,50,'3')+label(266,50,'5')
      +arrow(80,195,0,1,44,reaction)+label(80,269,'R_1',ochre)
      +arrow(280,62,0,-1,33)+label(327,28,'10 kN',force)
      +arrow(330,62,1,0,70,force,true)+label(452,67,'F_57',force)
      +arrow(330,195,1,0,70,force,true)+label(452,201,'F_46',force)
      +arrow(330,161.75,6,-4,36,force,true)+label(394,166,'F_36',force)
      +path('M515 89H605V149Z',muted,1.2)+path('M515 89L605 149',force,2)
      +label(560,80,'6')+label(621,125,'4'),286);
}

function coupleCuts() {
    const section=(i:number)=>{
        const x=36;
        return svg(path(`M${x} 93h204`)+label(x,116,'A')+label(x+102,116,'C')
            +arrow(x,93,0,-1,44,reaction)+label(x,33,'2 kN',ochre)
            +arrow(x+102,93,0,-1,44)+label(x+102,33,'8 kN',force)
            +(i?momentSymbol(x+174,93,-1,force,'',18)+label(x+186,54,'12 kN m',force):'')
            +arrow(x+204,93,0,-1,42,force,true)+label(x+225,136,'V')
            +momentSymbol(x+225,93,1,force,'',15)+label(x+252,98,'M')
            +label(x+100,176,i?'Right of D':'Left of D',muted),194,326);
    };
    return pair(section(0),section(1));
}

// Scales are constant within each diagram. The parabolas use exact Bézier
// controls at the intersection of the end tangents, including the short peak.
function overhangPlots() {
    const stations=[50,190,330,470,610];
    const guides=stations.filter(x=>x!==330).map(x=>guide('M'+x+' -10V427','#cbd1ce')).join('');
    const axes=path('M50 142H610 M50 319H610',muted,1.2)
        +label(99,24,'V (kN)',force)+label(105,255,'M (kN m)',member)
        +stations.map((x,i)=>label(x,451,'ACDBE'[i])).join('');
    const shear='M50 142V150H190V182H470V54L610 102V142';
    const bending='M50 319L190 331L330 391V355L470 415Q540 349 610 319';
    const values=(items:[number,number,string][],color:string)=>items.map(([x,y,n])=>label(x,y,n,color)).join('');
    const jump=guide('M330 -28V269 M330 311V391',accent)+path('M330 391V355',accent,4)
        +highlight(330,182,9)+label(330,299,'ΔM = +12',accent);
    return svg(beamDrawing(false,false,false)+'<g transform="translate(0 187)">'
        +guides+axes+path(shear,force,2.6,'#2f6f7314')+path(bending,member,2.6,'#16334a10')
        +values([[115,173,'−2'],[286,207,'−10'],[470,42,'22'],[610,90,'10']],force)
        +values([[190,359,'−4'],[312,414,'−24'],[360,342,'−12'],[424,430,'−32']],member)
        +jump+'</g>',666);
}

// The two E–G free bodies share the same scale. The force exerted by
// DE at E is fixed by equilibrium of DE, independently of the line load.
function hingeComparison() {
    return [2,5].map((w,i)=>svg(
        path('M82 104H466',member,4)+openJoint(82,104)+vertical(82,104,'2.5 kN','down')
        +path(`M82 ${99-w*12}H466`,force,1.6)
        +repeat(17,j=>arrow(82+j*24,104,0,-1,w*12))
        +label(274,87-w*12,w+' kN/m',force)
        +vertical(210,104,i?'15 kN':'8.25 kN','up')
        +vertical(466,104,i?'2.5 kN':'0.25 kN','up')
        +label(59,99,'E')+label(190,131,'F')+label(445,131,'G'),194,534)).join('');
}

// Work only on EG here. The signed area EF is the change in bending
// moment. The student locates the zero of V on FG in the following part.
function rightSpanPlots() {
    const guides=[72,216,504].map(x=>guide('M'+x+' 95V460','#b3c2c5')).join('');
    return svg(guides+path('M72 86H504',member,4)+openJoint(72,86)
        +roller(216,86)+roller(504,86)+distributed(72,504,82,'5 kN/m')
        +arrow(72,86,0,-1,39,reaction,true)+label(48,111,'E')+label(125,124,'2.5 kN',ochre)+label(216,145,'F')+label(504,145,'G')
        +path('M52 235H522 M52 362H522',muted,1.3)
        +label(68,172,'V (kN)',force)+label(85,321,'M (kN m)',member)
        +path('M72 235V255L216 295V235Z',force,0,'#2F6F7326')
        +path('M72 255L216 295V175L504 255V235',force,2.8)
        +label(81,292,'−2.5',force)+label(179,314,'−7.5',force)
        +label(244,170,'7.5',force)+label(494,282,'−2.5',force)
        +label(140,226,'−5 kN m',force)
        +path('M72 362Q144 382 216 442Q360 322 504 362',member,2.8)
        +label(69,356,'0')+label(217,469,'−5')+label(504,350,'0')
        +dimensionChain([72,216,504],507,['1','2']),525,560);
}

// All forces use the same course arrows. Keep the reaction direction separate
// from its signed algebraic value when drawing a solved free body.
function vertical(x:number, y:number, text:string, kind:'load'|'up'|'down' = 'load') {
    const load = kind === 'load';
    const direction = kind === 'up' ? 1 : -1;
    return arrow(x, y, 0, direction, 42, load ? force : reaction, kind === 'down')
        + label(x, y + (load ? -57 : 70), text, load ? force : ochre);
}

function dimensionChain(xs:number[], y:number, lengths:string[]) {
    return lengths.map((length,i) => horizontalDimension(xs[i],xs[i+1],y,length+' m')).join('');
}

// Equal drawing scales show why the interior beam carries twice the line load.
function lineLoads() {
    return svg(repeat(2, i => {
        const y = 94 + i * 146;
        const height = 34 * (i+1);
        return path('M126 '+y+'h336',member,4)
            + label(69,y-6,i ? 'B' : 'A, C')
            + path('M126 '+(y-height)+'h336',force,1.6)
            + repeat(13,j => arrow(126+j*28,y,0,-1,height-5))
            + label(294,y-height-10,i ? '20 kN/m' : '10 kN/m',force);
    }) + horizontalDimension(126,462,278,'6 m'),292,520);
}

function slabTotals() {
    // The three areas are proportional to the loads. The same colours
    // identify the strips in the tributary-area plan.
    return svg(repeat(2,i=>{
        const y=78+i*100;
        return path('M110 '+y+'H446',member,4)+label(56,y,i?'B':'A, C')
            +arrow(278,y,0,-1,i?63:31)+label(350,y-26,i?'120 kN':'60 kN',force);
    })+dimensionChain([110,278,446],222,['3','3']),238,520)+svg([60,120,60].map((load,i) => {
        const x = [40,150,370][i];
        const width = load * 110 / 60;
        return path('M'+x+' 55h'+width+'v90h-'+width+'Z',member,1.4,i===1?'#c9e4de':'#f8edcd')
            + label(x+width/2,39,'ABC'[i]) + label(x+width/2,108,load+' kN');
    }).join('') + path('M40 159v9h440v-9 M260 168v9',muted,1.4)
        + label(260,202,'240 kN',member),219,520);
}

function leftBeam() {
    return svg(path('M60 90H460',member,4)
        + vertical(60,90,'−A_y','down') + vertical(360,90,'C_y','up') + vertical(460,90,'2.5 kN')
        + momentSymbol(260,90,-1,force,'',23) + label(260,40,'3 kN m',force)
        + label(60,75,'A') + label(260,137,'B') + label(360,75,'C') + label(460,118,'D')
        + dimensionChain([60,260,360,460],205,['2','1','1']),219,520);
}

function rightBeam() {
    return svg(path('M60 90H480',member,4)
        + vertical(60,90,'2.5 kN') + vertical(200,90,'F_y','up')
        + vertical(270,90,'6 kN') + vertical(480,90,'G_y','up')
        + label(60,118,'E') + label(200,75,'F') + label(480,75,'G')
        + dimensionChain([60,200,270,480],205,['1','0.5','1.5']),219,540);
}

function wholeBeam(overhang:boolean) {
    if (overhang) {
        return svg(path('M56 90H568',member,4)
            + vertical(56,90,'2 kN','down') + vertical(184,90,'8 kN')
            + momentSymbol(312,90,-1,force,'',22) + label(312,38,'12 kN m',force)
            + vertical(440,90,'32 kN','up') + arrow(504,90,0,-1) + label(488,33,'12 kN',force)
            + arrow(568,90,0,-1) + label(578,33,'10 kN',force)
            + label(56,74,'A') + label(184,118,'C') + label(312,134,'D')
            + label(440,74,'B') + label(568,118,'E')
            + dimensionChain([56,184,312,440,504,568],204,['2','2','2','1','1']),221,624);
    }
    return svg(path('M58 90H598',member,4)
        + vertical(58,90,'11/6 kN','down') + vertical(220,90,'13/3 kN','up')
        + momentSymbol(166,90,-1,force,'',21) + label(166,38,'3 kN m',force)
        + vertical(355,90,'5 kN') + vertical(517,90,'6 kN')
        + vertical(490,90,'8.25 kN','up') + vertical(598,90,'0.25 kN','up')
        + openJoint(274,90) + openJoint(436,90)
        + label(58,74,'A') + label(166,134,'B') + label(220,74,'C')
        + label(274,119,'D') + label(436,119,'E') + label(480,74,'F') + label(598,74,'G')
        + dimensionChain([58,220,355,490,598],206,['3','2.5','2.5','2'])
        + horizontalDimension(220,517,250,'5.5 m'),266);
}

function reactionCount() {
    // Isolate layout I. Both layouts have exactly the same supports.
    return svg(path('M116 196L306 63L348 196L232 161Z')
        + openJoint(116,196) + openJoint(306,63) + openJoint(348,196) + openJoint(232,161)
        + label(98,177,'A') + label(290,48,'C') + label(367,190,'B') + label(232,192,'D')
        + vertical(116,196,'A_y','up') + vertical(348,196,'B_y','up')
        + arrow(116,196,1,0,62,reaction) + label(46,226,'A_x',ochre)
        + arrow(306,63,-1,0,62,reaction) + label(381,47,'C_x',ochre),290,440);
}

function threeMembers(x:number,y:number,point:string,left:string,right:string,other:string,up:boolean) {
    return openJoint(x,y) + label(x-18,y+(up?25:-15),point)
        + arrow(x,y,-1,0,81,force,true) + label(x-85,y-17,left)
        + arrow(x,y,1,0,81,force,true) + label(x+85,y-17,right)
        + arrow(x,y,0,up?1:-1,68,force,true) + label(x+33,y+(up?-64:72),other);
}

function unloadedJoints() {
    return svg(threeMembers(140,114,'D','F_DC','F_DE','F_DH',true)
        + threeMembers(420,114,'G','F_GF','F_GH','F_GC',false),218,560);
}

function jointSeven() {
    return svg(threeMembers(165,65,'7','F_75','F_79','F_67',false),165,330);
}

function loadedJoint() {
    return svg(threeMembers(165,111,'B','F_BA','F_BC','6 kN',true)
        + arrow(165,111,0,-1,68,force,true) + label(201,180,'6 kN',force)
        + label(121,48,'F_BF',force),207,330);
}

// Resolve the inclined force at 4 in the actual 3:4 direction.
function forceComponents() {
    return svg(path('M95 290V50H275',muted,1.2)
        + arrow(275,290,-3,4,295,force,true) + openJoint(275,290) + label(298,310,'4')
        + arrow(275,290,-1,0,175,member,true) + arrow(275,290,0,1,235,member,true)
        + label(178,318,'7.5 kN',member) + label(319,175,'10 kN',member)
        + '<g transform="translate(160 190) rotate(53.13)">'+label(0,0,'12.5 kN',force)+'</g>'
        + label(181,39,'3',muted) + label(73,180,'4',muted),345,410);
}

function movedLoads() {
    // For support reactions the entire truss is a single free body.
    return svg('<g transform="translate(0 16)">'+path('M60 190H600L510 70H150Z M150 190V70L240 190V70 M150 70L330 190V70 M330 190L510 70V190 M510 70L420 190V70')
        + repeat(7,i => openJoint(60+90*i,190)) + repeat(5,i => openJoint(150+90*i,70))
        + vertical(240,70,'10 kN') + vertical(330,70,'10 kN')
        + vertical(60,190,'R_1','up') + vertical(600,190,'R_12','up')
        + arrow(60,190,1,0,40,reaction) + label(33,162,'R_1x',ochre)
        + label(78,218,'1') + label(221,57,'5') + label(311,57,'7') + label(578,218,'12')
        + path('M240 200V332 M330 200V291 M600 279V368',muted,1)
        + horizontalDimension(330,600,291,'9 m') + horizontalDimension(240,600,332,'12 m')
        + horizontalDimension(60,600,368,'18 m') + '</g>',404);
}

function rightTruss() {
    // Same cut position as the left free body, halfway through panel 4–6.
    const cut = 161;
    const x = [206,296,386,476];
    return svg(path('M161 202H476L386 82H161 M161 172L206 202 M206 202V82 M206 202L386 82V202 M386 82L296 202V82')
        + x.map((p,i)=>openJoint(p,202)+label(p+(i===3?20:0),i===3?196:229,['6','8','10','12'][i])).join('')
        + x.slice(0,3).map((p,i)=>openJoint(p,82)+label(p+17,68,['7','9','11'][i])).join('')
        + vertical(206,82,'10 kN') + vertical(476,202,'R_12','up')
        + arrow(cut,82,-1,0,74,force,true) + label(57,87,'F_57',force)
        + arrow(cut,202,-1,0,74,force,true) + label(57,207,'F_46',force)
        + arrow(cut,172,-6,4,69,force,true) + label(63,140,'F_36',force),294,540);
}

// Keep each span's shear and moment axes aligned. Areas under V show
// the change in M. Positive bending moments lie on the compression side.
function spanPlots(name:string) {
    const left = name === 'left-plots';
    const middle = name === 'span-plots';
    const end = name === 'end-plots';
    const stations = left ? [80,280,380,480] : middle ? [80,280,480] : [80,480];
    const names = left ? ['A','B','C','D'] : middle ? ['D','','E'] : end ? ['B','E'] : ['F','G'];
    const guideEnd = middle ? 343 : 412;
    const guides = stations.map((x,i) =>
        label(x,27,names[i]) + '<path d="M'+x+' 39V'+guideEnd+'" stroke="#bcc6c4" stroke-dasharray="4 5"/>'
    ).join('');
    const axes = path('M67 126H496 M67 311H496',muted,1.2)
        + label(47,67,'V (kN)',force) + label(132,230,'M (kN m)',member);
    const bending = (d:string) => path(d,member,2.8,'#16334A10');
    let curves: string;
    if (left) {
        // 20 drawing units per kN and 24 per kN m.
        curves = path('M80 126V162.667H380V76H480V126Z',force,0,'#2F6F7318')
            + path('M80 126V162.667H380V76H480',force,2.8) + bending('M80 311L280 399V327L380 371L480 311')
            + label(178,188,'−1.83',force) + label(430,66,'2.5',force)
            + label(233,406,'−3.67') + label(316,299,'−0.67') + label(412,397,'−2.5')
            + label(93,292,'0') + label(464,294,'0')
            + dimensionChain(stations,448,['2','1','1']);
    } else if (middle) {
        curves = path('M80 76H280V176H480',force,2.8)
            + path('M80 126V76H280V126Z',force,0,'#2F6F7318')
            + path('M280 126V176H480V126Z',force,0,'#2F6F7318')
            + bending('M80 311L280 221L480 311')
            + label(179,65,'2.5',force) + label(381,201,'−2.5',force)
            + label(249,210,'3.75') + label(93,337,'0') + label(467,337,'0')
            + dimensionChain(stations,375,['1.5','1.5']);
    } else if (end) {
        // V = 22 - 6s. The signed area of the trapezium is +32 kN m.
        curves = path('M80 126V60L480 96V126Z',force,0,'#2F6F7318')
            + path('M80 156V60L480 96V126',force,2.8)
            + path('M80 311V391Q280 336 480 311Z',member,0,'#16334A10') + path('M80 391Q280 336 480 311',member,2.8)
            + label(111,51,'22',force) + label(458,82,'10',force) + label(109,178,'−10',force)
            + label(270,113,'+32 kN m',force) + label(500,151,'0',force)
            + label(119,409,'−32') + label(465,295,'0')
            + horizontalDimension(80,480,443,'2 m');
    } else {
        // s = 1.5 m maps to x = 380. With M scaled by 18 the peak
        // ordinate is 311 - 18(0.625) = 299.75.
        curves = path('M80 126V58.5L380 126Z',force,0,'#2F6F7324')
            + path('M80 58.5L480 148.5V126',force,2.8)
            + path('M80 311V401Q280 266 480 311Z',member,0,'#16334A10') + path('M80 401Q280 266 480 311',member,2.8)
            + '<path d="M380 126V300" stroke="#96513b" stroke-width="1.6" stroke-dasharray="5 5"/>'
            + '<circle cx="380" cy="126" r="4.5" fill="#96513b"/><circle cx="380" cy="299.75" r="4.5" fill="#96513b"/>'
            + label(111,53,'7.5',force) + label(445,173,'−2.5',force) + label(392,108,'V = 0',force)
            + label(153,116,'+5.625 kN m',force)
            + label(109,413,'−5') + label(336,281,'0.625') + label(465,293,'0')
            + horizontalDimension(80,380,185,'1.5 m')
            + horizontalDimension(80,480,449,'2 m');
    }
    return svg(guides+axes+curves,middle?394:466,540);
}

// The hints expose the free body or geometry before the numerical work.
// No support reactions or member-force results are supplied here.
function hintSlab() {
    return svg(path('M50 48H390V182H50Z',muted,1.2,'#f0f4f3')
        + repeat(3,i=>path('M'+(50+i*170)+' 48v134',member,4)+label(50+i*170,32,'ABC'[i]))
        + '<path d="M135 48V182 M305 48V182" stroke="#2F6F73" stroke-width="2" stroke-dasharray="6 5"/>'
        + dimensionChain([50,220,390],222,['4','4']),238,440);
}

function hintSpan() {
    return svg(path('M58 82H382') + openJoint(58,82) + openJoint(382,82)
        + label(58,61,'D') + label(382,61,'E') + vertical(220,82,'5 kN')
        + vertical(58,82,'D_y','up') + vertical(382,82,'E_y','up')
        + dimensionChain([58,220,382],198,['1.5','1.5']),214,440);
}

function hintSupports() {
    return svg(pin(71,83)+roller(224,83)+supportSymbol('roller',362,83,-90)
        + openJoint(71,83)+openJoint(224,83)+openJoint(362,83)
        + label(47,69,'A') + label(200,69,'B') + label(347,65,'C')
        + arrow(71,83,1,0,43,reaction,true) + arrow(71,83,0,1,43,reaction,true)
        + arrow(224,83,0,1,43,reaction,true) + arrow(362,83,-1,0,43,reaction,true),141,442);
}

function hintTriangle(long:boolean) {
    const run = long ? 240 : 180;
    const rise = long ? 160 : 240;
    const x = 90 + run, y = 48 + rise;
    return svg(path('M90 48H'+x+'V'+y,muted,1.4)
        + path('M90 48L'+x+' '+y,member,3)
        + path('M'+(x-14)+' 48v14h14',muted,1.3)
        + openJoint(90,48)+openJoint(x,y) + label(66,49,'3')+label(x+22,y+5,long?'6':'4')
        + label(90+run/2,34,long?'6 m':'3 m',muted) + label(x+30,52+rise/2,'4 m',muted),
        y+28,long?410:365);
}

function hintOverhang() {
    return svg(path('M52 93H372',member,4) + distributed(52,372,93,'6 kN/m')
        + label(52,122,'B') + label(372,122,'E')
        + horizontalDimension(52,372,162,'2 m')
        + path('M52 252H372',member,4) + vertical(212,252,'P')
        + label(52,277,'B') + label(372,277,'E')
        + dimensionChain([52,212,372],313,['1','1']),327,424);
}

function hintHinges() {
    return svg(path('M56 85H384',member,4) + openJoint(56,85) + openJoint(384,85)
        + vertical(220,85,'5 kN') + label(56,67,'D') + label(384,67,'E')
        + '<path d="M56 95V180 M384 95V180 M56 180H384" stroke="#657177" stroke-dasharray="5 5" fill="none"/>'
        + openJoint(56,180) + openJoint(384,180) + label(56,211,'M_D = 0') + label(384,211,'M_E = 0')
        + label(220,168,'M',member),235,440);
}

export function diagram(name:string):string {
    const [problem,view] = name.startsWith('hint-')?[name.slice(5),'hint']:name.split('-');
    if(problem==='s3'||problem==='s4') return bearings(problem,view);
    if(problem==='j8'||problem==='j9') return twoPanels(problem,view);
    if(problem==='t8'||problem==='t9') return parallelChords(problem,view);
    if(view==='sketch') return sketchComparison(problem);
    if(problem==='m10'&&(view==='line'||view==='point')) return sketchComparison(problem,view);
    if(name==='m8-plot') return partialTriangle();
    if(name==='m9-plot') return momentCut(true);
    if(name==='m9-left') return momentCut(false);
    if(name==='m10-plot') return combinedCut();
    if(name==='m11-plot') return singleHinge('m11','transfer');
    if(problem==='h6'||problem==='m11') return singleHinge(problem,view);
    if(['m8','m9','m10'].includes(problem)) return simpleSpan(problem,view);
    if(problem==='s1') return rollerCases(view);
    if(problem==='j1') return families(view);
    if(problem==='m3') return partialLoad(view);
    if(['t3','t5','t6','t7'].includes(problem)) {
        if(view==='cut'||view==='check') {
            if(problem==='t7') return pinBody(view==='check');
            if(problem==='t6') return (view==='cut'?sectionTruss(problem,'cut'):'')+kBody(view==='check');
            return (view==='cut'?sectionTruss(problem,'cut'):'')+chordBody(problem==='t5'?'inclined':view);
        }
        if(view==='joint') return sectionTruss(problem,'body')+svg(threeMembers(165,105,'B','F_BA','F_BC','F_BM',true)
            +arrow(165,105,0,-1,60,force,true)+label(210,166,'6 kN',force),194,340);
        return sectionTruss(problem,view);
    }
    switch(name) {
        case 'l2': return floorView(false);
        case 'strips': return floorView(true)+stripPlan();
        case 's2': return mechanism();
        case 'motion': return mechanism(true);
        case 'joint-d': return jointD();
        case 'j3': return panelTruss();
        case 'j7': case 't4': return numberedTruss(name==='t4');
        case 'h5': case 'm7': case 'm4': return svg(beamDrawing(name!=='m4',name==='m7',true),207);
        case 'separate': return separated();
        case 'line-loads': return lineLoads();
        case 'slab-total': return slabTotals();
        case 'left-beam': return leftBeam();
        case 'right-beam': return rightBeam();
        case 'whole-beam': return wholeBeam(false);
        case 'overhang-body': return wholeBeam(true);
        case 'reactions': return reactionCount();
        case 'joint-b': return svg(threeMembers(165,107,'B','F_BA','F_BC','F_BF',true),160,330);
        case 'joint-dg': return panelTruss('initial')+unloadedJoints();
        case 'joint-loaded': return panelTruss('added')+loadedJoint();
        case 'joint-seven': return numberedTruss(false,[7])+jointSeven();
        case 'components': return forceComponents();
        case 'right-cut': return rightTruss();
        case 'moved-loads': return movedLoads();
        case 'left-plots': case 'span-plots': case 'peak-plots': case 'end-plots': return spanPlots(name);
        case 'hint-l2': return hintSlab();
        case 'hint-h5': return hintSpan();
        case 'hint-s2': return hintSupports();
        case 'hint-j3': return svg(path('M65 155H335 M200 20V155')
            + openJoint(65,155) + openJoint(200,155) + openJoint(335,155) + openJoint(200,20)
            + label(65,186,'A') + label(200,181,'B') + label(335,186,'C') + label(225,29,'F')
            + '<circle cx="200" cy="155" r="42" fill="none" stroke="#2F6F73" stroke-dasharray="5 5" stroke-width="1.8"/>',211,400);
        case 'hint-j7': return hintTriangle(false);
        case 'hint-t4': return hintTriangle(true);
        case 'hint-m4': return hintOverhang();
        case 'hint-m7': return hintHinges();
        case 'joint-six': return numberedTruss(false,[6])+joint(name);
        case 'joint-four': return numberedTruss(false,[5,4])+joint(name);
        case 'cut': return splitTruss()+retainedTruss();
        case 'symmetry': return diagonalComparison(false)+diagonalComparison(true);
        case 'couple': return coupleCuts();
        case 'overhang-plots': return overhangPlots();
        case 'hinge-plots': return rightSpanPlots();
        case 'hinge-comparison': return hingeComparison();
        default: throw new Error('Unknown practice diagram '+name);
    }
}

// Transfer problems use the editable drawing coordinates. In the question
// the student sees the complete truss. Only the solution marks the cut.
function sectionTruss(id:string,view:string) {
    const drawing=practiceTrussModel(id)!;
    const k=id==='t6', linked=id==='t7', sloping=id==='t5';
    const scale=40, y=94+scale*Math.max(...drawing.joints.map(p=>p.y));
    const left=view==='extend'?129:sloping?100:64;
    const x=(m:number)=>left+scale*m;
    const ends=new Map(drawing.joints.map(p=>[p.id,p]));
    const pos=(name:string)=>{
        const p=ends.get(name)!;
        return x(p.x)+' '+(y-scale*p.y);
    };
    let lines=drawing.bars.map(([a,b])=>path('M'+pos(a)+'L'+pos(b))).join('');
    const right=x(12);
    const whole=view==='body'||(id==='t8'&&view==='cut');
    const loads=drawing.joints.map(point=>{
        const px=x(point.x), py=y-point.y*scale;
        const lower=point.y===0, load=-point.fy;
        const offset=lower && load ? -20:0;
        const ty=lower ? (point.support==='free'?py+32:py-17) : py-15;
        const name=label(px+offset+(!lower&&load?-21:point.id==='M'?-22:0),ty,point.id);
        const action=!load?'':arrow(px,py,0,-1,load*4,force,lower)
            +label(px,py+(lower?load*4+42:-load*4-18),load+' kN',force);
        return openJoint(px,py)+name+action;
    }).join('');
    lines+=whole?vertical(left,y,'A_y','up')+vertical(right,y,linked?'E_y':'D_y','up')
        +arrow(left,y,1,0,38,reaction)+label(left-36,y+32,'A_x',ochre):pin(left,y)+roller(right,y);
    const dims=linked?dimensionChain([x(0),x(3),x(6),x(9),x(12)],y+119,['3','3','3','3']):
        dimensionChain([left,x(4),x(8),right],y+119,['4','4','4']);
    const height=k?6:linked?4:sloping?5:3;
    const depth=path(`M${right+17} ${y}h24v-${height*scale}h-24`,muted,1.25)
        +label(right+74,y-height*20,height+' m',muted)
        +(sloping?path(`M${left-28} ${y}v-120h25`,muted,1.2)+label(left-58,y-65,'3 m',muted):'');
    let overlay='';
    if(view==='extend'){
        overlay=guide(`M${x(-2)} ${y}L${x(4)} ${y-120} M${x(-2)} ${y}H${left}`,accent)
          +highlight(x(-2),y,7)+label(x(-2),y-19,'O',accent)+horizontalDimension(x(-2),left,y+119,'2 m');
    }
    if(view==='hint') overlay=k||linked?highlight(x(k?4:6),y):path('M'+pos('E')+'L'+pos('F'),force,4);
    if(view==='hint' && ['t3','t8','t9'].includes(id)) overlay+=guide('M'+x(6)+' 42V'+(y+45),accent)+highlight(x(4),y,12);
    if(view==='cut') overlay=guide(k?'M266 46V165Q266 184 224 184Q191 184 191 214V240Q191 265 224 265Q266 265 266 286V370':'M'+x(6)+' 42V'+(y+45),accent);
    return svg(lines+loads+overlay+dims+depth,y+137,right+116);
}

function rollerCases(view:string) {
    const single=(wall:boolean)=>{
        const solved=view==='solved', free=solved||view==='reactions';
        const supports=pin(60,102)+supportSymbol('roller',360,102,wall?-90:0);
        const actions=arrow(60,102,1,0,40,reaction)+label(28,84,'A_x',ochre)
            +vertical(60,102,solved?'4 kN':'A_y','up')
            +(wall?arrow(360,102,-1,0,41,reaction)+label(393,82,'B_x',ochre):vertical(360,102,solved?'4 kN':'B_y','up'));
        const motion=guide('M60 102L350 171',accent)+arrow(360,102,0,-1,55,accent,true);
        return svg((free?actions:supports)+path('M60 102H360',member,4)
            +vertical(210,102,'8 kN')+label(60,83,'A')+label(360,83,'B')
            +(view==='motion'?motion:'')
            +(view==='hint'?highlight(360,102,34):'')
            +dimensionChain([60,210,360],213,['3','3'])+label(210,243,wall?'II':'I',muted),258,434);
    };
    return view==='solved'?single(false):view==='motion'?single(true):pair(single(false),single(true));
}

function families(view:string) {
    const show=view==='families'||view==='links';
    const first=path('M60 120L160 34L260 120H60 M160 34V120')
        +(show?path('M60 120L160 34V120Z',force,4):'');
    const second=path('M60 155L180 35V125Z M300 125V5L420 155Z')
        +path('M60 155H420 M180 35L300 5 M180 125H300',show?force:member,show?4:3);
    const third=path('M60 145L96 55L205 25L322 45L371 113L320 145Z M60 145L322 45 M96 55L371 113 M205 25L320 145');
    const panel=(bars:string,points:number[][],name:string,width:number,height:number)=>{
        const [a,b]=[points[0],points[points.length-1]];
        return svg('<g transform="translate(0 14)">'+pin(a[0],a[1])+roller(b[0],b[1])+bars+
            points.map(([x,y])=>openJoint(x,y)).join('')+label(width/2,height-24,name,muted)+'</g>',height,width);
    };
    const simple=panel(first,[[60,120],[160,34],[160,120],[260,120]],show?'I · Simple':'I',320,208);
    const compound=panel(second,[[60,155],[180,35],[180,125],[300,125],[300,5],[420,155]],show?'II · Compound':'II',480,245);
    const complex=panel(third,[[60,145],[96,55],[205,25],[322,45],[371,113],[320,145]],show?'III · Complex':'III',430,236);
    if(view==='links'||view==='connection') return compound;
    if(view==='hint'||view==='roof') return svg(path('M50 182L200 75L350 182H50 M200 75V182')+
        pin(50,182)+roller(350,182)+openJoint(200,182)+openJoint(200,75)+
        (view==='roof'?arrow(200,75,0,-1,45)+label(226,33,'P',force):highlight(200,75)),230,400);
    return '<div class="family-grid">'+simple+compound+complex+'</div>';
}

function chordBody(view:string) {
    const right=view==='check', sloping=view==='inclined';
    const h=sloping?200:120;
    const bars=right?`M240 324H400L240 ${324-h}Z`:'M120 324H280V204Z';
    const origin=right?400:120, bottom=right?240:280, top=324-h;
    const pivot=sloping?40:right?80:280;
    const dir=right?-1:1;
    const guides=guide(`M${pivot} 324H${bottom}`,muted)
        +(right?guide('M80 324L240 204',muted):'')
        +(sloping?guide('M40 324L280 204',accent):'');
    const upper=sloping?204:top;
    const reactions=vertical(origin,324,right?'8 kN':'10 kN','up')+vertical(bottom,upper,right?'6 kN':'12 kN');
    const action=arrow(bottom,324,dir,0,100,force,true)+label(bottom+dir*111,349,'F_BC',force)
        +arrow(bottom,upper,dir,sloping?0.5:0,100,force,true)+label(bottom+dir*129,upper-(sloping?57:12),'F_EF',force)
        +arrow(bottom,right?upper:324,4*dir,(sloping?5:3)*dir,74,force,true)
        +label(bottom+dir*95,right?273:266,'F_BF',force);
    const triangle=path('M152 97H216V'+(sloping?17:49)+'Z',muted,1.5)
        +path(`M152 97L216 ${sloping?17:49}`,force,2)
        +label(184,122,'4')+label(232,sloping?65:81,sloping?'5':'3');
    return svg(guides+path(bars)+reactions+action+highlight(pivot,324,10)
        +label(origin,306,right?'D':'A')+label(bottom-16,upper-9,right?'F':'E')
        +label(pivot,361,sloping?'O':'B',accent)
        +(sloping?label(277,355,'B'):right?label(237,356,'C'):'')
        +triangle,410,474);
}

function kBody(upper:boolean) {
    return svg(path('M80 320L240 80 M80 320H240')
        +vertical(80,320,'8 kN','up')+arrow(240,320,0,-1,45,force,true)+label(285,367,'6 kN',force)
        +arrow(240,80,1,0,100,force,true)+label(365,86,'F_LK',force)
        +arrow(240,320,1,0,100,force,true)+label(365,326,'F_BC',force)
        +arrow(240,80,0,-1,75,force,true)+label(281,151,'F_LM',force)
        +arrow(240,320,0,1,75,force,true)+label(287,253,'F_BM',force)
        +guide('M240 80V320')+highlight(240,upper?320:80,14)
        +label(80,302,'A')+label(217,67,'L')+label(212,351,'B')
        +horizontalDimension(80,240,407,'4 m')
        +path('M395 80H407V320H395',muted,1)+label(375,210,'6 m',muted),425,424);
}

function pinBody(right:boolean) {
    const end=right?360:100, common=right?100:360;
    return svg(path('M100 260L230 86L360 260Z')+openJoint(common,260)
        +vertical(end,260,right?'8 kN':'12 kN','up')
        +(right?vertical(common,260,'12 kN'):vertical(230,86,'8 kN'))
        +arrow(230,86,1,0,101,force,true)+label(370,74,right?'12 kN':'F_BD',force)
        +arrow(common,260,right?-1:1,0,70,reaction,true)+label(right?42:415,243,right?'12 kN':'C_x',ochre)
        +arrow(common,260,0,1,60,reaction)
        +label(common+39,319,right?'4 kN':'C_y',ochre)
        +label(common+(right?18:-18),287,'C')+label(end,243,right?'E':'A')+label(208,77,right?'D':'B')
        +dimensionChain([100,230,360],373,['3','3']),390,460);
}

function partialLoad(view:string) {
    const beam=path('M65 100H545',member,4)+label(42,81,'A')+label(545,81,'B')
        +label(305,131,'C')+label(425,131,'D')+vertical(425,100,'12 kN');
    const loading=distributed(65,305,100,'2 kN/m');
    const supports=pin(65,100)+roller(545,100);
    if(view==='editor') return svg(beam+loading+supports
        +dimensionChain([65,305,425,545],174,['4','2','2']),187,610);
    if(view==='check') {
        // One scale for the three moment curves. Positive values plot upwards.
        return svg(beam+loading+supports+guide('M305 146V482 M425 146V482','#bcc6c4')
            +label(83,154,'V (kN)',force)+path('M65 262H545',muted,1)
            +path('M65 262V199L305 255H425V339H545V262',force,3)
            +label(87,192,'9',force)+label(357,245,'1',force)+label(487,365,'−11',force)
            +label(95,373,'M (kN m)',member)+path('M65 510H545',muted,1)
            +path('M65 510Q185 402 305 390L425 378L545 510',member,3)
            +guide('M65 510Q185 438 305 462L425 486L545 510',force)
            +guide('M65 510L425 402L545 510',accent)
            +label(294,380,'20')+label(425,369,'22')+label(404,448,'18',accent)+label(431,477,'4',force)
            +label(422,548,'Point load',accent)+label(179,548,'Line load',force)
            +path('M72 541h40',force,2)+path('M311 541h40',accent,2),568,610);
    }
    if(view==='cut') return svg(path('M65 112H335')+distributed(65,335,112,'2 kN/m')
        +vertical(65,112,'9 kN','up')+arrow(335,112,0,-1,50,force,true)+label(358,161,'V')
        +momentSymbol(363,112,1,force,'',19)+label(401,120,'M')
        +horizontalDimension(65,335,226,'x'),245,435);
    return svg(beam+(view==='body'?vertical(185,100,'8 kN')+vertical(65,100,'9 kN','up')+vertical(545,100,'11 kN','up'):loading+supports)
        +(view==='hint'?guide('M305 137V174 M425 137V174',accent):'')
        +dimensionChain([65,305,425,545],210,['4','2','2']),230,610);
}

// Matching cases retain the same joint positions when the load changes.
function twoPanels(id:string,view:string) {
    if(view==='joint') {
        return svg(openJoint(92,130)+label(72,151,'A')+vertical(92,130,'6 kN','up')
            +arrow(92,130,4,3,105,force,true)+label(196,55,'F_AD',force)
            +arrow(92,130,1,0,105,force,true)+label(215,155,'F_AB',force)
            +path('M266 126h96V54Z',muted,1.5)+label(314,151,'4')+label(381,98,'3')+label(294,77,'5'),218,412);
    }
    if(view==='loaded'||view==='empty') {
        return svg(threeMembers(156,105,'B','F_AB','F_BC','F_BD',true)
            +(view==='loaded'?arrow(156,105,0,-1,53,force,true)+label(156,190,'12 kN',force):''),202,312);
    }
    const apex=id==='j8';
    const reactions=view==='body';
    return svg(path('M60 217L220 97L380 217H60 M220 97V217')
        +(reactions?vertical(60,217,'A_y','up')+vertical(380,217,'C_y','up')
            +arrow(60,217,1,0,35,reaction)+label(26,195,'A_x',ochre):pin(60,217)+roller(380,217))
        +openJoint(60,217)+openJoint(220,217)+openJoint(380,217)+openJoint(220,97)
        +label(51,179,'A')+label(186,248,'B')+label(388,198,'C')+label(199,85,'D')
        +(apex?vertical(220,97,'12 kN'):arrow(220,217,0,-1,45,force,true)+label(220,294,'12 kN',force))
        +dimensionChain([60,220,380],335,['4','4'])+path('M395 97h12v120h-12',muted,1.2)+label(440,165,'3 m',muted)
        +(view==='count'?highlight(60,217,27):view==='hint'?highlight(apex?60:220,217,23):''),350,470);
}

function parallelChords(id:string,view:string) {
    if(view==='joint') {
        return svg(openJoint(225,114)+label(246,103,'F')+vertical(225,114,'12 kN')
            +arrow(225,114,-1,0,94,force,true)+label(105,102,'F_EF',force)
            +arrow(225,114,-4,-3,100,force,true)+label(118,202,'F_BF',force)
            +arrow(225,114,-4,3,100,reaction)+label(348,206,'20 kN',ochre)
            +guide('M225 114L309 177H225Z')+label(264,201,'4')+label(207,162,'3'),224,433);
    }
    if(view!=='upper'&&view!=='lower') return sectionTruss(id,view);
    const external=view==='lower',equal=id==='t9';
    const pivot=external?highlight(400,100,9)+label(400,81,'F',accent)
        +guide('M240 100H400L240 220',accent)+horizontalDimension(240,400,325,'4 m'):highlight(240,220,11);
    return svg(pivot+path('M80 220H240V100Z')+vertical(80,220,equal?'12 kN':'8 kN','up')
        +vertical(240,100,equal?'12 kN':'6 kN')+label(80,204,'A')+label(220,92,'E')+label(240,248,'B')
        +arrow(240,100,1,0,90,force,true)+label(319,85,'F_EF',force)
        +arrow(240,220,1,0,90,force,true)+label(319,248,'F_BC',force)
        +arrow(240,220,4,3,80,force,true)+label(349,177,'F_BF',force)
        +horizontalDimension(80,240,325,'4 m')+path('M54 100h-9v120h9',muted,1.3)+label(21,167,'3 m',muted)
        +(equal?path('M345 148H425V88Z',muted,1.3)+label(383,173,'4')+label(441,124,'3')+label(368,107,'5'):''),339,466);
}

function bearings(id:string,view:string) {
    if(view==='triangle') {
        return svg(arrow(66,178,1,1,165,reaction,true)+arrow(66,178,1,0,115,force,true)
            +arrow(186,178,0,1,115,force,true)+label(101,96,'R_B',ochre)
            +label(126,207,'4 kN',force)+label(225,128,'4 kN',force)+label(126,164,'45°'),225,282);
    }
    const inclined=id==='s4',done=view==='result';
    const free=view && view!=='hint';
    const directions=vertical(84,105,done?'8 kN':'A_y','up')+vertical(384,105,done?'4 kN':'B_y','up')
        +(done&&!inclined?'':arrow(84,105,done?-1:1,0,49,reaction,done)+label(38,139,done?'4 kN':'A_x',ochre))
        +(inclined?arrow(384,105,1,0,50,reaction,true)+label(438,139,done?'4 kN':'B_x',ochre):'');
    return svg(path('M84 105H384',member,4)+vertical(184,105,'12 kN')
        +label(84,90,'A')+label(384,90,'B')
        +(free?directions:pin(84,105)+supportSymbol('roller',384,105,inclined?45:0)
            +(inclined?label(432,163,'45°',muted):''))
        +(view==='hint'?highlight(384,105,37)+(inclined?guide('M384 105L449 40',accent):''):'')
        +(view==='arm'?highlight(84,105,10):'')+dimensionChain([84,184,384],222,['2','4']),236,476);
}

function singleHinge(id:string,view:string) {
    const line=id==='m11';
    const load=line?distributed(339,519,100,'2 kN/m'):vertical(429,100,'8 kN');
    if(view==='right') return svg('<g transform="translate(-265 0)">'+path('M339 100H519',member,4)+load+openJoint(339,100)
        +vertical(339,100,'H_y','up')+vertical(519,100,'C_y','up')
        +label(313,96,'H')+label(545,96,'C')+dimensionChain([339,429,519],219,['2','2'])+'</g>',232,329);
    if(view==='left'&&line) return svg(path('M106 103H226',member,4)+openJoint(226,103)+vertical(226,103,'4 kN')
        +vertical(106,103,'V','up')+momentSymbol(106,103,-1,reaction,'',27)+label(57,88,'M_B',ochre)
        +label(106,55,'B')+label(255,103,'H')+horizontalDimension(106,226,215,'2 m'),228,329);
    const left=view==='left'||view==='transfer',done=view==='result';
    const actions=vertical(69,100,done?'4 kN':'A_y','up')+vertical(249,100,done?'12 kN':'B_y','up')
        +(left?vertical(339,100,'4 kN'):vertical(519,100,'4 kN','up'));
    return svg(path(left?'M69 100H339':'M69 100H519',member,4)+vertical(159,100,'12 kN')
        +(left||done?actions:pin(69,100)+roller(249,100)+roller(519,100))
        +label(69,86,'A')+label(249,86,'B')+openJoint(339,100)+label(352,135,'H')
        +(left?'':load+label(539,90,'C'))+(view==='hint'?highlight(339,100,15):'')
        +dimensionChain([69,159,249,339],219,['2','2','2'])
        +(left?'':dimensionChain([339,429,519],219,['2','2'])),234,left?395:579);
}

function combinedCut() {
    // Just left of C the point load is outside the free body.
    return svg(path('M65 101H305',member,4)+vertical(65,101,'12 kN','up')
        +vertical(185,101,'6 kN')+label(65,80,'A')+label(305,51,'C⁻')
        +arrow(305,101,0,-1,49,reaction,true)+label(331,155,'V',ochre)
        +momentSymbol(305,101,1,reaction,'',23)+label(348,88,'M',ochre)
        +dimensionChain([65,185,305],214,['1.5','1.5']),230,386);
}

function momentCut(includeMoment:boolean) {
    // The short gap at C distinguishes the applied moment from the cut moment.
    return svg(path('M60 114H302',member,4)+vertical(60,114,'3 kN','down')
        +arrow(302,114,0,-1,48,reaction,true)+label(328,170,'V',ochre)
        +momentSymbol(302,114,1,reaction,'',24)+label(344,95,'M',ochre)
        +(includeMoment?momentSymbol(232,114,-1,force,'',22)+label(208,66,'18 kN m',force):'')
        +label(60,90,'A')+label(302,61,includeMoment?'C⁺':'C⁻')
        +horizontalDimension(60,302,219,'3 m'),235,382);
}

function simpleSpan(id:string,view:string) {
    const triangle=id==='m8',couple=id==='m9';
    const body=view==='body';
    const actions=body?(couple?vertical(66,130,'3 kN','down')+vertical(462,130,'3 kN','up')
        :vertical(66,130,'A_y','up')+vertical(462,130,'B_y','up')):pin(66,130)+roller(462,130);
    const taper=path('M66 125L462 45',force,1.6)
        +repeat(16,i=>arrow(66+(i+1)*24.75,130,0,-1,(i+1)*5))
        +label(445,30,'6 kN/m',force);
    const loads=triangle?(body?vertical(330,130,'18 kN'):taper)
        :couple?momentSymbol(264,130,-1,force,'',31)+label(264,77,'18 kN m',force)
        :(view==='point'?'':distributed(66,462,130,'2 kN/m',158))
            +(view==='line'?'':arrow(264,130,0,-1,90)+label(264,25,'12 kN',force));
    const marks=view==='hint'?(triangle?guide('M264 58V171',accent)+label(282,164,'x',accent)
        :couple?guide('M220 70V174 M308 70V174',accent):highlight(264,130,17)):'';
    const centroid=view==='area'?guide('M330 72V181',accent)+highlight(330,98,6):'';
    const sizes=triangle?(view==='area'||body?dimensionChain([66,330,462],250,['4','2']):horizontalDimension(66,462,250,'6 m'))
        :dimensionChain([66,264,462],250,['3','3']);
    return svg(actions+loads+path('M66 130H462',member,4)+label(41,121,'A')+label(488,121,'B')
        +(triangle?'':label(264,couple?193:169,'C'))+marks+centroid+sizes,264,530);
}

// Equivalent resultant on the retained length. The cut is at the deep end.
function partialTriangle() {
    const similar=svg(path('M48 128H372V20Z',muted,1.6)+path('M48 128H246V62Z',force,2,'#e2efec')
        +label(278,93,'q(x)',force)+label(409,76,'6 kN/m',muted)
        +horizontalDimension(48,246,169,'x')+horizontalDimension(48,372,209,'6 m'),225,451);
    return similar+svg(path('M60 130H330',member,4)+vertical(60,130,'6 kN','up')
        +path('M60 123L330 42V123Z',muted,1.2,'#e2efec')
        +arrow(240,130,0,-1,73)+label(225,40,'x²/2',force)+label(319,33,'q(x)',force)
        +arrow(330,130,0,-1,46,reaction,true)+label(352,185,'V',ochre)
        +momentSymbol(330,130,1,reaction,'',24)+label(371,116,'M',ochre)
        +horizontalDimension(240,330,217,'x/3')+horizontalDimension(60,330,259,'x'),273,416);
}

// Draw the same loads and supports in the sketch editor and worked solution.
function sketchBeamDrawing(id:string,model:NonNullable<ReturnType<typeof practiceBeamModel>>,component?:'line'|'point') {
    const span=model.nodes.at(-1)!.x;
    const at=(x:number)=>42+360*x/span;
    const base=103;
    const supports=model.supports.map(s=>supportSymbol(s.kind,at(position(model,s.member,s.t).x),base)).join('');
    const hinges=model.nodes.filter(node=>node.joint==='pinned');
    const loading=model.loads.map(load=>{
        const start=at(position(model,load.member,load.t).x);
        if(load.kind==='moment') return momentSymbol(start,base,load.mz,force,'',id==='m7'?16:21)+label(start,60,Math.abs(load.mz)+' kN m',force);
        if(load.kind==='force') {
            if(id==='m4'&&load.t===1) return arrow(start,base,0,-1,39,force,true)+label(358,142,'10 kN',force);
            const rise=id==='m10'&&!component?76:43;
            return arrow(start,base,0,-1,rise)+label(start,base-rise-10,Math.abs(load.fy)+' kN',force);
        }
        if(id==='m7') return load.member==='EF'?distributed(at(7),at(10),base,'5 kN/m'):'';
        if(id==='m8') return path('M42 98L402 34',force,1.5)
            +repeat(16,i=>arrow(42+22.5*(i+1),base,0,-1,4*(i+1)))+label(388,23,'6 kN/m',force);
        const end=at(position(model,load.member,load.end).x);
        return distributed(start,end,base,Math.abs(load.fy)+' kN/m',id==='m10'?130:(start+end)/2);
    }).join('');
    const beam=path('M42 103H402',member,4)+supports+loading+hinges.map(p=>openJoint(at(p.x),base)).join('');
    return {beam,hinges};
}

export function sketchLoading(id:string) {
    // Only locate load changes, supports and hinges. The student locates
    // zero crossings and extrema independently.
    const names:Record<string,string[]>={
        m3:['A','C','D','B'],m4:['A','C','D','B','E'],
        m7:['A','B','C','D','','E','F','G'],m8:['A','B'],
        m9:['A','C','B'],m10:['A','C','B'],m11:['A','','B','H','C'],
    };
    const model=practiceBeamModel(id)!;
    const {elements,status}=analyse(model);
    if (status!=='stable') throw new Error('Unstable Practice beam '+id);
    const stations=[0,...elements.map(e=>+evaluateSection(e,1).x.toFixed(6))];
    if (names[id].length!==stations.length) throw new Error('Check stations on '+id);
    const supports=model.supports.map(s=>position(model,s.member,s.t).x);
    const {beam,hinges}=sketchBeamDrawing(id,model);
    const compact=id==='m3';
    const span=stations.at(-1)!;
    const layout={stations,supports,hinges:hinges.map(p=>p.x),end:names[id].at(-1)!,
        left:compact?68/616:45/450,width:compact?480/616:360/450};
    const xs=stations.map(x=>42+360*x/span);
    const dimensions=stations.slice(1).map((x,i)=>String(x-stations[i]));
    const labels=xs.map((x,i)=>label(x,166,names[id][i])).join('');
    // The two adjacent one-metre bays on the compound beam leave little
    // room for a dimension chain. Give positions from A on a common axis.
    const measure=id==='m7'
        ? '<g font-size="17">'+label(16,193,'x',muted)+label(430,193,'m',muted)
            +xs.map((x,i)=>label(x,193,String(stations[i]),muted)).join('')+'</g>'
        : dimensionChain(xs,194,dimensions);
    const drawing=compact?partialLoad('editor'):svg(beam+labels+measure,205,444);
    return {drawing,layout,elements};
}

// One abscissa for the beam, both internal actions and the deflected axis.
// Ordinates come from the editable model, independently of the hand solution.
function sketchComparison(id:string,component?:'line'|'point') {
    const model=practiceBeamModel(id)!;
    if(component) model.loads=model.loads.filter(load=>load.kind===(component==='line'?'distributed':'force'));
    const {elements,status}=analyse(model);
    if(status!=='stable') throw new Error('Unstable Practice beam '+id);
    const span=model.nodes.at(-1)!.x;
    const at=(x:number)=>42+360*x/span;
    const stations:Record<string,[number,string][]>={
        m3:[[0,'A'],[4,'C'],[6,'D'],[8,'B']],
        m4:[[0,'A'],[2,'C'],[4,'D'],[6,'B'],[8,'E']],
        m7:[[0,'A'],[2,'B'],[3,'C'],[4,'D'],[5.5,''],[7,'E'],[8,'F'],[10,'G']],
        m8:[[0,'A'],[Math.sqrt(12),''],[6,'B']],
        m9:[[0,'A'],[3,'C'],[6,'B']],
        m10:[[0,'A'],[3,'C'],[6,'B']],
        m11:[[0,'A'],[2,''],[4,'B'],[6,'H'],[8,''],[10,'C']],
    };
    const {beam,hinges}=sketchBeamDrawing(id,model,component);
    const guides=stations[id].map(([x,name])=>
        guide('M'+at(x)+' 177V'+(component?510:688),'#c4cdca')+label(at(x),169,name)).join('');


    // Sample the two limits separately at a jump. Do not smooth a kink at a
    // hinge, or connect the two moment limits along a sloping line.
    const sections=elements.flatMap(element=>Array.from({length:81},(_,i)=>evaluateSection(element,i/80)));
    const valueAt=(x:number,side:'left'|'right')=>{
        const part=elements.find(element=>{
            const a=evaluateSection(element,0).x, b=evaluateSection(element,1).x;
            return side==='left'?a<x && x<=b:a<=x && x<b;
        })!;
        return evaluateSection(part,(x-evaluateSection(part,0).x)/part.length);
    };
    function curve(field:'V'|'M'|'uy',y:number,scale:number,title:string,colour:string) {
        const ordinate=(value:number)=>y-scale*value;
        const points=sections.map(s=>at(s.x)+' '+ordinate(s[field])).join('L');
        const trace=field==='uy'?'M'+points:'M42 '+y+'L'+points+'L402 '+y;
        return label(222,y-85,title,colour)+path('M42 '+y+'H402',muted,1.2)+path(trace,colour,2.7);
    }
    const scaleV=id==='m10'?4:48/Math.max(...sections.map(s=>Math.abs(s.V)));
    const scaleM=id==='m10'?48/27:48/Math.max(...sections.map(s=>Math.abs(s.M)));
    let plots=curve('V',284,scaleV,'V (kN)',force)+curve('M',457,scaleM,'M (kN m)',member);
    // Label only the ordinates used in the accompanying argument.
    type Mark=[number,('left'|'right')?];
    const marks:Record<string,{V:Mark[]; M:Mark[]}>={
        m3:{V:[[0],[4],[6],[8]],M:[[4],[6]]},
        m4:{V:[[0],[2],[6],[8]],M:[[4,'left'],[4],[6]]},
        m7:{V:[[0],[4],[7],[8],[10]],M:[[3],[5.5],[8],[9.5]]},
        m8:{V:[[0],[6]],M:[[Math.sqrt(12)]]},
        m9:{V:[[0],[6]],M:[[3,'left'],[3]]},
        m10:{V:component==='line'?[[0],[3],[6]]:[[0],[3,'left'],[3],[6]],M:[[3]]},
        m11:{V:[[0],[2],[4],[10]],M:[[2],[4],[8]]},
    };
    for(const field of ['V','M'] as const) {
        for(const [x,side] of marks[id][field]) {
            const value=valueAt(x,side??(x===span?'left':'right'))[field];
            const y=field==='V'?284-scaleV*value:457-scaleM*value;
            const above=value>=-1e-8;
            const offset=id==='m4'&&field==='M'&&x===4?(side==='left'?-30:19):0;
            const text=String(+value.toFixed(id==='m7'?3:2)).replace('-','−');
            const dy=offset>0?40:above?-8:22;
            plots+=label(at(x)+offset,y+dy,text,field==='V'?force:member);
        }
    }
    if(!component) {
        const scale=44/Math.max(...sections.map(s=>Math.abs(s.uy)));
        plots+=curve('uy',641,scale,'Deflection',accent);
        for(const hinge of hinges) plots+=openJoint(at(hinge.x),641-scale*valueAt(hinge.x,'right').uy);
        if(id==='m11'||id==='m7') {
            const root=id==='m11'?3:9;
            plots+=highlight(at(root),457,5)+label(at(root),494,root+' m',accent);
        }
        if(id==='m8'||id==='m3') {
            const lowest=sections.reduce((a,b)=>a.uy<b.uy?a:b);
            if(id==='m8') plots+=label(at(Math.sqrt(12)),169,'3.46 m',muted);
            plots+=highlight(at(lowest.x),641-scale*lowest.uy,5);
        }
    }
    return svg(guides+beam+plots,component?542:706,444).replace('class="compact','class="beam-study');
}
