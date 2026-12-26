/** Drawing and response controls. Callbacks leave model state with the application. */
import { commands, drawingTools, structureIcon } from './workspace-icons.js';
import { element } from './ui.js';

interface ControlActions {
    selectTool: (tool: string) => void;
    selectLayer: (layer: string) => void;
    selectMode: (mode: string) => void;
}

/** Keep visual selection and accessible pressed state together for each group. */
function bindChoiceGroup(root: HTMLElement, attribute: string, select: (value: string) => void) {
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>(`[data-${attribute}]`));
    const showSelection = (value: string) => {
        for (const button of buttons) {
            const active = button.getAttribute(`data-${attribute}`) === value;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        }
    };
    for (const button of buttons) {
        button.setAttribute('aria-pressed', String(button.classList.contains('active')));
        button.onclick = () => {
            const value = button.getAttribute(`data-${attribute}`)!;
            showSelection(value);
            select(value);
        };
    }
    return showSelection;
}

/** Bind once to the workspace shell, using the canvas symbol geometry in its menu. */
export function createWorkspaceControls(actions: ControlActions) {
    const tools = element('tools');
    for (const [kind, symbol] of Object.entries(drawingTools)) {
        tools.querySelector(`[data-tool="${kind}"] span`)!.innerHTML = symbol;
    }
    element('layers').querySelector('[data-layer="none"] b')!.innerHTML = structureIcon;
    for (const id of ['undo','redo','zoom-out','zoom-in','fit'] as const) {
        const button = element(id);
        const label = button.getAttribute('aria-label') ?? 'Fit';
        button.title ||= label;
        // Keep text in the original desktop toolbar outside the drawing workspace.
        const caption = id==='undo' || id==='redo' ? `<span class="history-label">${label}</span>` :
            id==='fit' ? '<span>Fit</span>' : '';
        button.innerHTML = commands[id]+caption;
    }
    const focus = element('focus-workspace');
    focus.setAttribute('aria-label','Focus view');
    focus.innerHTML = commands.expand+'<span>Focus view</span>';

    const showTool = bindChoiceGroup(tools, 'tool', tool => {
        const hints: Record<string, string> = {
            select: 'Select an object to edit. Drag to move.',
            member: 'Click the start and end points. Snap to a member to create a rigid joint.',
            force: 'Place the force on a member. Set its magnitude and direction in Properties.',
            moment: 'Place the moment on a member. Choose its magnitude and rotation in Properties.',
            distributed: document.body.classList.contains('drawing-workspace')
                ? 'Choose the start and end on one member. Set the intensities and direction in Properties.'
                : 'Click both load boundaries on one member. Turn off snapping for a free station, or set either fraction in Properties.',
            delete: 'Click an object to delete it. Undo restores the previous model.',
        };
        element('tool-hint').textContent = hints[tool]
            || 'Click a member to place this object. Select it to edit its properties.';
        actions.selectTool(tool);
    });
    const showLayer = bindChoiceGroup(element('layers'), 'layer', actions.selectLayer);
    const showMode = bindChoiceGroup(document.querySelector('nav')!, 'mode', actions.selectMode);

    return {
        showMode,
        showLayer,
        showTool,
        setHistory(canUndo: boolean, canRedo: boolean): void {
            element<HTMLButtonElement>('undo').disabled = !canUndo;
            element<HTMLButtonElement>('redo').disabled = !canRedo;
        },
        /** Hide panels without changing the model, view scale, or drawing tool. */
        setFocus(focused: boolean): void {
            document.querySelector('.work-grid')!.classList.toggle('is-focused', focused);
            focus.setAttribute('aria-pressed', String(focused));
            focus.innerHTML = focused ? commands.collapse+'<span>Show side panels</span>' : commands.expand+'<span>Focus view</span>';
            focus.title = focused ? 'Exit focus view (Esc)' : 'Focus view · Enlarge the drawing';
        },
    };
}
