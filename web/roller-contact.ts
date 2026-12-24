import { angleVector } from './engine.js';
import { math, measureUnits, numberLatex, quantity } from './math.js';
import { sectionValue } from './ui.js';

type Contact = { label: string; normal: number; angle: number };

/** The signed scalar is positive away from the bearing surface. Reversing
 * the surface normal reverses the contact test, even for the same global force. */
export function contactCheck(rollers: Contact[]) {
    const notes: string[] = [];
    for (const { label, normal, angle } of rollers) {
        const force = sectionValue(normal);
        if (force > 0) continue;
        const point = math(label);
        if (force === 0) {
            notes.push(`The roller at ${point} carries no load. This is the limiting case for contact.`);
            continue;
        }
        const axis = angleVector(angle);
        const direction = axis.y === 1 ? 'downwards' : axis.y === -1 ? 'upwards' :
            axis.x === 1 ? 'to the left' : axis.x === -1 ? 'to the right' : 'towards the supporting surface';
        const magnitude = math(quantity(numberLatex(-force), measureUnits.force));
        notes.push(`Equilibrium requires ${magnitude} ${direction} at ${point}. A restraint that acts in both directions can supply this force. A roller resting on the surface can only push. Contact would be lost. For that case, remove the restraint and check stability again.`);
    }
    if (!notes.length) return '';
    return `<aside class="roller-contact"><h4>Check roller contact</h4>${notes.map(note => '<p>' + note + '</p>').join('')}</aside>`;
}
