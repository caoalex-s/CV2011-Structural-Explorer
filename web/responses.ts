/** Section readouts, support reactions, stability, and response explanations. */
import { evaluateSection, nodeLabels, position } from './engine.js';
import type { Analysis, Model, Sample } from './engine.js';
import { courseColors, courseStroke, openJoint } from './symbols.js';
import { memberLabel, reactionSymbols } from './model-view.js';
import { math, measureUnits, quantity } from './math.js';
import { element as $, escapeHtml as escape, formatNumber as number, formatSectionResult } from './ui.js';

// Use the same member and hinge geometry as the drawing canvas.
function jointKey(label: string, symbol = '') {
    return `<div class="legend-item"><svg width="48" height="20" viewBox="0 0 48 20" aria-hidden="true">
        <path d="M2 10H46" stroke="${courseColors.member}" stroke-width="${courseStroke.member}"/>${symbol}
    </svg>${label}</div>`;
}

interface ResponseOptions {
    model: Model;
    analysis: Analysis;
    currentMember: string;
    sectionT: number;
    layer: string;
    cutSide: 'left' | 'right';
    resultsVisible: boolean;
}

const descriptions: Record<string, [
    string,
    string
]> = {
    M: ['Bending moment', `For a horizontal member directed rightward, positive ${math('M')} is sagging with tension at the bottom. A sagging moment plots above the beam on the compression side and below it on the tension side. Changing the plotting side preserves the signed moment. For an inclined member, use its local axis from the first joint to the second.`],
    V: ['Shear force', `Positive ${math('V')} acts downward on the right cut face of the left segment. On the opposite cut face its arrow reverses. Between point loads and applied moments, ${math(String.raw`\mathrm{d}M/\mathrm{d}x = V`)} and ${math(String.raw`\mathrm{d}V/\mathrm{d}x = -w`)} for downward-positive distributed intensity ${math('w')}.`],
    N: ['Normal force', `Positive normal force ${math('N')} represents tension. Negative values represent compression. The local member axis runs from the first joint to the second.`],
    displacement: ['Deflected shape and elastic curve', `The section readout gives global vertical displacement ${math('u_y')}, positive upward. The member's transverse displacement ${math('v')} is measured along its local normal. The slope ${math(String.raw`\theta = \mathrm{d}v/\mathrm{d}x`)} is positive anticlockwise in the local axes for small rotations. Global ${math('u_y')} equals local ${math('v')} for a rightward horizontal member. The drawing magnifies displacement; numerical values retain their actual magnitude.`],
    none: ['Structural model', 'Click a joint, support, load, or member to inspect it. Snap to a member interior while drawing to create a rigid connection. Crossing members remain separate.'],
};

/** Choose the correct one-sided limit before evaluating the local field. */
export function sampleSection(analysis: Analysis, currentMember: string, sectionT: number, side: 'left' | 'right' = 'right', model?: Model): Sample | undefined {
    const elements = analysis.elements.filter(e => e.member === currentMember);
    // Several distinct source stations can fall on one rounded mesh node.
    // Only the exterior faces of that group have numerical samples.
    const bounds = new Map<number, { first: number, last: number }>();
    function include(station: number) {
        const key = Number(station.toFixed(8));
        const group = bounds.get(key);
        bounds.set(key, { first: Math.min(group?.first ?? station, station),
            last: Math.max(group?.last ?? station, station) });
    }
    include(0);
    include(1);
    if (model) for (const action of [...model.loads, ...model.supports]) {
        if (action.member !== currentMember) continue;
        include(action.t);
        if ('end' in action && action.kind === 'distributed') include(action.end);
    }
    const start = (t: number) => bounds.get(Number(t.toFixed(8)))?.last ?? t;
    const end = (t: number) => bounds.get(Number(t.toFixed(8)))?.first ?? t;
    const useLeft = sectionT === 1 || (sectionT !== 0 && side === 'left');
    const element = elements.find(e => useLeft
        ? start(e.t0) < sectionT && sectionT <= end(e.t1)
        : start(e.t0) <= sectionT && sectionT < end(e.t1));
    if (!element) return;
    const a = start(element.t0), b = end(element.t1);
    const fraction = Math.max(0, Math.min(1, (sectionT - a) / (b - a)));
    return evaluateSection(element, fraction);
}

/** Present the current analysis without recalculating or modifying the model. */
export function renderResponses(options: ResponseOptions) {
    const { model, analysis, currentMember, sectionT, layer, cutSide, resultsVisible } = options;
    $<HTMLSelectElement>('section-member').innerHTML = model.members.map(m => `<option value="${escape(m.id)}" ${m.id === currentMember ? 'selected' : ''}>${memberLabel(model, m)}</option>`).join('');
    const member = model.members.find(m => m.id === currentMember);
    const length = member ? Math.hypot(position(model, member.id, 1).x - position(model, member.id, 0).x, position(model, member.id, 1).y - position(model, member.id, 0).y) : 0;
    const station = member ? `x = ${formatSectionResult(sectionT * length)} m, L = ${formatSectionResult(length)} m` : '—';
    const stationMath = member ? [
        math('x = ' + quantity(formatSectionResult(sectionT * length), measureUnits.length)),
        math('L = ' + quantity(formatSectionResult(length), measureUnits.length)),
    ] : ['—'];
    $('section-distance').innerHTML = stationMath.join(', ');
    const sample = sampleSection(analysis, currentMember, sectionT, cutSide, model);
    const note = document.getElementById('frame-overview-convention');
    const numericalOnly = model.loads.some(load => load.direction !== undefined);
    if (note) note.textContent = numericalOnly
        ? 'Section values use the numerical frame analysis. Show the worked solution for the load projections and section equilibrium.'
        : !sample && member && analysis.status === 'stable'
        ? 'The numerical mesh combines nearby stations here. Show the worked solution to check the selected face on the original drawing.'
        : 'The numerical analysis evaluates the selected cut directly. Show the worked solution to check this member, station and cut face.';
    const atBoundary = sectionT === 0 || sectionT === 1 || model.loads.some(l => l.member === currentMember && l.kind !== 'distributed' && l.t === sectionT)
        || model.supports.some(s => s.member === currentMember && s.t === sectionT);
    const face = atBoundary ? 'Just ' + cutSide : '';
    $('section-position').setAttribute('aria-valuetext', station + (face ? ', ' + face : ''));
    const responseFields = ['N', 'V', 'M', 'rotation', 'displacement'];
    const metrics = [
        ['Normal force ' + math('N'), sample?.N, 'kN'],
        ['Shear force ' + math('V'), sample?.V, 'kN'],
        ['Bending moment ' + math('M'), sample?.M, 'kN m'],
        ['Rotation ' + math('\\theta') + ' (anticlockwise +)', sample ? sample.rotation * 1000 : undefined, 'mrad'],
        ['Global vertical displacement ' + math('u_y') + ' (upward +)', sample ? sample.uy * 1000 : undefined, 'mm'],
    ];
    $('section-results').innerHTML = metrics.map(([label, value, unit], index) => `<div class="metric ${responseFields[index] === layer ? 'is-current' : ''}"><small>${label}${face && index < 3 ? ' (' + face.toLowerCase() + ')' : ''}</small><strong>${value === undefined ? '—' : formatSectionResult(Number(value))} <em>${unit}</em></strong></div>`).join('');
    // Classification stays visible; solver diagnostics are available on demand.
    const statusExpanded = $('status').querySelector('details')?.open ?? false;
    const classification = analysis.degree === 0 ? 'Statically determinate' : `Statically indeterminate (${analysis.degree})`;
    $('status').innerHTML = analysis.status === 'stable'
        ? `<details class="system-status" ${statusExpanded ? 'open' : ''}><summary><span class="stability-dot" aria-hidden="true"></span>Stable <span class="status-classification">· ${classification}</span></summary><div class="status-diagnostics">Degree of static indeterminacy: ${analysis.degree}. No free motion in the small-displacement model. Restrained stiffness matrix has full rank.<br>Equilibrium residual: ${analysis.residual!.toExponential(1)}</div></details>`
        : `<span class="status-pill ${analysis.status}">${analysis.status === 'unstable' ? 'Unstable (mechanism)' : analysis.status === 'empty' ? 'Start drawing' : 'Check model'}</span><span class="status-message">${escape(analysis.message)}</span>`;
    // In the drawing view the classification reads as a statement. Keep
    // solver diagnostics together with the optional computational checks.
    const diagnostic = document.querySelector('.drawing-workspace #worked-panel .portal-certificate');
    if (diagnostic) {
        diagnostic.querySelector('.status-diagnostics')?.remove();
        const status = $('status').querySelector('details');
        if (status) {
            diagnostic.append(status.querySelector('.status-diagnostics')!);
            status.replaceWith(...status.querySelector('summary')!.childNodes);
        }
    }
    $('reactions').innerHTML = analysis.reactions.map((r, i) => {
        const node = model.nodes.find(node => Math.hypot(node.x - r.x, node.y - r.y) < 1e-7);
        const joint = node ? nodeLabels(model).get(node.id) : undefined;
        const name = joint ? `Joint ${math(joint)}` : `Support ${i + 1}`;
        const [horizontalSymbol, verticalSymbol, momentSymbol] = reactionSymbols(joint);
        const horizontal = math(horizontalSymbol + ' = ' + quantity(number(r.fx), measureUnits.force));
        const vertical = math(verticalSymbol + ' = ' + quantity(number(r.fy), measureUnits.force));
        const moment = math(momentSymbol + ' = ' + quantity(number(r.mz), measureUnits.moment));
        return `<div class="reaction-row"><b>${name} at ${math(quantity(`(${number(r.x)}, ${number(r.y)})`, measureUnits.length))}</b><span>${horizontal}, ${vertical}</span>${Math.abs(r.mz) > 1e-7 ? `<span>${moment} (anticlockwise +)</span>` : ''}</div>`;
    }).join('');
    $('reactions').hidden = !resultsVisible;
    (document.querySelector('.support-reactions') as HTMLElement).hidden = analysis.status !== 'stable' || (!resultsVisible);
    $('section-results').hidden = !resultsVisible;
    $('response-title').textContent = descriptions[layer][0];
    $('response-description').innerHTML = descriptions[layer][1];
    $('legend').innerHTML = `<div class="legend-item"><span class="swatch" style="background:${courseColors.force}"></span>Applied forces and moments</div><div class="legend-item"><span class="swatch" style="background:${courseColors.reaction}"></span>Reactions and displaced shape</div>
        ${jointKey('Rigid continuity')}
        ${jointKey('Internal hinge', openJoint(24, 10, 5.5))}
        <p class="small">Spiral · Rotational spring<br>Circle between rails · Sliding joint<br>◇ Member-specific constraints</p><p class="small">Forces stay on their lines of action. Moment arcs are centred at their application points. A ground pin does not create an internal hinge.</p><p class="small">At a point action, choose the section immediately to its left or right. The member endpoints use their inward limits. The cut values follow the element equations between plotted points.</p>`;
    return { sample, stationMath, face };
}
