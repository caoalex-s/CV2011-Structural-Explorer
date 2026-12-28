// Drawing and lesson controls remain usable if the browser denies storage
// or runs out of space. Do not replace the browser's storage properties.
let exportDrawing:(()=>void)|undefined;
function offerExport(message:HTMLElement) {
    if (!exportDrawing || message.querySelector('button')) return;
    const action=document.createElement('button');
    action.type='button';
    action.textContent='Export drawing';
    action.onclick=exportDrawing;
    message.append(' ',action);
}

// A failed read can precede workspace setup. A quota error can occur later.
export function onTemporaryStorage(save:()=>void) {
    exportDrawing=save;
    const warning=document.getElementById('temporary-storage');
    if (warning) offerExport(warning);
}

function explainTemporaryStorage() {
    if (typeof document==='undefined' || document.getElementById('temporary-storage')) return;
    const message=document.createElement('p');
    message.id='temporary-storage';
    message.setAttribute('role','status');
    message.textContent='Browser storage is unavailable. Changes may be lost when you leave or reload this page.';
    offerExport(message);
    const workspace=document.getElementById('workspace');
    if (workspace) workspace.before(message);
    else document.body.prepend(message);
}

function workspaceStorage(name:'localStorage'|'sessionStorage') {
    // Track writes and deletions by key so one failed write never brings
    // back a previous version of that drawing during the same session.
    const temporary=new Map<string,string|null>();
    return {
        getItem(key:string) {
            if (temporary.has(key)) return temporary.get(key) ?? null;
            try { return globalThis[name].getItem(key); }
            catch { explainTemporaryStorage(); return null; }
        },
        setItem(key:string,value:string) {
            try { globalThis[name].setItem(key,value); temporary.delete(key); }
            catch { temporary.set(key,value); explainTemporaryStorage(); }
        },
        removeItem(key:string) {
            try { globalThis[name].removeItem(key); temporary.delete(key); }
            catch { temporary.set(key,null); explainTemporaryStorage(); }
        },
    };
}

export const drawingStorage=workspaceStorage('localStorage');
export const tabStorage=workspaceStorage('sessionStorage');
