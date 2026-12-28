import type { Problem } from './problems.js';

const tex=String.raw;
type Sketch=Pick<Problem['parts'][number],'question'|'hint'|'compare'|'text'|'equations'> & {compare:string};

// Keep the final sketch task separate from the numerical fields so existing
// attempts retain their part letters. Students still explain their diagrams.
const sketches:Record<string,Sketch>={
    m3:{
        question:'Sketch the shear force diagram, the bending moment diagram and the deflected beam. Compare your prediction with the curvature from $M/EI$. Plot positive $M$ above the beam, on the compression side. Does the curvature change sign where $V$ changes sign? Identify the fibres in tension.',
        hint:'Use the sign of $M$ on either side of the peak to identify the tension face.',
        compare:'I sketched all three diagrams and identified the fibres in tension.',
        text:'The line load ends at $C$. The shear force becomes constant there and changes sign across the jump at $D$. The bending moment stays positive throughout the span between the supports. The curvature therefore keeps the same sign, and the lower fibres remain in tension. The lowest point occurs to the left of $D$, where the tangent is horizontal.',
        equations:[tex`V(D^-)=1,\quad V(D^+)=-11\,\mathrm{kN}`,tex`M(D^-)=M(D^+)=22\,\mathrm{kN\,m}`],
    },
    m4:{
        question:'Sketch the shear force and bending moment diagrams and the deflected beam. Does the change in bending moment at $D$ reverse the curvature? Identify the fibres in tension on each side of $B$.',
        hint:'Compare the signs of the two moments at $D$. Check whether the beam continues across $B$.',
        compare:'I checked all three sketches and identified the tension face on both sides of $B$.',
        text:'Both limiting moments at $D$ are negative. The beam hogs on both sides of the applied moment and across the roller. The upper fibres are in tension. The roller restrains vertical movement and allows rotation.',
        equations:[tex`M(D^+)-M(D^-)=-12-(-24)`,tex`\Delta M=12\,\mathrm{kN\,m}`,tex`M_B=-12(1)-10(2)=-32\,\mathrm{kN\,m}`],
    },
    m7:{
        question:'Sketch the shear force and bending moment diagrams and the deflected beam. Compare the largest positive moment with the largest moment magnitude. Where does the tension face change within $FG$?',
        hint:'Solve $M=0$ on $FG$. A hinge permits the adjoining parts to rotate independently.',
        compare:'I checked both hinges, the change of curvature within $FG$ and the two different maxima.',
        text:tex`The shear force changes from positive to negative under the point load on $DE$ and again within $FG$. The larger positive moment occurs midway along $DE$. The largest magnitude occurs at $F$, where the beam hogs. On $FG$ the upper fibres are in tension for the first metre. The lower fibres are in tension for the remaining metre.`,
        equations:[tex`M_{\max}=3.75\,\mathrm{kN\,m}`,tex`|M|_{\max}=5\,\mathrm{kN\,m}`,tex`M=-2.5(s-1)(s-2)`,tex`M=0\quad\Rightarrow\quad s=1,\,2\,\mathrm m`],
    },
    m8:{
        question:'Sketch the shear force and bending moment diagrams and the deflected beam. Does the lowest point coincide with the maximum bending moment? Identify the fibres in tension.',
        hint:'The lowest point has a horizontal tangent. The maximum bending moment occurs where $V$ changes from positive to negative.',
        compare:'I checked the curve shapes and marked the lowest point and the peak moment separately.',
        text:'The shear force decreases along a parabola. The bending moment follows a cubic curve and stays positive inside the span. The lower fibres are in tension. The tangent becomes horizontal before the section of maximum curvature.',
        equations:[tex`\frac{\mathrm dV}{\mathrm dx}=-q(x)`,tex`\frac{\mathrm dM}{\mathrm dx}=V,\qquad \kappa=\frac{M}{EI}`],
    },
    m9:{
        question:'Sketch the shear force and bending moment diagrams and the deflected beam. Where does the tension face change? Is the tangent continuous at $C$?',
        hint:'An applied moment changes curvature. A hinge would allow relative rotation.',
        compare:'I checked the moment jump, the continuous tangent and the tension face on each side.',
        text:'The beam hogs on the left and sags on the right. The upper fibres are in tension to the left of $C$ and the lower fibres to the right. The tangent is continuous because the beam is continuous. The moment changes sign across a jump. Neither limiting value is zero.',
        equations:[tex`\Delta V=-3-(-3)=0`,tex`\Delta M=9-(-9)=18\,\mathrm{kN\,m}`],
    },
    m10:{
        question:'Sketch the shear force and bending moment diagrams for the combined loading. Sketch the deflected beam and identify the fibres in tension. Which load causes the corner in the bending moment diagram?',
        hint:'Compare the slopes of the two moment diagrams immediately before and after $C$.',
        compare:'I added the two shear and moment diagrams and checked the slopes on either side of $C$.',
        text:'The line load gives a smooth parabola. The point load adds a triangular moment diagram. The shear force jumps at $C$, changing the slope of the combined moment diagram. The beam sags throughout the span and the lower fibres are in tension.',
        equations:[tex`V(C^+)-V(C^-)=-6-6=-12\,\mathrm{kN}`,tex`M(C^-)=M(C^+)=27\,\mathrm{kN\,m}`],
    },
    m11:{
        question:'Sketch the shear force and bending moment diagrams and the deflected beam. Locate the point of contraflexure on $AB$. Explain how it differs from the hinge at $H$.',
        hint:'Between the point load and $B$, start with the moment under the load and add the signed area under $V$.',
        compare:'I marked the change of curvature on $AB$, the moment at $B$ and the relative rotation at $H$.',
        text:tex`At $x=3\,\mathrm m$ the moment passes through zero in a continuous member. The tangent remains continuous. Between this point and $H$ the beam hogs and the upper fibres are in tension. At $H$ the moment is zero because the hinge permits relative rotation. Span $HC$ sags.`,
        equations:[tex`M=8-8(x-2)=0`,tex`x=3\,\mathrm m\quad\text{from } A`,tex`M_H=-8+4(2)=0`],
    },
};

export function withSketch(problem:Problem):Problem {
    if (problem.week!==4) return problem;
    const sketch=sketches[problem.id];
    if (!sketch) throw new Error('Missing beam sketch for '+problem.id);
    return {...problem,parts:[...problem.parts,{
        ...sketch,title:'Curvature and tension',diagram:problem.id+'-sketch',
        caption:'Loading, shear force, bending moment and exaggerated deflection',
    }]};
}
