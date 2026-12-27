/** Worksheet 1, revision 4. Coordinates are in metres. The unloaded canopy,
 * portal and support comparisons use illustrative dimensions only. */
import type { Load, Model, Support } from './engine.js';

type Coordinates = Record<string, [number, number]>;
type Restraints = Record<string, 'fixed' | 'pin' | 'roller'>;

export function structure(points: Coordinates, paths: string[], supports: Restraints, hinges = '', loads: Load[] = []): Model {
    const nodes = Object.entries(points).map(([id, [x, y]]) => ({
        id, worksheetLabel: id, x, y, joint: hinges.includes(id) ? 'pinned' as const : 'rigid' as const,
    }));
    const members = paths.flatMap(path => [...path.slice(1)].map((b, index) => {
        const a = path[index];
        return { id: a + b, a, b, EA: 2000000, EI: 20000 };
    }));
    const restraints = Object.entries(supports).map(([id, kind], index): Support => {
        const member = members.find(item => item.a === id || item.b === id)!;
        return { id: 'S' + (index + 1), member: member.id, kind, angle: 90, t: member.a === id ? 0 : 1 };
    });
    return { nodes, members, supports: restraints, loads };
}

export function force(member: string, t: number, downward: number, rightward = 0): Load {
    return { id: 'P' + member, member, t, end: 1, kind: 'force', fx: rightward, fy: -downward, mz: 0, qEnd: 0 };
}
export function uniform(member: string, downward: number, rightward = 0): Load {
    const intensity = rightward || -downward;
    return { ...force(member, 0, 0), id: 'q' + member, kind: 'distributed', direction: rightward ? 0 : 90,
        fy: intensity, qEnd: intensity };
}
function portal(left: 'fixed' | 'pin', right: 'pin' | 'roller', hinged: boolean) {
    return structure({ A: [0, 0], C: [0, 3], H: [3, 3], D: [6, 3], B: [6, 0] },
        ['ACHDB'], { A: left, B: right }, hinged ? 'H' : '');
}
function canopy(hinged: boolean) {
    return structure({ A: [0, 0], H: [0, 3], B: [4, 3] }, ['AHB'], { A: 'fixed' }, hinged ? 'H' : '');
}
function beam(left: 'roller' | 'pin' | 'fixed', middle = false) {
    return middle
        ? structure({ A: [0, 0], C: [3, 0], B: [6, 0] }, ['ACB'], { A: left, C: 'roller', B: 'roller' })
        : structure({ A: [0, 0], B: [6, 0] }, ['AB'], { A: left, B: 'roller' });
}

export const weekOneModels = {
    'week01-bracket': () => canopy(false),
    'week01-hinged-canopy': () => canopy(true),
    'week01-frame': () => portal('pin', 'roller', false),
    'week01-hinged-frame': () => portal('fixed', 'pin', true),
    'week01-two-rollers': () => beam('roller'),
    'week01-pin-roller': () => beam('pin'),
    'week01-propped': () => beam('fixed'),
    'week01-three-rollers': () => beam('roller', true),
    'week01-portal': () => portal('pin', 'pin', false),
    'week01-hinged-portal': () => portal('pin', 'pin', true),
    'week01-sway': () => portal('pin', 'roller', true),
    'week01-compound-a': () => structure({
        A: [0, 0], B: [2, 0], C: [3, 0], D: [4, 0], E: [7, 0], F: [8, 0], G: [10, 0],
    }, ['ABCDEFG'], { A: 'pin', C: 'roller', F: 'roller', G: 'roller' }, 'DE', [
        { ...force('AB', 1, 0), id: 'M1', kind: 'moment', mz: 3 },
        force('DE', 0.5, 5), uniform('EF', 2), uniform('FG', 2),
    ]),
    'week01-compound-b': () => structure({
        A: [0, 0], B: [2, 0], C: [6, 0], D: [8, 0], E: [12, 0], F: [14, 0],
    }, ['ABCDEF'], { B: 'roller', D: 'roller', F: 'fixed' }, 'CE', [
        force('AB', 0, 30), force('BC', 1, 20), uniform('DE', 30),
    ]),
    'week01-reactions': () => structure({ A: [0, 0], C: [2, 0], B: [6, 0] },
        ['ACB'], { A: 'pin', B: 'roller' }, '', [force('AC', 1, 12)]),
    'week01-overhang': () => structure({ A: [0, 0], D: [3, 0], B: [6, 0], C: [9, 0] },
        ['ADBC'], { A: 'pin', B: 'roller' }, '', [force('AD', 1, 8), force('BC', 1, 4)]),
    'week01-four-hinges': () => structure({
        J: [0, 0], A: [15, 0], B: [30, 0], C: [45, 0], D: [60, 0],
        E: [75, 0], F: [105, 0], G: [120, 0], H: [135, 0], I: [150, 0],
    }, ['JABCDEFGHI'], { A: 'roller', C: 'roller', E: 'roller', F: 'roller', I: 'fixed' }, 'BDGH',
    ['AB', 'CD', 'FG', 'GH'].map(member => force(member, 1, 20))),
    'week01-three-hinges': () => structure({
        A: [0, 0], E: [0, 2], B: [0, 4], F: [5, 4], C: [10, 4], G: [10, 1], D: [10, -2],
    }, ['AEBFCGD'], { A: 'fixed', D: 'fixed' }, 'EFG', [
        force('EB', 1, 0, 25), uniform('AE', 0, 4), uniform('EB', 0, 4), uniform('BF', 12), uniform('FC', 12),
    ]),
    'week01-side-frame': () => {
        const frame = structure({ A: [0, 0], G: [0, 4], C: [0, 8], D: [18, 8],
            B: [18, 0], H: [20, 8], E: [-4, 0], F: [-4, 4] },
        ['AGCDB', 'DH', 'EFG'], { A: 'roller', B: 'pin', E: 'roller' }, '',
        [uniform('EF', 0, 10), uniform('CD', 20), force('DH', 1, 60)]);
        // The release belongs only to FG. The main column AGC remains continuous.
        frame.members.find(member => member.id === 'FG')!.connectionB =
            { axial: 'rigid', transverse: 'rigid', rotation: 'free' };
        return frame;
    },
    'week01-corner': () => structure({ A: [0, 0], C: [0, 7], D: [10, 7], B: [10, 0] },
        ['ACDB'], { A: 'pin', B: 'pin' }, 'D', [force('AC', 0.5, 0, 20), force('DB', 0.5, 0, 20)]),
};
export type WeekOneId = keyof typeof weekOneModels;
