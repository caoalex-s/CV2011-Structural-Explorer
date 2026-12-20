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

export type TransferInterval = typeof transferBeams[number]['intervals'][number];

export function endActions(interval: TransferInterval) {
    const { start, end, shear, moment, q } = interval;
    const length = end - start;
    return { shear: shear - q * length, moment: moment + shear * length - q * length ** 2 / 2 };
}
