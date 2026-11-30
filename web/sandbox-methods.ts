/** Course-method calculations for supported sandbox examples. */
import { endConnection, position, type Model } from './engine.js';
import { math, measureUnits, numberLatex, quantity } from './math.js';
import { pointForceWorked } from './point-force-worked.js';

const n = numberLatex;
const mm = String.raw`\mathrm{mm}`;
const rad = String.raw`\mathrm{rad}`;
const equation = (tex: string) => '<div class="worked-equation">' + math(tex, true) + '</div>';
const displacement = (symbol: string, metres: number) => symbol + '=' + quantity(n(1000 * metres), mm);
const angle = (symbol: string, value: number) => symbol + '=' + quantity(n(value), rad);

const methods: Record<string, string> = {
    'three-hinged-portal': 'Equilibrium of the three-hinged portal',
    'beam-integration': 'Double integration',
    'beam-superposition': 'Method of superposition',
    'beam-moment-area': 'Moment-area theorems',
    'hinged-beam-moment-area': 'Moment-area theorems at a hinge',
    'cantilever-energy': 'Conservation of energy',
    'beam-virtual-work': 'Beam displacement by virtual work',
    'right-angle-cantilever': 'Frame displacement by virtual work',
};

export function hasLiveCourseMethod(lesson: string): boolean {
    return Object.hasOwn(methods, lesson);
}

function threeHingeEquilibrium(model: Model): string {
    const [leftColumn, leftBeam, rightBeam, rightColumn] = model.members;
    const [load] = model.loads;
    if (model.members.length !== 4 || model.supports.length !== 2 || !load || model.loads.length !== 1 ||
        load.kind !== 'force' || load.fx !== 0 || load.member !== leftBeam.id ||
        leftColumn.b !== leftBeam.a || leftBeam.b !== rightBeam.a || rightBeam.b !== rightColumn.a) return '';
    const leftSupport = model.supports.some(support => support.kind === 'pin' && support.member === leftColumn.id && support.t === 0);
    const rightSupport = model.supports.some(support => support.kind === 'pin' && support.member === rightColumn.id && support.t === 1);
    const pin = endConnection(model, rightBeam, 'a');
    const rigidEnds = [endConnection(model, leftColumn, 'b'), endConnection(model, leftBeam, 'a'),
        endConnection(model, leftBeam, 'b'), endConnection(model, rightBeam, 'b'), endConnection(model, rightColumn, 'a')];
    if (!leftSupport || !rightSupport || pin.rotation !== 'free' || pin.axial !== 'rigid' || pin.transverse !== 'rigid' ||
        rigidEnds.some(end => Object.values(end).some(rule => rule !== 'rigid'))) return '';
    const A = position(model, leftColumn.id, 0);
    const E = position(model, rightColumn.id, 1);
    const C = position(model, leftBeam.id, 1);
    const point = position(model, load.member, load.t);
    if (A.y !== E.y || E.x <= A.x || C.y <= A.y) return '';
    const span = E.x - A.x;
    const height = C.y - A.y;
    const force = -load.fy;
    const Ey = force * (point.x - A.x) / span;
    const Ay = force - Ey;
    const Ax = ((C.x - A.x) * Ay - (C.x - point.x) * force) / height;
    const reaction = (symbol: string, value: number) => symbol + '=' + quantity(n(value), measureUnits.force);
    return '<p>Balance the whole frame about A, then use vertical equilibrium to find the two vertical reactions.</p>' +
        equation(String.raw`\sum M_A=0:\quad (x_E-x_A)E_y-P(x_P-x_A)=0.`) +
        equation(reaction('E_y', Ey) + ',\\quad ' + reaction('A_y', Ay)) +
        '<p>Isolate the left free body and take moments about C. The hinge transmits forces and has zero moment. Use horizontal equilibrium of the whole frame to finish.</p>' +
        equation(String.raw`\sum M_C=0:\quad (y_C-y_A)A_x-(x_C-x_A)A_y+(x_C-x_P)P=0.`) +
        equation(reaction('A_x', Ax) + ',\\quad ' + reaction('E_x', -Ax));
}

/** Integrate M m over the real and unit-load breakpoints. Both diagrams are linear on each interval. */
export function beamUnitLoadIntegrals(P: number, L: number, a: number, x: number, EI: number) {
    const stations = [...new Set([0, a, x, L])].sort((left, right) => left - right);
    const M = (z: number) => P * (L - a) * z / L - P * Math.max(0, z - a);
    const m = (z: number) => (L - x) * z / L - Math.max(0, z - x);
    return stations.slice(0, -1).map((from, index) => {
        const to = stations[index + 1];
        const M0 = M(from), M1 = M(to), m0 = m(from), m1 = m(to);
        const value = (to - from) * (2*M0*m0 + M0*m1 + M1*m0 + 2*M1*m1) / (6*EI);
        return { from, to, M0, M1, m0, m1, value };
    });
}

function tipLoad(model: Model, memberId: string) {
    const member = model.members.find(item => item.id === memberId);
    const [support] = model.supports;
    const [load] = model.loads;
    if (!member || !support || !load || model.supports.length !== 1 || model.loads.length !== 1 ||
        support.kind !== 'fixed' || support.t !== 0 || load.kind !== 'force' || load.t !== 1 || load.fx !== 0 ||
        load.member !== memberId || !(member.EI > 0)) return;
    const start = position(model, memberId, 0), end = position(model, memberId, 1);
    if (start.y !== end.y || end.x <= start.x) return;
    return { member, support, P: -load.fy, L: end.x - start.x };
}

function cantileverEnergy(model: Model, member: string): string {
    const tip = tipLoad(model, member);
    if (!tip || model.members.length !== 1 || tip.support.member !== member) return '';
    const { P, L } = tip;
    const EI = tip.member.EI;
    return '<p>The current tip force gives ' + math('P=' + quantity(n(P), measureUnits.force)) +
        ' with downward positive. The moment from a cut is ' + math('M(s)=-P(L-s)') +
        '. Squaring and integrating gives the bending strain energy.</p>' +
        equation(String.raw`U=\int_0^L\frac{M^2}{2EI}\,\mathrm ds=\frac{P^2L^3}{6EI}` +
            '=' + quantity(n(P ** 2 * L ** 3 / (6 * EI)), measureUnits.moment)) +
        '<p>For the gradually applied tip force, equate this energy to ' + math(String.raw`P\Delta/2`) +
        '. The displacement is measured downward at the tip.</p>' +
        equation(String.raw`\Delta=\frac{PL^3}{3EI},\qquad` + displacement(String.raw`\Delta`, P * L ** 3 / (3 * EI)));
}

function frameVirtualWork(model: Model): string {
    if (model.members.length !== 2) return '';
    const [column, arm] = model.members;
    const tip = tipLoad(model, arm.id);
    if (!tip || tip.support.member !== column.id || column.b !== arm.a || !(column.EA > 0) ||
        !(column.EI > 0) || Object.values(endConnection(model, arm, 'a')).some(rule => rule !== 'rigid') ||
        Object.values(endConnection(model, column, 'b')).some(rule => rule !== 'rigid')) return '';
    const foot = position(model, column.id, 0), corner = position(model, column.id, 1);
    const height = corner.y - foot.y;
    if (foot.x !== corner.x || !(height > 0)) return '';
    const { P, L } = tip;
    const columnBending = P * L ** 2 * height / column.EI;
    const armBending = P * L ** 3 / (3 * arm.EI);
    const columnAxial = P * height / column.EA;
    const shear = 1.2 * P * L / 120000;
    const withoutShear = columnBending + armBending + columnAxial;
    const tipRotation = -P * L * height / column.EI - P * L ** 2 / (2 * arm.EI);
    return '<p>Apply a downward unit force at the tip. The column has constant moment and normal force. The arm has a triangular moment diagram. In each member, multiply the real action by its unit-load counterpart before integrating.</p>' +
        equation(String.raw`\Delta_{\mathrm{column,b}}=\frac{PL^2h}{EI_{\mathrm{column}}},\quad
            \Delta_{\mathrm{arm,b}}=\frac{PL^3}{3EI_{\mathrm{arm}}},\quad
            \Delta_{\mathrm{column,a}}=\frac{Ph}{EA_{\mathrm{column}}}.`) +
        equation(displacement(String.raw`\Delta_{\mathrm{column,b}}`, columnBending) + ',\\quad ' +
            displacement(String.raw`\Delta_{\mathrm{arm,b}}`, armBending)) +
        equation(displacement(String.raw`\Delta_{\mathrm{column,a}}`, columnAxial) + ',\\quad ' +
            displacement(String.raw`\Delta_{\mathrm{b+a}}`, withoutShear)) +
        '<p>Include the arm’s shear strain using the lesson values ' + math(String.raw`K=1.2,\ GA=120\,000\,\mathrm{kN}`) +
        '. The canvas deflected shape shows the bending and axial response.</p>' +
        equation(String.raw`\Delta_{\mathrm s}=\frac{KPL}{GA},\quad` + displacement(String.raw`\Delta_{\mathrm s}`, shear) +
            ',\\quad ' + displacement(String.raw`\Delta_{\mathrm{total}}`, withoutShear + shear)) +
        '<p>A counterclockwise unit couple gives the tip rotation. Its virtual bending moment is constant on both members.</p>' +
        equation(angle(String.raw`\theta_C`, tipRotation));
}

function hingedMomentArea(model: Model): string {
    const [left, right] = model.members;
    const [load] = model.loads;
    if (model.members.length !== 2 || model.supports.length !== 2 || !load || model.loads.length !== 1 ||
        left.b !== right.a || !(left.EI > 0) || !(right.EI > 0) || load.member !== right.id ||
        load.kind !== 'force' || load.fx !== 0) return '';
    const joint = model.nodes.find(point => point.id === left.b);
    const connection = endConnection(model, right, 'a');
    if (!joint || connection.rotation !== 'free' || connection.axial !== 'rigid' || connection.transverse !== 'rigid' ||
        !model.supports.some(support => support.kind === 'fixed' && support.member === left.id && support.t === 0) ||
        !model.supports.some(support => support.kind === 'roller' && support.member === right.id &&
            support.t === 1 && Math.abs(support.angle % 180) === 90)) return '';
    const start = position(model, left.id, 0), end = position(model, right.id, 1);
    const leftLength = joint.x - start.x, rightLength = end.x - joint.x;
    if (start.y !== joint.y || end.y !== joint.y || leftLength <= 0 || rightLength <= 0) return '';
    const P = -load.fy;
    const hingeForce = P * (1 - load.t);
    const leftSlope = -hingeForce * leftLength ** 2 / (2 * left.EI);
    const common = -hingeForce * leftLength ** 3 / (3 * left.EI);
    const rightDeviation = (hingeForce * rightLength ** 3 - P * (rightLength * (1 - load.t)) ** 3) / (6 * right.EI);
    const rightSlope = -(common + rightDeviation) / rightLength;
    return '<p>Balance the span on the roller side to find the hinge force. Use the moment-area theorems on the fixed side to find the hinge displacement and the slope of its left face.</p>' +
        equation(displacement('v_B', common) + ',\\quad ' + angle(String.raw`\theta_{B^-}`, leftSlope)) +
        '<p>Start a new tangent on the right face. The roller has zero vertical displacement, which determines the second slope.</p>' +
        equation(displacement('t_{C/B^+}', rightDeviation) + ',\\quad ' + angle(String.raw`\theta_{B^+}`, rightSlope));
}

function pointBeamMethod(lesson: string, model: Model, member: string, station: number): string {
    if (model.members.length !== 1 || model.members[0].id !== member) return '';
    const combined = lesson === 'beam-superposition';
    const pointLoads = model.loads.filter(load => load.kind === 'force');
    // A zero load supplies the standard support and geometry checks when the
    // point-load case has been removed from the superposition drawing.
    const zeroPoint: Model['loads'][number] = { id: 'P', member, kind: 'force', t: 0.5, end: 1,
        fx: 0, fy: 0, mz: 0, qEnd: 0 };
    const pointCase = { ...model, loads: pointLoads.length ? pointLoads : [zeroPoint] };
    const beam = pointForceWorked(combined ? pointCase : model, station);
    if (!beam) return '';
    const { P, L, a, x, EI, thetaLeft, theta, leftReaction, displacement: v } = beam;
    const xLabel = '<p>At the current cut, ' + math('x=' + quantity(n(x), measureUnits.length)) + ' from the left support.</p>';
    if (combined) {
        const lineLoads = model.loads.filter(load => load.kind === 'distributed');
        const [line] = lineLoads;
        if (lineLoads.length > 1 || model.loads.length !== pointLoads.length + lineLoads.length ||
            (line && (line.t !== 0 || line.end !== 1 || line.fy !== line.qEnd || line.direction !== undefined))) return '';
        const uniform = (line?.fy ?? 0) * (x ** 4 - 2 * L * x ** 3 + L ** 3 * x) / (24 * EI);
        return xLabel + '<p>Use the same supports and flexural rigidity in both load cases. Add the upward-positive displacement from the point load to the uniform-load displacement from the load equation.</p>' +
            equation(displacement('v_P', v) + ',\\quad ' + displacement('v_w', uniform) + ',\\quad ' + displacement('v_P+v_w', v + uniform));
    }
    if (lesson === 'beam-integration') {
        return xLabel + '<p>Integrate the cut moment twice. Macaulay brackets are zero before the point load. The support conditions determine the starting tangent.</p>' +
            equation(String.raw`EI\,v(x)=\frac{A_yx^3-P\langle x-a\rangle^3}{6}+EI\,\theta_Ax.`) +
            equation(angle(String.raw`\theta_A`, thetaLeft) + ',\\quad ' + angle(String.raw`\theta(x)`, theta) +
                ',\\quad ' + displacement('v(x)', v));
    }
    if (lesson === 'beam-moment-area') {
        const deviation = (leftReaction * x ** 3 - P * Math.max(0, x - a) ** 3) / (6 * EI);
        return xLabel + '<p>The area of the signed ' + math('M/EI') + ' diagram gives the change of slope. Its first moment about the cut gives tangent deviation from the tangent at A.</p>' +
            equation(String.raw`t_{x/A}=\int_0^x\frac{(x-s)M(s)}{EI}\,\mathrm ds,\qquad v(x)=x\theta_A+t_{x/A}.`) +
            equation(angle(String.raw`\theta(x)-\theta_A`, theta - thetaLeft) + ',\\quad ' +
                displacement('t_{x/A}', deviation) + ',\\quad ' + displacement('v(x)', v));
    }
    const terms = beamUnitLoadIntegrals(P, L, a, x, EI);
    const total = terms.reduce((sum, term) => sum + term.value, 0);
    const rows = terms.map(term => '<tr><th scope="row">' + math(n(term.from) + '\\text{ to }' + n(term.to)) + '</th>' +
        [term.M0, term.M1, term.m0, term.m1, 1000 * term.value].map(value => '<td>' + math(n(value)) + '</td>').join('') + '</tr>');
    return xLabel + '<p>Apply a downward unit force at this cut. Split the product of the two moment diagrams where either diagram changes slope.</p>' +
        '<div class="worked-table"><table class="data-table"><thead><tr><th>Interval (m)</th><th>Real start (kN m)</th><th>Real end (kN m)</th>' +
        '<th>Virtual start (m)</th><th>Virtual end (m)</th><th>Contribution (mm)</th></tr></thead><tbody>' + rows.join('') +
        '</tbody></table></div>' +
        equation(String.raw`\Delta_{\downarrow}=\int_0^L\frac{Mm}{EI}\,\mathrm ds,\qquad` +
            displacement(String.raw`\Delta_{\downarrow}`, total));
}

export function renderLiveCourseMethod(lesson: string, model: Model, member: string, station: number): string {
    const solution = lesson === 'three-hinged-portal' ? threeHingeEquilibrium(model) :
        lesson === 'cantilever-energy' ? cantileverEnergy(model, member) :
        lesson === 'right-angle-cantilever' ? frameVirtualWork(model) :
        lesson === 'hinged-beam-moment-area' ? hingedMomentArea(model) : pointBeamMethod(lesson, model, member, station);
    return '<h2>' + methods[lesson] + '</h2>' + (solution ||
        '<p>The calculation applies to the lesson’s support and load arrangement. Restart the example to use that arrangement, or explore the edited drawing with the section readouts.</p>');
}
