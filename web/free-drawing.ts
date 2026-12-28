import { drawingStorage } from './workspace-storage.js';
import { workspaceButton } from './workspace-choices.js';

export function allWeeks() {
    return new URLSearchParams(location.search).get('scope')==='all';
}

/** Shared entry points for the two independent, autosaved drawing editors. */
export function freeDrawingHeader<T>(options: {
    kind: 'beam' | 'truss';
    heading: HTMLElement;
    actions: HTMLElement;
    commands: HTMLElement;
    storage: string;
    read: () => T;
    empty: () => boolean;
    start: () => void;
    preset: HTMLElement;
    restore: (model: T) => boolean;
}) {
    const {kind, heading, actions, commands, storage} = options;
    const path = (truss:boolean, extended:boolean) => {
        const query = new URLSearchParams();
        if (truss) query.set('exercise','ideal-planar-truss');
        if (extended) query.set('scope','all');
        return (query.size ? '?'+query : './')+'#sandbox';
    };
    const switcher = document.createElement('nav');
    switcher.className = 'drawing-types';
    switcher.setAttribute('aria-label', 'Structure type');
    for (const type of ['beam','truss']) {
        const link = document.createElement('a');
        link.href = path(type==='truss',allWeeks());
        link.textContent = type === 'beam' ? 'Beams and frames' : 'Trusses';
        if (kind === type) {
            link.setAttribute('aria-current','page');
            link.removeAttribute('href');
        }
        switcher.append(link);
    }
    heading.after(switcher);
    heading.classList.add('drawing-title-accessible');
    const fresh = workspaceButton('New drawing');
    fresh.classList.add('new-drawing');
    actions.prepend(fresh);

    // New drawing is a separate checkpoint from the live autosave. Switching
    // tabs, reloading, or adding the first member must not discard this copy.
    const previous = storage + ':previous';
    const recover = document.createElement('button');
    recover.type = 'button';
    recover.className = 'recover-drawing';
    recover.textContent = 'Restore previous drawing';
    recover.hidden = !drawingStorage.getItem(previous);
    commands.append(recover);
    function remember() {
        if (!options.empty()) {
            drawingStorage.setItem(previous, JSON.stringify(options.read()));
            recover.hidden = false;
        }
    }
    options.preset.addEventListener('click',remember,true);
    fresh.onclick = () => {
        remember();
        options.start();
    };
    recover.onclick = () => {
        const saved = drawingStorage.getItem(previous);
        if (!saved) return;
        const current = options.read();
        try {
            if (options.restore(JSON.parse(saved))) drawingStorage.setItem(previous, JSON.stringify(current));
        } catch {
            recover.textContent = 'Cannot read the previous drawing';
        }
    };
    const scope = document.createElement('a');
    scope.href = path(kind==='truss',!allWeeks());
    scope.className = 'drawing-scope';
    scope.textContent = allWeeks() ? 'Weeks 01–04' : 'All weeks';
    const learning = commands.closest('.header-actions')!.querySelector('section:last-child');
    (learning ?? commands).append(scope);
}
