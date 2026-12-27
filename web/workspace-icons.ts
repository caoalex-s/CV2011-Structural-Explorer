import { forceSymbol, momentSymbol, supportShape } from './symbols.js';

/** Interface actions share a 24-unit grid. Structural symbols keep the
 * geometry of the course drawings, including the separate roller baseline. */
function icon(body: string, viewBox = '0 0 24 24', style = 'command-icon') {
    return `<svg class="${style}" viewBox="${viewBox}" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

export const headerIcons = new Map([
    ['New drawing', icon('<path d="M14 21H5V3h9l5 5v4M14 3v5h5M18 14v8M14 18h8"/>')],
    ['Examples', icon('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>' +
        '<rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>')],
    ['Workspace', icon('<rect x="2" y="4" width="20" height="16" rx="1.6"/><path d="M2 9h20M15 9v11"/>')],
]);

const undo = '<path d="M9 5 3 11l6 6M4 11h10a7 7 0 0 1 7 7"/>';
export const commands = {
    undo: icon(undo),
    redo: icon(`<g transform="translate(24 0) scale(-1 1)">${undo}</g>`),
    'zoom-out': icon('<path d="M5 12h14"/>'),
    'zoom-in': icon('<path d="M5 12h14M12 5v14"/>'),
    fit: icon('<path d="M3 8V4h4m10 0h4v4m0 8v4h-4M7 20H3v-4"/><rect x="7" y="9" width="10" height="6" rx=".7"/>'),
    expand: icon('<path d="M3 9V3h6M15 3h6v6m0 6v6h-6M9 21H3v-6"/>'),
    collapse: icon('<path d="M3 9h6V3m6 0v6h6m0 6h-6v6M9 21v-6H3"/>'),
};

const pointer = '<path d="M4 3 20 12l-7 1.5L10 21Z"/>';
const member = '<path d="M4 18 20 6"/>';
// Beam members are continuous by default. Only a pin gets an open circle.
const pin = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="2.65" fill="white"/>`;
const trussEnds = pin(4,18) + pin(20,6);
const remove = '<path d="M5 6.5h14M9 6V3.5h6V6M6.5 7l1 14h9l1-14M10.5 10.5v7M13.5 10.5v7"/>';

function support(kind: string) {
    // A fixed wall straddles its attachment. The other supports sit below it.
    const bounds = kind==='fixed' ? '-35 -29 60 60' : '-26 -11 52 49';
    return icon(`<g stroke-width="2">${supportShape(kind)}</g>`,bounds,'tool-icon support-icon');
}

function load(body: string) {
    // forceSymbol and momentSymbol supply both the shaft and the filled head.
    return icon(`<g stroke="none">${body}</g>`,'0 0 40 40','tool-icon load-tool-icon');
}
const arrow = (x: number) => forceSymbol(x,35,0,-1,'currentColor','',30,0);
export const drawingTools: Record<string,string> = {
    select: icon(pointer),
    member: icon(member),
    joint: icon('<path d="M2 12h20"/>' +
        '<circle cx="12" cy="12" r="7.2" stroke-width="1.55" stroke-dasharray="2 2.52" transform="rotate(10 12 12)"/>'),
    delete: icon(remove),
    pin:support('pin'), roller:support('roller'), fixed:support('fixed'), guided:support('guided'),
    force:load(arrow(20)),
    moment:load(momentSymbol(20,20,1,'currentColor','',14)),
    distributed:load('<path d="M5 5H35" stroke="currentColor" stroke-width="1.8"/>' + [5,15,25,35].map(arrow).join('')),
};

const trussTools: Record<string,string> = {
    edit: icon(pin(5,5) + '<g transform="translate(6 6) scale(.77)">' + pointer + '</g>') + 'Edit joint',
    joint: icon(pin(8,15) + '<path d="M12 7h8m-4-4v8"/>') + 'Add joint',
    bar: icon(member + trussEnds) + 'Connect',
    remove: icon('<path d="M4 18 8 15m8-6 4-3M9.5 9.5l5 5m0-5-5 5"/>' + trussEnds) + 'Remove member',
};
export function trussToolLabel(_name: string, value: string) {
    return trussTools[value];
}

// A simply supported member identifies the unplotted structure in Analyse.
export const structureIcon = icon(
    '<path stroke-width="4" d="M-25 0H25"/>' +
    ['pin','roller'].map((kind,i)=>`<g transform="translate(${i ? 25 : -25} 0) scale(.83)" stroke-width="3">${supportShape(kind)}</g>`).join(''),
    '-47 -8 94 40','structure-icon');
