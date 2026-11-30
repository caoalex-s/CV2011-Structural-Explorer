/** Whole-structure and section equilibrium for rigid, determinate drawings. */
import { angleVector, endConnection, lineLoadAxis, nodeLabels, position, type Model, type Support } from './engine.js';
import { loadLabelLatex, loadLabels } from './load-labels.js';
import { math, measureUnits, numberLatex, quantity } from './math.js';
import { memberLabel } from './model-view.js';
import { escapeHtml } from './ui.js';

type Point = { x: number; y: number };
type Action = { label: string; point: Point; fx: number; fy: number; couple: number };
type Side = 'left' | 'right';
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const momentAbout = (action: Action, point: Point) =>
    (action.point.x - point.x) * action.fy - (action.point.y - point.y) * action.fx + action.couple;

function reachableNodes(model: Model, firstNode: string, skipMember?: string, stopNode?: string): Set<string> {
    const visited = new Set([firstNode]);
    // Set iteration also visits the nodes added by each step.
    for (const node of visited) {
        if (node === stopNode) continue;
        for (const member of model.members) {
            if (member.id === skipMember) continue;
            if (member.a === node) visited.add(member.b);
            if (member.b === node) visited.add(member.a);
        }
    }
    return visited;
}

/** Return the retained actions in kN and kN m. Stations are member fractions. */
function appliedActions(model: Model, range: (memberId: string) => [number, number] | undefined,
    includes: (memberId: string, station: number) => boolean): Action[] {
    const labels = loadLabels(model);
    const actions: Action[] = [];
    for (const load of model.loads) {
        const label = loadLabelLatex(labels.get(load.id)!);
        if (load.kind !== 'distributed') {
            if (includes(load.member, load.t)) {
                actions.push({ label, point: position(model, load.member, load.t),
                    fx: load.kind === 'force' ? load.fx : 0, fy: load.kind === 'force' ? load.fy : 0,
                    couple: load.kind === 'moment' ? load.mz : 0 });
            }
            continue;
        }
        const retained = range(load.member);
        if (!retained) continue;
        const first = Math.max(load.t, retained[0]);
        const last = Math.min(load.end, retained[1]);
        if (first >= last) continue;
        const start = position(model, load.member, 0);
        const end = position(model, load.member, 1);
        const length = Math.hypot(end.x - start.x, end.y - start.y);
        const axis = lineLoadAxis(load, (end.x - start.x) / length, (end.y - start.y) / length);
        const intensity = (station: number) =>
            load.fy + (load.qEnd - load.fy) * (station - load.t) / (load.end - load.t);
        const firstIntensity = intensity(first);
        const lastIntensity = intensity(last);
        // Split at a sign change. A signed area of zero can still exert a moment.
        const changesSign = firstIntensity !== 0 && lastIntensity !== 0 && Math.sign(firstIntensity) !== Math.sign(lastIntensity);
        const zero = changesSign ? first + (last - first) * firstIntensity / (firstIntensity - lastIntensity) : last;
        const regions = changesSign
            ? [{ from: first, to: zero, fromIntensity: firstIntensity, toIntensity: 0, label: `${label}^{(a)}` },
                { from: zero, to: last, fromIntensity: 0, toIntensity: lastIntensity, label: `${label}^{(b)}` }]
            : [{ from: first, to: last, fromIntensity: firstIntensity, toIntensity: lastIntensity, label }];
        for (const region of regions) {
            const intensitySum = region.fromIntensity + region.toIntensity;
            if (intensitySum === 0) continue;
            const extent = region.to - region.from;
            const force = intensitySum * (extent * length) / 2;
            const centroid = region.from + extent * (region.fromIntensity + 2 * region.toIntensity) / (3 * intensitySum);
            actions.push({ label: region.label, point: position(model, load.member, centroid),
                fx: force * axis.x, fy: force * axis.y, couple: 0 });
        }
    }
    return actions;
}

/** Solve a tree by whole-body equilibrium or by taking moments on both sides of one hinge. */
export function courseStatics(model: Model, memberId: string, t: number, side: Side) {
    const selected = model.members.find(member => member.id === memberId);
    if (!selected || !Number.isFinite(t) || t < 0 || t > 1 || model.members.length + 1 !== model.nodes.length ||
        reachableNodes(model, selected.a).size !== model.nodes.length) return;
    const releases: string[] = [];
    for (const member of model.members) {
        for (const end of ['a', 'b'] as const) {
            const connection = endConnection(model, member, end);
            if (connection.axial !== 'rigid' || connection.transverse !== 'rigid') return;
            if (connection.rotation === 'free') releases.push(member[end]);
            else if (connection.rotation !== 'rigid') return;
        }
    }
    const primary = model.supports.find(support => support.kind === 'fixed' || support.kind === 'pin');
    const roller = model.supports.find(support => support.kind === 'roller');
    const secondPin = primary?.kind === 'pin' && model.supports.find(support => support !== primary && support.kind === 'pin');
    const hingedSupport = secondPin || (primary?.kind === 'fixed' && roller);
    const isHinged = releases.length === 1 && model.supports.length === 2 && !!hingedSupport;
    if (!primary || (!isHinged && (releases.length > 0 ||
        (primary.kind === 'fixed' ? model.supports.length !== 1 : model.supports.length !== 2 || !roller)))) return;

    const names = nodeLabels(model);
    function supportLabel(support: Support) {
        const member = model.members.find(item => item.id === support.member)!;
        const node = support.t === 0 ? names.get(member.a) : support.t === 1 ? names.get(member.b) : undefined;
        return node ?? `S_{${model.supports.indexOf(support) + 1}}`;
    }
    const origin = position(model, primary.member, primary.t);
    const primaryLabel = supportLabel(primary);
    const external = appliedActions(model, () => [0, 1], () => true);
    const externalMoments = external.map(action => momentAbout(action, origin));
    const externalMoment = sum(externalMoments);
    const reactions: (Action & { support: Support })[] = [];
    let arm = 0;
    let rollerForce = 0;
    let hinge: { label: string; point: Point; primaryLoads: Action[]; secondLoads: Action[];
        secondLabel: string; primarySide: string[]; secondSide: string[] } | undefined;
    let pinReaction: { fx: number; fy: number } | undefined;
    if (roller && !isHinged) {
        const point = position(model, roller.member, roller.t);
        const direction = angleVector(roller.angle);
        arm = momentAbout({ label: '', point, fx: direction.x, fy: direction.y, couple: 0 }, origin);
        // A roller whose reaction passes through the pin cannot resist a moment about it.
        const distance = Math.hypot(point.x - origin.x, point.y - origin.y);
        if (Math.abs(arm) <= 1e-10 * distance) return;
        rollerForce = -externalMoment / arm;
        reactions.push({ label: `R_{${supportLabel(roller)}}`, point, fx: rollerForce * direction.x,
            fy: rollerForce * direction.y, couple: 0, support: roller });
    }
    if (isHinged && hingedSupport) {
        const hingeId = releases[0];
        const joint = model.nodes.find(node => node.id === hingeId)!;
        if (model.members.filter(member => member.a === hingeId || member.b === hingeId).length !== 2) return;
        const supportMember = model.members.find(member => member.id === primary.member)!;
        const sideNodes = reachableNodes(model, supportMember.a === hingeId ? supportMember.b : supportMember.a,
            undefined, hingeId);
        const primarySide = model.members.filter(member => (member.a !== hingeId && sideNodes.has(member.a)) ||
            (member.b !== hingeId && sideNodes.has(member.b)));
        if (primarySide.some(member => member.id === hingedSupport.member)) return;
        const primaryIds = new Set(primarySide.map(member => member.id));
        const sideLoads = (keepPrimary: boolean) => appliedActions(model,
            id => primaryIds.has(id) === keepPrimary ? [0, 1] : undefined,
            id => primaryIds.has(id) === keepPrimary);
        const primaryLoads = sideLoads(true), secondLoads = sideLoads(false);
        const otherPoint = position(model, hingedSupport.member, hingedSupport.t);
        const secondLabel = supportLabel(hingedSupport);
        const other = { label: `R_{${secondLabel}}`, point: otherPoint, fx: 0, fy: 0, couple: 0, support: hingedSupport };
        if (hingedSupport.kind === 'roller') {
            const direction = angleVector(hingedSupport.angle);
            arm = momentAbout({ ...other, fx: direction.x, fy: direction.y }, joint);
            if (Math.abs(arm) <= 1e-10 * Math.hypot(otherPoint.x - joint.x, otherPoint.y - joint.y)) return;
            rollerForce = -sum(secondLoads.map(action => momentAbout(action, joint))) / arm;
            other.fx = rollerForce * direction.x;
            other.fy = rollerForce * direction.y;
        } else {
            const ax = joint.y - origin.y, ay = origin.x - joint.x;
            const bx = joint.y - otherPoint.y, by = otherPoint.x - joint.x;
            const determinant = ax * by - ay * bx;
            if (Math.abs(determinant) <= 1e-10 * Math.hypot(ax, ay) * Math.hypot(bx, by)) return;
            const fx = sum(external.map(action => action.fx)), fy = sum(external.map(action => action.fy));
            const left = -sum(primaryLoads.map(action => momentAbout(action, joint)));
            // Eliminate the second support components using whole-body force balance.
            const right = sum(secondLoads.map(action => momentAbout(action, joint))) - bx * fx - by * fy;
            pinReaction = { fx: (left * by - ay * right) / determinant, fy: (ax * right - left * bx) / determinant };
            other.fx = -fx - pinReaction.fx;
            other.fy = -fy - pinReaction.fy;
        }
        reactions.push(other);
        hinge = { point: joint, label: names.get(hingeId)!, primaryLoads, secondLoads, secondLabel,
            primarySide: primarySide.map(member => memberLabel(model, member)),
            secondSide: model.members.filter(member => !primaryIds.has(member.id)).map(member => memberLabel(model, member)) };
    }
    const horizontal = [...external, ...reactions].map(action => action.fx);
    const vertical = [...external, ...reactions].map(action => action.fy);
    const primaryReaction = { label: `R_{${primaryLabel}}`, point: origin,
        fx: pinReaction?.fx ?? -sum(horizontal), fy: pinReaction?.fy ?? -sum(vertical),
        couple: primary.kind === 'fixed' ? -externalMoment - sum(reactions.map(action => momentAbout(action, origin))) : 0,
        support: primary };
    reactions.unshift(primaryReaction);

    // At the start use the end portion and its inward section limit.
    const retainEnd = t === 0;
    const retainedNodes = reachableNodes(model, retainEnd ? selected.b : selected.a, selected.id);
    const retainedMembers = model.members.filter(member => member !== selected && retainedNodes.has(member.a));
    const retainedIds = new Set(retainedMembers.map(member => member.id));
    const includes = (id: string, station: number) => id !== memberId ? retainedIds.has(id)
        : retainEnd ? station > 0 : station < t || t < 1 && station === t && side === 'right';
    const actions = [
        ...reactions.filter(({ support }) => includes(support.member, support.t)),
        ...appliedActions(model, id => id === memberId ? (retainEnd ? [t, 1] : [0, t])
            : retainedIds.has(id) ? [0, 1] : undefined, includes),
    ];
    const cut = position(model, memberId, t);
    const start = position(model, memberId, 0);
    const end = position(model, memberId, 1);
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    const c = (end.x - start.x) / length;
    const s = (end.y - start.y) / length;
    const cutActions = actions.map(action => ({ ...action, axial: c * action.fx + s * action.fy,
        transverse: -s * action.fx + c * action.fy, aboutCut: momentAbout(action, cut) }));
    const axial = sum(cutActions.map(action => action.axial));
    const transverse = sum(cutActions.map(action => action.transverse));
    const moment = sum(cutActions.map(action => action.aboutCut));
    const sign = retainEnd ? -1 : 1;
    return { external, externalMoments, horizontal, vertical, origin, cut,
        primaryLabel, primaryReaction, roller: roller ? reactions[1] : undefined, hinge, reactions, arm, rollerForce,
        cutActions, station: t * length,
        retainEnd, retainedMembers, selected,
        N: -sign * axial, V: sign * transverse, M: -sign * moment };
}

function signedTerms(values: number[]): string {
    const terms = values.filter(value => value !== 0).map(value =>
        (value < 0 ? '-' : '+') + numberLatex(Math.abs(value))).join('');
    return terms.replace(/^\+/, '') || '0';
}

function momentTerms(actions: Action[], centre: Point): string {
    const terms: string[] = [];
    function addProduct(lever: number, force: number) {
        if (lever === 0 || force === 0) return;
        const sign = Math.sign(lever) === Math.sign(force) ? '+' : '-';
        terms.push(`${sign}(${numberLatex(Math.abs(force))})(${numberLatex(Math.abs(lever))})`);
    }
    for (const action of actions) {
        addProduct(action.point.x - centre.x, action.fy);
        addProduct(centre.y - action.point.y, action.fx);
        if (action.couple !== 0) terms.push((action.couple < 0 ? '-' : '+') + numberLatex(Math.abs(action.couple)));
    }
    return terms.join('').replace(/^\+/, '') || '0';
}

function balance(equilibrium: string, unknown: string, terms: string, value: number, unit: string,
    coefficient = 1): string {
    const term = coefficient === 1 ? unknown : coefficient === -1 ? '-' + unknown
        : `(${numberLatex(coefficient)})${unknown}`;
    return `<div class="worked-equation">${math(`\\sum ${equilibrium}=0\\qquad
        ${term}+(${terms})=0`, true)}
        ${math(`${unknown}=${quantity(numberLatex(value), unit)}`, true)}</div>`;
}

/** Render the hand calculation before any checker-specific equations. */
export function renderCourseStatics(model: Model, member: string, station: number, side: Side): string {
    const result = courseStatics(model, member, station, side);
    if (!result) return '';
    const { force, moment, length } = measureUnits;
    const value = (magnitude: number, unit: string) => math(quantity(numberLatex(magnitude), unit));
    const { primaryLabel, primaryReaction, roller, hinge, cutActions, retainEnd } = result;
    const appliedMoments = momentTerms(result.external, result.origin);
    const momentBalance = roller
        ? balance(`M_{${primaryLabel}}`, roller.label, appliedMoments, result.rollerForce, force, result.arm)
        : balance(`M_{${primaryLabel}}`, `M_{${primaryLabel}}`, appliedMoments, primaryReaction.couple, moment);
    const retained = result.retainedMembers.map(member => escapeHtml(memberLabel(model, member))).join(', ');
    const rows = cutActions.map(action => `<tr><th scope="row">${math(action.label)}</th>
        <td>${value(action.axial, force)}</td><td>${value(action.transverse, force)}</td>
        <td>${value(action.aboutCut, moment)}</td></tr>`).join('');
    const sign = retainEnd ? -1 : 1;
    let equilibrium = `<h3>1. Determine the support reactions</h3>
        <p>Use the whole ${model.members.length === 1 ? 'beam' : 'frame'} as the free body. Take rightward forces, upward forces, and counterclockwise moments as positive. Take moments about ${math(primaryLabel)} first to eliminate its force components.</p>
        ${model.loads.some(load => load.kind === 'distributed') ? '<p>Replace each distributed load by its signed area acting at the centroid of its load diagram. If the load changes sign, take one resultant for each region. After cutting, find the resultants for the retained lengths.</p>' : ''}
        ${roller ? `<p>Take the roller reaction ${math(roller.label)} as positive along the support normal.</p>` : ''}
        ${momentBalance}
        <p>Apply horizontal and vertical force equilibrium in the global axes.</p>
        ${balance('F_x', `{${primaryLabel}}_x`, signedTerms(result.horizontal), primaryReaction.fx, force)}
        ${balance('F_y', `{${primaryLabel}}_y`, signedTerms(result.vertical), primaryReaction.fy, force)}`;
    if (hinge && roller) {
        equilibrium = `<h3>1. Split the frame at the internal hinge</h3>
          <p>Retain ${escapeHtml(hinge.secondSide.join(', '))}. Take moments about the hinge ${math(hinge.label)}
          to eliminate its forces and solve for the roller reaction. Then take moments about the fixed support
          on the whole structure and apply the two force balances.</p>
          ${balance(`M_{${hinge.label}}`, roller.label, momentTerms(hinge.secondLoads, hinge.point),
            result.rollerForce, force, result.arm)}
          ${balance(`M_{${primaryLabel}}`, `M_{${primaryLabel}}`, momentTerms([...result.external, roller], result.origin),
            primaryReaction.couple, moment)}
          ${balance('F_x', `{${primaryLabel}}_x`, signedTerms(result.horizontal), primaryReaction.fx, force)}
          ${balance('F_y', `{${primaryLabel}}_y`, signedTerms(result.vertical), primaryReaction.fy, force)}`;
    } else if (hinge) {
        const [first, second] = result.reactions;
        const momentBalance = (action: Action, label: string, applied: Action[]) => {
            const dx = action.point.x - hinge.point.x, dy = action.point.y - hinge.point.y;
            return math(`\\sum M_{${hinge.label}}=0\\qquad
                (${numberLatex(dx)}){${label}}_y-(${numberLatex(dy)}){${label}}_x+
                (${momentTerms(applied, hinge.point)})=0`, true);
        };
        const reaction = (label: string, action: Action) => math(
            `{${label}}_x=${quantity(numberLatex(action.fx), force)},\\quad
              {${label}}_y=${quantity(numberLatex(action.fy), force)}`, true);
        equilibrium = `<h3>1. Split the frame at the internal hinge</h3>
          <p>Isolate ${escapeHtml(hinge.primarySide.join(', '))} and ${escapeHtml(hinge.secondSide.join(', '))}.
          Take moments about the hinge ${math(hinge.label)} on each free body to eliminate the two hinge forces.
          Use horizontal and vertical force balance of the whole frame to complete the four support equations.</p>
          <div class="worked-equation">${momentBalance(first, primaryLabel, hinge.primaryLoads)}
            ${momentBalance(second, hinge.secondLabel, hinge.secondLoads)}</div>
          <div class="worked-equation">${math(`{${primaryLabel}}_x+{${hinge.secondLabel}}_x+(${signedTerms(result.external.map(action => action.fx))})=0`, true)}
            ${math(`{${primaryLabel}}_y+{${hinge.secondLabel}}_y+(${signedTerms(result.external.map(action => action.fy))})=0`, true)}
            ${reaction(primaryLabel, first)}${reaction(hinge.secondLabel, second)}</div>`;
    }
    return equilibrium + `<h3>2. Isolate the free body at the cut</h3>
        <p>Keep the ${retainEnd ? 'end' : 'start'} portion of member ${escapeHtml(memberLabel(model, result.selected))} at ${math('x=' + quantity(numberLatex(result.station), length))} (just ${side})${retained ? ' and the attached members ' + retained : ''}. The table lists the actions on this free body. The moment of each action includes its force times its perpendicular lever arm and any applied couple, with counterclockwise positive.</p>
        ${rows ? `<div class="worked-table"><table class="data-table"><thead><tr><th>Action</th><th>Axial force</th><th>Transverse force</th><th>Moment about cut</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p>No external actions act on this free body.</p>'}
        <h3>3. Apply equilibrium at the cut</h3>
        <p>Local ${math('x')} follows the member, and local ${math('y')} points 90 degrees counterclockwise from it. On this face, positive normal force ${math('N')} acts along ${math(retainEnd ? '-x' : '+x')}, positive shear force ${math('V')} acts along ${math(retainEnd ? '+y' : '-y')}, and positive bending moment ${math('M')} acts ${retainEnd ? 'clockwise' : 'counterclockwise'}. Take moments about the cut to eliminate the two cut forces.</p>
        ${balance('M_{\\mathrm{cut}}', 'M', momentTerms(cutActions, result.cut), result.M, moment, sign)}
        ${balance('F_x', 'N', signedTerms(cutActions.map(action => action.axial)), result.N, force, sign)}
        ${balance('F_y', 'V', signedTerms(cutActions.map(action => action.transverse)), result.V, force, -sign)}`;
}
