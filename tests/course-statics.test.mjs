import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, next) {
    if (context.parentURL?.includes('/web/') && specifier.startsWith('./') && specifier.endsWith('.js')) {
        return next(specifier.replace(/\.js$/, '.ts'), context);
    }
    return next(specifier, context);
} });

const { courseStatics, renderCourseStatics } = await import('../web/course-statics.ts');
const { analyse, example } = await import('../web/engine.ts');
const { sampleSection } = await import('../web/responses.ts');
const { courseDrawingContext } = await import('../web/course-drawings.ts');
const { curriculum } = await import('../web/curriculum.ts');
const { referenceSolution, sandboxExample, sandboxExamplePath } = await import('../web/sandbox-course.ts');
const { beamUnitLoadIntegrals, hasLiveCourseMethod, renderLiveCourseMethod } = await import('../web/sandbox-methods.ts');
const { courseTrussDrawing, trussVirtualWork } = await import('../web/truss-virtual-work.ts');
const { pointForceWorked } = await import('../web/point-force-worked.ts');
const { courseBeam, renderCourseBeam } = await import('../web/course-beam.ts');
const { courseVirtualWork, renderCourseVirtualWork } = await import('../web/course-frame-work.ts');
const { joint, solve } = await import('../web/ideal-truss.ts');
const { trussByJoints, trussBySection, renderTrussJoints, renderTrussSection } = await import('../web/truss-course-statics.ts');

test('the beam solution changes shear at the point action and retains the inward end limits', () => {
    const beam = example();
    for (const load of [20, 30]) {
        beam.loads[0].fy = -load;
        const analysis = analyse(beam);
        for (const [station, side, shear, moment] of [
            [0, 'right', load / 2, 0], [0.5, 'left', load / 2, 2 * load],
            [0.5, 'right', -load / 2, 2 * load], [1, 'left', -load / 2, 0],
        ]) {
            const result = courseStatics(beam, 'AB', station, side);
            assert.equal(result.primaryReaction.fy, load / 2);
            assert.equal(result.rollerForce, load / 2);
            assert.equal(result.V, shear);
            assert.ok(Math.abs(result.M - moment) < 1e-9);
            assert.ok(Math.abs(sampleSection(analysis, 'AB', station, side, beam).M - result.M) < 1e-9);
            assert.doesNotMatch(renderCourseStatics(beam, 'AB', station, side), /math-error/);
        }
    }
});

test('the determinate portal retains the column and uses both loads in global equilibrium', () => {
    const portal = example('frame');
    portal.nodes[1].y = portal.nodes[2].y = 3;
    portal.nodes[2].x = portal.nodes[3].x = 4;
    portal.supports[0].kind = 'pin';
    portal.supports[1].kind = 'roller';
    const pointForce = { kind: 'force', mz: 0, end: 1, qEnd: 0 };
    portal.loads = [
        { ...pointForce, id: 'P1', member: 'AB', t: 1, fx: 6, fy: 0 },
        { ...pointForce, id: 'P2', member: 'BC', t: 0.5, fx: 0, fy: -12 },
    ];
    const left = courseStatics(portal, 'BC', 0.5, 'left');
    const right = courseStatics(portal, 'BC', 0.5, 'right');
    assert.deepEqual(left.externalMoments, [-18, -24]);
    assert.equal(left.primaryReaction.fx, -6);
    assert.equal(left.primaryReaction.fy, 1.5);
    assert.equal(left.rollerForce, 10.5);
    assert.deepEqual(left.retainedMembers.map(member => member.id), ['AB']);
    assert.deepEqual([left.V, right.V, left.M, right.M], [1.5, -10.5, 21, 21]);
    const html = renderCourseStatics(portal, 'BC', 0.5, 'right');
    assert.match(html, /attached members AB/);
    assert.doesNotMatch(html, /math-error/);
});

test('a clipped linear load preserves signed force and moment, including zero net force', () => {
    const beam = example('udl');
    beam.loads[0].fy = -5;
    beam.loads[0].qEnd = 5;
    const result = courseStatics(beam, 'AB', 0.5, 'left');
    assert.ok(Math.abs(result.primaryReaction.fy - 20 / 3) < 1e-9);
    assert.ok(Math.abs(result.V + 10 / 3) < 1e-9);
    assert.ok(Math.abs(result.M) < 1e-9);
});

test('an applied couple changes the cut moment while the shear stays continuous', () => {
    const beam = example('cantilever');
    beam.loads[0] = { ...beam.loads[0], kind: 'moment', t: 0.5, fx: 0, fy: 0, mz: 12 };
    const left = courseStatics(beam, 'AB', 0.5, 'left');
    const right = courseStatics(beam, 'AB', 0.5, 'right');
    assert.equal(left.primaryReaction.couple, -12);
    assert.equal(left.M, 12);
    assert.ok(right.M === 0 && left.V === 0 && right.V === 0);
});

test('the hand solution does not classify fixed-base portals and unstable restraints as determinate', () => {
    assert.equal(courseStatics(example('frame'), 'BC', 0.5, 'right'), undefined);
    const beam = example();
    beam.supports[1].angle = 0;
    assert.equal(courseStatics(beam, 'AB', 0.5, 'right'), undefined);
    assert.equal(courseStatics(example('semi-rigid'), 'BC', 0.5, 'right'), undefined);
});

test('the course drawing links open the same cases used in the weekly worked examples', () => {
    const caseValues = [
        ['uniform-load-beam', 5, 'AB', 0.5, 'right', { V: 0, M: 18 }],
        ['determinate-portal', 6, 'BC', 0.5, 'right', { V: -10.5, M: 21 }],
        ['three-hinged-portal', 7, 'BC', 0.5, 'left', { N: -3, V: 9, M: 4.5 }],
        ['three-hinged-portal', 7, 'BC', 0.5, 'right', { N: -3, V: -3, M: 4.5 }],
        ['three-hinged-portal', 7, 'BC', 1, 'left', { M: 0 }],
        ['three-hinged-portal', 7, 'CD', 1, 'left', { N: -3, V: -3, M: -9 }],
        ['three-hinged-portal', 7, 'DE', 0, 'right', { N: -3, V: 3, M: -9 }],
        ['tip-loaded-cantilever', 8, 'AB', 1, 'left', { uy: -6 * 2 ** 3 / (3 * 12000) }],
        ['right-angle-cantilever', 13, 'BC', 1, 'left', { uy: -(120 + 80 / 3) / 20000 - 30 / 300000,
            rotation: -0.004 }],
    ];
    for (const [lesson, week, member, station, side, expected] of caseValues) {
        const context = courseDrawingContext('?lesson=' + lesson);
        assert.equal(context.week, week);
        assert.equal(context.storageKey, 'cv2011-course-drawing:' + lesson);
        const analysis = analyse(context.model);
        assert.equal(analysis.status, 'stable', lesson);
        const sample = sampleSection(analysis, member, station, side, context.model);
        for (const [quantity, value] of Object.entries(expected)) {
            assert.ok(Math.abs(sample[quantity] - value) < 1e-7, lesson + ' ' + member + ' ' + quantity);
        }
    }
    assert.equal(courseDrawingContext('?lesson=beam-basics'), null);
});

test('each weekly example opens in the sandbox with its own reference work and model route', () => {
    const ids = new Set();
    for (const unit of curriculum) {
        for (const example of unit.examples) {
            const { id, exercise } = example.sandbox;
            assert.ok(!ids.has(id), id);
            ids.add(id);
            const url = new URL(sandboxExamplePath(example), 'https://test.invalid/explorer/');
            assert.equal(sandboxExample(url.search).example, example);
            assert.doesNotMatch(referenceSolution(example), /math-error/, id);
            if (exercise === 'ideal-planar-truss') assert.ok(courseTrussDrawing(id), id);
            else if (exercise === 'week04-truss-sections') assert.equal(id, 'truss-section');
            else {
                const context = courseDrawingContext(url.search);
                assert.equal(context.week, unit.week);
                assert.equal(analyse(context.model).status, 'stable', id);
                if (hasLiveCourseMethod(id)) {
                    const solution = renderLiveCourseMethod(id, context.model, context.member, context.station);
                    assert.doesNotMatch(solution, /math-error|Restart the example/, id);
                }
            }
        }
    }
    assert.equal(ids.size, 18);
    assert.equal(sandboxExample('?lesson=truss-virtual-work'), undefined);
});

test('live beam virtual work agrees with double integration when the load and unit force move', () => {
    const beam = example();
    for (const load of [-12, 0, 20]) {
        beam.loads[0].fy = -load;
        for (const forceStation of [0.25, 0.5, 0.8]) {
            beam.loads[0].t = forceStation;
            for (const station of [0, 0.15, 0.5, 0.83, 1]) {
                const response = pointForceWorked(beam, station);
                const terms = beamUnitLoadIntegrals(response.P, response.L, response.a, response.x, response.EI);
                assert.ok(Math.abs(terms.reduce((total, term) => total + term.value, 0) + response.displacement) < 1e-9);
            }
        }
    }
});

test('the superposition method stays available when one or both loads are removed', () => {
    const { model } = courseDrawingContext('?lesson=beam-superposition');
    for (const loads of [model.loads, model.loads.slice(0, 1), model.loads.slice(1), []]) {
        const html = renderLiveCourseMethod('beam-superposition', { ...model, loads }, 'AB', 0.5);
        assert.doesNotMatch(html, /math-error|Restart the example/);
        assert.match(html, /v_P\+v_w/);
    }
});

test('truss virtual work uses the direction of the unit force and each signed free length change', () => {
    const truss = courseTrussDrawing('truss-virtual-work');
    const lengthChanges = new Map([['AC', 2], ['BC', -1]]);
    const downward = trussVirtualWork(truss, 'C', 'downward', 20000, lengthChanges);
    const upward = trussVirtualWork(truss, 'C', 'upward', 20000, lengthChanges);
    assert.deepEqual(downward.terms.map(term => term.unitForce), [3/8, -5/8, -5/8]);
    assert.ok(Math.abs(downward.displacement - 1.275) < 1e-9);
    assert.ok(Math.abs(downward.displacement + upward.displacement) < 1e-9);
    assert.equal(trussVirtualWork(truss, 'A', 'downward', 20000, lengthChanges).displacement, 0);
    truss.bars.pop();
    assert.equal(trussVirtualWork(truss, 'C', 'downward', 20000, lengthChanges), undefined);
});

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' versus ' + expected);

// Insert a zero action at the query to request an exact numerical mesh station.
function meshSample(model, member, station) {
    const splitAtQuery = { ...model, loads: [...model.loads,
        { id: 'query', member, t: station, end: 1, kind: 'force', fx: 0, fy: 0, mz: 0, qEnd: 0 }] };
    return sampleSection(analyse(splitAtQuery), member, station, station === 1 ? 'left' : 'right', splitAtQuery);
}

test('the generated beam equations follow mixed loads, interior supports and reversed member direction', () => {
    const model = example();
    model.nodes[1].x = 7.5;
    model.supports[0].t = 0.16;
    model.supports[1].t = 0.86;
    model.loads[0].t = 0.63;
    model.loads.push(
        { id: 'line', member: 'AB', kind: 'distributed', t: 0.1, end: 0.72, fx: 0, fy: -4, qEnd: 3, mz: 0 },
        { id: 'couple', member: 'AB', kind: 'moment', t: 0.43, end: 1, fx: 0, fy: 0, qEnd: 0, mz: 6 },
    );
    for (const reversed of [false, true]) {
        if (reversed) {
            [model.members[0].a, model.members[0].b] = [model.members[0].b, model.members[0].a];
            model.supports.forEach(support => { support.t = 1 - support.t; });
            for (const load of model.loads) {
                if (load.kind === 'distributed') {
                    [load.t, load.end] = [1 - load.end, 1 - load.t];
                    [load.fy, load.qEnd] = [load.qEnd, load.fy];
                } else load.t = 1 - load.t;
            }
        }
        const result = analyse(model);
        assert.equal(result.status, 'stable');
        const beam = courseBeam(model);
        for (const t of [0, 0.12, 0.40, 0.65, 0.91, 1]) {
            const solution = meshSample(model, 'AB', t);
            close(beam.displacement(beam.coordinate(t)), solution.uy);
            close(beam.slope(beam.coordinate(t)), solution.rotation);
        }
        for (const method of ['integration', 'macaulay', 'moment-area', 'superposition']) {
            assert.doesNotMatch(renderCourseBeam(method, model, 0.7), /math-error/);
        }
        assert.equal(renderCourseBeam('load-equation', model, 0.7), '');
    }
});

test('hinge equilibrium recovers section actions and supports on edited determinate frames', () => {
    const portal = courseDrawingContext('?lesson=three-hinged-portal').model;
    portal.nodes[4].y = -1;
    portal.loads[0].fy = -17;
    for (const model of [portal, example('hinge')]) {
        const result = analyse(model);
        assert.equal(result.status, 'stable');
        for (const member of model.members) {
            const value = courseStatics(model, member.id, 0.37, 'right');
            const expected = sampleSection(result, member.id, 0.37, 'right', model);
            close(value.N, expected.N);
            close(value.V, expected.V);
            close(value.M, expected.M);
            assert.doesNotMatch(renderCourseStatics(model, member.id, 0.37, 'right'), /math-error/);
        }
    }
});

test('virtual work from current section equilibrium agrees with independent frame displacements', () => {
    const portal = courseDrawingContext('?lesson=determinate-portal').model;
    portal.nodes[2].y = 3.75;
    portal.loads.push({ id: 'w', member: 'BC', kind: 'distributed', t: 0.14, end: 0.75,
        fx: 0, fy: -6, qEnd: 4, mz: 0 });
    for (const model of [portal, courseDrawingContext('?lesson=three-hinged-portal').model, example('hinge')]) {
        const result = analyse(model);
        assert.equal(result.status, 'stable');
        for (const [direction, response, sign] of [['downward', 'uy', -1], ['rightward', 'ux', 1], ['rotation', 'rotation', 1]]) {
            const query = { member: 'BC', station: 0.67, side: 'right', direction };
            const work = courseVirtualWork(model, query);
            assert.ok(work);
            close(work.total, sign * meshSample(model, 'BC', 0.67)[response]);
            assert.doesNotMatch(renderCourseVirtualWork(model, query), /math-error/);
        }
    }
});

test('joint and section methods solve the current truss geometry and load', () => {
    const model = { kind: 'ideal-planar-truss',
        joints: [{ ...joint('A', 0, 0), support: 'pin' }, { ...joint('B', 7, 0), support: 'roller' },
            { ...joint('C', 2, 5), fx: 3, fy: -11 }], bars: [['A', 'B'], ['A', 'C'], ['B', 'C']] };
    const exact = new Map(solve(model).forces.slice(0, 3).map(member => [member.name, member.value]));
    const joints = trussByJoints(model);
    assert.ok(joints.complete);
    joints.solved.forEach((value, name) => close(value, exact.get(name)));
    assert.doesNotMatch(renderTrussJoints(model), /math-error/);
    for (const side of ['left', 'right']) {
        const cut = trussBySection(model, 1, 'x', side, 'C');
        assert.ok(cut);
        cut.section.unknowns.forEach((force, index) =>
            close(cut.section.values[index], exact.get(force.label.slice(3, -1))));
        assert.doesNotMatch(renderTrussSection(model, 1, 'x', side, 'C'), /math-error/);
    }
    assert.equal(trussBySection(model, 2, 'x', 'left', 'C'), undefined);
});
