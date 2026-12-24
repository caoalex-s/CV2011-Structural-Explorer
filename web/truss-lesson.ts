import { courseTrussDrawing } from './truss-virtual-work.js';
import { practiceTruss } from './truss-practice.js';

// Only accept the arrangements drawn in the lesson. A fresh model is also
// the target of Restart, even after the student has changed the geometry.
export function trussLesson(lesson: string | null, query: URLSearchParams) {
    const model = courseTrussDrawing(lesson);
    const practice = practiceTruss(lesson, query);
    if (practice && model) {
        for (const joint of model.joints) Object.assign(joint, practice.loads[joint.id]);
        // Edits in this problem must never replace the earlier worked example.
        const cut = lesson === 'roof-truss' ? 4.5 : lesson === 'week02-cantilever' ? 3 : undefined;
        return { model, key: practice.id, joint: practice.joint, cut, side: 'left' as const, retained: '', practice };
    }
    const requested = query.get('joint');
    const initial = lesson === 'zero-force-truss' ? 'D' : lesson === 'week02-triangle' ? 'C' : 'A';
    const joint = model?.joints.find(j => j.id === requested)?.id ?? initial;
    let key = lesson === 'week02-triangle' ? 'week01-triangle' : lesson;
    if (lesson === 'k-truss') key += ':original-scale';
    const panel = query.get('panel');
    if (model && lesson === 'braced-truss' && panel && ['braced','open','wall','cross'].includes(panel)) {
        if (panel === 'open') model.bars = model.bars.filter(pair => pair.join('') !== 'AC');
        if (panel === 'cross') model.bars.push(['B','D']);
        if (panel === 'wall') Object.assign(model.joints.find(j => j.id === 'B')!, { rx:1, ry:0 });
        key += ':' + panel;
    }
    const lower = query.get('lower');
    if (model && lesson === 'zero-force-truss' && lower && ['-2','0','2'].includes(lower)) {
        model.joints.find(j => j.id === 'D')!.fy = Number(lower);
        key += ':' + lower;
    }
    const method = query.get('method');
    const cut = lesson === 'roof-truss' && method !== 'joints' ? 4.5 :
        lesson === 'week02-cantilever' && method === 'sections' ? 3 : undefined;
    const side = lesson === 'week02-cantilever' && query.get('side') === 'right' ? 'right' : 'left';
    const retained = lesson === 'k-truss' ? (query.get('keep') === 'ABLM' ? 'A, B, L, M' : 'A, B, L') : '';
    return { model, key, joint, cut, side, retained };
}
