/** Reading state is local to this deployment. Store identifiers, never a return URL. */
export interface ReadingPlace {
    week: number;
    anchor: string;
    label: string;
    section: string;
    scroll: number;
    panels: number[];
    controls: string[];
    predictions?: number[];
}

const key = (lesson: string) => 'cv2011-reading-v1:' + lesson;

// The contents bookmark persists between visits. A Sandbox round trip uses
// tab-local storage to keep a second open lesson from overwriting the return.
export function savePlace(place: ReadingPlace, lesson = '') {
    try {
        const storage = lesson ? sessionStorage : localStorage;
        storage.setItem(key(lesson), JSON.stringify(place));
    } catch { /* Ordinary lesson links still work with storage disabled. */ }
}

export function readPlace(lesson = ''): ReadingPlace | undefined {
    try {
        const storage = lesson ? sessionStorage : localStorage;
        const place = JSON.parse(storage.getItem(key(lesson)) ?? 'null');
        if (place && Number.isInteger(place.week) && place.week >= 1 && place.week <= 13 &&
            typeof place.anchor === 'string' && /^[a-z0-9-]+$/.test(place.anchor) &&
            typeof place.label === 'string' && typeof place.section === 'string' &&
            Number.isFinite(place.scroll) && Array.isArray(place.panels) && Array.isArray(place.controls)) {
            return place;
        }
    } catch { /* Ignore unavailable storage and malformed bookmarks. */ }
}

export function readingPath(place: ReadingPlace, lesson = '') {
    return 'learn/week-' + place.week + '/?resume=' + encodeURIComponent(lesson) + '#' + place.anchor;
}
