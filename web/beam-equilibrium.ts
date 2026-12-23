/** The same equilibrium rows appear beside the free body and in the Sandbox reference. */
type Sum = 'F_x' | 'F_y' | 'M_A' | 'M_B' | 'M_C' | 'M_D' | 'M_E' | 'M_F' | 'M_G' | 'M_H' | 'M_K' | 'M_L' | 'M_O' | 'M_U' | 'M_cut' | 'M_right';
export interface Balance {
    sum: Sum;
    terms: string;
    result?: string;
    check?: boolean;
}

// Keep the signed terms explicit so a reader can trace every lever arm to the drawing.
export function balance(sum: Sum, terms: string, result?: string): Balance {
    return { sum, terms, result };
}

export function check(sum: Sum, terms: string): Balance {
    return { sum, terms, check: true };
}

export function balanceParts(row: Balance): string[] {
    const sum = row.sum === 'M_cut' ? String.raw`M_{\mathrm{cut}}` :
        row.sum === 'M_right' ? String.raw`M_{\mathrm{right}}` : row.sum;
    // A long moment sum may continue on a second line within the substitution.
    const terms = row.terms.split('\\\\');
    const substitution = terms.length === 1 ? row.terms + '=0' :
        String.raw`\begin{aligned}&${terms.join('\\\\&\\quad ')}=0\end{aligned}`;
    const parts = [String.raw`\sum ${sum}=0\colon`, substitution];
    if (row.result) parts.push(String.raw`\Longrightarrow\; ${row.result}`);
    return parts;
}

export const midspanReactions = [
    balance('F_x', 'A_x'),
    balance('M_A', '6B_y-8(3)', String.raw`B_y=4\,\mathrm{kN}`),
    balance('F_y', 'A_y+4-8', String.raw`A_y=4\,\mathrm{kN}`),
    check('M_B', '8(3)-4(6)'),
];

export const offsetReactions = [
    balance('F_x', 'A_x'),
    balance('M_A', '6B_y-12(2)', String.raw`B_y=4\,\mathrm{kN}`),
    balance('F_y', 'A_y+4-12', String.raw`A_y=8\,\mathrm{kN}`),
    check('M_B', '12(4)-8(6)'),
];

export const uniformReactions = [
    balance('F_x', 'A_x'),
    balance('F_y', 'A_y-18', String.raw`A_y=18\,\mathrm{kN}`),
    balance('M_A', 'M_A-18(1.5)', String.raw`M_A=27\,\mathrm{kN\,m}`),
    check('M_B', '27-18(3)+18(1.5)'),
];

export const mixedReactions = [
    balance('F_x', 'A_x'),
    balance('M_A', '8B_y-120(2)-90(4)', String.raw`B_y=75\,\mathrm{kN}`),
    balance('F_y', 'A_y+75-120-90', String.raw`A_y=135\,\mathrm{kN}`),
    check('M_B', '120(6)+90(4)-135(8)'),
];

export const mixedFirstCut = [
    balance('F_y', '135-30x-V', 'V=135-30x'),
    balance('M_cut', '-135x+30x(x/2)+M', 'M=135x-15x^2'),
];

export const mixedSecondCut = [
    balance('F_y', '135-120-90-V', 'V=-75'),
    balance('M_cut', String.raw`-135x+120(x-2)\\+90(x-4)+M`, 'M=600-75x'),
];

export const combinedTipCut = [
    balance('F_y', 'V-8-6', String.raw`V=14\,\mathrm{kN}`),
    balance('M_cut', '-M-8(1)-6(0.5)', String.raw`M=-11\,\mathrm{kN\,m}`),
];
