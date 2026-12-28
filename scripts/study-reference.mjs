// Run from the project root with Node 24. Print the generated HTML in Chromium
// at A4 size with browser headers disabled. The PDF has no online dependencies.
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import katex from 'katex';
import {courseColors, forceSymbol, horizontalDimension, openJoint, sectionMomentSymbol, supportSymbol, symbolLabel} from '../web/symbols.ts';

const {member,force,reaction,muted} = courseColors;
const root = pathToFileURL(process.cwd() + '/').href;
const raw = String.raw;
const label = (x,y,text,color=member) =>
    `<text x="${x}" y="${y}" fill="${color}">${symbolLabel(text)}</text>`;
const bar = d => `<path d="${d}" fill="none" stroke="${member}" stroke-width="3"/>`;
const pin = (x,y) => openJoint(x,y,4);
const arrow = (x,y,dx,dy,length,color=force,out=false) => forceSymbol(x,y,dx,dy,color,'',length,5,out);
const svg = (w,h,content) => `<svg viewBox="0 0 ${w} ${h}" text-anchor="middle">${content}</svg>`;
const figure = (view,title) => `<figure>${view}<figcaption>${title}</figcaption></figure>`;
const pair = (a,b) => `<div class="pair">${a+b}</div>`;
function page(week, topic, content) {
    return `<section><header>CV2011 <span>Structural analysis 1</span> <b>Week 0${week}</b></header>
        <main><h1>${topic}</h1>${content}</main>
        <footer>Structural Explorer <span>Independent study</span> ${week} / 4</footer></section>`;
}

const style = `
@page{size:A4;margin:0}
@font-face{font-family:Source;src:url(web/source-sans-3-regular.ttf)}
@font-face{font-family:Source;font-weight:700;src:url(web/source-sans-3-bold.ttf)}
*{box-sizing:border-box}body{margin:0;color:#253233;font:12pt/1.36 Source,sans-serif;-webkit-print-color-adjust:exact}
section{width:210mm;height:296.8mm;padding:14mm 17mm;position:relative;break-after:page}
section:last-child{break-after:auto}header,footer{display:flex;align-items:center;justify-content:space-between;gap:4mm;font-size:10pt;letter-spacing:.05em;color:#24676b;font-weight:bold}
header{border-top:2pt solid #24676b;text-transform:uppercase;padding-top:2.5mm}
header span{margin-right:auto}header b{color:#984b33}
footer{position:absolute;bottom:11mm;left:17mm;right:17mm;border-top:1px solid #c8d5d3;padding-top:2mm;font-weight:normal}
h1,h2{color:#16334a;font:normal 25pt/1.08 Georgia,serif;margin:5mm 0 3mm}h2{font-size:16pt;margin:4mm 0 1.8mm}
p{margin:1.8mm 0}b{color:#173449}aside{border-left:2.4pt solid #276f72;background:#eff5f3;padding:2.5mm 3mm;margin:3.2mm 0}
.katex{font-size:1.04em}.katex-display{margin:2.4mm 0}.pair{display:grid;grid-template-columns:1fr 1fr;align-items:end;gap:5mm}
figure{margin:2.5mm 0;text-align:center;break-inside:avoid}figcaption{font-size:10.6pt;color:#42575e;margin-top:1mm}
svg,img{width:100%;display:block}svg{font:17px Source,sans-serif}.svg-variable{font:italic 1em KaTeX_Math,serif}
.segment{display:grid;grid-template-columns:46% 1fr;align-items:center;gap:4mm}
.segment svg{font-size:21px}
.hit{display:none}.diagrams{margin:1.5mm auto;width:90%}
`;

const girder = isolated => svg(350,175,
    bar('M53 74H305')+arrow(137,74,0,-1,43)+label(137,18,'12 kN',force)
    + label(56,59,'A')+label(137,96,'C')+label(308,63,'B')
    + (isolated
        ? arrow(53,74,1,0,37,reaction)+label(21,60,'A_x')
            +arrow(53,74,0,1,40,reaction)+label(77,112,'A_y')
            +arrow(305,74,0,1,40,reaction)+label(329,112,'B_y')
        : supportSymbol('pin',53,74)+supportSymbol('roller',305,74))
    +horizontalDimension(53,137,155,'2 m')+horizontalDimension(137,305,155,'4 m'));
const equilibrium = page(1,'Support reactions', raw`
<p>A crossbeam exerts a $12\,\mathrm{kN}$ point load on the girder at $C$. Draw the free body of the girder. Find the forces on the bearings. Neglect the weight of the girder.</p>
${pair(figure(girder(false),"Girder and bearings"), figure(girder(true),"Free body of the girder"))}
<h2>Restraints</h2>
<p>The pin restrains both translations. The roller at $B$ prevents rotation about $A$ while contact is maintained. The girder is stable, with one rigid part and three reactions.</p>
$$D=r-3n=3-3(1)=0$$
<h2>Equilibrium</h2>
<p>Take rightwards, upwards and anticlockwise as positive. Moments about $A$ eliminate the two pin reactions.</p>
$$\begin{aligned}
 \sum M_A&=0 & 6 B_y-12(2)&=0 & B_y&=4\,\mathrm{kN}\\
 \sum F_y&=0 & A_y+4-12&=0 & A_y&=8\,\mathrm{kN}\\
 \sum F_x&=0 && & A_x&=0
\end{aligned}$$
<p>The girder pushes downwards on the bearings with $8\,\mathrm{kN}$ at $A$ and $4\,\mathrm{kN}$ at $B$.</p>
<aside><b>Check.</b> The larger reaction acts nearer the load. Check the lever arms about $B$.</aside>
$$\sum M_B=12(4)-8(6)=0$$
<h2>Connections</h2>
<p>A smooth roller transmits one normal force. An internal pin transmits two force components. Draw opposite arrows on the two bodies. Count each pair once.</p>
<p>Open each independent loop in a rigid frame with one cut. Count the normal force, shear force and moment at each cut. For a stable two-loop frame with three reactions that remains connected after cutting, $D=3+2(3)-3=6$.</p>
`);

const tension = raw`\leftarrow\!\square\!\rightarrow`;
const compression = raw`\rightarrow\!\square\!\leftarrow`;
const triangle = svg(350,219,
    bar('M39 164L175 62L311 164Z') + supportSymbol('pin',39,164) + supportSymbol('roller',311,164)
    + pin(39,164)+pin(175,62)+pin(311,164)+arrow(175,62,0,-1,41)+label(207,32,'8 kN',force)
    + label(21,158,'A')+label(329,158,'B')+label(158,58,'C')
    + horizontalDimension(39,175,207,'4 m')+horizontalDimension(175,311,207,'4 m')
    + `<path d="M175 70V160" stroke="${muted}" stroke-dasharray="4 4"/>`+label(198,124,'3 m',muted));
const apex = svg(350,219,
    arrow(175,102,0,-1,76)+arrow(175,102,-4,-3,88,member,true)+arrow(175,102,4,-3,88,member,true)
    + pin(175,102)+label(194,100,'C')+label(208,44,'8 kN',force)
    + label(77,146,'F_CA')+label(273,146,'F_CB')
    + `<path d="M100 158H175V102" stroke="${muted}" fill="none" stroke-dasharray="4 3"/>`
    + label(136,177,'4',muted)+label(187,140,'3',muted)+label(126,121,'5',muted));
const joints = page(2,'Method of joints',raw`
<p>Which joint can you solve first? Determine the force in each member.</p>
${pair(figure(triangle,'Triangular truss'),figure(apex,'Assumed tension at $C$'))}
<p>The triangle holds its shape. The pin and roller prevent movement. The count gives $m+r-2j=3+3-2(3)=0$.</p>
<h2>Joint $C$</h2>
<p>Assume tension. Draw the arrows away from $C$. The $3$–$4$–$5$ triangle gives the horizontal and vertical component ratios $4/5$ and $3/5$.</p>
$$\begin{aligned}
\sum F_x&=0 & -\tfrac45 F_{CA}+\tfrac45 F_{CB}&=0\\
\sum F_y&=0 & -\tfrac35F_{CA}-\tfrac35F_{CB}-8&=0
\end{aligned}$$
$$F_{CA}=F_{CB}=-\tfrac{20}{3}\,\mathrm{kN}\quad ${compression}$$
<p>Both diagonals carry compression. They push upwards on $C$. At $A$, the same diagonal pushes downwards and to the left.</p>
<h2>Joint $A$</h2>
<p>For the whole truss, $\sum F_x=0$ gives $A_x=0$. Taking moments about $A$ gives $8B_y-8(4)=0$. Hence $B_y=4\,\mathrm{kN}$ and $\sum F_y=0$ gives $A_y=4\,\mathrm{kN}$.</p>
$$\sum F_x=0\colon\quad F_{AB}-\tfrac45(\tfrac{20}{3})=0
\quad\Rightarrow\quad F_{AB}=\tfrac{16}{3}\,\mathrm{kN}\quad ${tension}$$
<aside><b>Check.</b> At $A$, $\sum F_y=4-\tfrac35(\tfrac{20}{3})=0$. Symmetry gives the same vertical balance at $B$. The bottom member is in tension.</aside>
<h2>Zero-force member</h2>
<p>Pin the midpoint of $AB$ to $C$ with a vertical bar. At the new joint the two chord forces are horizontal. With no load there, $\sum F_y=0$ gives zero force in the bar.</p>
`);

// All three cut forces point outwards on the retained part. Their signs
// follow from equilibrium, independently of the cut line on the full truss.
const fullTruss = svg(420,232,
    bar('M42 156L154 72H266L378 156H42 M154 72V156L266 72V156')
    + supportSymbol('pin',42,156)+supportSymbol('roller',378,156)
    + arrow(154,72,0,-1,47)+arrow(266,72,0,-1,47)
    + label(120,34,'9 kN',force)+label(302,34,'3 kN',force)
    + [42,154,266,378].map((x,i)=>pin(x,156)+label(x+(i===0?-19:i===3?19:0),i===0||i===3?151:181,'ABCD'[i])).join('')
    + pin(154,72)+pin(266,72)+label(137,57,'E')+label(283,57,'F')
    + `<path d="M210 42V180" stroke="#984b33" stroke-width="2.5" stroke-dasharray="7 4"/>`
    + [42,154,266].map(x=>horizontalDimension(x,x+112,215,'4 m')).join(''));
const retained = svg(420,232,
    bar('M42 156L154 72V156Z M154 72H210 M154 156H210 M154 156L210 114')
    + pin(42,156)+pin(154,72)+pin(154,156)
    + arrow(154,72,0,-1,47)+label(120,34,'9 kN',force)
    + arrow(42,156,0,1,48,reaction)+label(79,201,'7 kN')
    + label(23,151,'A')+label(148,181,'B')+label(137,57,'E')
    + arrow(210,72,1,0,63,member,true)+label(314,77,'F_EF')
    + arrow(210,114,4,3,43,member,true)+label(283,110,'F_BF')
    + arrow(210,156,1,0,63,member,true)+label(314,161,'F_BC')
    + `<path d="M210 114h40v-30" stroke="${muted}" fill="none" stroke-dasharray="3 3"/>`
    + label(230,134,'4')+label(263,97,'3'));
const sections = page(3,'Method of sections',raw`
<p>Find the forces in $EF$, $BF$ and $BC$. The chords are $3\,\mathrm m$ apart. Mark the cut before looking at the retained part. Which two forces have no moment about $B$?</p>
${pair(figure(fullTruss,'Three panels'),figure(retained,'Retained joints $A$, $B$ and $E$'))}
<h2>Support reactions</h2>
<p>The pin at $A$ has no horizontal reaction because the two loads act vertically. Taking moments about $A$ eliminates both pin components.</p>
$$\begin{aligned}
\sum M_A&=0 &12D_y-9(4)-3(8)&=0 & D_y&=5\,\mathrm{kN}\\
\sum F_y&=0 &A_y+5-9-3&=0 & A_y&=7\,\mathrm{kN}
\end{aligned}$$
<h2>Cut forces</h2>
<p>Assume tension. The lines of $BF$ and $BC$ pass through $B$. Only $EF$ has an unknown moment about $B$. The diagonal rises $3\,\mathrm m$ in $4\,\mathrm m$, so its vertical component is $3F_{BF}/5$.</p>
$$\begin{aligned}
\sum M_B&=0 &-7(4)-3F_{EF}&=0 &F_{EF}&=-\tfrac{28}{3}\,\mathrm{kN}\; ${compression}\\
\sum F_y&=0 &7-9+\tfrac35 F_{BF}&=0 &F_{BF}&=\tfrac{10}{3}\,\mathrm{kN}\; ${tension}\\
\sum F_x&=0 &F_{BC}+\tfrac45 F_{BF}+F_{EF}&=0 &F_{BC}&=\tfrac{20}{3}\,\mathrm{kN}\; ${tension}
\end{aligned}$$
<aside><b>Check from the right.</b> The cut arrows reverse. About $F$, both $EF$ and $BF$ have zero moment. The reaction at $D$ has a $4\,\mathrm m$ lever arm.</aside>
$$\sum M_F=5(4)-3(\tfrac{20}{3})=0$$
<p>The top chord is in compression. The bottom chord and the diagonal are in tension.</p>
<h2>Choice of section</h2>
<p>To find only $BF$, use vertical equilibrium. Both cut chords are horizontal. To find only $BC$, take moments about $F$. The other two cut forces pass through $F$, even when that joint lies outside the retained part.</p>
`);

// Horizontal scale 55 units/m. Shear ordinates use 3 units/kN and moment
// ordinates use 2 units/(kN m). Sagging is drawn above the reference line.
const loadDiagram = svg(560,152,
    bar('M60 83H500')+supportSymbol('pin',60,83)+supportSymbol('roller',500,83)
    + `<path d="M60 51H500" stroke="${force}" stroke-width="1.8"/>`
    + Array.from({length:10},(_,i)=>arrow(60+440*i/9,83,0,-1,27)).join('')
    + arrow(225,83,0,-1,64,member)+label(260,19,'8 kN')
    + label(402,39,'2 kN/m',force)+label(37,89,'A')+label(523,89,'B')+label(225,106,'C')
    + horizontalDimension(60,225,140,'3 m')+horizontalDimension(225,500,140,'5 m'));
// Replace the retained uniform load by its resultant at x/2.
const leftSegment = svg(420,137,
    bar('M46 65H322')
    + arrow(46,65,0,1,34,reaction)+label(90,97,'13 kN')
    + arrow(184,65,0,-1,35)+label(184,18,'2 x kN',force)
    + arrow(322,65,0,-1,34,force,true)+label(341,96,'V')
    + sectionMomentSymbol(322,65,1,1)+label(378,30,'M')
    + label(46,51,'A') + label(308,51,'x')
    + horizontalDimension(46,184,127,'x/2')+horizontalDimension(184,322,127,'x/2'));
const ordinates = svg(560,207,
    `<path d="M60 60H500 M60 185H500" stroke="${muted}"/>
    <path d="M225 28V185" stroke="${muted}" stroke-dasharray="4 4"/>
    <path d="M60 60V21L225 39V63L500 93V60" fill="none" stroke="${member}" stroke-width="2.7"/>
    <path d="M60 185Q142.5 146 225 125Q362.5 130 500 185" fill="none" stroke="${force}" stroke-width="2.7"/>`
    + label(31,25,'+13')+label(206,29,'+7')+label(244,83,'−1')+label(527,98,'−11')
    + label(116,87,'V (kN)')+label(113,133,'M (kN m)',force)+label(251,117,'+30',force)
    + label(60,203,'0')+label(225,203,'3')+label(500,203,'8')+label(381,203,'x (m)'));
const beams = page(4,'Shear force and bending moment',raw`
<p>Sketch both diagrams first. Measure $x$ in metres from $A$. Plot positive sagging moments on the compression side.</p>
<div class="diagrams">${loadDiagram}</div>
<p>The resultant of the line load is $2(8)=16\,\mathrm{kN}$ at midspan. All loads act vertically, so $A_x=0$ and $N=0$.</p>
$$\begin{aligned}
\sum M_A&=0 & 8 B_y-16(4)-8(3)&=0 & B_y&=11\,\mathrm{kN}\\
\sum F_y&=0 & A_y+11-16-8&=0 & A_y&=13\,\mathrm{kN}
\end{aligned}$$
<h2>Left segment</h2>
<div class="segment">${leftSegment}<div>For $0<x<3$, the resultant acts at $x/2$.
$$\begin{aligned}
\sum F_y&=13-2x-V=0\\
\sum M_{\mathrm{cut}}&=M-13x+2x(x/2)=0
\end{aligned}$$</div></div>
<p>Beyond $C$, include the $8\,\mathrm{kN}$ point load with a moment arm of $x-3$.</p>
$$\begin{array}{c|cc}
 x\ (\mathrm m)& V\ (\mathrm{kN}) & M\ (\mathrm{kN\,m})\\ \hline
 0<x<3 &13-2x &13x-x^2\\
 3<x<8 &5-2x &13x-x^2-8(x-3)
\end{array}$$
<div class="diagrams">${ordinates}</div>
<aside><b>Check.</b> The shear jumps from $+7$ to $-1\,\mathrm{kN}$ at $C$. Since $\mathrm dM/\mathrm dx=V$, the moment peaks there at $30\,\mathrm{kN\,m}$. Both expressions give this value. The moment vanishes at both ends.</aside>
`);
const body = [equilibrium,joints,sections,beams].join('').replace(
    /(\${1,2})([^$]+)\1/g, (_,marker,tex) => katex.renderToString(tex, {
        displayMode: marker.length===2, strict:'error', throwOnError:true,
    }));
await writeFile(process.argv[2], `<!doctype html><html lang="en"><meta charset="UTF-8">
    <base href="${root}"><title>CV2011 · Weeks 01–04 · Independent study</title>
    <link rel="stylesheet" href="node_modules/katex/dist/katex.min.css">
    <style>${style}</style><body>${body}</body></html>`);
