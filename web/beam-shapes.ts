/** Five local beam segments, each one metre long. Upward shear on the
 * left face is 1 kN and the left end moment is zero. Positive q acts down. */
export const shapeCases = [
    { load: 'Unloaded', shear: 'Constant', moment: 'Linear', intensity: 0 },
    { load: 'Uniform', shear: 'Linear', moment: 'Quadratic', intensity: 2 },
    { load: 'Triangular', shear: 'Quadratic', moment: 'Cubic', intensity: 6, triangular: true },
    { load: 'Point load', shear: 'Downward jump', moment: 'Continuous', intensity: 0, point: 2 },
    { load: 'Clockwise applied moment', shear: 'Constant', moment: 'Upward jump', intensity: 0, couple: 0.5 },
];

export function shapeAt(row: typeof shapeCases[number], x: number, side: 'left' | 'right' = 'right') {
    const q = row.triangular ? row.intensity * x : row.intensity;
    const resultant = q * x / (row.triangular ? 2 : 1);
    const arm = x / (row.triangular ? 3 : 2);
    const beyond = x > 0.5 || (x === 0.5 && side === 'right');
    const point = beyond ? row.point ?? 0 : 0;
    const couple = beyond ? row.couple ?? 0 : 0;
    const shear = 1 - resultant - point;
    const moment = x - resultant * arm - point * (x - 0.5) + couple;
    return { q, shear, moment };
}
