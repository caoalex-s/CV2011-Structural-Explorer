import { math } from './math.js';
import { courseColors, forceSymbol, openJoint } from './symbols.js';

// Joint coordinates are multiples of half a metre. Reduce the projections together so the
// triangle, unit vector and force equation all describe the same member.
function divisor(a: number, b: number): number {
    return b === 0 ? a : divisor(b, a % b);
}

export function directionTriangle(force: string, dx: number, dy: number): string {
    if (!dx || !dy) return '';
    const common = divisor(Math.abs(dx), Math.abs(dy));
    const run = dx / common, rise = dy / common;
    const square = run * run + rise * rise;
    const length = Math.sqrt(square);
    const denominator = Number.isInteger(length) ? String(length) : '\\sqrt{' + square + '}';
    const x = Math.sign(run), y = -Math.sign(rise);
    const width = Math.abs(run) * 78 / length, height = Math.abs(rise) * 78 / length;
    const startX = 79 - x * width / 2, startY = 61 - y * height / 2;
    const endX = startX + x * width, endY = startY + y * height;
    const corner = Math.min(6, width / 3, height / 3);
    const vector = '(' + run + ',' + rise + ')';
    const equation = '(F_x,F_y)=\\frac{' + force + '}{' + denominator + '}' + vector;
    return `<div class="truss-direction" data-run="${run}" data-rise="${rise}">
        <svg width="158" height="122" viewBox="0 0 158 122" role="img" aria-label="Assumed tensile direction. Horizontal change ${run}, vertical change ${rise}.">
          <path stroke="${courseColors.muted}" fill="none" d="M${startX} ${startY}H${endX}V${endY} M${endX-x*corner} ${startY}v${y*corner}h${x*corner}"/>
          ${forceSymbol(startX, startY, run, rise, courseColors.force, '', 73, 5, true)}
          ${openJoint(startX, startY, 4)}
          <text x="79" y="${startY-y*13+4}" text-anchor="middle">${Math.abs(run)}</text>
          <text x="${endX+x*8}" y="65" text-anchor="${x>0?'start':'end'}">${Math.abs(rise)}</text>
        </svg>
        ${math(equation)}
    </div>`;
}
