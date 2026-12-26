import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, next) {
    if (context.parentURL?.includes('/web/') && specifier.startsWith('./') && specifier.endsWith('.js')) {
        return next(specifier.replace(/\.js$/, '.ts'), context);
    }
    return next(specifier, context);
} });

const { courseStatics, renderCourseStatics, renderForceSuperposition } = await import('../web/course-statics.ts');
const { rigidParts, renderStability, freeMotion } = await import('../web/week01-stability.ts');
const { criticalSections, interiorRoots, sectionAt } = await import('../web/beam-critical.ts');
const { beamIntervals, beamExpressions } = await import('../web/beam-intervals.ts');
const { workshopStations } = await import('../web/week04-workshop.ts');
const { distributedLoad, loadEnvelopes } = await import('../web/distributed-load.ts');
const { fitDrawing, zoomDrawing, drawingKey, compactDrawing } = await import('../web/drawing-view.ts');
const { rigidEquilibrium } = await import('../web/rigid-equilibrium.ts');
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
const { trussByJoints, trussBySection, renderTrussJoints, renderTrussSection, renderRetainedSection } = await import('../web/truss-course-statics.ts');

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
    assert.equal(ids.size, 24 + week04WorkshopCases.length + Object.keys(weekOneModels).length + 1);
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
        assert.ok(Math.abs(numerical.M - moment) < 1e-9, name + ' moment at the actual cut');
    }
    assert.equal(courseDrawingContext('?lesson=beam-internal-forces').momentSide, 'compression');
});


test('Week 04 cuts agree with either retained segment between plotting stations and at jumps', () => {
    for (const lesson of curriculum.find(unit => unit.week === 4).examples) {
        const { model, member, station } = courseDrawingContext(sandboxExamplePath(lesson).split('#')[0]);
        const actions = [...model.loads, ...model.supports].filter(action => action.member === member);
        const cuts = new Set([0, 0.137, station, 0.713, 1, ...actions.map(a => a.t)]);
        const analysis = analyse(model);
        for (const t of cuts) {
            const limits = t === 0 ? ['right'] : t === 1 ? ['left'] : ['left', 'right'];
            for (const side of limits) {
                const sample = sampleSection(analysis, member, t, side, model);
                for (const portion of ['start', 'end']) {
                    const equilibrium = courseStatics(model, member, t, side, portion);
                    for (const key of ['N', 'V', 'M']) {
                        assert.ok(Math.abs(equilibrium[key] - sample[key]) < 1e-8,
                            `${lesson.title}, ${key} at ${t} (${side}), retaining ${portion}`);
                    }
                }
            }
        }
    }
});

test('right-hand free body clips a varying load and keeps its actual end intensity', async () => {
    const { sectionFreeBody } = await import('../web/section-free-body.ts');
    const beam = example('cantilever');
    beam.nodes[1].x = 8;
    beam.loads = [{ ...beam.loads[0], id: 'q1', kind: 'distributed', t: 0.25, end: 1, fy: 0, qEnd: -12 }];
    const analysis = analyse(beam);
    const cut = sampleSection(analysis, 'AB', 0.5, 'right', beam);
    // The last four metres carry a trapezoid of intensities 4 and 12 kN/m.
    assert.ok(Math.abs(cut.V - 32) < 1e-9);
    assert.ok(Math.abs(cut.M + 16 * 2 + 16 * 8 / 3) < 1e-9);
    const html = sectionFreeBody(beam, analysis, 'AB', 0.5, 'right', cut, 'end');
    assert.match(html, /data-portion="end"/);
    assert.match(html, /data-origin-x="94"/);
    assert.match(html, /L-x/);
    assert.match(html, /acts from .*?x = 4\\,.*?x = 8\\,.*?4\\,\\mathrm\{kN\/m\}.*?12\\,\\mathrm\{kN\/m\}/s);
});

test('the section moment reverses across the cut and clears the force axes', async () => {
    const { sectionFreeBody } = await import('../web/section-free-body.ts');
    const beam = example('cantilever');
    for (const load of [-20,20]) {
        beam.loads[0].fy = load;
        const analysis = analyse(beam);
        const cut = sampleSection(analysis, 'AB', 0.5, 'right', beam);
        assert.ok(Math.abs(cut.M)>0);
        for (const portion of ['start','end']) {
            const html = sectionFreeBody(beam, analysis, 'AB', 0.5, 'right', cut, portion);
            const face = html.match(/data-cut-face data-origin-x="([^"]+)" data-origin-y="([^"]+)"/);
            const path = html.match(/data-cut-action="M".*?<path d="([^"]+)"/)[1].split(' ');
            const outward = portion==='start' ? 1 : -1;
            assert.equal(path[3],'A');
            assert.equal(Number(path[7]),0, 'short arc');
            // SVG sweeps clockwise in screen coordinates.
            assert.equal(Number(path[8]),outward*cut.M>0 ? 0 : 1);
            for (const index of [1,9]) {
                assert.ok((Number(path[index])-Number(face[1]))*outward>10, 'clear of shear and point load');
                assert.ok(Number(face[2])-Number(path[index+1])>10, 'clear of axial force');
            }
        }
    }
});

test('a point load, an applied couple and an interior roller belong to exactly one portion at each limit', async () => {
    const { sectionFreeBody } = await import('../web/section-free-body.ts');
    const beam = example();
    beam.supports[1].t = 0.5;
    beam.loads.push({ ...beam.loads[0], id: 'M1', kind: 'moment', fy: 0, mz: 8 });
    const analysis = analyse(beam);
    for (const side of ['left', 'right']) {
        const cut = sampleSection(analysis, 'AB', 0.5, side, beam);
        for (const portion of ['start', 'end']) {
            const html = sectionFreeBody(beam, analysis, 'AB', 0.5, side, cut, portion);
            const include = portion === 'start' ? side === 'right' : side === 'left';
            for (const token of ['data-load-id="P1"', 'data-load-id="M1"', 'Support reaction '])
                assert.equal(html.includes(token), include, `${side} ${portion} ${token}`);
        }
    }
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

test('Trapezoid components form one envelope with a shared intensity scale on either side of a cut', async () => {
    const { model } = courseDrawingContext('?lesson=week04-trapezoid');
    const { maximum, profiles } = loadEnvelopes(model.loads);
    assert.equal(maximum, 8);
    assert.equal(profiles.get('q1').divider, true);
    assert.deepEqual(profiles.get('q2'), { fy: -2, qEnd: -8, divider: false, components: ['q1', 'q2'] });
    const analysis = analyse(model);
    const cut = sampleSection(analysis, 'AB', .5, 'right', model);
    const { sectionFreeBody } = await import('../web/section-free-body.ts');
    for (const [portion, from, to] of [['start', 2, 5], ['end', 5, 8]]) {
        const html = sectionFreeBody(model, analysis, 'AB', .5, 'right', cut, portion);
        assert.match(html, /data-load-divider d="M 94 91\.25 L 486 91\.25"/);
        assert.equal(html.match(/data-load-envelope/g).length, 1);
        assert.ok(html.includes(`data-load-envelope d="M 94 ${102 - 43*from/8} L 486 ${102 - 43*to/8}"`));
    }
    // Opposing loads, different axes and different spans remain independent.
    for (const edit of [{ qEnd: 6 }, { direction: 0 }, { t: .25 }, { member: 'BC' }]) {
        const draw = loadEnvelopes([model.loads[0], { ...model.loads[1], ...edit }]);
        assert.equal(draw.maximum, 6);
        assert.equal(draw.profiles.get('q1').divider, false);
    }
});

test('Beam stations follow the original point forces without creating joints or renaming a remaining force', () => {
    const { model } = courseDrawingContext('?lesson=week04-unequal');
    const drawing = structuredClone(model);
    const positions = () => workshopStations(model, drawing).map(({name, x}) => [name, x]);
    assert.deepEqual(positions(), [['C', 2], ['D', 4]]);
    assert.deepEqual(drawing, model);
    drawing.loads[0].t = .5;
    assert.deepEqual(positions(), [['C', 3], ['D', 4]]);
    drawing.loads[0].t = drawing.loads[1].t;
    assert.deepEqual(positions(), [['C', 4]]);
    drawing.loads.shift();
    assert.deepEqual(positions(), [['D', 4]]);
    drawing.loads[0].t = 1;
    assert.deepEqual(positions(), []);
    const moving = courseDrawingContext('?lesson=week04-moving-peak').model;
    assert.equal(compactDrawing(moving), true);
    assert.deepEqual(workshopStations(moving, moving).map(({ name, x }) => [name, x]), [['C', 2]]);
});

test('Distributed arrows close both ends and space themselves evenly as the drawing changes size', () => {
    const axis = { x: 0, y: 1 };
    const start = { x: 10, y: 90, intensity: -4 };
    const sheet = { width: 1000, height: 400, pixelsPerUnit: 1 };
    function positions(width, pixelsPerUnit) {
        const end = { ...start, x: start.x + width };
        const html = distributedLoad(start, end, axis, 53, { ...sheet, pixelsPerUnit });
        const xs = [...html.matchAll(/data-origin-x="([^"]+)"/g)].map(m => Number(m[1]));
        assert.equal(xs[0], start.x);
        assert.equal(xs.at(-1), end.x);
        assert.ok(html.includes(`data-load-envelope d="M 10 37 L ${end.x} 37"`));
        xs.forEach((x, i) => assert.ok(Math.abs(x - start.x - width * i / (xs.length - 1)) < 1e-8));
        return xs.length;
    }
    assert.equal(positions(14, 1), 2);
    assert.ok(positions(480, 1) > positions(240, 1));
    assert.ok(positions(480, 1) > positions(480, 0.5));
    const column = distributedLoad({ x: 90, y: 250, intensity: 4 }, { x: 90, y: 50, intensity: 4 },
        { x: 1, y: 0 }, 53, sheet);
    assert.ok(column.includes('data-load-envelope d="M 37 250 L 37 50"'));
    assert.match(column, /data-origin-y="250".*data-origin-y="50"/);
});

test('Zero, triangular, reversing and clipped loads preserve their signed ordinates', () => {
    const start = { x: 0, y: 100, intensity: 0 };
    const end = { x: 160, y: 100, intensity: -8 };
    const axis = { x: 0, y: 1 };
    assert.equal(distributedLoad(start, { ...end, intensity: 0 }, axis, 40), '');
    const triangle = distributedLoad(start, end, axis, 40);
    assert.ok(triangle.includes('data-load-envelope d="M 0 100 L 160 60"'));
    assert.doesNotMatch(triangle, /data-origin-x="0"/);
    assert.match(triangle, /data-origin-x="160"/);
    const reversal = distributedLoad({ ...start, intensity: 8, boundaryOnly: true },
        { ...end, x: 45, boundaryOnly: true }, axis, 42);
    assert.equal(reversal.match(/data-load-boundary/g).length, 2);
    assert.equal(reversal.match(/data-vector="force"/g).length, 2);
    assert.ok(reversal.includes('M 15 114 L 15 100') && reversal.includes('M 30 86 L 30 100'));
    const clipped = distributedLoad({ ...end, x: 1e6 }, { ...end, x: -1e6 }, axis, 53,
        { width: 640, height: 400, pixelsPerUnit: 1 });
    assert.ok(clipped.match(/data-vector="force"/g).length < 25);
});

test('Auto fit keeps long beams, translated frames and small spans inside the sheet', () => {
    for (const name of ['four-hinges', 'three-hinges', 'side-frame']) {
        const model = weekOneModels['week01-' + name]();
        for (const [width, height] of [[640, 400], [1000, 520]]) {
            for (const factor of [0.01, 1, 10]) {
                const nodes = model.nodes.map(p => ({ x: p.x * factor - 120, y: p.y * factor + 45 }));
                const view = fitDrawing(nodes, width, height);
                for (const p of nodes) {
                    assert.ok(Math.abs(p.x - view.cx) * view.scale <= width / 2 - 94);
                    assert.ok(Math.abs(p.y - view.cy) * view.scale <= height / 2 - 105);
                }
                const anchor = nodes[0];
                const out = zoomDrawing(view, 0.8, anchor, view.scale);
                assert.ok(out.scale < view.scale);
                for (const [axis, centre] of [['x','cx'],['y','cy']]) {
                    const before = (anchor[axis] - view[centre]) * view.scale;
                    const after = (anchor[axis] - out[centre]) * out.scale;
                    assert.ok(Math.abs(before - after) < 1e-8);
                }
            }
        }
    }
});

test('The compact key distinguishes load directions, signs, units and hidden reactions', () => {
    const model = weekOneModels['week01-three-hinges']();
    assert.equal(compactDrawing(model), true);
    assert.equal(compactDrawing(example()), false);
    const key = drawingKey(model, analyse(model).reactions);
    assert.ok(key.includes('w_{1}=w_{2}=4'));
    assert.ok(key.includes('w_{3}=w_{4}=12'));
    assert.ok(key.includes('{D}_x=-71.6'));
    assert.ok(key.includes('M_{A}=-69.2'));
    assert.doesNotMatch(key, /math-error/);
    model.loads[1].fy = model.loads[1].qEnd = -4;
    const edited = drawingKey(model, []);
    assert.doesNotMatch(edited, /Reactions|math-error/);
    assert.ok(!edited.includes('w_{1}=w_{2}'));
    assert.ok(edited.includes('\\leftarrow') && edited.includes('\\rightarrow'));
});

test('The separated parts reproduce all support components after load and geometry edits', () => {
    for (const name of ['four-hinges', 'three-hinges', 'side-frame']) {
        const model = weekOneModels['week01-' + name]();
        for (const edited of [false, true]) {
            if (edited) {
                for (const node of model.nodes) node.x *= 1.25;
                const load = model.loads[0];
                if (load.kind === 'distributed') load.qEnd *= 1.4;
                else {
                    load.t = 0.6;
                    load.fx += 7;
                    load.fy -= 3;
                }
            }
            const analysis = analyse(model);
            const partition = rigidParts(model);
            const { bodies, supports, values } = rigidEquilibrium(model, partition);
            assert.equal(bodies.flatMap(b => b.loads).length, model.loads.length);
            assert.equal(values.size, partition.r);
            for (const u of supports) {
                const r = analysis.reactions.find(r => r.supports.includes(u.support.id));
                const projected = u.fx * r.fx + u.fy * r.fy + u.couple * r.mz;
                assert.ok(Math.abs(values.get(u.label) - projected) < 1e-6, name + ' ' + u.label);
            }
            const internal = bodies.flatMap(body => body.unknowns.filter(a => !a.support));
            for (const action of internal) {
                const pair = internal.filter(a => a.label === action.label);
                assert.equal(pair.length, 2);
                assert.equal(pair[0].fx + pair[1].fx, 0);
                assert.equal(pair[0].fy + pair[1].fy, 0);
            }
            const html = renderStability(model, analysis);
            assert.equal(html.match(/class="rigid-diagram"/g).length, partition.n);
            assert.doesNotMatch(html, /math-error|undefined|NaN|Infinity|classification-only/);
            const check = html.split('Whole-structure check')[1];
            for (const axis of ['F_x', 'F_y', 'M_{A}']) assert.ok(check.includes('\\sum ' + axis + '='));
        }
        model.supports.pop();
        assert.match(renderStability(model, analyse(model)), /Unstable structure/);
        assert.doesNotMatch(renderStability(model, analyse(model)), /rigid-diagram/);
    }
});

test('Frame hinge forces follow the two moment equations and reverse at the continuous column', () => {
    const frame = weekOneModels['week01-three-hinges']();
    const html = renderStability(frame, analyse(frame));
    for (const term of ['2{F}_x-5{F}_y=208', '-3{F}_x-5{F}_y=-150', '5{F}_x=358',
        '2(71.6)-5{F}_y=208', '{F}_y=-12.96', 'M_{A}=-69.2', 'M_{D}=214.8']) {
        assert.ok(html.includes(term), term);
    }
    const side = weekOneModels['week01-side-frame']();
    const result = renderStability(side, analyse(side));
    assert.match(result, /-4\{E\}_y\+\(40\)\(2\)=0/);
    assert.ok(result.includes('(40,20)'));
    assert.ok(result.includes('18{B}_y-(360)(9)-(60)(20)-(40)(4)=0'));
});

test('A force drawn at a beam hinge belongs to one part and the roller check retains both cases', () => {
    const beam = weekOneModels['week01-four-hinges']();
    for (const [member, t, expected] of [['AB', 1, -20], ['BC', 0, 0]]) {
        Object.assign(beam.loads[0], { member, t });
        const { values } = rigidEquilibrium(beam, rigidParts(beam));
        assert.equal(values.get('{B}_y'), expected);
        assert.deepEqual(['{A}_y','{C}_y','{E}_y','{F}_y','{I}_y','M_{I}'].map(k => values.get(k)),
            [0, 40, -10, 30, 20, -300]);
        const html = renderStability(beam, analyse(beam));
        assert.match(html, /limiting case for contact/);
        assert.match(html, /downwards at/);
        assert.match(html, /Contact would be lost/);
    }
});

test('Roller contact follows the bearing normal and the combined loading', () => {
    const beam = example();
    beam.supports[0].t = 0.25;
    beam.loads[0].fy = -12;
    for (const [angle, t, warning] of [[90, 0, 'downwards'], [90, 0.25, 'limiting case'],
        [90, 0.5, ''], [270, 0, ''], [270, 0.5, 'upwards'], [60, 0, 'towards the supporting surface']]) {
        beam.supports[1].angle = angle;
        beam.loads[0].t = t;
        for (const html of [renderStability(beam, analyse(beam)), renderCourseStatics(beam, 'AB', 0.5, 'right')]) {
            assert.equal(html.includes('Check roller contact'), !!warning);
            if (warning) assert.ok(html.includes(warning));
        }
    }
    beam.supports[1].angle = 90;
    beam.loads.push({ ...beam.loads[0], id: 'P2', t: 1, fy: -6 });
    const combined = () => renderForceSuperposition(beam, 'AB', 0.5, 'right', 'start');
    assert.doesNotMatch(combined(), /Check roller contact/);
    beam.loads[1].fy = -2;
    assert.equal(combined().match(/Check roller contact/g).length, 1);
    beam.supports[0].t = 0;
    beam.supports[1].t = 0.5;
    beam.loads.shift();
    assert.ok(courseStatics(beam, 'AB', 0.5, 'right').primaryReaction.fy < 0);
    assert.doesNotMatch(combined(), /Check roller contact/);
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

test('An oblique load switches to rigid-part equilibrium and a mechanism suppresses both methods', () => {
    const model = weekOneModels['week01-compound-a']();
    model.loads[1].fx = 3;
    const edited = renderStability(model, analyse(model));
    assert.doesNotMatch(edited, /Free body of DE/);
    assert.match(edited, /rigid-diagram/);
    assert.ok(edited.includes('{A}_x=-3'));
    model.loads[1].fx = 0;
    model.supports.pop();
    const html = renderStability(model, analyse(model));
    assert.match(html, /Unstable structure/);
    assert.doesNotMatch(html, /Free body of DE|rigid-diagram/);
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

test('The introductory truss has its own worksheet dimensions, load and member forces', () => {
    const legacy = sandboxExample('?lesson=week01-triangle&exercise=ideal-planar-truss');
    assert.equal(legacy.week, 2);
    assert.equal(legacy.example.sandbox.anchor, 'truss-introduction');
    assert.equal(legacy.example.sandbox.id, 'week02-triangle');
    const drawing = courseTrussDrawing('week02-triangle');
    assert.deepEqual(drawing.joints.map(({ x, y, fy }) => [x, y, fy]), [[0, 0, 0], [8, 0, 0], [4, 3, -12]]);
    const values = solve(drawing).forces.map(({ name, value }) => [name, value]);
    assert.deepEqual(Object.fromEntries(values), { AB: 8, AC: -10, BC: -10, Ax: 0, Ay: 6, By: 6 });
});

function checkTrussForces(model, expected) {
    const exact = solve(model);
    assert.ok(exact.forces);
    const byName = new Map(exact.forces.map(force => [force.name,force.value]));
    for (const [name,value] of Object.entries(expected)) close(byName.get(name), value);
    const sequence = trussByJoints(model);
    assert.ok(sequence.complete);
    for (const [a,b] of model.bars) {
        close(sequence.solved.get([a,b].sort().join('')), byName.get(a+b));
    }
}

test('Week 03 cantilever joints give the same forces as the cut', async () => {
    const { readFile } = await import('node:fs/promises');
    const model = courseTrussDrawing('week02-cantilever');
    const sectionModel = JSON.parse(await readFile(new URL('../web/week04-section-truss.json',import.meta.url)));
    assert.deepEqual(model, sectionModel);
    const diagonal = Math.SQRT2;
    checkTrussForces(model, { AB:diagonal, AG:-1, BG:-1, BC:1, GC:diagonal, GF:-2, CF:-1,
        CD:2, FD:diagonal, FE:-3, DE:0, Dx:3, Dy:1, Ex:-3 });
    const jointForces = trussByJoints(model).solved;
    for (const centre of ['G','C']) {
        const { section } = trussBySection(sectionModel, 3, 'x', 'left', centre);
        section.unknowns.forEach((force,i) => close(section.values[i],jointForces.get(force.label.slice(3,-1))));
    }
    model.joints.find(point => point.id === 'A').fy = -2;
    model.joints.find(point => point.id === 'G').fy = -1;
    checkTrussForces(model, { BC:2, BG:-2, GC:3*diagonal, GF:-5 });
    model.joints.find(point => point.id === 'G').fy = 0;
    checkTrussForces(model, { BC:2, BG:-2, GC:2*diagonal, GF:-4 });
});

test('Week 02 load direction, unloaded joint and allowable load', () => {
    const model = courseTrussDrawing('triangle-truss');
    checkTrussForces(model, { AC:-5, BC:-5, AB:3, Ay:4, By:4 });
    model.joints.find(point => point.id === 'C').fx = 3;
    checkTrussForces(model, { AC:-2.5, BC:-7.5, AB:4.5, Ax:-3, Ay:2, By:6 });
    const divided = courseTrussDrawing('zero-force-truss');
    const D = divided.joints.find(point => point.id === 'D');
    checkTrussForces(divided, { DC:0 });
    D.fy = 3;
    checkTrussForces(divided, { DC:-3 });
    divided.joints.find(point => point.id === 'C').fy = 0;
    D.fy = -8;
    checkTrussForces(divided, { DC:8, AC:-5, BC:-5, AD:3, DB:3 });
    D.fy = -9;
    assert.ok(solve(divided).forces.find(force => force.name === 'AC').value < -5);
});

test('Week 02 bracing and the two different zero-count panels', () => {
    const panel = courseTrussDrawing('braced-truss');
    const stable = solve(panel);
    assert.equal(stable.rank,8);
    const crossing = solve({ ...panel, bars:[...panel.bars,['B','D']] });
    assert.equal(crossing.redundancy,1);
    assert.equal(crossing.motions.length,0);
    Object.assign(panel.joints[1], { rx:1,ry:0 });
    const wall = solve(panel);
    assert.equal(stable.columns.length,wall.columns.length);
    assert.equal(wall.rank,7);
    assert.equal(wall.compatible,false);
});

test('Truss bookmarks keep their model and follow the teaching week', () => {
    for (const [id, week, anchor] of [
        ['zero-force-truss', 2, 'zero-force'],
        ['week02-cantilever', 2, 'joint-sequence'],
        ['roof-truss', 3, 'applications'],
    ]) {
        const result = sandboxExample('?lesson=' + id + '&exercise=ideal-planar-truss');
        assert.equal(result.week, week);
        assert.equal(result.example.sandbox.anchor, anchor);
    }
});

test('Week 02 successive zero forces depend on load direction', () => {
    const panel = courseTrussDrawing('braced-truss');
    checkTrussForces(panel, { Ax:-4, Ay:-3, By:3, AB:0, BC:-3, CD:0, DA:0, AC:5 });
    Object.assign(panel.joints.find(point => point.id === 'C'), { fx:0, fy:-4 });
    checkTrussForces(panel, { AB:0, BC:-4, CD:0, DA:0, AC:0 });
});

// The Sandbox accepts integer coordinates and loads. A uniform geometric
// scale preserves the angles and the forces. Load factors scale every force.
function sectionExample(points, members, roller, loads, expected, loadFactor = 1) {
    const joints = Object.entries(points).map(([id,[x,y]]) => ({
        ...joint(id,x,y), fy:-(loads[id] ?? 0)*loadFactor,
        support: id === 'A' ? 'pin' : id === roller ? 'roller' : 'free',
    }));
    const bars = members.split(' ').map(member => member.split(''));
    const { forces } = solve({kind:'ideal-planar-truss', joints, bars});
    assert.ok(forces);
    const result = new Map(forces.map(force => [force.name,force.value/loadFactor]));
    for (const [name,value] of Object.entries(expected)) {
        assert.ok(result.has(name), name);
        close(result.get(name), value);
    }
}

test('Week 03 roof loads change the diagonal from tension to zero to compression', () => {
    const roof = {A:[0,0],B:[3,0],C:[6,0],D:[9,0],E:[12,0],U:[3,4],V:[6,4],W:[9,4]};
    const members = 'AB BC CD DE AU UV VW WE BU UC CV CW DW';
    for (const [loads, expected] of [
        [{A:4,U:4,V:4,W:4,E:4}, {Ay:10,Ey:10,UC:2.5,UV:-6,BC:4.5}],
        [{V:12}, {Ay:6, Ey:6, UC:7.5, UV:-9, BC:4.5, WE:-7.5}],
        [{U:6,W:12}, {Ay:7.5, Ey:10.5, UC:1.875, UV:-6.75, BC:5.625}],
        [{U:12,W:6}, {Ay:10.5, Ey:7.5, UC:-1.875, UV:-6.75, BC:7.875}],
        [{U:6,W:6}, {Ay:6, Ey:6, UC:0}],
        [{U:8,W:8}, {Ay:8, Ey:8, UC:0, BC:6}],
        [{V:8}, {Ay:4, Ey:4, UV:-6}],
    ]) sectionExample(roof, members, 'E', loads, expected);
});

test('Week 03 inclined cut and K-truss results agree with full joint equilibrium', () => {
    sectionExample({A:[0,0],B:[6,0],C:[12,0],D:[18,0],E:[24,0],H:[6,6],G:[12,9],F:[18,6]},
        'AB BC CD DE AH HG GF FE BH BG CG GD DF', 'E', {B:6,C:8,D:2},
        {Ay:9, Ey:7, GF:-7*Math.sqrt(5)/2, GD:-Math.sqrt(13)/2, CD:8});
    const kTruss = {
        A:[0,0], B:[9,0], C:[18,0], D:[27,0], E:[36,0], F:[45,0], G:[54,0],
        L:[9,12], K:[18,12], J:[27,12], I:[36,12], H:[45,12],
        M:[9,6], N:[18,6], O:[36,6], P:[45,6],
    };
    sectionExample(kTruss, 'AB BC CD DE EF FG AL LK KJ JI IH HG ML MB NK NC JD OI OE PH PF MK MC NJ ND OJ OD PI PE',
        'G', {B:6,C:7.5,D:9}, {Ay:14.5, Gy:8, BC:10.875, LK:-10.875, ML:14.5, MB:6,
            MC:17*Math.sqrt(13)/8, MK:-17*Math.sqrt(13)/8}, 2);
});

test('Week 03 compound truss balances every joint on the retained side', () => {
    // Use the exact equilateral directions, including the link force at H.
    const root = Math.sqrt(3);
    const heights = {A:[0,0], B:[2,0], C:[4,0], I:[1,root], J:[3,root], H:[2,2*root], G:[6,2*root]};
    const axial = {AB:5/root, AI:-10/root, HI:-2*root, HJ:2*root, HG:-2*root,
        IB:4/root, IJ:-4/root, JB:4/root, JC:2/root, BC:5/root};
    for (const id of ['A','I','H','J','B']) {
        let horizontal = 0, vertical = id === 'A' ? 5 : id === 'B' ? -4 : 0;
        for (const [bar,force] of Object.entries(axial)) {
            if (!bar.includes(id)) continue;
            const [x,y] = heights[id], [endX,endY] = heights[bar.replace(id,'')];
            const length = Math.hypot(endX-x,endY-y);
            horizontal += force*(endX-x)/length;
            vertical += force*(endY-y)/length;
        }
        close(horizontal,0);
        close(vertical,0);
    }
});

test('Week 03 Warren truss and allowable load endpoints', () => {
    const points = {A:[0,0],B:[4,0],C:[8,0],D:[12,0],E:[2,3],F:[6,3],G:[10,3]};
    const bars = 'AB BC CD AE EB BF FC CG GD EF FG';
    sectionExample(points, bars, 'D', {E:18,G:6}, {Ay:16, Dy:8, BF:2*Math.sqrt(13)/3, BC:8, EF:-28/3});
    for (const load of [11,12,24,25]) {
        sectionExample(points, bars, 'D', {E:load,G:12},
            {BF:(load-12)*Math.sqrt(13)/18, BC:(load+12)/3});
    }
});

test('Inclined force triangles follow the retained side and signed results follow the load', async () => {
    const { tensionSymbol, compressionSymbol, signedMember } = await import('../web/truss-notation.ts');
    const { directionTriangle } = await import('../web/truss-directions.ts');
    assert.equal(tensionSymbol, String.raw`\leftarrow\!\square\!\rightarrow`);
    assert.equal(compressionSymbol, String.raw`\rightarrow\!\square\!\leftarrow`);
    assert.equal(signedMember('F=0', 0), 'F=0');
    assert.equal(directionTriangle('F_{BC}', 0, 2), '');
    assert.match(directionTriangle('F_{AC}', -6, 8), /data-run="-3" data-rise="4"/);
    const model = courseTrussDrawing('week02-cantilever');
    for (const side of ['left', 'right']) {
        const direction = side === 'left' ? 1 : -1;
        for (const load of [1, -1, 0]) {
            model.joints.find(point => point.id === 'A').fy = -load;
            const html = renderTrussSection(model, 3, 'x', side, 'G');
            assert.ok(html.includes('data-run="' + direction + '" data-rise="' + direction + '"'));
            assert.doesNotMatch(html,/math-error|NaN/);
            const count = symbol => html.split(symbol).length - 1;
            assert.equal(count(tensionSymbol), load === 1 ? 2 : load === -1 ? 1 : 0);
            assert.equal(count(compressionSymbol), load === 1 ? 1 : load === -1 ? 2 : 0);
        }
    }
});

test('Wall reaction arrows clear the chords and preserve direction on load reversal', async () => {
    const { diagram } = await import('../web/week04-figures.ts');
    const model = courseTrussDrawing('week02-cantilever');
    const terms = [{name:'BC',x:-2,y:0},{name:'GC',x:-2,y:-2},{name:'GF',x:-2,y:0}];
    for (const p of [-1, 1, 0]) {
        const svg = diagram(model, {cut:3,side:'right',centre:'G'},
            {terms, reactions:{Dx:3*p, Dy:p, Ex:-3*p}});
        for (const [name,sign] of [['Dx',p],['Dy',p],['Ex',-p]]) {
            const group = svg.split('data-action="' + name + '"')[1];
            if (!sign) {
                assert.equal(group, undefined);
                continue;
            }
            const path = group.match(/class="hit" d="M ([^ ]+) ([^ ]+) L ([^ ]+) ([^"]+)"/);
            const [x1,y1,x2,y2] = path.slice(1).map(Number);
            close(Math.hypot(x2-x1,y2-y1),name === 'Dy' ? 12 : 36);
            if (name === 'Dy') {
                assert.ok(Math.max(y1,y2) < 80);
                assert.equal(Math.sign(y1-y2), sign);
            } else {
                assert.ok(Math.min(x1,x2) > 556);
                assert.equal(Math.sign(x2-x1), sign);
            }
        }
    }
});

test('A shared pin supplies the fourth reaction equation even under a load at the pin', () => {
    const model = courseTrussDrawing('compound-pin');
    for (const load of [0,3,-2]) {
        model.joints.find(j => j.id === 'H').fy = -load;
        const outcome = trussByJoints(model);
        assert.equal(outcome.support.part.hinge.id,'H');
        assert.deepEqual(outcome.support.values.map(Math.round),[0,-3-load,14+2*load,3]);
        checkTrussForces(model, {Ay:-3-load,By:14+2*load,Cy:3});
        assert.doesNotMatch(renderTrussJoints(model),/math-error|NaN/);
    }
});

test('The curved K-truss cut isolates BC alone and rejects an unsuitable centre', async () => {
    const {retainedSection,renderRetainedSection} = await import('../web/truss-course-statics.ts');
    const model = courseTrussDrawing('k-truss');
    const exact = solve(model).forces.find(f => f.name === 'BC');
    close(exact.value,10.875);
    for (const keep of [['A','B','L'], model.joints.map(p => p.id).filter(id => !'ABL'.includes(id))]) {
        const result = retainedSection(model,keep,'L');
        assert.equal(result.partial,true);
        assert.equal(result.cutForces.length,4);
        assert.deepEqual(result.section.unknowns.map(f => f.label),['F_{BC}']);
        close(result.section.values[0],exact.value);
        const html = renderRetainedSection(model,keep,'L');
        assert.doesNotMatch(html,/math-error|NaN/);
        assert.match(html,/87\}\{8/);
    }
    assert.equal(retainedSection(model,['A','B','L','M'],'L'),undefined);
    const upper = retainedSection(model,['A','B','L'],'B');
    assert.equal(upper.section.unknowns[0].display,'F_{LK}');
    close(upper.section.values[0],-10.875);
    assert.equal(retainedSection(model,['A','B','L'],'A'),undefined);
});

test('The cantilever starts at the free end and preserves exact notation', () => {
    const model = courseTrussDrawing('week02-cantilever');
    const html = renderTrussJoints(model);
    assert.ok(html.indexOf('Joint equilibrium') < html.indexOf('Support reactions'));
    assert.match(html,/F_\{GF\}=-2/);
    assert.match(html,/F_\{GC\}=\\sqrt\{2\}/);
    assert.match(html,/E_x=-3/);
    assert.doesNotMatch(html,/0\.707107|1\.41421|math-error/);
    assert.doesNotMatch(renderTrussSection(model,3,'x','left','C'),/Support reactions/);
});

test('Moving one brace removes both a mechanism and a redundant restraint', () => {
    const joints = Array.from('ABCDEFGH',(id,i) => joint(id,3*(i%4),i<4 ? 0 : 2));
    joints[0].support = 'pin';
    joints[3].support = 'roller';
    const bars = 'AB BC CD EF FG GH AE BF CG DH AF BG EB'.split(' ').map(pair => pair.split(''));
    const model = {kind:'ideal-planar-truss',joints,bars};
    const initial = solve(model);
    assert.equal(initial.motions.length,1);
    assert.equal(initial.redundancy,1);
    bars[12] = ['C','H'];
    assert.ok(solve(model).forces);
});

test('An applied force along DF changes both successive zero-force members', () => {
    const joints = [joint('A',0,0),joint('D',3,0),joint('B',8,0),joint('F',2,2),joint('C',4,4)];
    joints[0].support = 'pin';
    joints[2].support = 'roller';
    joints[4].fy = -8;
    const bars = 'AD DB AF FC CB DF FB'.split(' ').map(pair => pair.split(''));
    const model = {kind:'ideal-planar-truss',joints,bars};
    checkTrussForces(model,{DF:0,FB:0});
    Object.assign(joints[1],{fx:-1,fy:2});
    checkTrussForces(model,{DF:-Math.sqrt(5),FB:3*Math.sqrt(40)/8});
});

test('Joint D is inspected before reactions and the zero-force rule stops when D is loaded', () => {
    const model = courseTrussDrawing('zero-force-truss');
    const html = renderTrussJoints(model);
    assert.ok(html.indexOf('Zero-force members') >= 0 && html.indexOf('Zero-force members') < html.indexOf('Support reactions'));
    assert.match(html,/\\sum F_y=0.*F_\{DC\}=0/);
    const point = model.joints.find(j => j.id === 'D');
    point.fy = -3;
    assert.equal(trussByJoints(model).zeroSteps.length,0);
    assert.doesNotMatch(renderTrussJoints(model),/Zero-force members/);
    close(trussByJoints(model).solved.get('CD'),3);
    point.fy = 0;
    model.joints.find(j => j.id === 'C').fy = 0;
    assert.equal(trussByJoints(model).zeroSteps.length,2);
});

test('A K-truss reports the remaining moment terms without claiming a solution', async () => {
    const {renderRetainedSection} = await import('../web/truss-course-statics.ts');
    const model = courseTrussDrawing('k-truss');
    const html = renderRetainedSection(model,['A','B','L','M'],'L');
    assert.match(html,/data-unresolved/);
    assert.match(html,/truss-free-body/);
    assert.equal(html.split('data-trial="true"').length-1,4);
    assert.match(html,/F_\{BC\}, F_\{MK\}, F_\{MC\}/);
    assert.doesNotMatch(html,/math-error|NaN|\\square/);
    const alternate = renderRetainedSection(model,['A','B','L'],'A');
    assert.match(alternate,/to isolate/);
});

test('Every Week 03 centre uses the checked terms on both sides and checks a different centre', async () => {
    const { expectedSectionPackets } = await import('../qa/week04-sections/section-truss-receipt-reference.mjs');
    const { decodeSection } = await import('../web/week04-section.ts');
    const { solution } = await import('../web/week04-solution.ts');
    for (const centre of 'ABCDEFG') for (const side of ['left','right']) for (const load of [1,0,-2]) {
        const q = {cut:3,side,centre};
        const {source,report} = expectedSectionPackets({...q,load});
        const html = solution(source,q,decodeSection(report,source,q));
        const order = [...html.matchAll(/data-equation="(\w+)" data-target="(\w+)"/g)].map(m => m.slice(1));
        const target = 'BCD'.includes(centre) ? 'GF' : 'BC';
        const expected = [['moment',target],['y','GC'],['x',target === 'BC' ? 'GF' : 'BC']];
        if (!'CG'.includes(centre)) [expected[0],expected[1]] = [expected[1],expected[0]];
        assert.deepEqual(order,expected);
        assert.ok(html.includes('data-check="' + (centre === 'C' ? 'G' : 'C') + '"'));
        assert.equal(html.includes('Support reactions'),side === 'right');
        assert.doesNotMatch(html,/math-error|NaN|undefined/);
        const generated = renderTrussSection(source,3,'x',side,centre);
        assert.match(generated,/truss-free-body/);
        assert.equal(generated.split('data-trial="true"').length-1,3);
        assert.doesNotMatch(generated,/math-error|NaN|undefined/);
        if (load) assert.match(generated,/Moment check/);
    }
});

test('Week 04 superposition follows the individual loads and the edited drawing', () => {
    for (const [name, shear, moment] of [
        ['superposition', 14, -11], ['equal', 0, 24], ['unequal', -2, 18], ['interchanged', 2, 18],
        ['triangles', 0, 27], ['trapezoid', 15, -27], ['moving-peak', 0, 49],
        ['downward', 18, -24], ['reversed', 0, 3], ['overhang', 4, -8],
        ['larger-tip', 0, 12], ['moved-load', 4, -8], ['three-loads', 31, -48],
    ]) {
        const { model, member, station } = courseDrawingContext('?lesson=week04-' + name);
        const total = courseStatics(model, member, station, 'right', 'end');
        assert.ok(Math.abs(total.V - shear) < 1e-9, name);
        assert.ok(Math.abs(total.M - moment) < 1e-9, name);
        const html = renderForceSuperposition(model, member, station, 'right', 'end');
        assert.doesNotMatch(html, /math-error|displacement/);
        assert.equal(html.match(/Equilibrium for /g).length, model.loads.length);
        if (name === 'overhang') {
            assert.match(html, /V=0\+4=4/);
            assert.match(html, /M=0-8=-8/);
        }
        if (name === 'superposition') {
            assert.match(html, /V=6\+8=14/);
            assert.match(html, /M=-3-8=-11/);
            model.loads[1].fy = 6;
            assert.match(renderForceSuperposition(model, 'AB', station, 'right', 'end'), /M=-3\+6=3/);
        }
    }
});

test('Week 03 uses the selected moment centre and checks about a different point', async () => {
    const { sectionSteps } = await import('../web/truss-section-steps.ts');
    for (const [centre, sums] of [
        ['G', ['M_G', 'F_y', 'F_x', 'M_C']],
        ['C', ['M_C', 'F_y', 'F_x', 'M_G']],
        ['B', ['F_y', 'M_B', 'F_x', 'M_G']],
    ]) {
        const [, section, joint] = sectionSteps(centre);
        assert.deepEqual(section.balances.map(row => row.sum), sums);
        assert.equal(section.balances.at(-1).check, true);
        assert.match(joint.balances[0].result, /F_{BG}=-1/);
    }
});

test('Each slab spacing gives the same load from the tributary area and the line load', async () => {
    const { slabCase } = await import('../web/slab-load.ts');
    const keys = new Set();
    for (const [spacing,expected] of [[2,27],[2.5,33],[3,39]]) {
        const search = '?lesson=tributary-load&spacing=' + spacing;
        const { width, area, line, total } = slabCase(search);
        const { model, storageKey } = courseDrawingContext(search);
        keys.add(storageKey);
        assert.equal(2*width,spacing);
        assert.equal(total,4*area + 6);
        assert.equal(total,6*line);
        assert.equal(model.loads[0].fy,-line);
        assert.equal(model.loads[0].qEnd,-line);
        const result = courseStatics(model,'AB',0.5);
        close(result.primaryReaction.fy,expected);
        close(result.rollerForce,expected);
    }
    assert.equal(keys.size,3);
    assert.equal(slabCase('?spacing=-2').spacing,2);
});

test('Truss lesson choices transfer the geometry, loading and free body to the solver', async () => {
    const { trussLesson } = await import('../web/truss-lesson.ts');
    for (const force of [0,-2,2]) {
        const { model,joint } = trussLesson('zero-force-truss',new URLSearchParams('joint=D&lower='+force));
        assert.equal(joint,'D');
        checkTrussForces(model,{ DC:-force, Ay:4-force/2, By:4-force/2 });
    }
    for (const panel of ['open','braced','wall','cross']) {
        const { model } = trussLesson('braced-truss',new URLSearchParams({panel}));
        assert.equal(model.bars.length, panel === 'cross' ? 6 : panel === 'open' ? 4 : 5);
        assert.equal(solve(model).motions.length, ['open','wall'].includes(panel) ? 1 : 0);
    }
    for (const side of ['left','right']) {
        const preset = trussLesson('week02-cantilever',new URLSearchParams({method:'sections',side}));
        const result = trussBySection(preset.model,preset.cut,'x',preset.side,'C');
        assert.ok(result.retained.includes(side === 'left' ? 'A' : 'D'));
        const {unknowns,values} = result.section;
        close(values[unknowns.findIndex(f => f.display === 'F_{GF}')],-2);
    }
    const roof = trussLesson('roof-truss',new URLSearchParams());
    checkTrussForces(roof.model,{UV:-9,UC:7.5,BC:4.5,WE:-7.5});
    const result = trussBySection(roof.model,roof.cut,'x',roof.side,'C');
    assert.deepEqual(result.retained,['A','B','U']);
    assert.equal(trussLesson('roof-truss',new URLSearchParams('method=joints')).cut,undefined);
    for (const keep of ['ABL','ABLM']) {
        const preset = trussLesson('k-truss',new URLSearchParams({keep}));
        assert.equal(preset.retained.split(', ').join(''),keep);
        assert.equal(preset.model.joints.find(j => j.id === 'B').x,4.5);
        assert.equal(preset.model.joints.find(j => j.id === 'C').fy,-7.5);
    }
});

test('independent trusses open with the stated loading and separate edits from the lesson', async () => {
    const { trussLesson } = await import('../web/truss-lesson.ts');
    const { practiceTrussPath } = await import('../web/truss-practice.ts');
    const cases = [
        ['independent-lateral', undefined, { Ax:-3, Ay:2, By:6, AC:-2.5, BC:-7.5, AB:4.5 }],
        ['independent-panel', undefined, { Ax:-4, Ay:-3, By:3, AC:5, BC:-3, CD:0, DA:0, AB:0 }],
        ['independent-cantilever', 3, { BC:2, BG:-2, GC:3*Math.SQRT2, GF:-5 }],
        ['independent-roof', 4.5, { Ay:7.5, Ey:10.5, UV:-6.75, UC:1.875, BC:5.625 }],
    ];
    // Follow each prompt after verifying the initial drawing.
    const changes = {
        'independent-lateral': [{ C:{fx:0} }, { Ay:4, By:4, AC:-5, BC:-5 }],
        'independent-panel': [{ C:{fx:-4} }, { AC:-5, BC:3, CD:0, DA:0, AB:0 }],
        'independent-cantilever': [{ G:{fy:0} }, { BC:2, BG:-2, GC:2*Math.SQRT2, GF:-4 }],
        'independent-roof': [{ U:{fy:-12}, W:{fy:-6} }, { Ay:10.5, Ey:7.5, UV:-6.75, UC:-1.875, BC:7.875 }],
    };
    for (const [id, cut, forces] of cases) {
        const query = new URL(practiceTrussPath(id), 'https://example.org/').searchParams;
        const lesson = query.get('lesson');
        const preset = trussLesson(lesson, query);
        assert.equal(preset.key, id);
        assert.equal(preset.cut, cut);
        checkTrussForces(preset.model, forces);
        const [changesByJoint, changedForces] = changes[id];
        for (const joint of preset.model.joints) Object.assign(joint, changesByJoint[joint.id]);
        checkTrussForces(preset.model, changedForces);
        checkTrussForces(trussLesson(lesson, query).model, forces);
        assert.notEqual(trussLesson(lesson, new URLSearchParams()).key, preset.key);
        assert.equal(trussLesson('k-truss', query).practice, undefined);
    }
    assert.equal(practiceTrussPath('independent-warren'), undefined);
});

test('Week 04 interval equations agree with a separate mesh cut inside each interval', async () => {
    const { week04WorkshopCases } = await import('../web/week04-workshop.ts');
    for (const entry of week04WorkshopCases) {
        const id = entry.sandbox.id;
        const { model, member } = courseDrawingContext('?lesson=' + id);
        const beam = beamIntervals(model, member);
        assert.ok(beam, id);
        for (const interval of beam.intervals) {
            const distance = (interval.to - interval.from) / 2;
            const cut = lessonBeamCut(model, interval.from + distance);
            const sample = meshSample(model, cut.member, cut.station);
            const value = coefficients => coefficients.reduceRight((v,c) => v * distance + c, 0);
            close(value(interval.shear), sample.V);
            close(value(interval.moment), sample.M);
        }
    }
});

test('one-sided shears follow the edited load and the moment remains continuous', () => {
    const { model, member } = courseDrawingContext('?lesson=week04-mixed');
    for (const [force, left, right, description] of [
        [90, 15, -75, /changes sign/],
        [60, 0, -60, /limiting shear is zero/],
        [1, -29.5, -30.5, /keeps the same sign/],
    ]) {
        model.loads[1].fy = -force;
        const [first, second] = beamIntervals(model,member).intervals;
        close(first.endV,left);
        close(second.shear[0],right);
        close(first.endM,second.moment[0]);
        assert.match(beamExpressions(model,member,0.5,'right'),description);
    }
    model.nodes[1].y = 2;
    assert.equal(beamExpressions(model,member,0.5,'right'),'');
});

test('the selected joint carries the known forces and retains the complete calculation', () => {
    const model = courseTrussDrawing('week02-cantilever');
    const html = renderTrussJoints(model,'G');
    const [focus, sequence] = html.split('<details class="joint-sequence">');
    assert.match(focus,/aria-label="Forces at joint G"/);
    assert.match(focus,/F_\{AG\}=-1/);
    assert.match(focus,/F_\{GF\}=-2/);
    assert.match(focus,/truss-direction/);
    assert.match(sequence,/Forces at joint A/);
    model.joints.find(j=>j.id==='A').fy = -2;
    assert.match(renderTrussJoints(model,'G'),/F_\{GF\}=-4/);
    assert.match(renderTrussJoints(courseTrussDrawing('zero-force-truss'),'D'),/Resolve perpendicular/);
});

test('a point load can move the peak away from the load station', () => {
    const {model,member} = courseDrawingContext('?lesson=week04-mixed');
    const original = beamIntervals(model,member);
    close(sectionAt(original,4,'left').V,15);
    close(sectionAt(original,4,'right').V,-75);
    close(criticalSections(original).maximum,300);
    model.loads[1].fy = -1;
    const revised = beamIntervals(model,member);
    const {maximum,candidates} = criticalSections(revised);
    const peak = candidates.find(p=>p.stationary);
    close(peak.x,90.5/30);
    close(maximum,90.5**2/60);
    const atPeak = sectionAt(revised,peak.x,'right');
    close(atPeak.V,0);
    close(atPeak.M,maximum);
    close(meshSample(model,member,atPeak.station).M,maximum);
});

test('overhang uses the common coordinate across members and distinguishes signed extrema', () => {
    const {model,member} = courseDrawingContext('?lesson=week04-overhang');
    const beam = beamIntervals(model,member);
    const result = criticalSections(beam);
    close(result.maximum,6.25);
    close(result.minimum,-8);
    close(result.magnitude,8);
    assert.equal(result.reversals.length,1);
    close(result.reversals[0],8/3);
    close(sectionAt(beam,8/3,'right').M,0);
    assert.notEqual(sectionAt(beam,2,'left').member,sectionAt(beam,2,'right').member);
});

test('moment zeros, touches, couple jumps and constant intervals are distinct', () => {
    // Local polynomials M = (x-1)^2 followed by a negative constant.
    const beam = {length:3,offset:0,intervals:[
        {from:0,to:2,moment:[1,-2,1,0],shear:[-2,2,0],endM:1,endV:2},
        {from:2,to:3,moment:[-2,0,0,0],shear:[0,0,0],endM:-2,endV:0},
    ]};
    const result = criticalSections(beam);
    assert.deepEqual(result.touches,[1]);
    assert.deepEqual(result.reversals,[]);
    assert.deepEqual(result.jumps,[2]);
    assert.equal(result.plateaux.length,1);
    assert.deepEqual(result.candidates.filter(p=>p.x===2).map(p=>[p.side,p.value]),[['left',1],['right',-2]]);
    const roots = interiorRoots([-6,11,-6,1],4);
    assert.equal(roots.length,3);
    roots.forEach((value,i)=>close(value,i+1));
});

test('truss trial arrows stay tensile while actual member actions reverse with the load', async () => {
    const {jointDiagram, checkForce} = await import('../web/truss-study.ts');
    const drawing = courseTrussDrawing('week02-triangle');
    function radialChanges(trial) {
        const body = jointDiagram(drawing,solve(drawing),'C',trial);
        const shafts = [...body.matchAll(/class="hit" d="M ([-.\d]+) ([-.\d]+) L ([-.\d]+) ([-.\d]+)"/g)];
        return shafts.slice(0,2).map(([,x,y,u,v])=>Math.sign(Math.hypot(u,v)-Math.hypot(x,y)));
    }
    assert.deepEqual(radialChanges(true),[1,1]);
    assert.deepEqual(radialChanges(false),[-1,-1]);
    drawing.joints.find(j=>j.id==='C').fy *= -1;
    assert.deepEqual(radialChanges(true),[1,1]);
    assert.deepEqual(radialChanges(false),[1,1]);
    assert.match(checkForce(-10,10),/sign/);
    assert.match(checkForce(0,0),/Correct/);
    assert.doesNotMatch(checkForce(NaN,0),/Correct/);
});

test('the collinear chord hint accounts for a load added at the lower joint', async () => {
    const {jointHint} = await import('../web/truss-study.ts');
    const drawing = courseTrussDrawing('zero-force-truss');
    assert.match(jointHint(drawing,'D'),/on its own/);
    drawing.joints.find(j=>j.id==='D').fy = -2;
    const hint = jointHint(drawing,'D');
    assert.match(hint,/applied load/);
    assert.match(hint,/F_\{DC\}/);
    assert.doesNotMatch(hint,/math-error/);
});

test('the force isolated in the K-truss follows the moment centre', async () => {
    const {sectionStudy,momentHint} = await import('../web/truss-study.ts');
    const drawing = courseTrussDrawing('k-truss');
    const keep = new Set('ABL');
    for (const [centre,member] of [['L','BC'],['B','LK']]) {
        const outcome = sectionStudy(drawing,{keep,centre});
        assert.deepEqual(outcome.section.unknowns.map(f=>f.display),['F_{'+member+'}']);
        assert.match(momentHint(outcome),/Only/);
    }
    keep.add('M');
    const outcome = sectionStudy(drawing,{keep,centre:'L'});
    assert.equal(outcome.unresolved,true);
    assert.equal(outcome.section.unknowns.length,0);
    assert.doesNotMatch(momentHint(outcome),/Only/);
});

test('reaction drawings use the edited load area and its distance from the pin', () => {
    const {model,member} = courseDrawingContext('?lesson=week04-mixed');
    const original = structuredClone(model);
    const draw = () => {
        const names = new Map(workshopStations(original,model).map(point=>[point.x,point.name]));
        return renderCourseStatics(model,member,0.5,'right','start',false,true,names);
    };
    assert.match(draw(), /120 kN down at 2 m, 90 kN down at 4 m. Roller B at 8 m/);
    model.loads[0].end = 0.375;
    model.loads[1].t = 0.75;
    assert.match(draw(), /90 kN down at 1.5 m, 90 kN down at 6 m/);
    assert.match(draw().split('</figure>')[0], /class="svg-variable">C<\/tspan>/);
    model.loads[0].qEnd = 0;
    assert.match(draw(), /45 kN down at 1 m/);
    model.loads[1].fx = 10;
    assert.doesNotMatch(draw(), /data-reaction-body/);
});

test('truss support diagrams identify the same loaded joints and arms as the equations', () => {
    const truss = courseTrussDrawing('k-truss');
    const draw = () => renderRetainedSection(truss,['A','B','L'],'L');
    assert.match(draw(), /6 kN down at 4.5 m, 7.5 kN down at 9 m, 9 kN down at 13.5 m. Roller G at 27 m/);
    truss.joints.find(j=>j.id==='C').fy = -6;
    assert.match(draw(), /6 kN down at 9 m/);
    const roof = renderTrussJoints(courseTrussDrawing('roof-truss'),'A');
    assert.match(roof,/12 kN down at 6 m. Roller E at 12 m/);
    assert.doesNotMatch(renderTrussJoints(courseTrussDrawing('compound-pin')),/data-reaction-body/);
});
