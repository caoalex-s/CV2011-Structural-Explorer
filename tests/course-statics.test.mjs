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
const { rigidParts, renderStability, freeMotion } = await import('../web/week01-stability.ts');
const { weekOneModels } = await import('../web/week01-models.ts');
const { analyse, example } = await import('../web/engine.ts');
const { sampleSection } = await import('../web/responses.ts');
const { courseDrawingContext, lessonBeamCut } = await import('../web/course-drawings.ts');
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

test('each weekly example opens in the sandbox with its own reference work and model route', async () => {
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
                const mechanism = ['week01-two-rollers', 'week01-three-rollers', 'week01-sway', 'week01-hinged-canopy'].includes(id);
                assert.equal(analyse(context.model).status, mechanism ? 'unstable' : 'stable', id);
                if (hasLiveCourseMethod(id)) {
                    const solution = renderLiveCourseMethod(id, context.model, context.member, context.station);
                    assert.doesNotMatch(solution, /math-error|Restart the example/, id);
                }
            }
        }
    }
    const { week04WorkshopCases } = await import('../web/week04-workshop.ts');
    assert.equal(ids.size, 18 + week04WorkshopCases.length + Object.keys(weekOneModels).length + 1);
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

test('the Week 4 worksheet opens the stated beam, cut, and plotting convention', () => {
    const cases = [
        ['midspan', 3, 'left', 4, 12],
        ['midspan', 3, 'right', -4, 12],
        ['concentrated', 2, 'left', 8, 16],
        ['concentrated', 2, 'right', -4, 16],
        ['distributed', 2, 'right', 6, -3],
        ['equivalent', 2, 'right', 0, 0],
        ['tip', 2, 'right', 8, -8],
        ['superposition', 2, 'right', 14, -11],
        ['mixed', 4, 'right', -75, 300],
        ['couple', 4, 'left', -5, 4], ['couple', 4, 'right', -5, 10],
        ['triangle', 3, 'right', 4.5, 40.5], ['right-fixed', 2, 'right', -7, -38 / 3],
    ];
    for (const [name, x, side, shear, moment] of cases) {
        const search = '?lesson=week04-' + name;
        const { member, model, station, momentSide } = courseDrawingContext(search);
        assert.equal(station * model.nodes[1].x, x, name);
        assert.equal(momentSide, 'compression', name);
        assert.ok(sandboxExample(search).example.sandbox.anchor, name);
        const result = courseStatics(model, member, station, side);
        assert.ok(Math.abs(result.V - shear) < 1e-9, name + ' shear');
        assert.ok(Math.abs(result.M - moment) < 1e-9, name + ' moment');
        const numerical = sampleSection(analyse(model), member, station, side, model);
        assert.ok(Math.abs(numerical.V - shear) < 1e-7, name + ' numerical shear');
        // The drawing interpolates the quadratic moment between its sampled stations.
        assert.ok(Math.abs(numerical.M - moment) < 0.005, name + ' numerical moment to two decimal places');
    }
    assert.equal(courseDrawingContext('?lesson=beam-internal-forces').momentSide, 'compression');
});


test('Week 4 loading and response diagrams use the same labelled stations as the cuts', async () => {
    const { beamStations, week04WorkshopCases } = await import('../web/week04-workshop.ts');
    const stations = name => {
        const beam = week04WorkshopCases.find(item => item.sandbox.id === 'week04-' + name).create();
        return beamStations(beam).map(point => [point.name, point.t * beam.nodes[1].x]);
    };
    for (const name of ['concentrated', 'moving-peak']) assert.deepEqual(stations(name), [['C', 2]]);
    for (const name of ['equal', 'unequal', 'interchanged']) assert.deepEqual(stations(name), [['C', 2], ['D', 4]]);
    for (const name of ['overhang', 'moved-load']) assert.deepEqual(stations(name), [['C', 2], ['B', 4]]);
});


test('Week 4 carries the cut from the lesson into the correct Sandbox member', () => {
    const beam = courseDrawingContext('?lesson=week04-reversed').model;
    const cut = lessonBeamCut(beam, 2.1);
    assert.equal(cut.member, 'AB');
    assert.ok(Math.abs(cut.station - 0.7) < 1e-12);
    const overhang = courseDrawingContext('?lesson=week04-overhang').model;
    for (const [distance, member, station] of [[0,'AC',0], [2,'CB',0], [3,'CB',0.5], [4,'BD',0], [6,'BD',1]]) {
        assert.deepEqual(lessonBeamCut(overhang, distance), {member, station});
    }
    for (const distance of [-0.1, 6.1, NaN]) assert.equal(lessonBeamCut(overhang, distance), undefined);
});

test('Week 4 adds the component diagrams at each cut, including both limits of every jump', async () => {
    const { week04Workshop, superpositionPractice, threeLoads, optionalPractice } = await import('../web/week04-workshop.ts');
    const cases = [week04Workshop.superposition, threeLoads, ...superpositionPractice, ...optionalPractice];
    assert.equal(cases.length, 13);
    for (const beam of cases) {
        const model = beam.create();
        const components = model.loads.map(load => ({ ...model, loads: [load] }));
        const intervals = model.nodes[1].x * 10;
        for (let i = 0; i <= intervals; i++) {
            for (const side of ['left', 'right']) {
                const total = courseStatics(model, 'AB', i / intervals, side);
                const parts = components.map(part => courseStatics(part, 'AB', i / intervals, side));
                for (const field of ['V', 'M']) {
                    const sum = parts.reduce((value, part) => value + part[field], 0);
                    assert.ok(Math.abs(sum - total[field]) < 1e-8,
                        [beam.title, i / 10, side, field].join(' '));
                }
            }
        }
    }
});

test('Week 4 reflection preserves moment and reverses shear at corresponding sections', async () => {
    const { superpositionPractice } = await import('../web/week04-workshop.ts');
    const model = name => superpositionPractice.find(beam => beam.sandbox.id === 'week04-' + name).create();
    const original = model('unequal');
    const reflected = model('interchanged');
    for (const i of [0, 10, 20, 30, 40, 50, 60]) {
        const a = courseStatics(original, 'AB', i / 60, 'left');
        const b = courseStatics(reflected, 'AB', (60 - i) / 60, 'right');
        assert.ok(Math.abs(a.V + b.V) < 1e-8);
        assert.ok(Math.abs(a.M - b.M) < 1e-8);
    }
});

test('Week 4 preserves the worksheet labels and the two limits at the interior roller', () => {
    for (const [lesson, leftShear, reaction] of [['overhang', -6, 10], ['moved-load', -14, 18]]) {
        const { model, member, station } = courseDrawingContext('?lesson=week04-' + lesson);
        assert.deepEqual(model.nodes.map(node => [node.id, node.x]), [['A',0], ['B',4], ['C',2], ['D',6]]);
        assert.equal(member, 'BD');
        assert.equal(station, 0);
        const left = courseStatics(model, 'CB', 1, 'left');
        const right = courseStatics(model, member, station, 'right');
        assert.equal(left.V, leftShear);
        assert.equal(right.V - left.V, reaction);
        assert.equal(left.M, -8);
        assert.equal(right.M, -8);
    }
});


test('Week 04 comparison preserves the shear jump at each distinct load', async () => {
    const { week04Workshop } = await import('../web/week04-workshop.ts');
    const midspan = week04Workshop.midspan.create();
    const offset = week04Workshop.concentrated.create();
    // Calculate the expected limits from the right segment at every slider station.
    for (const [model, force, position] of [[midspan, 8, 3], [offset, 12, 2]]) {
        for (let i = 1; i < 60; i++) {
            const x = i / 10;
            for (const side of ['left', 'right']) {
                const cut = courseStatics(model, 'AB', x / 6, side);
                const include = x < position || (x === position && side === 'left');
                const moment = 4 * (6 - x) - force * Math.max(0, position - x);
                assert.ok(Math.abs(cut.V - (include ? force - 4 : -4)) < 1e-8);
                assert.ok(Math.abs(cut.M - moment) < 1e-8);
            }
        }
    }
});

const { shapeCases, shapeAt } = await import('../web/beam-shapes.ts');
const { transferBeams, endActions, separateLoads, pointBeamShape, pointBeamLowest } = await import('../web/beam-transfer.ts');

test('local shapes obey the load and shear slope relations on each open interval', () => {
    const h = 1e-5;
    for (const row of shapeCases) {
        assert.deepEqual(shapeAt(row, 0), { q: row.triangular ? 0 : row.intensity, shear: 1, moment: 0 });
        for (const x of [.1, .49, .51, .9]) {
            const a = shapeAt(row, x - h);
            const b = shapeAt(row, x + h);
            const { shear, q } = shapeAt(row, x);
            assert.ok(Math.abs((b.shear - a.shear) / (2*h) + q) < 1e-7);
            assert.ok(Math.abs((b.moment - a.moment) / (2*h) - shear) < 1e-7);
        }
        const left = shapeAt(row, .5, 'left');
        const right = shapeAt(row, .5);
        assert.equal(right.shear - left.shear, row.point ? -2 : 0);
        assert.equal(right.moment - left.moment, row.couple ? .5 : 0);
    }
});

test('independent beams reproduce the support limits, point forces and critical moments', () => {
    const [point, cantilever, mixed] = transferBeams.map(beam => beam.intervals);
    for (const intervals of [point, cantilever, mixed]) {
        for (const [index, segment] of intervals.entries()) {
            const right = intervals[index+1];
            assert.equal(endActions(segment).moment, right?.moment ?? 0);
        }
    }
    assert.equal(point[1].shear - endActions(point[0]).shear, -16);
    assert.deepEqual(endActions(point[1]), { shear: -6, moment: 0 });
    assert.deepEqual(endActions(cantilever[0]), { shear: -6, moment: 0 });
    assert.deepEqual(endActions({ ...cantilever[0], end: 1 }), { shear: 6, moment: 0 });
    assert.deepEqual(endActions({ ...cantilever[0], end: 2.5 }), { shear: 0, moment: 4.5 });
    assert.deepEqual(endActions({ ...mixed[0], end: 3.5 }), { shear: 0, moment: 24.5 });
    assert.equal(endActions(mixed[0]).shear, mixed[1].shear);
    assert.equal(mixed[2].shear - endActions(mixed[1]).shear, -8);
    assert.deepEqual(endActions(mixed[2]), { shear: -10, moment: 0 });
});

test('the longer practice overhang preserves both section limits at the roller', () => {
    const { model } = courseDrawingContext('?lesson=week01-overhang');
    const left = courseStatics(model, 'DB', 1, 'left');
    const right = courseStatics(model, 'BC', 0, 'right');
    assert.deepEqual([left.V, left.M, right.V, right.M], [-6, -12, 4, -12]);
});

test('the previous truss example now belongs to Week 03 and Week 04 contains only beams', () => {
    assert.equal(sandboxExample('?lesson=truss-section&exercise=week04-truss-sections').week, 3);
    assert.ok(curriculum[3].examples.every(item => !item.sandbox.exercise && item.sandbox.anchor));
});

test('Week 1 worksheet counts and independent geometric stability checks', () => {
    const cases = [
        ['frame', 1, 3], ['hinged-frame', 2, 7], ['bracket', 1, 3], ['hinged-canopy', 2, 5, true],
        ['two-rollers', 1, 2, true], ['pin-roller', 1, 3], ['propped', 1, 4], ['three-rollers', 1, 3, true],
        ['portal', 1, 4], ['hinged-portal', 2, 6], ['sway', 2, 5, true],
        ['compound-a', 3, 9], ['compound-b', 3, 9], ['reactions', 1, 3], ['overhang', 1, 3],
        ['four-hinges', 5, 15], ['three-hinges', 4, 12], ['side-frame', 2, 6], ['corner', 2, 6],
    ];
    for (const [name, n, r, unstable] of cases) {
        const model = weekOneModels['week01-' + name]();
        const analysis = analyse(model);
        const count = rigidParts(model);
        assert.deepEqual([count.n, count.r, count.D], [n, r, r - 3 * n], name);
        const html = renderStability(model, analysis);
        assert.doesNotMatch(html, /math-error|undefined|NaN|Infinity/, name);
        if (unstable) {
            assert.match(html, /Unstable structure/);
            assert.equal(freeMotion(analysis).size, model.nodes.length);
        } else assert.equal(analysis.degree, count.D, name);
    }
});

test('Three rollers admit translation at zero count and a changed restraint removes it', () => {
    const model = weekOneModels['week01-three-rollers']();
    const motion = freeMotion(analyse(model));
    for (const vector of motion.values()) {
        assert.ok(Math.abs(vector.uy) < 1e-8);
        assert.ok(Math.abs(vector.ux - motion.get('A').ux) < 1e-8);
    }
    assert.match(renderStability(model, analyse(model)), /Horizontal translation/);
    model.supports[0].kind = 'pin';
    assert.match(renderStability(model, analyse(model)), /indeterminate, degree 1/);
    model.supports.splice(1, 1);
    assert.match(renderStability(model, analyse(model)), /Statically determinate/);
});

test('Worksheet reaction checks use the current loads and the released side arm only', () => {
    for (const [name, expected] of [['reactions', [8, 4]], ['overhang', [2, 10]]]) {
        const model = weekOneModels['week01-' + name]();
        const initial = renderStability(model, analyse(model));
        assert.match(initial, /moments about the roller/);
        for (const factor of [1, 2]) {
            model.loads.forEach(load => { load.fy *= factor; });
            const analysis = analyse(model);
            analysis.reactions.forEach((reaction, i) => assert.ok(Math.abs(reaction.fy - expected[i] * factor) < 1e-8));
            if (factor === 2) assert.notEqual(renderStability(model, analysis), initial);
        }
    }
    const frame = weekOneModels['week01-side-frame']();
    assert.deepEqual(rigidParts(frame).hinges, ['G']);
    assert.deepEqual(rigidParts(frame).parts.find(group => group.includes('FG')), ['EF', 'FG']);
    const reactions = analyse(frame).reactions;
    assert.ok(Math.abs(reactions.reduce((total, r) => total + r.fx, 0) + 40) < 1e-7);
    assert.ok(Math.abs(reactions.reduce((total, r) => total + r.fy, 0) - 420) < 1e-7);
});

test('Hinge and support motions agree at the canopy and portal joints', () => {
    const canopy = freeMotion(analyse(weekOneModels['week01-hinged-canopy']()));
    assert.ok(Math.abs(canopy.get('B').uy) > 0.1);
    assert.ok(Math.hypot(canopy.get('H').ux, canopy.get('H').uy) < 1e-8);
    const sway = freeMotion(analyse(weekOneModels['week01-sway']()));
    assert.ok(Math.abs(sway.get('B').ux) > 0.1);
    assert.ok(Math.abs(sway.get('B').uy) < 1e-8);
    assert.ok(Math.hypot(sway.get('A').ux, sway.get('A').uy) < 1e-8);
    const frame = weekOneModels['week01-three-hinges']();
    const reactions = analyse(frame).reactions;
    assert.ok(Math.abs(reactions.reduce((sum, item) => sum + item.fx, 0) + 41) < 1e-7);
    assert.ok(Math.abs(reactions.reduce((sum, item) => sum + item.fy, 0) - 120) < 1e-7);
});

test('Week 01 counts the portal unknowns before introducing determinacy', () => {
    const first = curriculum[0].examples.filter(({ sandbox }) =>
        ['week01-frame', 'week01-hinged-frame'].includes(sandbox.id));
    assert.equal(first.length, 2);
    for (const example of first) {
        assert.doesNotMatch(referenceSolution(example), /D=|determinate|math-error/);
    }
    assert.match(referenceSolution(first[1]), /3\+2\+2=7/);
});

test('The single-hinge solution follows the moving load and transfers both components', () => {
    const model = courseDrawingContext('?lesson=compound-beam').model;
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        model.loads[0].t = t;
        const analysis = analyse(model);
        const { hinge, primaryReaction, rollerForce } = courseStatics(model, 'AB', 0.5, 'right');
        const expected = 6 * (1 - t);
        assert.ok(Math.abs(rollerForce - 6 * t) < 1e-9);
        assert.ok(Math.abs(hinge.onSecond.fy - expected) < 1e-9);
        assert.equal(hinge.onPrimary.fy, -hinge.onSecond.fy);
        assert.ok(Math.abs(primaryReaction.couple - 2 * expected) < 1e-9);
        assert.ok(Math.abs(analysis.reactions[0].fy - expected) < 1e-8);
        const html = renderStability(model, analysis);
        assert.match(html, /Free bodies of BC and AB/);
        const location = t === 0 ? 'at B' : t === 1 ? 'at C' : `${2 * t} m from B towards C`;
        assert.ok(html.includes('6 kN downwards, ' + location));
        assert.match(html, /five unknowns in three equations/);
        assert.match(html, /Forces at the hinge/);
        assert.match(html, /Whole-structure check/);
        assert.doesNotMatch(html, /math-error|Free body at the cut|NaN/);
    }
    model.loads[0].t = 0.5;
    model.loads[0].fx = 4;
    const { hinge } = courseStatics(model, 'AB', 0.5, 'right');
    assert.equal(hinge.onSecond.fx, -4);
    assert.equal(hinge.onPrimary.fx, 4);
    assert.doesNotMatch(renderStability(model, analyse(model)), /Free bodies of BC and AB|math-error/);
});

test('Problem 10 balances the two portal parts separately at the corner hinge', () => {
    const model = weekOneModels['week01-corner']();
    const { hinge } = courseStatics(model, 'AC', 0.5, 'right');
    assert.deepEqual([hinge.onPrimary.fx, hinge.onPrimary.fy], [10, 14]);
    assert.deepEqual([hinge.onSecond.fx, hinge.onSecond.fy], [-10, -14]);
    const html = renderStability(model, analyse(model));
    assert.match(html, /Forces at the hinge/);
    assert.doesNotMatch(html, /math-error/);
});

test('Problem 5(a) starts with DE and recomputes the hinge forces after a load edit', () => {
    const model = weekOneModels['week01-compound-a']();
    for (const fraction of [0.5, 0.25]) {
        model.loads[1].t = fraction;
        const analysis = analyse(model);
        const html = renderStability(model, analysis);
        assert.doesNotMatch(html, /math-error|NaN|undefined/);
        assert.deepEqual([...html.matchAll(/aria-label="Free body of (\w+)"/g)].map(m => m[1]), ['DE','AD','EG']);
        assert.ok(html.includes(`{E}_y=${-5*fraction}\\,`));
        assert.ok(html.includes(`{D}_y=${5*(1-fraction)}\\,`));
        assert.ok(html.includes('2(3)=6\\,'));
        for (const [i, name] of ['A','C','F','G'].entries()) {
            const reaction = Number(analysis.reactions[i].fy.toPrecision(6));
            assert.ok(html.includes(`{${name}}_y=${reaction}\\,`));
        }
    }
    model.loads[3].fy = model.loads[3].qEnd = -4;
    const changed = renderStability(model, analyse(model));
    assert.ok(changed.includes('2(1)=2\\,') && changed.includes('4(2)=8\\,'));
    assert.ok(!changed.includes('2(3)=6\\,'));
});

test('Problem 5(b) assigns the hinge load once and preserves the external reactions', () => {
    const model = weekOneModels['week01-compound-b']();
    for (const [member,t,part,force] of [['BC',1,'AC',-5],['CD',0,'CE',15]]) {
        Object.assign(model.loads[1], { member,t });
        const analysis = analyse(model);
        const html = renderStability(model, analysis);
        assert.deepEqual([...html.matchAll(/aria-label="Free body of (\w+)"/g)].map(m => m[1]), ['AC','CE','EF']);
        assert.equal((html.match(/>20 kN<\/text>/g) ?? []).length,1);
        assert.ok(html.split('aria-label="Free body of ' + part + '"')[1].split('</svg>')[0].includes('20 kN'));
        assert.ok(html.includes(`{C}_y=${force}\\,`));
        assert.deepEqual(analysis.reactions.map(r => Number(r.fy.toFixed(6))), [45,67.5,57.5]);
        assert.ok(Math.abs(analysis.reactions[2].mz + 115) < 1e-8);
        for (const result of ['{B}_y=45','{D}_y=67.5','{F}_y=57.5','M_{F}=-115']) {
            assert.ok(html.includes(result + '\\,'));
        }
        assert.doesNotMatch(html, /math-error|NaN|undefined/);
    }
});

test('Two-hinge solutions do not survive unsupported loading or loss of stability', () => {
    const model = weekOneModels['week01-compound-a']();
    model.loads[1].fx = 3;
    assert.doesNotMatch(renderStability(model, analyse(model)), /Free body of DE/);
    model.loads[1].fx = 0;
    model.supports.pop();
    const html = renderStability(model, analyse(model));
    assert.match(html, /Unstable structure/);
    assert.doesNotMatch(html, /Free body of DE/);
});

test('At the single hinge the member carrying the applied load determines the force pair', () => {
    const model = courseDrawingContext('?lesson=compound-beam').model;
    for (const [member,t,force] of [['BC',0,6],['AB',1,0]]) {
        Object.assign(model.loads[0], { member,t });
        const { hinge, primaryReaction } = courseStatics(model,'AB',0.5,'right');
        assert.ok(Math.abs(hinge.onSecond.fy - force) < 1e-8);
        assert.equal(primaryReaction.fy,6);
        assert.equal(primaryReaction.couple,12);
        assert.ok(renderStability(model,analyse(model)).includes('on ' + member + ' only.'));
    }
});

test('Problem 5(a) distinguishes a loaded roller, zero reaction and loss of contact', () => {
    const model = weekOneModels['week01-compound-a']();
    for (const [force, reaction] of [[5,0.25],[6,0],[8,-0.5],[5,0.25]]) {
        model.loads[1].fy = -force;
        const analysis = analyse(model);
        const html = renderStability(model, analysis);
        assert.ok(Math.abs(analysis.reactions[3].fy - reaction) < 1e-8);
        assert.ok(html.includes(`{G}_y=${reaction}\\,`));
        assert.equal(html.includes('Check roller contact'), reaction <= 0);
        assert.equal(html.includes('limiting case for contact'), reaction === 0);
        assert.equal(html.includes('Contact would be lost'), reaction < 0);
        if (reaction < 0) assert.match(html, /0.5 kN downwards at .*?roller below the beam/);
    }
    // An inverted roller can push downwards. Its warning should reverse too.
    model.supports[3].angle = -90;
    assert.match(renderStability(model,analyse(model)), /roller above the beam/);
});

test('Problem 5 uses a common drawing scale, dimension chains and rightward support reactions', () => {
    const model = weekOneModels['week01-compound-b']();
    const html = renderStability(model,analyse(model));
    const lengths = Object.fromEntries([...html.matchAll(/data-rigid-part="(\w+)" d="M([\d.]+) 74H([\d.]+)"/g)]
        .map(([,name,left,right]) => [name,Number(right)-Number(left)]));
    assert.equal(lengths.AC, lengths.CE);
    assert.ok(Math.abs(lengths.AC - 3*lengths.EF) < 1e-8);
    assert.match(html, /Successive distances from A to C are 2 m, 4 m/);
    assert.match(html, /Successive distances from C to E are 2 m, 2 m, 2 m/);
    const fixed = html.split('data-rigid-part="EF"')[1].split('</svg>')[0];
    const shaft = [...fixed.matchAll(/d="M ([\d.]+) 74 L ([\d.]+) 74"/g)].at(-1);
    assert.ok(Number(shaft[2]) > Number(shaft[1]) && Number(shaft[1]) > 210);
});

test('The one-hinge view preserves unequal lengths and dimensions the moving load', () => {
    const model = courseDrawingContext('?lesson=compound-beam').model;
    model.nodes[2].x = 6;
    const html = renderStability(model, analyse(model));
    assert.match(html, /M68 68H292/);
    assert.match(html, /M68 199H180/);
    assert.match(html, /M68 120H180/);
    assert.match(html, /M180 120H292/);
    assert.doesNotMatch(html, /separate scales|NaN/);
});

test('Week 01 Problem 6 and its heavier tip load give the Week 04 actions at B', () => {
    const model = weekOneModels['week01-overhang']();
    for (const [tip, Ay, By] of [[4, 2, 10], [8, 0, 16], [10, -1, 19]]) {
        model.loads.find(load => load.member === 'BC').fy = -tip;
        const analysis = analyse(model);
        const before = sampleSection(analysis, 'DB', 1, 'left', model);
        const after = sampleSection(analysis, 'BC', 0, 'right', model);
        assert.ok(Math.abs(analysis.reactions[0].fy - Ay) < 1e-8);
        assert.ok(Math.abs(analysis.reactions[1].fy - By) < 1e-8);
        assert.ok(Math.abs(before.V - (Ay - 8)) < 1e-8);
        assert.ok(Math.abs(after.V - before.V - By) < 1e-8);
        for (const cut of [before, after]) assert.ok(Math.abs(cut.M + 3 * tip) < 1e-8);
    }
});

// Build the practice models from the dimensions in their
// diagrams. The solver checks the free-body calculations in the chapter.
function practiceBeam(points, hinge, supports, loads) {
    const nodes = Object.entries(points).map(([id, x]) => ({
        id, x, y: 0, joint: id === hinge ? 'pinned' : 'rigid',
    }));
    const members = nodes.slice(1).map(({ id: b }, i) => {
        const a = nodes[i].id;
        return { id: a + b, a, b, EA: 2e6, EI: 2e4 };
    });
    return {
        nodes, members,
        supports: supports.map(([member, t, kind], i) => ({ id: 'S' + i, member, t, kind, angle: 90 })),
        loads: loads.map((load, i) => ({
            id: 'P' + i, kind: 'force', t: 0.5, end: 1, fx: 0, mz: 0, qEnd: 0, ...load,
        })),
    };
}

test('Week 01 independent beam loses horizontal restraint when the pin is replaced', () => {
    const model = practiceBeam({ A: 0, B: 4, H: 6, C: 10 }, 'H',
        [['AB', 0, 'pin'], ['AB', 1, 'roller'], ['HC', 1, 'roller']],
        [{ member: 'AB', fy: -12 }, { member: 'HC', fy: -8 }]);
    assert.equal(rigidParts(model).D, 0);
    const analysis = analyse(model);
    assert.deepEqual(analysis.reactions.map(r => Number(r.fy.toFixed(6))), [4, 12, 4]);
    model.supports[0].kind = 'roller';
    assert.equal(rigidParts(model).D, -1);
    const motion = freeMotion(analyse(model));
    assert.equal(motion.size, model.nodes.length);
    const translation = motion.get('A').ux;
    assert.ok(Math.abs(translation) > 1e-8);
    for (const { ux, uy } of motion.values()) {
        assert.ok(Math.abs(ux - translation) < 1e-8 && Math.abs(uy) < 1e-8);
    }
});

test('Week 01 fourth practice beam has a vertical roller and a clockwise fixed-end reaction', () => {
    const model = practiceBeam({ A: 0, C: 6, B: 10.5 }, 'C',
        [['AC', 0, 'roller'], ['CB', 1, 'fixed']],
        [{ member: 'AC', kind: 'distributed', t: 0, fy: 0, qEnd: -4 }, { member: 'CB', kind: 'distributed', t: 0, fy: -4, qEnd: 0 }]);
    assert.equal(rigidParts(model).D, 0);
    const analysis = analyse(model);
    assert.deepEqual(analysis.reactions.map(r => Number(r.fy.toFixed(6))), [4, 17]);
    assert.ok(Math.abs(analysis.reactions[1].mz + 63) < 1e-8);
    model.supports[0].kind = 'pin';
    assert.equal(rigidParts(model).D, 1);
});

test('Week 01 combined loads change only the pin thrust on reflection of the inclined force', () => {
    const model = practiceBeam({ A: 0, B: 6 }, null,
        [['AB', 0, 'pin'], ['AB', 1, 'roller']],
        [{ member: 'AB', kind: 'distributed', t: 0, end: 0.5, fy: 0, qEnd: -6 },
         { member: 'AB', t: 0.75, fx: -6, fy: -8 }]);
    for (const fx of [-6, 6]) {
        model.loads[1].fx = fx;
        const [pin, roller] = analyse(model).reactions;
        assert.ok(Math.abs(pin.fx + fx) < 1e-8);
        assert.ok(Math.abs(pin.fy - 8) < 1e-8 && Math.abs(roller.fy - 9) < 1e-8);
    }
});

test('Week 01 wall roller permits rotation at the same count as the stable beam', () => {
    const model = practiceBeam({ A: 0, B: 6 }, null,
        [['AB', 0, 'pin'], ['AB', 1, 'roller']], [{ member: 'AB', fy: -8 }]);
    assert.equal(rigidParts(model).D, 0);
    assert.deepEqual(analyse(model).reactions.map(r => Number(r.fy.toFixed(6))), [4, 4]);
    model.supports[1].angle = 0;
    assert.equal(rigidParts(model).D, 0);
    assert.ok(Math.abs(freeMotion(analyse(model)).get('B').uy) > 1e-8);
});

test('Week 01 inclined beam resolves the normal trapezoidal load in global axes', () => {
    const model = practiceBeam({ A: 0, B: 6 }, null,
        [['AB', 0, 'pin'], ['AB', 1, 'roller']],
        [{ member: 'AB', kind: 'distributed', t: 0, fy: -10, qEnd: -30, direction: 'member-normal' }]);
    model.nodes[1].y = 2.5;
    model.supports[1].angle = 90 + Math.atan2(5, 12) * 180 / Math.PI;
    const [pin, roller] = analyse(model).reactions;
    assert.ok(Math.abs(pin.fx + 125/6) < 1e-8 && Math.abs(pin.fy - 50) < 1e-8);
    assert.ok(Math.abs(roller.fx + 175/6) < 1e-8 && Math.abs(roller.fy - 70) < 1e-8);
});

test('Week 01 rigid frame carries a uniform load over the first three metres', () => {
    const model = practiceBeam({ A: 0, P: 3, D: 4.5, B: 4.5 }, null,
        [['AP', 0, 'pin'], ['DB', 1, 'roller']],
        [{ member: 'AP', kind: 'distributed', t: 0, fy: -10, qEnd: -10 }]);
    model.nodes[3].y = 2;
    model.supports[1].angle = 90 + Math.atan2(3, 4) * 180 / Math.PI;
    const [pin, roller] = analyse(model).reactions;
    assert.ok(Math.abs(pin.fx - 5.625) < 1e-8 && Math.abs(pin.fy - 22.5) < 1e-8);
    assert.ok(Math.abs(roller.fx + 5.625) < 1e-8 && Math.abs(roller.fy - 7.5) < 1e-8);
});

test('Week 04 point force has greatest sag beyond the maximum moment', () => {
    assert.equal(pointBeamShape(0).displacementEI, 0);
    assert.equal(pointBeamShape(8).displacementEI, 0);
    assert.equal(pointBeamShape(3).rotationEI, -20);
    assert.ok(pointBeamLowest > 3 && pointBeamLowest < 4);
    assert.ok(Math.abs(pointBeamShape(pointBeamLowest).rotationEI) < 1e-10);
    assert.ok(pointBeamShape(pointBeamLowest).displacementEI < pointBeamShape(3).displacementEI);
});

test('Week 04 superposition agrees with section equilibrium on both sides of each load change', () => {
    const [uniform, point] = separateLoads;
    for (const [i, total] of transferBeams[2].intervals.entries()) {
        for (const end of [total.start, (total.start + total.end) / 2, total.end]) {
            const a = endActions({ ...uniform[i], end });
            const b = endActions({ ...point[i], end });
            assert.deepEqual(endActions({ ...total, end }), { shear: a.shear + b.shear, moment: a.moment + b.moment });
        }
    }
    assert.deepEqual(endActions({ ...uniform[0], end: 3.5 }), { shear: -2, moment: 17.5 });
    assert.deepEqual(endActions({ ...point[0], end: 3.5 }), { shear: 2, moment: 7 });
});
