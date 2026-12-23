import { directionTriangle } from './truss-directions.js';
import { math } from './math.js';
import { balanceLine, signedMember, tensionSymbol, compressionSymbol } from './truss-notation.js';
import type { Drawing } from './ideal-truss.js';
import { diagram } from './week04-figures.js';
import { members, type Query, type CheckedSection, type Term } from './week04-section.js';
type Axis = 'x' | 'y' | 'moment';
const isMember = (term: Term) => members.some(name => name === term.name);
const symbol = (t: Term) => isMember(t) ? 'F_{' + t.name + '}' : t.name.replace(/([xy])/, '_$1');
const units = '\\,\\mathrm{kN}';

function value(t: Term, unsigned = false) {
    const n = Math.abs(t.component);
    const size = t.radicand === 1 || !n ? String(n) :
        (n === 1 ? '' : String(n)) + '\\sqrt{' + t.radicand + '}';
    return (!unsigned && t.component < 0 ? '-' : '') + size;
}

// The checked report gives integer direction coefficients. The force is
// component times direction length, so this product is exact even for GC.
function expression(t: Term, axis: Axis, substitute: boolean) {
    const coefficient = t[axis], size = Math.abs(coefficient);
    const factor = axis === 'moment' ? '(' + size + ')' : size === 1 ? '' : String(size);
    const force = substitute ? '(' + t.component + ')' : symbol(t);
    const divisor = substitute || t.radicand === 1 ? '' : '\\sqrt{' + t.radicand + '}';
    return (coefficient < 0 ? '-' : '') + factor + (divisor ? '\\frac{' + force + '}{' + divisor + '}' : force);
}

function equation(axis: Axis, terms: Term[], centre: string, target: Term) {
    const name = axis === 'moment' ? 'M_{' + centre + '}' : 'F_' + axis;
    const active = terms.filter(t => t[axis]);
    const symbolic = active.map(t => expression(t,axis,false));
    const substitution = active.map(t => expression(t,axis,t !== target));
    const result = signedMember(symbol(target) + '=' + value(target) + units,target.component);
    return `<div data-equation="${axis}" data-target="${target.name}">${balanceLine(name,symbolic)}
        ${balanceLine(name,substitution)}${math(result)}</div>`;
}

export function solution(d: Drawing, q: Query, a: CheckedSection) {
    const { terms, reactions: r, p } = a;
    const point = (id: string) => d.joints.find(j => j.id === id)!;
    const span = point('D').x - point('A').x, height = point('D').y - point('E').y;
    const diagonal = terms.find(t => t.name === 'GC')!;
    const through = terms.filter(t => isMember(t) && !t.moment);
    const target = terms.find(t => isMember(t) && t.moment && t !== diagonal)!;
    const last = terms.find(t => isMember(t) && t !== target && t !== diagonal)!;
    const direct = !diagonal.moment;
    const reason = (direct ? 'The lines of action of ' : 'The line of action of ') +
        math(through.map(symbol).join(', ')) + (direct ? ' pass' : ' passes') + ' through ' + math(q.centre) + '. ' +
        (direct ? 'Taking moments here gives ' + math(symbol(target)) + ' directly.' :
            'First use vertical equilibrium to find ' + math(symbol(diagonal)) + '. Then take moments to find ' + math(symbol(target)) + '.');
    const vertical = equation('y',terms,q.centre,diagonal);
    const moments = equation('moment',terms,q.centre,target);
    const reactions = '<h3>Support reactions</h3><p>Take moments about ' + math('D') + ' on the whole truss.</p>' +
        balanceLine('M_D',[span+'P',height+'E_x']) +
        math('E_x=-\\frac{'+span+'}{'+height+'}('+p+')='+r.Ex+units) +
        balanceLine('F_x',['D_x','E_x']) + math('D_x=-('+r.Ex+')='+r.Dx+units) +
        balanceLine('F_y',['D_y','-P']) + math('D_y=P='+r.Dy+units);
    // Translate the checked moments to a second centre without solving again.
    const origin = point(q.centre), other = point(q.centre === 'C' ? 'G' : 'C');
    const check = terms.map(t => ({...t, moment:t.moment+(origin.x-other.x)*t.y-(origin.y-other.y)*t.x}))
        .filter(t => t.moment).map(t => expression(t,'moment',true));
    return `<h2>Equilibrium of the ${q.side} section</h2>${diagram(d,q,a)}
    <p>Assume tension in each cut member. Take right, up and anticlockwise as positive. Use ${math('\\mathrm{kN}')} for forces and ${math('\\mathrm{m}')} for distances.</p>
    ${q.side === 'right' ? reactions : '<p>The left part carries the applied load. Both supports lie on the discarded part.</p>'}
    <h3>Direction of the diagonal</h3>${directionTriangle(symbol(diagonal),diagonal.x,diagonal.y)}
    <h3>Section equilibrium</h3><p>${reason}</p>
    ${direct ? moments+vertical : vertical+moments}${equation('x',terms,q.centre,last)}
    <h3>Moment check</h3><p>Substitute the signed forces and take moments about ${math(other.id)}.</p>
    <div data-check="${other.id}">${balanceLine('M_'+other.id,check,'\\,\\mathrm{kN\\,m}')}</div>
    <table class="data-table section-forces"><thead><tr><th>Member</th><th>Signed force</th><th><span class="force-magnitude">Magnitude and </span>state</th></tr></thead><tbody>${members.map(name => {
        const t = terms.find(v => v.name === name)!;
        const sense = t.component > 0 ? 'T' : t.component < 0 ? 'C' : 'zero';
        const state = sense === 'T' ? math(tensionSymbol) + ' tension' :
            sense === 'C' ? math(compressionSymbol) + ' compression' : 'zero force';
        return `<tr data-member="${name}" data-component="${t.component}" data-radicand="${t.radicand}" data-sense="${sense}">
            <th>${math(name)}</th><td>${math(value(t)+units)}</td><td><span class="force-magnitude">${math(value(t,true)+units)} </span>${state}</td></tr>`;
    }).join('')}</tbody></table>
    <details><summary>Checked equation coefficients</summary><p>Multiply each row by its signed force divided by its direction length. Moment coefficients are in metres.</p>
    <table class="data-table"><thead><tr><th>Force</th><th>${math('x')}</th><th>${math('y')}</th><th>Moment about ${math(q.centre)}</th><th>Direction length</th></tr></thead>
    <tbody>${terms.map(t => `<tr data-term="${t.name}" data-x="${t.x}" data-y="${t.y}" data-moment="${t.moment}" data-component="${t.component}" data-radicand="${t.radicand}">
        <th>${math(symbol(t))}</th><td>${math(String(t.x))}</td><td>${math(String(t.y))}</td><td>${math(t.moment+'\\,\\mathrm{m}')}</td>
        <td>${math(t.radicand === 1 ? '1' : '\\sqrt{'+t.radicand+'}')}</td></tr>`).join('')}</tbody></table></details>`;
}
