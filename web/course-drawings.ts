/** Starting drawings for the matching problems on the weekly Learn pages. */
import { example, type Model } from './engine.js';
import { lessonBeam } from './lesson-beam.js';

function uniformBeam(): Model {
    const model = example('udl');
    model.nodes[1].x = 6;
    model.loads[0].fy = model.loads[0].qEnd = -4;
    return model;
}

function tributaryBeam(): Model {
    const model = uniformBeam();
    model.loads[0].fy = model.loads[0].qEnd = -9;
    return model;
}

function combinedLoadBeam(): Model {
    const model = lessonBeam();
    model.loads.push({ id: 'W1', member: 'AB', kind: 'distributed', t: 0, end: 1, fx: 0, fy: -2, mz: 0, qEnd: -2 });
    return model;
}

function hingedBeam(): Model {
    const model = example('hinge');
    model.nodes[1].x = 2;
    model.nodes[2].x = 4;
    model.members.forEach(member => { member.EI = 12000; });
    model.loads[0].fy = -6;
    return model;
}

function determinatePortal(): Model {
    const model = example('frame');
    model.nodes[1].y = model.nodes[2].y = 3;
    model.nodes[2].x = model.nodes[3].x = 4;
    model.supports[0].kind = 'pin';
    model.supports[1].kind = 'roller';
    model.loads = [
        { id: 'P1', member: 'AB', kind: 'force', t: 1, end: 1, fx: 6, fy: 0, mz: 0, qEnd: 0 },
        { id: 'P2', member: 'BC', kind: 'force', t: 0.5, end: 1, fx: 0, fy: -12, mz: 0, qEnd: 0 },
    ];
    return model;
}

function threeHingedPortal(): Model {
    const model = example('frame');
    model.nodes = [{ id: 'A', x: 0, y: 0 }, { id: 'B', x: 0, y: 3 },
        { id: 'C', x: 3, y: 3, joint: 'pinned' }, { id: 'D', x: 6, y: 3 }, { id: 'E', x: 6, y: 0 }];
    model.members = ['AB', 'BC', 'CD', 'DE'].map(id =>
        ({ id, a: id[0], b: id[1], EA: 2000000, EI: 20000 }));
    model.supports[0].kind = model.supports[1].kind = 'pin';
    model.supports[1].member = 'DE';
    model.loads = [{ id: 'P1', member: 'BC', kind: 'force', t: 0.5, end: 1, fx: 0, fy: -12, mz: 0, qEnd: 0 }];
    return model;
}

function tipLoadedCantilever(): Model {
    const model = example('cantilever');
    model.nodes[1].x = 2;
    model.members[0].EI = 12000;
    model.loads[0].fy = -6;
    return model;
}

function rightAngleCantilever(): Model {
    const model = example('cantilever');
    model.nodes[1].x = 0;
    model.nodes[1].y = 3;
    model.nodes.push({ id: 'C', x: 2, y: 3 });
    model.members[0].EA = 300000;
    model.members.push({ ...model.members[0], id: 'BC', a: 'B', b: 'C' });
    model.loads[0].member = 'BC';
    model.loads[0].fy = -10;
    return model;
}

const examples = new Map([
    ['tributary-load', { week: 1, member: 'AB', layer: 'none', create: tributaryBeam }],
    ['support-equilibrium', { week: 2, member: 'AB', layer: 'none',
        create: () => lessonBeam({ load: 24, span: 8, position: 0.25 }) }],
    ['beam-internal-forces', { week: 4, member: 'AB', layer: 'V', create: lessonBeam }],
    ['uniform-load-beam', { week: 5, member: 'AB', layer: 'M', create: uniformBeam }],
    ['determinate-portal', { week: 6, member: 'BC', layer: 'M', create: determinatePortal }],
    ['three-hinged-portal', { week: 7, member: 'BC', layer: 'M', station: 1, create: threeHingedPortal }],
    ['tip-loaded-cantilever', { week: 8, member: 'AB', layer: 'displacement', create: tipLoadedCantilever }],
    ['beam-integration', { week: 9, member: 'AB', layer: 'displacement', create: lessonBeam }],
    ['beam-superposition', { week: 9, member: 'AB', layer: 'displacement', create: combinedLoadBeam }],
    ['beam-moment-area', { week: 10, member: 'AB', layer: 'displacement', create: lessonBeam }],
    ['hinged-beam-moment-area', { week: 10, member: 'AB', layer: 'displacement', station: 1, create: hingedBeam }],
    ['cantilever-energy', { week: 11, member: 'AB', layer: 'displacement', station: 1, create: tipLoadedCantilever }],
    ['beam-virtual-work', { week: 12, member: 'AB', layer: 'displacement', create: lessonBeam }],
    ['right-angle-cantilever', { week: 13, member: 'BC', layer: 'displacement', station: 1, create: rightAngleCantilever }],
]);

/** Each lesson uses its own resumable drawing and leaves the main sandbox separate. */
export function courseDrawingContext(search: string) {
    const lesson = new URLSearchParams(search).get('lesson') ?? '';
    const drawing = examples.get(lesson);
    if (!drawing) return null;
    return { week: drawing.week, member: drawing.member, layer: drawing.layer, station: drawing.station ?? 0.5,
        model: drawing.create(),
        storageKey: 'cv2011-course-drawing:' + lesson };
}
