// Save only this browser's current work, keyed by the stable problem ID.
// Each entry remembers the help available when that answer was written.
export type Help = 'first' | 'feedback' | 'hint' | 'model' | 'solution';
export interface Response {
    raw: string;
    checked: boolean;
    help: Help;
}
export interface Attempt {
    answers: Response[];
    reviews: (Help|null)[];
    help: Help;
    updated: number;
    filter: string;
    sketch?: string;
    choices?: string[];
    complete: boolean[];
}

const levels: Help[] = ['first','feedback','hint','model','solution'];
export const helpLabel: Record<Help,string> = {
    first:'Without help', feedback:'After feedback', hint:'With hints', model:'With Sandbox results', solution:'After viewing the solution',
};
export function strongest(...help: Help[]) {
    return levels[Math.max(0,...help.map(value=>levels.indexOf(value)))];
}
export function newAttempt(fields:number, parts:number): Attempt {
    return {
        answers:Array.from({length:fields},()=>({raw:'',checked:false,help:'first'})),
        reviews:Array(parts).fill(null), help:'first', updated:0, filter:'',
        complete:Array(parts).fill(false),
    };
}
export function summary(state:Attempt) {
    const count=state.complete.filter(Boolean).length;
    const total=state.complete.length;
    const started=!!state.choices?.some(Boolean) || !!state.sketch || state.answers.some(answer=>answer.raw.trim()) || state.reviews.some(Boolean);
    const help=strongest(...state.answers.filter(answer=>answer.raw.trim()).map(answer=>answer.help),
        ...state.reviews.filter((value):value is Help=>value!==null));
    const status=!started?'new':count===total?'complete':'partial';
    const label=status==='new'?'Not started':status==='complete'?'Completed · '+helpLabel[help]:
        'In progress · '+count+' of '+total+' parts';
    const reviewed=state.reviews.some(value=>value!==null);
    return {count,total,status,label:status==='complete' && reviewed ? label+' · Includes self-checks' : label,
        help,next:state.complete.indexOf(false)};
}

function key(id:string) {
    return 'cv2011-practice-v1:'+document.body.dataset.base+':'+id;
}
export function readAttempt(id:string, fields:number, parts:number): Attempt|undefined {
    try {
        const item=localStorage.getItem(key(id));
        if (!item) return;
        const state=JSON.parse(item) as Attempt;
        if (!Number.isFinite(state.updated) || typeof state.filter!=='string' || !levels.includes(state.help)) return;
        if (!Array.isArray(state.answers) || state.answers.length!==fields ||
            !state.answers.every(a=>typeof a.raw==='string' && typeof a.checked==='boolean' && levels.includes(a.help))) return;
        // Older Week 04 attempts had no final sketch check. Preserve answers,
        // but never infer that the student has already assessed the sketch.
        if (['m3','m4','m7','m8','m9','m10','m11'].includes(id) &&
            Array.isArray(state.reviews) && state.reviews.length===parts-1 &&
            Array.isArray(state.complete) && state.complete.length===parts-1) {
            state.reviews.push(null);
            state.complete.push(false);
        }
        if (!Array.isArray(state.reviews) || state.reviews.length!==parts ||
            !state.reviews.every(value=>value===null || levels.includes(value))) return;
        if (!Array.isArray(state.complete) || state.complete.length!==parts ||
            !state.complete.every(value=>typeof value==='boolean')) return;
        if (!Array.isArray(state.choices) || !state.choices.every(s=>typeof s==='string')) delete state.choices;
        return state;
    } catch { return; }
}
export function saveAttempt(id:string, state?:Attempt) {
    try {
        if (state) localStorage.setItem(key(id),JSON.stringify(state));
        else localStorage.removeItem(key(id));
        return true;
    } catch { return false; }
}

// Accept decimal answers, simple fractions and a typographic minus sign.
export function parseAnswer(raw:string) {
    const parts=raw.trim().replace(/−/g,'-').replace(',','.').split('/').map(part=>part.trim());
    const number=/^[+-]?(?:\d+\.?\d*|\.\d+)$/;
    if (parts.length>2 || !parts.every(part=>number.test(part) && Number.isFinite(Number(part)))) return NaN;
    return Number(parts[0])/Number(parts[1]??1);
}
