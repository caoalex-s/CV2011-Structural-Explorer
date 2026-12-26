import { distributedLoad, loadEnvelopes } from './distributed-load.js';
import { retainedSegment, type Portion } from './section-portion.js';
import { lineLoadAxis, nodeLabels, type Load, type Analysis, type Model, type Sample } from './engine.js';
import { loadLabelLatex, loadLabels } from './load-labels.js';
import { memberLabel } from './model-view.js';
import { math, measureUnits, quantity } from './math.js';
import { sampleSection } from './responses.js';
import { courseColors, forceSymbol, momentSymbol, sectionMomentSymbol } from './symbols.js';
import { escapeHtml, formatSectionResult, sectionValue } from './ui.js';

type Side = 'left' | 'right';

// Draw in member axes so the same sign convention applies to inclined members.
// At the original ends the resultant includes all connections, supports and
// applied end loads. Interior actions are shown individually.
export function sectionFreeBody(model: Model, analysis: Analysis, memberId: string,
    t: number, side: Side, cut: Sample, portion: Portion = 'start', caseIndex?: number, trial = false) {
    const suffix = trial ? '-trial' : caseIndex === undefined ? '' : '-load-' + caseIndex;
    const member = model.members.find(m => m.id === memberId)!;
    const start = model.nodes.find(n => n.id === member.a)!;
    const end = model.nodes.find(n => n.id === member.b)!;
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    const c = (end.x - start.x) / length, s = (end.y - start.y) / length;
    const segment = retainedSegment(t, side, portion);
    const { retainEnd, from, to } = segment;
    const width = 580, height = 224;
    const left = 94, right = 486, y = 102, dimensionY = 184;
    const x = (station: number) => left + (right - left) * (station - from) / (to - from);
    const labels = loadLabels(model);
    const annotations: string[] = [];
    const occupied: { x: number; y: number }[] = [];
    const rows: string[] = [];
    const appliedNames: string[] = [];
    const crowdedLabels: string[] = [];
    function label(px: number, py: number, latex: string, role: string) {
        annotations.push(`<span class="section-fbd-math" data-fbd-label="${role}" style="left:${100 * px / width}%;top:${100 * py / height}%">${math(latex)}</span>`);
        occupied.push({ x: px, y: py });
    }
    function loadLabel(px: number, py: number, latex: string, role = 'applied') {
        // Give nearby actions separate label lanes while keeping every arrow on
        // its original line of action. The expanded action list gives exact stations.
        for (const lane of [py, 49, 25, 157, 14]) {
            if (occupied.every(other => Math.abs(other.x - px) >= 48 || Math.abs(other.y - lane) >= 23)) {
                label(px, lane, latex, role);
                return;
            }
        }
        crowdedLabels.push(math(latex));
    }
    function actionRow(station: number, X: number, Y: number, C: number, name: string) {
        const position = math('x = ' + quantity(formatSectionResult(station * length), measureUnits.length));
        const components = math(quantity(`(${formatSectionResult(X)}, ${formatSectionResult(Y)})`, measureUnits.force));
        rows.push(`<li>${name} at ${position}, with force ${components} and couple ${math(quantity(formatSectionResult(C), measureUnits.moment))}.</li>`);
    }
    function externalAction(station: number, fx: number, fy: number, moment: number, name: string,
        color: string, gap = 0, fromOrigin = false, arrowLength = 42) {
        const X = sectionValue(fx), Y = sectionValue(fy), C = sectionValue(moment);
        actionRow(station, X, Y, C, name);
        return forceSymbol(x(station), y, X, Y, color, '', arrowLength, gap, fromOrigin)
            + momentSymbol(x(station), y, C, color, '', 34);
    }
    const opposite = retainEnd ? 1 : 0;
    const endValues = sampleSection(analysis, memberId, opposite, retainEnd ? 'left' : 'right', model);
    if (!endValues) return '<p>The numerical mesh combines actions near the member end. Its end resultant cannot be separated for this free body.</p>';
    const sign = retainEnd ? 1 : -1;
    const cutX = x(t), endX = x(opposite), outward = -sign;
    const horizontal = start.y === end.y && start.x < end.x;
    const portionName = horizontal ? (retainEnd ? 'right' : 'left') : (retainEnd ? 'end' : 'start');
    const node = nodeLabels(model).get(retainEnd ? end.id : start.id)!;
    // Show a force or couple applied at a free tip under its original load
    // label. At a connection the resultant includes the adjoining members.
    const endId = retainEnd ? end.id : start.id;
    const freeTip = !model.supports.some(p => p.member === memberId && p.t === opposite) &&
        !model.members.some(m => m !== member && (m.a === endId || m.b === endId));
    const endFx = freeTip ? 0 : sectionValue(sign * endValues.N);
    const endFy = freeTip ? 0 : sectionValue(-sign * endValues.V);
    const endMoment = freeTip ? 0 : sectionValue(sign * endValues.M);
    // In an attempt, assume all three cut actions positive, including zeros.
    const cutFx = trial ? -sign : sectionValue(-sign * cut.N);
    const cutFy = trial ? sign : sectionValue(sign * cut.V);
    const cutMoment = trial ? -sign : sectionValue(-sign * cut.M);
    label(endX - outward * 49, y - 12, node, 'end');
    const dimension = t === 0 || t === 1 ? 'L' : retainEnd ? 'L-x' : 'x';
    label((left + right) / 2, dimensionY - 14, dimension, 'dimension');
    label(cutX, dimensionY + 22, '\\text{Cut}', 'cut');
    const endForceSymbol = endFx && endFy ? `R_{${node}}` : `${node}_{${endFx ? 'x' : 'y'}}`;
    if (endFx || endFy) label(endX - outward * 43, y + 49, endForceSymbol, 'end-force');
    if (endMoment) label(endX - outward * 49, y - 55, `M_{${node}}`, 'end-couple');
    if (cutFx) label(cutX + outward * 57, y + 16, 'N(x)', 'normal');
    if (cutFy) label(cutX + outward * 49, y + 48, 'V(x)', 'shear');
    // Keep the labels outside the distributed load envelope. Arrows and
    // moment arcs retain the same origin on the physical cut.
    if (cutMoment) label(cutX + outward * 49, y - 61, 'M(x)', 'moment');
    let arrows = freeTip ? '' :
        externalAction(opposite, endFx, endFy, endMoment, 'Net member-end action', courseColors.reaction);
    const includes = (station: number) => segment.includes(station) && (station !== opposite || freeTip);
    const memberLoads = model.loads.filter(load => load.member === memberId);
    const envelopes = loadEnvelopes(memberLoads);
    const envelopeHeight = 43;
    for (const load of memberLoads) {
        const label = labels.get(load.id)!;
        let drawing = '';
        if (load.kind === 'distributed') {
            const first = Math.max(from, load.t);
            const stop = Math.min(to, load.end);
            if (stop <= first) continue;
            const profile = envelopes.profiles.get(load.id)!;
            const intensity = (station: number, source: Pick<Load, 'fy' | 'qEnd'> = load) =>
                source.fy + (source.qEnd - source.fy) * (station - load.t) / (load.end - load.t);
            const axis = lineLoadAxis(load, c, s);
            const axial = c*axis.x + s*axis.y, transverse = -s*axis.x + c*axis.y;
            // At a cut or concentrated action use a plain end line. The
            // nearby arrow is then unambiguously the separate force.
            const limit = (station: number) => ({
                x: x(station), y, intensity: intensity(station, profile),
                boundaryOnly: station === t || station === opposite && !freeTip ||
                    model.loads.some(other => other.member === memberId && other.kind === 'force' && other.t === station),
            });
            drawing = distributedLoad(limit(first), limit(stop), { x: axial, y: transverse }, envelopeHeight, undefined, envelopes.maximum, profile.divider);
            const station = (value: number) => math('x = ' + quantity(formatSectionResult(value), measureUnits.length));
            const loadIntensity = (value: number) => math(quantity(formatSectionResult(value), '\\mathrm{kN/m}'));
            loadLabel(x((first + stop) / 2), y - 64, loadLabelLatex(label));
            rows.push(`<li>${math(loadLabelLatex(label))} acts from ${station(first*length)} to ${station(stop*length)}, with ${load.direction === undefined ? 'global vertical intensity' : load.direction === 'member-normal' ? 'intensity along local ' + math('+y') : 'intensity along global ' + math(String(load.direction) + '^\\circ')} from ${loadIntensity(intensity(first))} to ${loadIntensity(intensity(stop))}.</li>`);
        } else if (includes(load.t)) {
            const X = load.kind === 'force' ? c*load.fx+s*load.fy : 0;
            const Y = load.kind === 'force' ? -s*load.fx+c*load.fy : 0;
            const C = load.kind === 'moment' ? load.mz : 0;
            const latex = loadLabelLatex(label);
            // Separate a concentrated force from the distributed-load envelope.
            // At a cut, point the force from above the beam or towards the top
            // so it cannot cover the shear arrow below the beam.
            const atCut = load.t === t;
            const above = atCut || Y < 0;
            // Stack a transverse point force above a coincident load envelope.
            // Its shaft and dotted extension stay on the physical line of action.
            const stacked = Math.abs(X)<1e-9 && (atCut || Y<0) && memberLoads.some(other=>
                other.kind==='distributed' && Math.max(from,other.t)<Math.min(to,other.end) &&
                other.t<=load.t && other.end>=load.t);
            const gap = stacked ? envelopeHeight + 5 : atCut ? 15 : 0;
            const arrowLength = stacked ? 34 : above ? 59 : 42;
            if (sectionValue(Math.hypot(X, Y))) {
                const labelX = atCut || stacked ? x(load.t) - outward * 30 :
                    x(load.t) - 30 * X / Math.hypot(X, Y);
                loadLabel(labelX, above ? y - 77 : y + 59, latex);
            } else if (sectionValue(C)) {
                loadLabel(x(load.t) - outward * 36, y + 53, latex);
            }
            drawing = externalAction(load.t, X, Y, C, math(latex), courseColors.force,
                gap, atCut && Y > 0, arrowLength);
        } else continue;
        appliedNames.push(label);
        arrows += `<g data-load-id="${escapeHtml(load.id)}">${drawing}</g>`;
    }
    for (const reaction of analysis.reactions) {
        const support = model.supports.find(p => p.member === memberId && reaction.supports.includes(p.id) && includes(p.t));
        if (support) {
            const latex = `R_{${model.supports.indexOf(support) + 1}}`;
            const transverse = -s*reaction.fx+c*reaction.fy;
            const atCut = support.t === t;
            loadLabel(atCut ? cutX - outward * 30 : x(support.t), atCut ? y - 63 : y + 61, latex, 'end-force');
            arrows += externalAction(support.t, c*reaction.fx+s*reaction.fy, transverse,
                reaction.mz, 'Support reaction ' + math(latex), courseColors.reaction,
                atCut ? 15 : 0, atCut && transverse > 0);
        }
    }
    actionRow(t, cutFx, cutFy, cutMoment, 'Cut action');
    // Give the zigzag room by leaving a small gap along the action line.
    arrows += `<g data-cut-action="N">${forceSymbol(cutX, y, cutFx, 0, courseColors.force, '', 36, 13, cutFx*outward > 0)}</g>
        <g data-cut-action="V">${forceSymbol(cutX, y, 0, cutFy, courseColors.force, '', 36, 15, cutFy < 0)}</g>
        <g data-cut-action="M">${sectionMomentSymbol(cutX, y, cutMoment, outward)}</g>`;
    const station = formatSectionResult(t*length);
    const name = memberLabel(model, member);
    const caption = `Member ${escapeHtml(name)} at x = ${station} m (just ${side})`;
    const cutActions = [
        math('N = ' + quantity(formatSectionResult(cut.N), measureUnits.force)),
        math('V = ' + quantity(formatSectionResult(cut.V), measureUnits.force)),
        math('M = ' + quantity(formatSectionResult(cut.M), measureUnits.moment)),
    ].join(' ');
    const reversed = (['N','V','M'] as const).filter(name=>Number(formatSectionResult(cut[name]))<0);
    const directions = reversed.length ? ' For '+math(reversed.join(', '))+
        ', the negative sign reverses the assumed direction.' : '';
    const figure = `<figure><figcaption>Member ${math(name.replace(' ','\\,'))} at ${math('x = ' + quantity(station, measureUnits.length))} (just ${side})</figcaption><div class="section-fbd-plot"><svg id="section-fbd${suffix}" viewBox="0 0 ${width} ${height}" role="img"
        data-member="${escapeHtml(memberId)}" data-parameter="${t}" data-side="${side}" data-portion="${retainEnd ? 'end' : 'start'}" aria-label="${caption}. Retained ${retainEnd ? 'end' : 'start'} portion. Applied actions: ${escapeHtml(appliedNames.join(', ') || 'none')}." aria-describedby="fbd-description${suffix}">
        <title>${caption}. Retained ${retainEnd ? 'end' : 'start'} portion in member axes.</title>
        <path class="section-fbd-guide" d="M${left} ${dimensionY}H${right}M${left} ${dimensionY-9}v18M${right} ${dimensionY-9}v18
            M${left-5} ${dimensionY+5}l10-10M${right-5} ${dimensionY+5}l10-10"/>
        <path class="section-fbd-member" d="M${left} ${y}H${right}" stroke="${courseColors.member}"/>
        <path class="section-fbd-face" data-cut-face data-origin-x="${cutX}" data-origin-y="${y}" stroke="${courseColors.member}"
            d="M${cutX} ${y-8}v3l5 2.5-10 5 5 2.5v3"/>
        ${arrows}</svg><div class="section-fbd-labels" aria-label="Diagram notation">${annotations.join('')}</div></div>
        ${crowdedLabels.length ? `<p>Additional actions on this portion include ${crowdedLabels.join(', ')}.</p>` : ''}
        `;
    if (trial) return figure+`<p class="small" id="fbd-description${suffix}">The cut actions are assumed positive. A negative answer reverses the corresponding arrow.</p></figure>`;
    return figure+`<p class="fbd-values">${cutActions}</p>
        <p class="small" id="fbd-description${suffix}">The zigzag marks the cut. The ${portionName} segment is retained. The arrows show the actual directions of the forces and couples.${directions}</p>
        <details><summary>Forces and couples on the free body</summary><p>The local coordinate ${math('x')} runs from the member start to its end. Force components are in member axes. Couples in this list are positive counterclockwise. ${freeTip ? '' : `The net action at ${math(node)} includes the forces and couples transferred or applied at that end.`}</p><ul>${rows.join('')}</ul></details></figure>`;
}
