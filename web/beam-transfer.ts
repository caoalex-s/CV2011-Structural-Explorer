/** Signed ordinates at the left and right limits of each practice interval.
 * A quadratic Bezier through the endpoint slopes represents a uniform load
 * exactly. Keep both limits of a jump instead of interpolating across it. */
export const transferBeams = [
    {
        name: 'transfer-point',
        intervals: [
            { start: 0, end: 3, shear: 10, moment: 0, q: 0 },
            { start: 3, end: 8, shear: -6, moment: 30, q: 0 },
        ],
    },
    {
        name: 'transfer-cantilever',
        intervals: [{ start: 0, end: 4, shear: 10, moment: -8, q: 4 }],
    },
    {
        name: 'transfer-mixed',
        intervals: [
            { start: 0, end: 4, shear: 14, moment: 0, q: 4 },
            { start: 4, end: 6, shear: -2, moment: 24, q: 0 },
            { start: 6, end: 8, shear: -10, moment: 20, q: 0 },
        ],
    },
] as const;

export interface TransferInterval { start: number; end: number; shear: number; moment: number; q: number; }

export function endActions(interval: TransferInterval) {
    const { start, end, shear, moment, q } = interval;
    const length = end - start;
    return { shear: shear - q * length, moment: moment + shear * length - q * length ** 2 / 2 };
}

// Superposition on the eight-metre beam. Use the same break points as
// the combined loading so each cut includes the same portion of beam.
export const separateLoads = [
    [
        { start: 0, end: 4, shear: 12, moment: 0, q: 4 },
        { start: 4, end: 6, shear: -4, moment: 16, q: 0 },
        { start: 6, end: 8, shear: -4, moment: 8, q: 0 },
    ],
    [
        { start: 0, end: 4, shear: 2, moment: 0, q: 0 },
        { start: 4, end: 6, shear: 2, moment: 8, q: 0 },
        { start: 6, end: 8, shear: -6, moment: 12, q: 0 },
    ],
] as const;

// Integrate EI v'' = 10x - 16<x-3> on either side of the
// point force. Enforcing v(0) = v(8) = 0 fixes EI theta(0) = -65.
export function pointBeamShape(x: number) {
    const beyond = Math.max(0, x - 3);
    return {
        displacementEI: (10 * x ** 3 - 16 * beyond ** 3) / 6 - 65 * x,
        rotationEI: 5 * x ** 2 - 8 * beyond ** 2 - 65,
    };
}
export const pointBeamLowest = 8 - Math.sqrt(55 / 3);
