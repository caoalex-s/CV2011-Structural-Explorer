import { endConnection, lineLoadAxis, position, type Model } from './engine.js';

export interface LoadRun {
    ids: string[];
    start: number;
    end: number;
    intensity: number;
}

/** Combine labels for contiguous equal vertical loads on one horizontal part.
 * The individual loads remain selectable and retain their model IDs. */
export function uniformRuns(model: Model) {
    const segments = model.loads.flatMap(load => {
        if (load.kind !== 'distributed' || load.fy !== load.qEnd) return [];
        const a = position(model, load.member, load.t);
        const b = position(model, load.member, load.end);
        if (a.y !== b.y || a.x === b.x) return [];
        const axis = lineLoadAxis(load, Math.sign(b.x - a.x), 0);
        if (axis.x !== 0) return [];
        const member = model.members.find(item => item.id === load.member)!;
        const forwards = a.x < b.x;
        return [{ id: load.id, start: Math.min(a.x,b.x), end: Math.max(a.x,b.x),
            intensity: axis.y * load.fy, member,
            from: load.t === 0 && load.end === 1 ? (forwards ? member.a : member.b) : undefined,
            to: load.t === 0 && load.end === 1 ? (forwards ? member.b : member.a) : undefined }];
    }).sort((a, b) => a.start - b.start);
    const runs = new Map<string, LoadRun>();
    for (const [index, segment] of segments.entries()) {
        const previous = segments[index - 1];
        const joint = segment.from;
        const continuous = joint && previous?.to === joint && previous.intensity === segment.intensity &&
            model.members.filter(m => m.a === joint || m.b === joint).length === 2 &&
            [previous.member, segment.member].every(m =>
                endConnection(model, m, m.a === joint ? 'a' : 'b').rotation === 'rigid');
        const run = continuous ? runs.get(previous.id)! :
            { start: segment.start, end: segment.end, intensity: segment.intensity, ids: [] };
        run.end = segment.end;
        run.ids.push(segment.id);
        runs.set(segment.id, run);
    }
    return runs;
}
