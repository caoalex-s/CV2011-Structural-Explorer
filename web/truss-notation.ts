import { math } from './math.js';

// Keep each signed term intact while allowing long balances to wrap.
export function balanceLine(name: string, terms: string[], unit = '') {
    const expression = terms.length ? terms : ['0'];
    return '<div class="worked-equation truss-balance">' + math('\\sum '+name+'=0') +
        '<span class="truss-terms">' + expression.map((term,i) => {
            const sign = i && !term.startsWith('-') ? '+' : '';
            return math(sign + term + (i === expression.length-1 ? '=0' + unit : ''));
        }).join('') + '</span></div>';
}

// These are the element symbols from the CV2011 solutions class. They describe
// the member, irrespective of the free body and the assumed direction of a cut.
export const tensionSymbol = String.raw`\leftarrow\!\square\!\rightarrow`;
export const compressionSymbol = String.raw`\rightarrow\!\square\!\leftarrow`;

export const tension = (result: string) => result + '\\;' + tensionSymbol;
export const compression = (result: string) => result + '\\;' + compressionSymbol;

// Keep zero-force members and external actions free of member symbols.
export function signedMember(result: string, value: number) {
    if (value === 0) return result;
    return value > 0 ? tension(result) : compression(result);
}
