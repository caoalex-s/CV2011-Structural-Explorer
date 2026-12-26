import { courseColors, courseStroke, forceSymbol } from './symbols.js';
import type { Load } from './engine.js';

type Profile = { fy: number; qEnd: number; divider: boolean; components: string[] };

// Superpose like-signed components on the same interval and axis. Draw
// one set of arrows to the total envelope and mark the intermediate lines.
// The original loads remain independent for editing and equilibrium.
export function loadEnvelopes(loads: Load[]) {
    const profiles = new Map<string, Profile>();
    const previous = new Map<string, Profile>();
    let maximum = 0;
    for (const load of loads) {
        if (load.kind !== 'distributed') continue;
        const { fy, qEnd } = load;
        const profile: Profile = { fy, qEnd, divider: false, components: [load.id] };
        if (fy * qEnd >= 0 && (fy || qEnd)) {
            const key = [load.member, load.t, load.end, load.direction ?? 90, Math.sign(fy || qEnd)].join('|');
            const base = previous.get(key);
            if (base) {
                base.divider = true;
                profile.fy += base.fy;
                profile.qEnd += base.qEnd;
                profile.components.unshift(...base.components);
            }
            previous.set(key, profile);
        }
        profiles.set(load.id, profile);
        maximum = Math.max(maximum, Math.abs(profile.fy), Math.abs(profile.qEnd));
    }
    return { profiles, maximum };
}

type Point = { x: number; y: number };
type Limit = Point & { intensity: number; boundaryOnly?: boolean; gap?: number };
type Sheet = { width: number; height: number; pixelsPerUnit: number };

/** Fit a whole number of equal spaces between the actual load limits.
 * Pitch follows the shaft length, with a minimum on small screens. Oblique
 * shafts need room across their lines of action as well as along the member. */
export function loadIntervals(dx: number, dy: number, axis: Point, height: number, pixelsPerUnit: number) {
    const pitch = Math.max(0.75 * height, 22 / pixelsPerUnit);
    // The member displacement is in SVG coordinates, whereas the load axis is y-up.
    const across = Math.abs(dx * axis.y + dy * axis.x);
    const along = Math.abs(dx * axis.x - dy * axis.y);
    return Math.max(1, Math.round(Math.hypot(across / pitch, along / (height + pitch))));
}

/** Draw a linear load in screen coordinates, with intensity signed along
 * a unit axis in the structure's coordinates. The same ordinate defines
 * each shaft and the straight line joining the tails. */
export function distributedLoad(start: Limit, end: Limit, axis: Point, height: number, sheet?: Sheet, scaleMaximum = 0, divider = false) {
    const dx = end.x - start.x, dy = end.y - start.y;
    const maximum = Math.max(Math.abs(start.intensity), Math.abs(end.intensity));
    if (!maximum || (!dx && !dy)) return '';
    const intervalCount = loadIntervals(dx, dy, axis, height, sheet?.pixelsPerUnit ?? 1);
    // Keep an interior sample when a boundary cannot carry an arrowhead.
    // For a reversal, sample both sides even if the midpoint is unloaded.
    const reserved = start.boundaryOnly || end.boundaryOnly;
    const reversal = start.intensity * end.intensity < 0;
    let intervals = intervalCount;
    if (reserved || !start.intensity || !end.intensity) intervals = Math.max(2, intervals);
    if (reserved && reversal) intervals = Math.max(3, intervals);

    // Keep the spacing anchored to the original span while panning or zooming.
    // Skip arrows that cannot reach the viewport, even at full shaft length.
    let first = 0, last = intervals;
    if (sheet) {
        const horizontal = Math.abs(dx) >= Math.abs(dy);
        const span = horizontal ? dx : dy;
        const origin = horizontal ? start.x : start.y;
        const size = horizontal ? sheet.width : sheet.height;
        const a = (-height - origin) / span, b = (size + height - origin) / span;
        first = Math.max(0, Math.floor(Math.min(a, b) * intervals));
        last = Math.min(intervals, Math.ceil(Math.max(a, b) * intervals));
    }

    const color = courseColors.force;
    const ordinate = (intensity: number) => height * (intensity / Math.max(maximum, scaleMaximum));
    const tail = (p: Limit) => `${p.x - axis.x * ordinate(p.intensity)} ${p.y + axis.y * ordinate(p.intensity)}`;
    const envelope = `M ${tail(start)} L ${tail(end)}`;
    let drawing = sheet ? `<path class="hit" d="${envelope}"/>` : '';
    if (divider) return drawing + `<path data-load-divider d="${envelope}" stroke="${color}" stroke-width="${courseStroke.support}" stroke-dasharray="5 4" fill="none"/>`;
    for (let i = first; i <= last; i++) {
        const t = i / intervals;
        const limit = i === 0 ? start : i === intervals ? end : undefined;
        const point = limit ?? { x: start.x + dx * t, y: start.y + dy * t,
            intensity: (1 - t) * start.intensity + t * end.intensity };
        const length = Math.abs(ordinate(point.intensity));
        if (length < 1e-8) continue; // The envelope itself meets the member at zero.
        if (limit?.boundaryOnly) {
            drawing += `<path data-load-boundary d="M ${tail(limit)} L ${limit.x} ${limit.y}" stroke="${color}" stroke-width="${courseStroke.support}"/>`;
            continue;
        }
        const gap = Math.min(limit?.gap ?? 0, length / 3);
        const sign = Math.sign(point.intensity);
        drawing += forceSymbol(point.x, point.y, sign * axis.x, sign * axis.y, color, '', length - gap, gap);
    }
    return drawing + `<path data-load-envelope d="${envelope}" stroke="${color}" stroke-width="${courseStroke.support}" fill="none"/>`;
}
