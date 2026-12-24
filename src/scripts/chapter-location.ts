/** Include the controls needed to interpret a bookmarked example. */
export function readingTarget(target: HTMLElement): HTMLElement {
    const section = target.closest<HTMLElement>('.lesson-section');
    if (!section) return target;
    const set = target.closest('[data-practice-set]');
    if (set && (target === set || (set.id !== 'further' && target.matches('.case-content, h3')))) {
        return section.querySelector<HTMLElement>('.practice-nav')!;
    }
    if (target.matches('.case-content')) {
        if (section.id === 'compound-beam') return section;
        return target.closest<HTMLElement>('[data-study]') ?? target;
    }
    return target;
}

export function alignReadingTarget(target: HTMLElement) {
    const destination = readingTarget(target);
    // The desktop view has room for the section heading above the set picker.
    // On phones keep the picker immediately below the sticky chapter controls.
    const showPracticeHeading = destination.matches('.practice-nav') && window.matchMedia('(min-width:761px)').matches;
    if (destination.matches('.lesson-section') || showPracticeHeading) window.scrollTo({ top: 0, behavior: 'instant' });
    else destination.scrollIntoView({ behavior: 'instant' });
}
