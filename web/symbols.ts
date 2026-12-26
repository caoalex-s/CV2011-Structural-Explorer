/** SVG equivalents of the course's cv2011figures helpers. World y is up;
 * SVG y is down. Labels may move, but action origins and lines never do. */
export const courseColors = { member: '#16334A', force: '#2F6F73', reaction: '#C9A227', ink: '#202020', muted: '#657177' };
// The course package uses a 1.5 pt member, a 0.9 mm joint radius and
// 70% Stanli supports. A unit here is one SVG viewBox unit, not a CSS pixel.
export const courseStroke = { member: 3, support: 1.6, dimension: 1, action: 1.8 };
export function openJoint(x: number, y: number, radius = 5) {
    return `<circle cx="${x}" cy="${y}" r="${radius}" fill="white" stroke="${courseColors.member}" stroke-width="${courseStroke.support}"/>`;
}
export function supportSymbol(kind: string, x: number, y: number, rotation = 0) {
    return `<g transform="translate(${x} ${y}) rotate(${rotation})" stroke="${courseColors.member}" stroke-width="${courseStroke.support}" fill="none">${supportShape(kind)}</g>`;
}

/** Dimension ticks, rule and value share the same physical end stations. */
export function horizontalDimension(start: number, end: number, y: number, label: string) {
    return `<path d="M${start} ${y}H${end} M${start} ${y-6}v12 M${end} ${y-6}v12" stroke="${courseColors.muted}" stroke-width="${courseStroke.dimension}" fill="none"/>` +
        `<text x="${(start+end)/2}" y="${y-7}" text-anchor="middle" fill="${courseColors.muted}">${symbolLabel(label)}</text>`;
}

const escapeText = (value: string) => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]!));
/** Use the equation renderer's math italic for letters, with upright digits. */
function variableText(value: string): string {
    return escapeText(value).replace(/[A-Za-zθ]+/g,
        letters => `<tspan class="svg-variable">${letters}</tspan>`);
}

/** Typeset diagram notation without changing its SVG anchor or vector geometry.
 * Only standalone symbols are italicised: words, numbers and units stay upright.
 * Tokenise before escaping so editable labels can never introduce SVG markup.
 */
export function symbolLabel(value: string): string {
    const symbols = /(?<![A-Za-z0-9_])([A-Z]+\d*|[wqxyvθ])(?:_([A-Za-z0-9]{1,8}(?:,[ab])?)|([ₓᵧ]))?(?![A-Za-z0-9_])/g;
    let result = '', previousEnd = 0;
    for (const match of value.matchAll(symbols)) {
        result += escapeText(value.slice(previousEnd, match.index));
        result += variableText(match[1]);
        const subscript = match[2] || (match[3] === 'ₓ' ? 'x' : match[3] === 'ᵧ' ? 'y' : '');
        if (subscript) result += `<tspan baseline-shift="sub" font-size="75%">${variableText(subscript)}</tspan>`;
        previousEnd = match.index + match[0].length;
    }
    return result + escapeText(value.slice(previousEnd));
}

export function forceGeometry(x: number, y: number, fx: number, fy: number, length = 60, gap = 5) {
    const magnitude = Math.hypot(fx, fy);
    if (magnitude < 1e-12) return null;
    const ux = fx / magnitude, uy = -fy / magnitude;
    return { origin: { x, y }, tip: { x: x - gap * ux, y: y - gap * uy }, tail: { x: x - (gap + length) * ux, y: y - (gap + length) * uy }, ux, uy };
}
function arrowHead(x: number, y: number, ux: number, uy: number, color: string, shaft = 60): string {
    // Short force vectors still end at their tips. Keep the head inside the shaft.
    const scale = Math.min(1,shaft/12);
    ux *= scale;
    uy *= scale;
    return `<path d="M ${x} ${y} L ${x - 10 * ux + 3.5 * uy} ${y - 10 * uy - 3.5 * ux} L ${x - 8 * ux} ${y - 8 * uy} L ${x - 10 * ux - 3.5 * uy} ${y - 10 * uy + 3.5 * ux} Z" fill="${color}"/>`;
}
export function forceSymbol(x: number, y: number, fx: number, fy: number, color: string, label = '', length = 60, gap = 5,
    fromOrigin = false): string {
    const geometry = forceGeometry(x, y, fx, fy, length, gap);
    if (!geometry) return '';
    const { ux, uy } = geometry;
    const tip = fromOrigin ? { x: x + (gap + length) * ux, y: y + (gap + length) * uy } : geometry.tip;
    const tail = fromOrigin ? { x: x + gap * ux, y: y + gap * uy } : geometry.tail;
    const leader = gap > 8 ? `<path d="M ${tip.x} ${tip.y} L ${x} ${y}" stroke="${color}" stroke-width="0.8" stroke-dasharray="2 3" opacity=".65"/>` : '';
    // Keep the hit region on the actual arrow for forces in every direction.
    return `<g data-vector="force" data-origin-x="${x}" data-origin-y="${y}">${leader}<path class="hit" d="M ${tail.x} ${tail.y} L ${tip.x} ${tip.y}"/><path d="M ${tail.x} ${tail.y} L ${tip.x} ${tip.y}" stroke="${color}" stroke-width="${courseStroke.action}" fill="none"/>${arrowHead(tip.x, tip.y, ux, uy, color, length)}${label ? `<text x="${tail.x + 8}" y="${tail.y - 9}" class="svg-label" style="fill:${color}">${symbolLabel(label)}</text>` : ''}</g>`;
}
/** A cut shares its origin with axial force, shear and sometimes a point
 * load. Draw the moment in the outer quadrant clear of both force axes.
 * Angles increase anticlockwise in member axes, with screen y downwards. */
export function sectionMomentSymbol(x: number, y: number, moment: number, outward: number) {
    if (Math.abs(moment) < 1e-12) return '';
    const middle = outward > 0 ? Math.PI / 4 : 3 * Math.PI / 4;
    const sense = Math.sign(moment);
    const halfArc = sense * Math.PI / 6;
    const radius = 44;
    const point = (angle: number) => ({x:x + radius*Math.cos(angle), y:y - radius*Math.sin(angle)});
    const start = point(middle - halfArc);
    const angle = middle + halfArc;
    const end = point(angle);
    const arc = `M ${start.x} ${start.y} A ${radius} ${radius} 0 0 ${sense > 0 ? 0 : 1} ${end.x} ${end.y}`;
    const head = arrowHead(end.x, end.y, -sense*Math.sin(angle), -sense*Math.cos(angle), courseColors.force);
    return `<g data-vector="moment" data-origin-x="${x}" data-origin-y="${y}"><path d="${arc}" fill="none" stroke="${courseColors.force}" stroke-width="${courseStroke.action}"/>${head}</g>`;
}

export function momentGeometry(x: number, y: number, moment: number, radius = 25) {
    const positive = moment >= 0, startAngle = positive ? -Math.PI / 4 : 5 * Math.PI / 4;
    const endAngle = positive ? 5 * Math.PI / 4 : -Math.PI / 4;
    const sense = positive ? 1 : -1;
    return { center: { x, y }, radius,
        start: { x: x + radius * Math.cos(startAngle), y: y - radius * Math.sin(startAngle) },
        end: { x: x + radius * Math.cos(endAngle), y: y - radius * Math.sin(endAngle) },
        tangent: { x: -sense * Math.sin(endAngle), y: -sense * Math.cos(endAngle) }, sweep: positive ? 0 : 1 };
}
export function momentSymbol(x: number, y: number, moment: number, color: string, label = '', radius = 25, labelLane = 0, labelBelow = false): string {
    if (Math.abs(moment) < 1e-12) return '';
    const { start, end, tangent, sweep } = momentGeometry(x, y, moment, radius);
    const labelY = labelBelow ? y + radius + 24 : y - radius - 10;
    const arc = `M ${start.x} ${start.y} A ${radius} ${radius} 0 1 ${sweep} ${end.x} ${end.y}`;
    return `<g data-vector="moment" data-origin-x="${x}" data-origin-y="${y}"><path class="hit" d="${arc}"/><path d="${arc}" fill="none" stroke="${color}" stroke-width="${courseStroke.action}"/>${arrowHead(end.x, end.y, tangent.x, tangent.y, color)}${label ? `<text x="${x}" y="${labelY}" dy="${labelBelow ? labelLane : -labelLane}em" text-anchor="middle" class="svg-label" style="fill:${color}">${symbolLabel(label)}</text>` : ''}</g>`;
}
/** A spiral marks a rotational spring. Its centre is the joint itself. */
export function rotationalSpring(x: number, y: number, color = courseColors.member): string {
    const path = Array.from({ length: 65 }, (_, i) => {
        const angle = i / 64 * Math.PI * 3.5, radius = 3 + i / 64 * 9;
        return `${i ? 'L' : 'M'} ${x + radius * Math.cos(angle)} ${y - radius * Math.sin(angle)}`;
    }).join(' ');
    return `<circle cx="${x}" cy="${y}" r="13" fill="white"/><path d="${path}" fill="none" stroke="${color}" stroke-width="1.5"/>`;
}
/** Stanli support 1 (pin), support 2 (sliding bearing), and fixed wall.
 * All symbols start at the exact insertion point. */
export function supportShape(kind: string): string {
    const hatching = `<path stroke="${courseColors.muted}" stroke-width="1" d="M -20 21 l -5 6 M -10 21 l -5 6 M 0 21 l -5 6 M 10 21 l -5 6 M 20 21 l -5 6"/>`;
    if (kind === 'fixed') return `<path d="M 0 -24 V 24"/><path stroke="${courseColors.muted}" stroke-width="1" d="M 0 -23 l -9 9 M 0 -13 l -9 9 M 0 -3 l -9 9 M 0 7 l -9 9 M 0 17 l -9 9"/>`;
    if (kind === 'pin') return `<path d="M 0 0 L -14 21 H 14 Z" fill="white"/><path d="M -21 21 H 21"/>${hatching}`;
    if (kind === 'roller') return `<path d="M 0 0 L -14 17.5 H 14 Z" fill="white"/><path d="M -21 17.5 H 21 M -21 21 H 21"/>${hatching}`;
    if (kind === 'guided') return `<path d="M -9 0 H 9 V 15 H -9 Z M 0 0 V 15 M -21 17.5 H 21 M -21 21 H 21" fill="white"/>${hatching}`;
    return '<path d="M 0 0 V 15 M -12 15 H 12 V 34 H -12 Z" fill="white"/>';
}
