import { alignReadingTarget } from './chapter-location.js';
import { readPlace, savePlace } from '../../web/reading-place.js';

const article = document.querySelector<HTMLElement>('.unit-content')!;
const week = Number(article.closest<HTMLElement>('[data-week]')!.dataset.week);
const sections = [...article.querySelectorAll<HTMLElement>('.lesson-section')];
const controls = 'input[type="range"], input[name="plot-side"], input[name="beam-action"], input[name="centre"], input[data-reading]';

const checkable = (input: HTMLInputElement) => input.type === 'radio' || input.type === 'checkbox';

function currentPlace() {
    const target = document.getElementById(location.hash.slice(1));
    const section = sections.find(item => item.contains(target)) ?? sections.find(item => !item.hidden)!;
    // A set can retain its current question when revisited through the chapter list.
    const set = section.querySelector<HTMLElement>('[data-practice-set]:not([hidden])');
    const study = (set ?? section).querySelector<HTMLElement>('[data-study]:has(.case-picker)');
    const current = (set ?? study)?.querySelector<HTMLElement>('.case-content:not([hidden])');
    const selection = current?.id ? current : set;
    const destination = (target === section || target === set) && selection ? selection : target;
    const anchor = destination && section.contains(destination) ? destination.id : section.id;
    const chapter = document.querySelector<HTMLAnchorElement>('.unit-nav nav [aria-current="step"]');
    const number = chapter?.querySelector('span')?.textContent;
    const title = chapter?.title || section.querySelector('h2')?.textContent;
    const sectionLabel = number ? 'Section ' + number : 'Week ' + week;
    const panels = [...section.querySelectorAll('details')].flatMap((panel, i) => panel.open ? [i] : []);
    const values = [...section.querySelectorAll<HTMLInputElement>(controls)].map(input =>
        checkable(input) ? String(input.checked) : input.value);
    const predictions = [...section.querySelectorAll('[data-prediction]')].map(block =>
        [...block.querySelectorAll('button')].findIndex(button => button.getAttribute('aria-pressed') === 'true'));
    return { week, anchor, section: sectionLabel, label: sectionLabel + ' · ' + title,
        scroll: window.scrollY, panels, predictions, controls: values };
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
        if (checkable(input)) input.checked = value === 'true';
        else input.value = value;
        if (input.type !== 'radio' || input.checked) {
            input.dispatchEvent(new Event(checkable(input) ? 'change' : 'input', { bubbles: true }));
        }
    });
    section.querySelectorAll('[data-prediction]').forEach((block, index) => {
        const choice = place.predictions?.[index];
        if (typeof choice === 'number' && choice >= 0)
            block.dispatchEvent(new CustomEvent('restore-choice', { detail: choice }));
    });
    history.replaceState(history.state, '', location.pathname + location.hash);
    window.scrollTo({ top: place.scroll, behavior: 'instant' });
}

// Wait until the chapter picker, plots, fonts and figure heights have settled.
window.addEventListener('pageshow', event => {
    if (!event.persisted) {
        // Native fragment scrolling can run after the chapter picker. Realign
        // once after layout, without overriding a saved reading position.
        const target = document.getElementById(location.hash.slice(1));
        const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
        if (target && navigation?.type === 'navigate' && !new URLSearchParams(location.search).has('resume')) {
            requestAnimationFrame(() => {
                if (location.hash === '#' + target.id) alignReadingTarget(target);
            });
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
    const plots = [...article.querySelectorAll<HTMLElement>('figure[data-beam]')].filter(figure =>
        figure.dataset.beam === lesson && figure.getClientRects().length);
    // The separate loads in §4.5 use the same beam and cut as their sum.
    const sharedCut = link.closest('#uniform-and-tip')?.querySelector<HTMLElement>('figure.addition');
    const plot = sharedCut ?? plots.find(figure => figure.matches('.lesson-plot')) ?? plots[0];
    const side = plot?.querySelector<HTMLInputElement>('input[name="plot-side"]:checked');
    if (side) url.searchParams.set('plot', side.value);
    else url.searchParams.delete('plot');
    if (lesson === 'truss-section') {
        const centre = article.querySelector<HTMLInputElement>('#truss-centre input:checked');
        if (centre) url.searchParams.set('centre', centre.value);
    }
    const cut = plot?.querySelector<HTMLInputElement>('input[type=range]');
    if (cut) url.searchParams.set('cut', String(cut.valueAsNumber / 10));
    else url.searchParams.delete('cut');
    link.href = url.href;
});
