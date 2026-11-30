/** Course deflection methods for a prismatic horizontal member supported by statics. */
import { courseStatics } from './course-statics.js';
import { angleVector, lineLoadAxis, position, type Model } from './engine.js';
import { loadLabels, loadLabelLatex } from './load-labels.js';
import { math, measureUnits, numberLatex, quantity } from './math.js';

type Term = { coefficient: number; start: number; power: number };
type BeamMethod = 'integration' | 'macaulay' | 'load-equation' | 'moment-area' | 'superposition' | 'energy';
const equation = (tex: string) => '<div class="worked-equation">' + math(tex, true) + '</div>';
const n = numberLatex;
const mm = String.raw`\mathrm{mm}`;
const rad = String.raw`\mathrm{rad}`;

/** Breakpoints in member fractions for sections and real/virtual products. */
export function memberBreakpoints(model: Model, member: string, extra: number[] = []): number[] {
    const stations = [0, 1, ...extra];
    for (const support of model.supports) if (support.member === member) stations.push(support.t);
    for (const load of model.loads) {
        if (load.member !== member) continue;
        stations.push(load.t);
        if (load.kind === 'distributed') stations.push(load.end);
    }
    return [...new Set(stations)].sort((a, b) => a - b);
}

/** Four-point Gauss–Legendre rule, exact for polynomials through degree seven. */
export function integratePolynomial(from: number, to: number, at: (s: number) => number): number {
    const centre = (from + to) / 2;
    const half = (to - from) / 2;
    return half * (0.347854845137454 * (at(centre - 0.861136311594053 * half) + at(centre + 0.861136311594053 * half)) +
        0.652145154862546 * (at(centre - 0.339981043584856 * half) + at(centre + 0.339981043584856 * half)));
}

function primitives(terms: Term[], x: number, integrations = 0): number {
    return terms.reduce((total, { coefficient, start, power }) => {
        if (x < start) return total;
        let divisor = 1;
        for (let order = 1; order <= integrations; order++) divisor *= power + order;
        return total + coefficient * (x - start) ** (power + integrations) / divisor;
    }, 0);
}

/** Construct M from signed actions. Its two continuous primitives give slope and displacement. */
export function courseBeam(model: Model) {
    if (model.members.length !== 1) return;
    const [member] = model.members;
    const start = position(model, member.id, 0), end = position(model, member.id, 1);
    const reversed = end.x < start.x;
    const L = Math.abs(end.x - start.x);
    const coordinate = (t: number) => (reversed ? 1 - t : t) * L;
    if (start.y !== end.y || L <= 0 || !(member.EI > 0) ||
        model.supports.some(support => support.kind === 'roller' && angleVector(support.angle).x !== 0)) return;
    const statics = courseStatics(model, member.id, 0.5, 'right');
    if (!statics) return;
    const terms: Term[] = [];
    const add = (coefficient: number, start: number, power: number) => {
        if (coefficient !== 0) terms.push({ coefficient, start, power });
    };
    for (const reaction of [statics.primaryReaction, statics.roller]) {
        if (!reaction) continue;
        const supportPosition = coordinate(reaction.support.t);
        add(reaction.fy, supportPosition, 1);
        add(-reaction.couple, supportPosition, 0);
    }
    for (const load of model.loads) {
        const x = coordinate(load.t);
        if (load.kind === 'force') add(load.fy, x, 1);
        else if (load.kind === 'moment') add(-load.mz, x, 0);
        else {
            const end = coordinate(load.end);
            const [a, b] = reversed ? [end, x] : [x, end];
            const axis = lineLoadAxis(load, reversed ? -1 : 1, 0);
            if (b <= a) continue;
            const qa = (reversed ? load.qEnd : load.fy) * axis.y;
            const qb = (reversed ? load.fy : load.qEnd) * axis.y;
            const slope = (qb - qa) / (b - a);
            // End the affine load at b by cancelling its end intensity and slope.
            add(qa / 2, a, 2); add(slope / 6, a, 3);
            add(-qb / 2, b, 2); add(-slope / 6, b, 3);
        }
    }
    const supports = model.supports.map(support => coordinate(support.t)).sort((a, b) => a - b);
    const [a, b] = supports;
    const first = (x: number) => primitives(terms, x, 1);
    const second = (x: number) => primitives(terms, x, 2);
    const c1 = b === undefined ? -first(a) : -(second(b) - second(a)) / (b - a);
    const c0 = -second(a) - a * c1;
    const EI = member.EI;
    return { L, EI, terms, supports, first, second, c1, c0, coordinate,
        moment: (x: number) => primitives(terms, x),
        slope: (x: number) => (first(x) + c1) / EI,
        displacement: (x: number) => (second(x) + x * c1 + c0) / EI };
}

function polynomial(coefficients: number[], variable: string): string {
    return coefficients.map((coefficient, power) => ({ coefficient, power }))
        .filter(({ coefficient }) => coefficient !== 0)
        .map(({ coefficient, power }) => (coefficient < 0 ? '-' : '+') +
            (Math.abs(coefficient) === 1 && power ? '' : n(Math.abs(coefficient))) +
            (power === 0 ? '' : variable + (power === 1 ? '' : '^{' + power + '}')))
        .join('').replace(/^\+/, '') || '0';
}

function bracketMoment(terms: Term[]): string {
    return terms.map(term => (term.coefficient < 0 ? '-' : '+') + n(Math.abs(term.coefficient)) +
        '\\langle x-' + n(term.start) + '\\rangle^{' + term.power + '}').join('').replace(/^\+/, '') || '0';
}

function intervalMoment(terms: Term[], from: number, to: number): number[] {
    const coefficients = [0, 0, 0, 0];
    const binomial = [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1]];
    for (const term of terms) {
        if (term.start >= (from + to) / 2) continue;
        for (let power = 0; power <= term.power; power++) {
            coefficients[power] += term.coefficient * binomial[term.power][power] *
                (from - term.start) ** (term.power - power);
        }
    }
    return coefficients;
}

export function renderCourseBeam(method: BeamMethod, model: Model, station: number): string {
    const beam = courseBeam(model);
    if (!beam) return '';
    const { L, EI, terms, supports, first, second } = beam;
    const member = model.members[0].id;
    const x = beam.coordinate(station);
    const result = equation(String.raw`\theta(x)=` + quantity(n(beam.slope(x)), rad) + ',\\quad v(x)=' +
        quantity(n(1000 * beam.displacement(x)), mm));
    const target = '<p>Evaluate the current section at ' + math('x=' + quantity(n(x), measureUnits.length)) +
        ' from the left end. Displacement is positive upward and rotation is positive counterclockwise.</p>';
    const cuts = memberBreakpoints(model, member).map(beam.coordinate).sort((a, b) => a - b);
    const boundary = supports.length === 1
        ? String.raw`v(a)=0,\quad\theta(a)=0` : String.raw`v(a)=0,\quad v(b)=0`;
    const boundaryValues = equation('a=' + n(supports[0]) +
        (supports[1] === undefined ? '' : ',\\quad b=' + n(supports[1])) + ',\\quad ' + boundary);
    if (method === 'superposition') {
        const labels = loadLabels(model);
        const contributions = model.loads.map(load => {
            const isolated = courseBeam({ ...model, loads: [load] })!;
            return loadLabelLatex(labels.get(load.id)!) + ':\\quad v_i(x)=' +
                quantity(n(1000 * isolated.displacement(x)), mm);
        });
        return '<h3>Keep the supports and stiffness in each load case</h3><p>Analyse each applied action with the same boundary conditions. Integrate its moment diagram twice and add the signed displacements.</p>' +
            boundaryValues + target + contributions.map(equation).join('') +
            equation('v(x)=\\sum_i v_i(x)=' + quantity(n(1000 * beam.displacement(x)), mm));
    }
    if (method === 'moment-area') {
        const a = supports[0], b = supports[1];
        const deviation = (s: number) => (second(s) - second(a) - (s - a) * first(a)) / EI;
        const change = (first(x) - first(a)) / EI;
        const tangent = b === undefined
            ? equation(String.raw`\theta(a)=0`)
            : equation(String.raw`\theta(a)=-\frac{t_{b/a}}{b-a}` + '=-\\frac{' + n(deviation(b)) + '}{' + n(b-a) +
                '}=' + quantity(n(beam.slope(a)), rad));
        return '<h3>1. Form the signed moment-curvature diagram</h3>' + equation('M(x)=' + bracketMoment(terms)) +
            '<h3>2. Find the tangent at the support</h3><p>The first theorem gives the change of slope. The second theorem gives tangent deviation by taking the first moment of the signed area about the target point.</p>' +
            boundaryValues + tangent +
            '<h3>3. Evaluate the selected section</h3>' + target +
            equation(String.raw`\theta(x)-\theta(a)=\int_a^x \frac{M(s)}{EI}\,\mathrm ds=` + quantity(n(change), rad)) +
            equation(String.raw`t_{x/a}=\int_a^x\frac{(x-s)M(s)}{EI}\,\mathrm ds=` + quantity(n(1000 * deviation(x)), mm)) +
            equation(String.raw`v(x)=(x-a)\theta(a)+t_{x/a}`) + result;
    }
    if (method === 'energy') {
        const [force] = model.loads;
        if (model.loads.length !== 1 || force.kind !== 'force' || force.fx !== 0) return '';
        const P = -force.fy;
        const work = cuts.slice(1).reduce((value, to, index) => value +
            integratePolynomial(cuts[index], to, s => beam.moment(s) ** 2 / (2 * EI)), 0);
        return '<h3>1. Integrate the bending strain energy</h3>' + equation('M(x)=' + bracketMoment(terms)) +
            equation(String.raw`U=\int_0^L\frac{M^2}{2EI}\,\mathrm ds=` + quantity(n(work), measureUnits.moment)) +
            '<h3>2. Balance the work at the point of the load</h3><p>The response here is the downward-positive displacement at the load. The gradually applied force does work equal to half the final force times that displacement.</p>' +
            equation(String.raw`\tfrac12 P\Delta=U,\quad \Delta=` + quantity(n(P === 0 ? 0 : 2000 * work / P), mm));
    }
    if (method === 'load-equation' && model.loads.some(load => load.kind !== 'distributed')) return '';
    const intervals = cuts.slice(1).map((to, index) => {
        const from = cuts[index];
        const moment = intervalMoment(terms, from, to);
        const v = [EI * beam.displacement(from), EI * beam.slope(from), ...moment.map((c, power) => c / ((power+1)*(power+2)))];
        const loadEquation = method === 'load-equation'
            ? equation(String.raw`EI\,\frac{\mathrm d^4v}{\mathrm dx^4}=q_y=` + polynomial([2*moment[2], 6*moment[3]], 's')) : '';
        return '<details' + (from <= x && (x < to || to === L && x === L) ? ' open' : '') + '><summary>' +
            math(n(from) + '\\le x\\le ' + n(to)) + ' m</summary>' + equation('s=x-' + n(from)) +
            loadEquation + equation('M=' + polynomial(moment, 's')) + equation('EI\\,v=' + polynomial(v, 's')) + '</details>';
    });
    const expression = method === 'macaulay'
        ? equation('M(x)=' + bracketMoment(terms)) +
            equation(String.raw`EI\,v(x)=\int_0^x(x-s)M(s)\,\mathrm ds+C_1x+C_2`)
        : intervals.join('');
    return '<h3>1. Form and integrate the ' + (method === 'load-equation' ? 'load equation' : 'moment equation') + '</h3>' +
        '<p>Use equilibrium for the reactions and for each section moment. The integration uses continuous displacement and slope where adjacent intervals meet.</p>' +
        expression + '<h3>2. Apply the boundary conditions</h3>' + boundaryValues +
        equation('C_1=' + quantity(n(beam.c1), String.raw`\mathrm{kN\,m^2}`) + ',\\quad C_2=' +
            quantity(n(beam.c0), String.raw`\mathrm{kN\,m^3}`)) +
        '<h3>3. Evaluate the displacement and rotation</h3>' + target + result;
}
