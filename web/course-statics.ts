/** Whole-structure and section equilibrium for rigid, determinate drawings. */
import { beamReactionFigure } from './reaction-figure.js';
import { contactCheck } from './roller-contact.js';
import { retainedSegment } from './section-portion.js';
import { angleVector, endConnection, lineLoadAxis, nodeLabels, position, type Model, type Support } from './engine.js';
import { loadLabelLatex, loadLabels } from './load-labels.js';
import { math, measureUnits, numberLatex, quantity } from './math.js';
import { memberLabel } from './model-view.js';
import { escapeHtml, sectionValue } from './ui.js';
import { hingedBeamView } from './hinged-beam-view.js';

type Point = { x: number; y: number };
export type Action = { label: string; point: Point; fx: number; fy: number; couple: number;
    distribution?: { start: number; end: number; length: number; offset: number } };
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

// A single cut cannot isolate either end of a closed loop.
export function attachedMembers(model: Model, selected: Model['members'][number], retainEnd: boolean) {
    const nodes = reachableNodes(model, retainEnd ? selected.b : selected.a, selected.id);
    if (nodes.has(retainEnd ? selected.a : selected.b)) return;
    return model.members.filter(member => member !== selected && nodes.has(member.a));
}

/** Return the retained actions in kN and kN m. Stations are member fractions. */
export function appliedActions(model: Model, range: (memberId: string) => [number, number] | undefined,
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
                fx: force * axis.x, fy: force * axis.y, couple: 0,
                distribution: { start: region.fromIntensity, end: region.toIntensity,
                    length: extent * length, offset: (centroid - region.from) * length } });
        }
    }
    return actions;
}

/** Solve a tree by whole-body equilibrium or by taking moments on both sides of one hinge. */
export function courseStatics(model: Model, memberId: string, t: number, side: Side, portion: 'start' | 'end' = 'start') {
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
        secondLabel: string; primarySide: string[]; secondSide: string[];
        onSecond: Action; onPrimary: Action } | undefined;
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
        // Assign loads at the hinge to their parent member exactly once.
        // A hinge transmits the two components required to balance the second part.
        const label = names.get(hingeId)!;
        const onSecond = { label, point: joint, couple: 0,
            fx: -sum([...secondLoads, other].map(action => action.fx)),
            fy: -sum([...secondLoads, other].map(action => action.fy)) };
        const onPrimary = { ...onSecond, fx: -onSecond.fx, fy: -onSecond.fy };
        hinge = { point: joint, label, primaryLoads, secondLoads, secondLabel, onSecond, onPrimary,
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

    // The limit at a point action and the choice of free body are independent.
    // At either endpoint take the inward limit using the nonempty portion.
    const segment = retainedSegment(t, side, portion);
    const { retainEnd } = segment;
    const retainedMembers = attachedMembers(model, selected, retainEnd);
    if (!retainedMembers) return;
    const retainedIds = new Set(retainedMembers.map(member => member.id));
    function includes(id: string, station: number) {
        return id === memberId ? segment.includes(station) : retainedIds.has(id);
    }
    const actions = [
        ...reactions.filter(({ support }) => includes(support.member, support.t)),
        ...appliedActions(model, id => id === memberId ? [segment.from, segment.to]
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
        primaryLabel, primaryReaction, roller: roller ? reactions[1] : undefined,
        rollerPoint: roller ? supportLabel(roller) : undefined, hinge, reactions, arm, rollerForce,
        cutActions, station: t * length,
        retainEnd, retainedMembers, selected,
        N: -sign * axial, V: sign * transverse, M: -sign * moment };
}

export function signedTerms(values: number[]): string {
    const terms = values.filter(value => value !== 0).map(value =>
        (value < 0 ? '-' : '+') + numberLatex(Math.abs(value))).join('');
    return terms.replace(/^\+/, '') || '0';
}

export function momentTerms(actions: Action[], centre: Point): string {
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
    const applied = terms==='0' ? '' : terms.startsWith('-') ? terms : '+'+terms;
    return `<div class="worked-equation">${math(`\\sum ${equilibrium}=0\\qquad
        ${term}${applied}=0`, true)}
        ${math(`${unknown}=${quantity(numberLatex(sectionValue(value)), unit)}`, true)}</div>`;
}

type StaticsResult = NonNullable<ReturnType<typeof courseStatics>>;

/** The force components are defined on the second part. Reversing the
 * assumed directions on the first part leaves only two hinge unknowns. */
function hingeTransfer(result: StaticsResult) {
    const hinge = result.hinge!;
    const actions = [...hinge.secondLoads, result.reactions[1]];
    const components = (axis: 'x' | 'y') => {
        const key = axis === 'x' ? 'fx' : 'fy';
        return balance('F_' + axis, `{${hinge.label}}_${axis}`,
            signedTerms(actions.map(action => action[key])), hinge.onSecond[key], measureUnits.force);
    };
    const pair = (action: Action) => math(
        `(${numberLatex(action.fx)},\\,${numberLatex(action.fy)})\\,\\mathrm{kN}`);
    return `<h3>Forces at the hinge ${math(hinge.label)}</h3>
        <p>On ${escapeHtml(hinge.secondSide.join(', '))}, take the hinge forces as positive to the right and upwards.
        The hinge transmits no moment.</p>
        ${components('x')}${components('y')}
        <p>The horizontal and vertical components on ${escapeHtml(hinge.secondSide.join(', '))} are
        ${pair(hinge.onSecond)}. The equal and opposite components on ${escapeHtml(hinge.primarySide.join(', '))}
        are ${pair(hinge.onPrimary)}.</p>`;
}

function fixedHingeEquilibrium(model: Model, result: StaticsResult) {
    const { primaryLabel, primaryReaction, origin, roller, rollerPoint, arm, rollerForce } = result;
    const hinge = result.hinge!;
    const first = escapeHtml(hinge.primarySide.join(', '));
    const second = escapeHtml(hinge.secondSide.join(', '));
    const firstActions = [...hinge.primaryLoads, hinge.onPrimary];
    const vertical = angleVector(roller!.support.angle).y === 1;
    const rollerLabel = vertical ? `{${rollerPoint}}_y` : roller!.label;
    const { force, moment } = measureUnits;
    const atHinge = (action: Action) => action.point.x === hinge.point.x && action.point.y === hinge.point.y &&
        (action.fx !== 0 || action.fy !== 0);
    const placement = [[first, hinge.primaryLoads], [second, hinge.secondLoads]] as const;
    const notes = placement.map(([part, loads]) => loads.some(atHinge)
        ? `<p>Include the applied force at ${math(hinge.label)} on ${part} only. Its moment about the hinge is zero, but it enters force equilibrium.</p>` : '').join('');
    return `<p>The fixed support at ${math(primaryLabel)} restrains ${first}. Start the calculation with ${second}. It has three unknowns, the two hinge forces and the roller reaction. Starting with ${first} would leave five unknowns in three equations.</p>
        ${hingedBeamView(model, result)}${notes}
        <h3 data-study-step="Roller" data-use-cut>Equilibrium of ${second}</h3>
        <p>Take anticlockwise moments about ${math(hinge.label)} as positive. Both hinge forces pass through this point.
        Assume that the roller reaction ${math(rollerLabel)} at ${math(rollerPoint!)} acts
        ${vertical ? 'upwards' : 'along the support normal'}.</p>
        ${balance(`M_{${hinge.label}}`, rollerLabel, momentTerms(hinge.secondLoads, hinge.point), rollerForce, force, arm)}
        ${hingeTransfer(result)}
        <h3 data-study-step="Fixed end" data-use-cut>Equilibrium of ${first}</h3>
        <p>Use the reversed hinge forces and the loads on ${first} to find the reactions at ${math(primaryLabel)}.</p>
        ${balance('F_x', `{${primaryLabel}}_x`, signedTerms(firstActions.map(a => a.fx)), primaryReaction.fx, force)}
        ${balance('F_y', `{${primaryLabel}}_y`, signedTerms(firstActions.map(a => a.fy)), primaryReaction.fy, force)}
        ${balance(`M_{${primaryLabel}}`, `M_{${primaryLabel}}`, momentTerms(firstActions, origin), primaryReaction.couple, moment)}
        <h3 data-study-step="Check">Whole-structure check</h3>
        <p>The hinge forces cancel when the two parts are combined. Check the moments of the external forces and couples about ${math(primaryLabel)}.</p>
        <div class="worked-equation">${math(`\\sum M_{${primaryLabel}}=${momentTerms([...result.reactions, ...result.external], origin)}=0.`, true)}</div>`;
}

/** Render the hand calculation before any checker-specific equations. */
export function renderCourseStatics(model: Model, member: string, station: number, side: Side, portion: 'start' | 'end' = 'start',
    reactionsOnly = false, checkContact = true, stationNames?: ReadonlyMap<number,string>): string {
    const result = courseStatics(model, member, station, side, portion);
    if (!result) return '';
    const { force, moment, length } = measureUnits;
    const value = (magnitude: number, unit: string) => math(quantity(numberLatex(magnitude), unit));
    const { primaryLabel, primaryReaction, roller, hinge, cutActions, retainEnd } = result;
    const contact = roller && checkContact && model.loads.length
        ? contactCheck([{ label: result.rollerPoint!, normal: result.rollerForce, angle: roller.support.angle }])
        : '';
    if (reactionsOnly && hinge && roller) return fixedHingeEquilibrium(model, result) + contact;
    const appliedMoments = momentTerms(result.external, result.origin);
    // Keep the vertical roller component consistent across the drawing and balances.
    const verticalRoller = !hinge && roller && angleVector(roller.support.angle).y === 1;
    const rollerLabel = verticalRoller ? `{${result.rollerPoint}}_y` : roller?.label;
    const momentBalance = roller
        ? balance(`M_{${primaryLabel}}`, rollerLabel!, appliedMoments, result.rollerForce, force, result.arm)
        : balance(`M_{${primaryLabel}}`, `M_{${primaryLabel}}`, appliedMoments, primaryReaction.couple, moment);
    const retained = result.retainedMembers.map(member => escapeHtml(memberLabel(model, member))).join(', ');
    const rows = cutActions.map(action => `<tr><th scope="row">${math(action.label === roller?.label ? rollerLabel! : action.label)}</th>
        <td>${value(action.axial, force)}</td><td>${value(action.transverse, force)}</td>
        <td>${value(action.aboutCut, moment)}</td></tr>`).join('');
    const sign = retainEnd ? -1 : 1;
    const body = !hinge && roller && angleVector(roller.support.angle).y === 1 &&
        model.nodes.every(p=>p.y===result.origin.y && p.x>=result.origin.x && p.x<=roller.point.x)
        ? beamReactionFigure({...result.origin,id:primaryLabel},{...roller.point,id:result.rollerPoint!},
            rollerLabel!, result.external, stationNames) : '';
    const introduction = body ? `
        ${result.external.some(a=>a.distribution) ? '<p>Replace each distributed load by its resultant through the centroid of the load diagram.</p>' : ''}
        <p>Take moments about ${math(primaryLabel)} to eliminate both pin reactions. Anticlockwise moments are positive.</p>` : `
        <p>For equilibrium of the whole ${model.members.length === 1 || model.nodes.every(node => node.y === model.nodes[0].y) ? 'beam' : 'frame'}, we take forces to the right, forces upwards, and counterclockwise moments as positive. The reaction forces at ${math(primaryLabel)} pass through that point. Taking moments about ${math(primaryLabel)} therefore eliminates both force components.</p>
        ${model.loads.some(load => load.kind === 'distributed') ? '<p>The signed area of each load diagram gives the resultant, which acts through the centroid of that area. A change in sign divides the diagram into regions with separate resultants. For the section equations, only the area over the retained segment contributes.</p>' : ''}
        ${roller ? `<p>Take the roller reaction ${math(rollerLabel!)} as positive along the support normal.</p>` : ''}`;
    let equilibrium = `<h3 data-study-step="Reactions">1. Support reactions</h3>${body}
        ${introduction}
        ${momentBalance}
        <p>Horizontal and vertical equilibrium determine the remaining reaction components.</p>
        ${balance('F_x', `{${primaryLabel}}_x`, signedTerms(result.horizontal), primaryReaction.fx, force)}
        ${balance('F_y', `{${primaryLabel}}_y`, signedTerms(result.vertical), primaryReaction.fy, force)}`;
    if (hinge && roller) {
        equilibrium = `<h3 data-study-step="Reactions">1. Split the frame at the internal hinge</h3>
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
        equilibrium = `<h3 data-study-step="Reactions">1. Split the frame at the internal hinge</h3>
          <p>Isolate ${escapeHtml(hinge.primarySide.join(', '))} and ${escapeHtml(hinge.secondSide.join(', '))}.
          Take moments about the hinge ${math(hinge.label)} on each free body to eliminate the two hinge forces.
          Use horizontal and vertical force balance of the whole frame to complete the four support equations.</p>
          <div class="worked-equation">${momentBalance(first, primaryLabel, hinge.primaryLoads)}
            ${momentBalance(second, hinge.secondLabel, hinge.secondLoads)}</div>
          <div class="worked-equation">${math(`{${primaryLabel}}_x+{${hinge.secondLabel}}_x+(${signedTerms(result.external.map(action => action.fx))})=0`, true)}
            ${math(`{${primaryLabel}}_y+{${hinge.secondLabel}}_y+(${signedTerms(result.external.map(action => action.fy))})=0`, true)}
            ${reaction(primaryLabel, first)}${reaction(hinge.secondLabel, second)}</div>`;
    }
    if (reactionsOnly) {
        if (hinge) return equilibrium + hingeTransfer(result);
        if (roller) {
            const check = momentTerms([...result.external, primaryReaction], roller.point);
            equilibrium += `<p data-study-step="Check" data-use-reactions>Taking moments about the roller eliminates its reaction and checks the other reactions.</p>
                <div class="worked-equation">${math(`\\sum M_{${result.rollerPoint}}=${check}=0.`, true)}</div>`;
        }
        return equilibrium + contact;
    }
    const horizontalBeam = position(model, member, 0).y === position(model, member, 1).y &&
        position(model, member, 1).x > position(model, member, 0).x;
    const segment = horizontalBeam ? (retainEnd ? 'right' : 'left') : (retainEnd ? 'end' : 'start');
    const limit = station === 0 ? 'right' : station === 1 ? 'left' : side;
    return equilibrium + contact + `<h3 data-free-body-step data-study-step="Free body">2. Free body at the cut</h3>
        <p>Keep the ${segment} portion of member ${math(memberLabel(model, result.selected))} at ${math('x=' + quantity(numberLatex(result.station), length))} (just ${limit})${retained ? ' and the attached members ' + retained : ''}. Each force contributes its signed moment about the cut. An applied couple contributes directly, independently of its position on the retained segment.</p>
        ${rows ? `<div class="worked-table"><table class="data-table"><caption>External actions on the retained free body in local axes</caption><thead><tr><th>Action</th><th>Axial force</th><th>Transverse force</th><th>Moment about cut</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p>No external actions act on this free body.</p>'}
        <h3 data-study-step="Equilibrium" data-use-cut>3. Section equilibrium</h3>
        <p>Local ${math('x')} follows the member, and local ${math('y')} points 90 degrees counterclockwise from it. On this face, positive normal force ${math('N')} acts along ${math(retainEnd ? '-x' : '+x')}, positive shear force ${math('V')} acts along ${math(retainEnd ? '+y' : '-y')}, and positive bending moment ${math('M')} acts ${retainEnd ? 'clockwise' : 'counterclockwise'}. The normal force ${math('N')} and shear force ${math('V')} pass through the cut. Taking moments about the cut therefore gives the bending moment ${math('M')} directly.</p>
        ${balance('M_{\\mathrm{cut}}', 'M', momentTerms(cutActions, result.cut), result.M, moment, sign)}
        ${balance('F_x', 'N', signedTerms(cutActions.map(action => action.axial)), result.N, force, sign)}
        ${balance('F_y', 'V', signedTerms(cutActions.map(action => action.transverse)), result.V, force, -sign)}`;
}

/** Re-solve each load on the unchanged structure, keeping the same cut and limit. */
export function renderForceSuperposition(model: Model, member: string, station: number, side: Side, portion: 'start' | 'end') {
    const total = courseStatics(model, member, station, side, portion);
    if (!total) return '';
    if (!model.loads.length) return '<p>With no loads, shear and bending moment are zero throughout. Add a load to explore its contribution.</p>';
    // A zero contribution matters here, e.g. the unloaded overhang in Problem 3(k).
    function addition(symbol: string, terms: number[], unit: string) {
        const expression = terms.map(sectionValue).map((term, index) =>
            (index && term >= 0 ? '+' : '') + numberLatex(term)).join('');
        const result = quantity(numberLatex(sectionValue(sum(terms))), unit);
        return math(symbol + '=' + (terms.length > 1 ? expression + '=' : '') + result, true);
    }
    const labels = loadLabels(model);
    const rows: string[] = [];
    const steps: string[] = [];
    const shear: number[] = [];
    const moments: number[] = [];
    for (const load of model.loads) {
        const label = labels.get(load.id)!;
        const isolated = { ...model, loads: [{ ...load, label }] };
        const response = courseStatics(isolated, member, station, side, portion);
        if (!response) return '';
        shear.push(response.V);
        moments.push(response.M);
        const symbol = math(loadLabelLatex(label));
        rows.push(`<tr><th scope="row">${symbol}</th><td>${math(numberLatex(sectionValue(response.V)))}</td>
            <td>${math(numberLatex(sectionValue(response.M)))}</td></tr>`);
        steps.push(`<details data-contribution="${steps.length}"><summary>Equilibrium for ${symbol} alone</summary>
            ${renderCourseStatics(isolated, member, station, side, portion, false, false)}</details>`);
    }
    const limit = station === 0 ? 'right' : station === 1 ? 'left' : side;
    // A component load may reverse a reaction even when the combined load
    // maintains contact. Only the combined reaction tests the physical support.
    const contact = total.roller ? contactCheck([{ label: total.rollerPoint!, normal: total.rollerForce,
        angle: total.roller.support.angle }]) : '';
    return contact + `<p>For a linear response, each load acts separately on the same structure with unchanged supports. We add the signed contributions to the shear force ${math('V')} and bending moment ${math('M')} at ${math('x=' + quantity(numberLatex(total.station), measureUnits.length))}
        on ${math(memberLabel(model, total.selected))} (just ${limit}).</p>
        <div class="worked-table"><table class="data-table"><caption>Contributions of the individual loads at the selected section</caption><thead><tr><th>Load</th><th>Shear force ${math('V')} (kN)</th><th>Bending moment ${math('M')} (kN m)</th></tr></thead>
        <tbody>${rows.join('')}<tr><th scope="row">Combined</th><td>${math(numberLatex(sectionValue(total.V)))}</td>
        <td>${math(numberLatex(sectionValue(total.M)))}</td></tr></tbody></table></div>
        <div class="worked-equation">${addition('V', shear, measureUnits.force)}
        ${addition('M', moments, measureUnits.moment)}</div>
        ${steps.join('')}
        <details data-study-step="Check" data-use-cut><summary>Check by equilibrium under all loads</summary>
        ${renderCourseStatics(model, member, station, side, portion, false, false)}</details>`;
}
