import { readPlace, savePlace } from '../../web/reading-place.js';

const article = document.querySelector<HTMLElement>('.unit-content')!;
const week = Number(article.closest<HTMLElement>('[data-week]')!.dataset.week);
const sections = [...article.querySelectorAll<HTMLElement>('.lesson-section')];
const controls = 'input[type="range"], input[name="plot-side"], input[name="beam-action"]';

function currentPlace() {
    const target = document.getElementById(location.hash.slice(1));
    const section = sections.find(item => item.contains(target)) ?? sections.find(item => !item.hidden)!;
    // Re-entering a study from the chapter menu retains the last selected case.
    const studies = section.querySelectorAll('[data-study]:has(.case-picker)');
    // A practice section has several pickers. Keep its heading when the
    // student has not yet chosen a particular question or independent task.
    const selected = studies.length === 1 ? studies[0].querySelector<HTMLElement>('.case-content:not([hidden])') : null;
    const destination = target === section && selected ? selected : target;
    const anchor = destination && section.contains(destination) ? destination.id : section.id;
    const chapter = document.querySelector<HTMLAnchorElement>('.unit-nav nav [aria-current="step"]');
    const number = chapter?.querySelector('span')?.textContent;
    const title = chapter?.title || section.querySelector('h2')?.textContent;
    const sectionLabel = number ? 'Section ' + number : 'Week ' + week;
    const panels = [...section.querySelectorAll('details')].flatMap((panel, i) => panel.open ? [i] : []);
    const values = [...section.querySelectorAll<HTMLInputElement>(controls)].map(input =>
        input.type === 'radio' ? String(input.checked) : input.value);
    return { week, anchor, section: sectionLabel, label: sectionLabel + ' · ' + title,
        scroll: window.scrollY, panels, controls: values };
}

function restoreReading() {
    const resume = new URLSearchParams(location.search).get('resume');
    if (resume === null) return;
    const place = readPlace(resume);
    const section = document.getElementById(location.hash.slice(1))?.closest('.lesson-section');
    if (!section || !place || place.week !== week || location.hash !== '#' + place.anchor) return;

    section.querySelectorAll('details').forEach((panel, i) => panel.open = place.panels.includes(i));
    section.querySelectorAll<HTMLInputElement>(controls).forEach((input, i) => {
        const value = place.controls[i];
        if (value === undefined) return;
        if (input.type === 'radio') input.checked = value === 'true';
        else input.value = value;
        input.dispatchEvent(new Event(input.type === 'radio' ? 'change' : 'input', { bubbles: true }));
    });
    history.replaceState(history.state, '', location.pathname + location.hash);
    window.scrollTo({ top: place.scroll, behavior: 'instant' });
}

// Wait until the chapter picker, plots, fonts and figure heights have settled.
window.addEventListener('pageshow', event => {
    if (!event.persisted) {
        // A direct case link can shift as the diagrams and course fonts load.
        const target = document.getElementById(location.hash.slice(1));
        if (target?.matches('.case-content') && target.closest('[data-study]') && !target.closest('#compound-beam') && !new URLSearchParams(location.search).has('resume')) {
            target.closest('[data-study]')?.scrollIntoView({ behavior: 'instant' });
        }
        restoreReading();
    }
    savePlace(currentPlace());
});
window.addEventListener('pagehide', () => savePlace(currentPlace()));
window.addEventListener('hashchange', () => savePlace(currentPlace()));
article.addEventListener('click', event => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]');
    if (!link || link.hash !== '#sandbox') return;
    const url = new URL(link.href);
    const lesson = url.searchParams.get('lesson');
    if (!lesson) return;
    savePlace(currentPlace(), lesson);
    url.searchParams.set('fromCourse', '1');
    // Both plot types index the section in tenths of a metre from A.
    const plot = [...article.querySelectorAll<HTMLElement>('figure[data-beam]')].find(figure =>
        figure.dataset.beam === lesson && figure.getClientRects().length);
    const cut = plot?.querySelector<HTMLInputElement>('input[type=range]');
    if (cut) url.searchParams.set('cut', String(cut.valueAsNumber / 10));
    else url.searchParams.delete('cut');
    link.href = url.href;
});
