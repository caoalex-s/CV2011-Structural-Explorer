import { balance, check } from './beam-equilibrium.js';
import type { WorkedExample } from './curriculum.js';
import { compression, tension } from './truss-notation.js';

export type MomentCentre = 'G' | 'C' | 'B';

// The lesson and the reference in the Sandbox use the same 1 kN load at A.
export function sectionSteps(centre: MomentCentre): WorkedExample['steps'] {
    const raw = String.raw;
    const vertical = balance('F_y', raw`-1+F_{GC}/\sqrt2`, tension(raw`F_{GC}=\sqrt2`));
    const horizontal = balance('F_x', 'F_{BC}+1-2', tension('F_{BC}=1'));
    const checkG = check('M_G', '1(2)-2(1)');
    const route = {
        G: {
            text: 'The lines of $GC$ and $GF$ pass through $G$. Take moments about $G$ to find $F_{BC}$. Check the result by taking moments about $C$.',
            balances: [balance('M_G', '1(2)-2F_{BC}', tension('F_{BC}=1')), vertical,
                balance('F_x', '1+1+F_{GF}', compression('F_{GF}=-2')), check('M_C', '1(4)+2(-2)')],
        },
        C: {
            text: 'The lines of $BC$ and $GC$ meet at $C$. Take moments about $C$ to find $F_{GF}$. Check the result by taking moments about $G$.',
            balances: [balance('M_C', '1(4)+2F_{GF}', compression('F_{GF}=-2')), vertical, horizontal, checkG],
        },
        B: {
            text: 'Both $GC$ and $GF$ have a moment about $B$. Resolve vertically first. The horizontal component of the force in $GC$ then has a known moment about $B$. Check by taking moments about $G$.',
            balances: [vertical, balance('M_B', raw`1(2)+2(\sqrt2/\sqrt2)+2F_{GF}`, compression('F_{GF}=-2')), horizontal, checkG],
        },
    };
    return [
        { title: 'Left part', text: raw`Retain $A$, $B$ and $G$. Assume tension in all three cut members. The direction triangle of $GC$ has equal legs. Each component is $F_{GC}/\sqrt2$. Take anticlockwise moments as positive. Use metres and kilonewtons.` },
        { title: 'Section equilibrium', ...route[centre] },
        { title: 'Joint G', text: 'The forces at the ends of $BG$ cancel when both joints belong to the retained part. Isolate $G$. Only $BG$ and $GC$ have vertical components.',
            balances: [balance('F_y', raw`F_{BG}+\sqrt2/\sqrt2`, compression('F_{BG}=-1'))] },
    ];
}
