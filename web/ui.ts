/** Small presentation helpers shared by workspace components. */
export const element = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(id) as T;

/** Open a modal that can also be dismissed by clicking its backdrop. */
export function showDialog(dialog: HTMLDialogElement) {
    if (!dialog.hasAttribute('closedby')) {
        dialog.setAttribute('closedby', 'any');
        if (!('closedBy' in dialog)) installBackdropFallback(dialog);
    }
    dialog.showModal();
}

// Older browsers send backdrop clicks to the dialog itself, as they do
// for its padding. Require both ends of the gesture to be outside.
function installBackdropFallback(dialog: HTMLDialogElement) {
    function onBackdrop(event: MouseEvent) {
        if (event.target !== dialog) return false;
        const { left, right, top, bottom } = dialog.getBoundingClientRect();
        return event.clientX < left || event.clientX >= right ||
            event.clientY < top || event.clientY >= bottom;
    }
    let startedOutside = false;
    dialog.addEventListener('pointerdown', event => {
        startedOutside = event.isPrimary && event.button === 0 && onBackdrop(event);
    }, true);
    dialog.addEventListener('pointercancel', () => { startedOutside = false; });
    dialog.addEventListener('click', event => {
        const dismiss = startedOutside && onBackdrop(event);
        startedOutside = false;
        if (dismiss) dialog.close();
    });
}

export function escapeHtml(value: unknown): string {
    const entities: Record<string, string> = {
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    };
    return String(value).replace(/[&<>"']/g, character => entities[character]);
}

/** Retain the established significant-digit display and numerical zero threshold. */
export function formatNumber(value: number, digits = 3): string {
    return Math.abs(value) < 1e-8 ? '0' : Number(value.toPrecision(digits)).toString();
}

/** Suppress round-off only when presenting signed forces and moments. */
export function sectionValue(value: number): number {
    return Math.abs(value) < 1e-8 ? 0 : value;
}

/** Match the six significant figures in the worked section equations. */
export function formatSectionResult(value: number): string {
    return Number(sectionValue(value).toPrecision(6)).toString();
}

export function downloadJson(name: string, data: unknown): void {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Shared labels for the results of a Sandbox calculation. */
export function answerVerdict(result:'correct'|'incorrect'|'missing') {
    const label={correct:'Correct.',incorrect:'Incorrect.',missing:'Unanswered.'};
    return '<strong class="answer-verdict" data-verdict="'+result+'">'+label[result]+'</strong>';
}
