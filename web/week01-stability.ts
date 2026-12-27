/** Week 01 uses planar rigid parts joined by ideal hinges. The count is
 * independent of the small-displacement stability test in the frame engine. */
import { angleVector, endConnection, nodeLabels, referenceMember, type Analysis, type Model } from './engine.js';
import { renderRigidEquilibrium } from './rigid-worked.js';
import { courseColors } from './symbols.js';
import { math } from './math.js';
import { memberLabel } from './model-view.js';
import { compoundBeamSolution, type CompoundCut } from './compound-beam.js';
import { renderCourseStatics } from './course-statics.js';

export function rigidParts(model: Model) {
    const labels = nodeLabels(model);
    const groups = model.members.map(member => [member.id]);
    const releases: { node: string; member: string; reference: string }[] = [];
    // A member-specific release leaves the other members at that joint rigid.
    for (const member of model.members) {
        for (const end of ['a', 'b'] as const) {
            const node = member[end];
            const reference = referenceMember(model, node);
            if (reference === member.id) continue;
            const rule = endConnection(model, member, end);
            if (rule.axial !== 'rigid' || rule.transverse !== 'rigid' || typeof rule.rotation === 'number') return;
            if (rule.rotation === 'free') {
                releases.push({ node, member: member.id, reference: reference! });
                continue;
            }
            const group = groups.find(ids => ids.includes(member.id))!;
            const adjacent = groups.find(ids => ids.includes(reference!))!;
            // An uncut rigid loop requires additional internal cuts.
            if (group === adjacent) return;
            adjacent.push(...group);
            groups.splice(groups.indexOf(group), 1);
        }
    }
    const supports = model.supports.map(support => {
        if (support.kind === 'custom') return [support.fixX, support.fixY, support.fixRotation].filter(Boolean).length;
        return { pin: 2, roller: 1, fixed: 3, guided: 2 }[support.kind];
    });
    const parts = groups.map(group => model.members.filter(member => group.includes(member.id))
        .map(member => memberLabel(model, member)));
    const hinges = releases.map(release => labels.get(release.node)!);
    const n = parts.length;
    const external = supports.reduce((total, value) => total + value, 0);
    const r = external + 2 * hinges.length;
    return { parts, hinges, groups, releases, supports, external, n, r, D: r - 3 * n };
}

/** Only actual joints carry a node ID. Load and support stations are intermediate points. */
export function freeMotion(analysis: Analysis) {
    const vectors = new Map<string, { ux: number; uy: number }>();
    for (const motion of analysis.mechanism ?? []) {
        if (motion.node) vectors.set(motion.node, motion);
    }
    return vectors;
}

function motionDiagram(model: Model, analysis: Analysis) {
    const vectors = freeMotion(analysis);
    if (!vectors.size) return '';
    const used = model.nodes.filter(node => vectors.has(node.id));
    const xs = used.map(node => node.x), ys = used.map(node => node.y);
    const width = Math.max(...xs) - Math.min(...xs), height = Math.max(...ys) - Math.min(...ys);
    const scale = Math.min(300 / width, 130 / height);
    const maxMotion = Math.max(...used.map(node => Math.hypot(vectors.get(node.id)!.ux, vectors.get(node.id)!.uy)));
    if (maxMotion < 1e-9 || !Number.isFinite(scale)) return '';
    const factor = 32 / maxMotion;
    const point = (id: string, offset: number) => {
        const p = used.find(node => node.id === id)!;
        const v = vectors.get(id)!;
        return [200 + (p.x - Math.min(...xs) - width / 2) * scale + offset * v.ux,
            50 + (Math.max(...ys) - p.y) * scale - offset * v.uy];
    };
    const lines = (offset: number) => model.members.map(member =>
        'M' + point(member.a, offset).join(' ') + 'L' + point(member.b, offset).join(' ')).join('');
    const horizontal = used.every(node => Math.abs(vectors.get(node.id)!.uy) < maxMotion * 1e-6 &&
        Math.abs(vectors.get(node.id)!.ux - vectors.get(used[0].id)!.ux) < maxMotion * 1e-6);
    const labels = nodeLabels(model);
    const arrows = used.map(node => {
        const [x, y] = point(node.id, 0);
        const [u, v] = point(node.id, factor);
        return `<text x="${x}" y="${y - 12}" text-anchor="middle" font-style="italic">${labels.get(node.id)}</text>` +
            (Math.hypot(u - x, v - y) < 1 ? '' :
                `<path d="M${x} ${y}L${u} ${v}" stroke="${courseColors.reaction}" stroke-width="2"/>
                <circle cx="${u}" cy="${v}" r="4" fill="${courseColors.reaction}"/>`);
    }).join('');
    return `<figure style="margin:1em 0"><svg viewBox="0 0 400 ${100 + height * scale}" role="img"
        aria-label="One possible free motion" style="width:100%;max-width:30rem;background:white;color:${courseColors.member}">
        <path d="${lines(0)}" stroke="${courseColors.member}" stroke-width="4"/>
        <path d="${lines(factor)}" stroke="${courseColors.reaction}" stroke-width="2" stroke-dasharray="6 4"/>
        ${arrows}</svg><figcaption>${horizontal ? 'Horizontal translation of the entire structure.' : 'One possible small motion.'}
        The solid lines show the original position. The dashed lines and dots show the displaced members and moving joints at an exaggerated scale.</figcaption></figure>`;
}

export function renderStability(model: Model, analysis: Analysis, cut?: CompoundCut): string {
    const count = rigidParts(model);
    if (!count) return '<p data-count-unavailable>The Week 01 count assumes rigid parts joined by ideal hinges. A closed rigid loop, spring, or sliding connection requires a different choice of free bodies.</p>';
    const { parts, hinges, supports, external, n, r, D } = count;
    const names = nodeLabels(model);
    const reactions = model.supports.map((support, i) => {
        const member = model.members.find(item => item.id === support.member)!;
        const label = support.t === 0 ? names.get(member.a) : support.t === 1 ? names.get(member.b) :
            'S_{' + (i + 1) + '}';
        const axis = angleVector(support.angle);
        const rollerForce = axis.y === 1 ? `{${label}}_y` : axis.x === 1 ? `{${label}}_x` : `R_{${label}}`;
        const components = {
            pin: `{${label}}_x, {${label}}_y`,
            fixed: `{${label}}_x, {${label}}_y, M_{${label}}`,
            roller: rollerForce,
            guided: `${rollerForce}, M_{${label}}`,
            custom: [support.fixX && `{${label}}_x`, support.fixY && `{${label}}_y`,
                support.fixRotation && `M_{${label}}`].filter(Boolean).join(', '),
        }[support.kind];
        return `<tr><th scope="row">${math(label!)}</th><td>${support.kind}</td>
            <td>${components ? math(components) : 'None'}</td><td>${supports[i]}</td></tr>`;
    });
    const eq = (tex: string) => '<div class="worked-equation">' + math(tex, true) + '</div>';
    const unknowns = hinges.length ? `Each hinge connection at ${hinges.map(id => math(id)).join(', ')} contributes two force components. Count each equal and opposite pair once.` :
        'There are no internal hinges.';
    const result = `<h3 data-study-step="Restraints">Rigid parts and reactions</h3>
        <ol>${parts.map(group => '<li>' + group.map(id => math(id)).join(', ') + '</li>').join('')}</ol>
        ${reactions.length ? `<div class="worked-table"><table class="data-table">
            <caption>External reactions at each support</caption>
            <thead><tr><th>Point</th><th>Support</th><th>Components</th><th>Count</th></tr></thead>
            <tbody>${reactions.join('')}</tbody></table></div>` : '<p>No external restraints act on the structure.</p>'}
        <p>${unknowns}</p>
        ${eq(`n=${n},\\qquad r=${external}+2(${hinges.length})=${r}.`)}
        <p>Each rigid part has three planar equilibrium equations.</p>
        ${eq(`D=r-3n=${r}-3(${n})=${D}.`)}`;
    if (analysis.status === 'unstable') return result + '<h3 data-study-step="Motion">Unstable structure</h3><p>' +
        (D < 0 ? 'There are too few restraints to prevent all possible motions.' :
            'The count alone would miss a free motion. The reaction directions and hinge positions leave at least one motion unrestrained.') +
        '</p>' + motionDiagram(model, analysis);
    if (analysis.status !== 'stable') return '';
    if (D !== analysis.degree) return result + '<p data-classification-only>Some constraints are dependent. Check for overlapping restraints before interpreting the count.</p>';
    const singleHinge = n === 2 && hinges.length === 1 && model.supports.length === 3;
    if (D === 0 && (singleHinge || (n === 3 && hinges.length === 2))) {
        const worked = compoundBeamSolution(model, hinges, cut);
        if (worked) return result + worked;
    }
    const classification = D === 0 ? 'Statically determinate' : 'Statically indeterminate, degree ' + D;
    const explanation = D === 0 ? 'Equilibrium determines the unknown reactions and hinge forces.' :
        'The extra unknowns require deformation compatibility and force–displacement relations.';
    let restraint = 'The small-displacement model has no free motion.';
    if (n === 1 && model.supports.some(item => item.kind === 'fixed')) {
        restraint = 'The fixed support prevents both translations and rotation of this rigid part.';
    } else if (n === 1 && model.supports.length === 2 && model.supports.some(item => item.kind === 'pin')
        && model.supports.some(item => item.kind === 'roller')) {
        restraint = 'The pin prevents both translations. The line of action of the roller reaction misses the pin, preventing rotation about it.';
    }
    const stable = result + `<h3${D ? ' data-classification-only' : ''}>${classification}</h3><p>${restraint} ${explanation}</p>`;
    if (D !== 0 || !model.loads.length) return stable;
    const equations = renderCourseStatics(model, model.members[0].id, 0.5, 'right', 'start', true)
        || renderRigidEquilibrium(model, count);
    return stable + (equations || '<p data-classification-only>This check covers classification. To find the reactions, draw the separate free bodies and apply equilibrium to each part.</p>');
}
