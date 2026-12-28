import { drawingStorage, tabStorage } from './workspace-storage.js';
/** Verifier connection and pseudonymous records. Sandbox edits never enter this queue. */
import type { Drawing } from './ideal-truss.js';
import type { Model } from './engine.js';
import { element as $, showDialog, escapeHtml as escape, downloadJson as download } from './ui.js';
import { conceptWasAssisted, selectSubmissions } from './learning-progress.js';
import type { SubmissionGroup } from './learning-progress.js';

export interface Attempt {
    id: string;
    timestamp: string;
    courseId: string;
    event: string;
    model: Model | Drawing;
    section: number;
    step: string;
    answer: string;
    units: string;
    side: string;
    hintUsed: boolean;
    solutionRevealed: boolean;
    result?: {
        status: string;
        category: string;
        message: string;
    };
    synced?: boolean;
}

/** A readable first line for the prediction, with its original record available below. */
function predictionSummary(attempt: Attempt): string {
    if (!attempt.answer) return 'View drawing';
    try {
        const value = JSON.parse(attempt.answer);
        if (attempt.step === 'simple_beams' && value.prediction) {
            const words: Record<string,string> = {same:'continuous', drop:'drops', rise:'rises'};
            return `V ${words[value.prediction.shear]}, M ${words[value.prediction.moment]} · x = ${value.x} m (${value.side})`;
        }
        if (attempt.step === 'week04_sections' && value.prediction)
            return Object.entries(value.prediction).map(([member, action]) => member + ' ' + action).join(', ') +
                ' · ' + value.side + ' side, moments about ' + value.centre;
        if (value.state) return [value.state,value.motion].filter(Boolean).join(' · ');
    } catch { /* Older records may contain an ordinary text answer. */ }
    return attempt.answer;
}

export interface AttemptContext {
    model: Model | Drawing;
    section: number;
    step: string;
    side: string;
    hintUsed: boolean;
    solutionRevealed: boolean;
}

interface SessionOptions {
    exercise?: 'ideal_planar_truss'|'week04_sections'|'simple_beams';
    notify: (message: string) => void;
    onConnectionChange: () => void;
}

/** Initialise once. Credentials stay in browser session storage, never in model exports. */
export function createLearningSession({ notify: toast, onConnectionChange, exercise }: SessionOptions) {
    let online = false;
    let localDemo = false;
    let insightGroup: SubmissionGroup = 'first';
    const loopback = ['localhost', '127.0.0.1'].includes(location.hostname);
    let config = {
        url: drawingStorage.getItem('cv2011-api') || (loopback ? location.origin : ''),
        courseId: drawingStorage.getItem('cv2011-id') || '',
        token: tabStorage.getItem('cv2011-token') || '',
        instructor: tabStorage.getItem('cv2011-instructor') || '',
    };
    let attempts: Attempt[] = [];
    try {
        attempts = JSON.parse(drawingStorage.getItem('cv2011-attempts') || '[]');
    }
    catch {
        attempts = [];
    }

    function canSend(attempt: Attempt) {
        if (exercise && attempt.step !== exercise) return false;
        if (!['portal_absolute_moment','ideal_planar_truss','week04_sections','simple_beams'].includes(attempt.step)) return true;
        try { return loopback && ['localhost','127.0.0.1'].includes(new URL(config.url).hostname); }
        catch { return false; }
    }
    function saveAttempts(): void {
        drawingStorage.setItem('cv2011-attempts', JSON.stringify(attempts));
        updateSession();
    }

    async function api(path: string, payload?: unknown, instructor = false): Promise<any> {
        if (!config.url)
            throw Error('No verifier configured.');
        const response = await fetch(config.url.replace(/\/$/, '') + path, {
            method: payload === undefined ? 'GET' : 'POST',
            redirect: exercise || ['ideal_planar_truss','week04_sections','simple_beams'].includes((payload as Partial<Attempt>)?.step || '') ? 'error' : 'follow',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${instructor ? config.instructor : config.token}`,
            },
            body: payload === undefined ? undefined : JSON.stringify(payload),
            signal: AbortSignal.timeout(path === '/api/worked-solution' ? 60000 : 15000),
        });
        const result = await response.json();
        if (!response.ok)
            throw Error(result.error || 'Request failed');
        return result;
    }
    /** Capture before awaiting the server: later model edits belong to a different attempt. */
    async function record(context: AttemptContext, event: string, answer: string, units: string, sendAfter?: Promise<unknown>): Promise<Attempt> {
        const attempt: Attempt = {
            id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            courseId: config.courseId || 'local-unassigned',
            event,
            model: structuredClone(context.model),
            section: context.section,
            step: context.step,
            side: context.side,
            hintUsed: context.hintUsed,
            solutionRevealed: context.solutionRevealed,
            answer,
            units,
            result: {
                status: 'unresolved',
                category: 'pending_verification',
                message: 'This submission will be checked after you connect to the verifier. You can export your local records.',
            },
        };
        // Persist before the request so an immediate refresh or another answer
        // retains the submission and its exposure history while the service waits.
        attempts.push(attempt);
        saveAttempts();
        if (sendAfter) await sendAfter;
        if (online && canSend(attempt) && (!sendAfter || attempt.courseId === config.courseId))
            try {
                const response = await api('/api/attempts', attempt);
                attempt.result = response.result;
                attempt.synced = true;
            }
            catch (error) {
                toast(`Record retained locally: ${String(error)}`);
            }
        saveAttempts();
        return attempt;
    }
    function updateSession() {
        $('session-status').textContent = online ? `${localDemo ? 'Local verification service' : 'Connected verifier'} · ${config.courseId}. ${attempts.filter(a => a.synced).length} recorded events on this device.` : `Local exploration · ${attempts.filter(a => !a.synced).length} events awaiting verification. Connect your course verifier to record class results.`;
    }
    async function connect() {
        online = false;
        localDemo = false;
        if (exercise && (!loopback || !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(config.url))) { onConnectionChange(); return; }
        if (config.url)
            try {
                const response = await fetch(config.url.replace(/\/$/, '') + '/api/health', { signal: AbortSignal.timeout(3000) });
                const health = await response.json();
                if (health.localDemo && !config.token) {
                    config.courseId = health.localDemo.courseId;
                    config.token = health.localDemo.token;
                    config.instructor = health.localDemo.instructor;
                    tabStorage.setItem('cv2011-token', config.token);
                    tabStorage.setItem('cv2011-instructor', config.instructor);
                }
                localDemo = !!health.localDemo;
                online = health.sympy === true && !!config.token;
                if (online) {
                    const identity = await api('/api/me');
                    if (identity.courseId !== config.courseId && config.courseId)
                        throw Error('Course ID does not correspond to this access token.');
                    config.courseId = identity.courseId;
                    // The checker can reload Practice after the local verifier assigns an ID.
                    drawingStorage.setItem('cv2011-id', config.courseId);
                }
            }
            catch {
                online = false;
            }
        onConnectionChange();
    }
    $('settings-button').onclick = () => {
        $<HTMLInputElement>('api-url').value = config.url;
        $<HTMLInputElement>('course-id').value = config.courseId;
        $<HTMLInputElement>('access-token').value = config.token;
        $<HTMLInputElement>('instructor-token').value = config.instructor;
        showDialog($<HTMLDialogElement>('settings'));
    };
    $('save-settings').onclick = async () => {
        config = {
            url: $<HTMLInputElement>('api-url').value.trim(),
            courseId: $<HTMLInputElement>('course-id').value.trim(),
            token: $<HTMLInputElement>('access-token').value.trim(),
            instructor: $<HTMLInputElement>('instructor-token').value.trim(),
        };
        drawingStorage.setItem('cv2011-api', config.url);
        drawingStorage.setItem('cv2011-id', config.courseId);
        tabStorage.setItem('cv2011-token', config.token);
        tabStorage.setItem('cv2011-instructor', config.instructor);
        await connect();
        toast(online ? 'Connected to the verifier.' : 'Connection unavailable. Records remain on this device.');
    };
    async function renderInsights() {
        const panel = $('insights-panel');
        let records: Attempt[] = exercise ? attempts.filter(a => a.step === exercise && a.courseId === (config.courseId || 'local-unassigned')) : attempts, scope = 'Records from this browser';
        if (online && config.instructor)
            try {
                const response = await api('/api/instructor/attempts', undefined, true);
                records = exercise ? response.attempts.filter((a:Attempt) => a.step === exercise) : response.attempts;
                scope = 'Instructor view · all records from the connected course service';
            }
            catch (error) {
                toast(String(error));
            }
        const rows = selectSubmissions(records, insightGroup);
        const submissions = rows.map(row => row.attempt);
        const checked = submissions.filter(attempt => ['correct', 'incorrect'].includes(attempt.result?.status || ''));
        const wrong = checked.filter(attempt => attempt.result?.status === 'incorrect');
        const categories: Record<string, number> = {};
        for (const attempt of wrong) {
            const category = attempt.result?.category || 'unclassified';
            categories[category] = (categories[category] || 0) + 1;
        }
        panel.innerHTML = `<div class="panel-label">LEARNING INSIGHTS</div><h2>${escape(scope)}</h2>
            <p>Compare first recorded answers with retries and answers after recorded hints or explanations. These flags describe use of this tool, not independent understanding. Exploration edits are excluded.</p>
            <label>Show submissions <select id="submission-group">
                <option value="first">First recorded · no recorded aid</option><option value="retry">Retries</option>
                <option value="assisted">After recorded aid</option><option value="all">All submissions</option>
            </select></label>
            <div class="insights-cards"><div class="panel"><div class="insight-number">${submissions.length}</div><p>Submissions in this view</p></div>
            <div class="panel"><div class="insight-number">${checked.length ? Math.round(100 * (checked.length - wrong.length) / checked.length) + '%' : '—'}</div><p>Correct among ${checked.length} checked submissions in this view</p></div>
            <div class="panel"><div class="insight-number">${new Set(submissions.map(a => a.courseId)).size}</div><p>Pseudonymous IDs in this view</p></div></div>
            <h2>Observed answer patterns</h2>${Object.keys(categories).length ? `<table class="data-table"><thead><tr><th>Pattern</th><th>Occurrences</th></tr></thead><tbody>${Object.entries(categories).map(([name, count]) => `<tr><td>${escape(name.replaceAll('_', ' '))}</td><td>${count}</td></tr>`).join('')}</tbody></table>` : '<p class="small">No checked incorrect submissions in this view.</p>'}
            ${[['ideal_planar_truss','Ideal truss predictions'],['week04_sections','Week 03 truss section predictions'],['simple_beams','Simple beam predictions']].map(([step,heading]) => records.some(a=>a.step===step)?'<h2>'+heading+'</h2><table class="prediction-attempts"><thead><tr><th>Pseudonymous ID</th><th>Event</th><th>Drawing and answer</th><th>Worked solution shown</th></tr></thead><tbody>'+records.filter(a=>a.step===step).map(a=>'<tr><td>'+escape(a.courseId)+'</td><td>'+escape(a.event)+'</td><td><details><summary>'+escape(predictionSummary(a))+'</summary><pre>'+escape(a.answer + '\n' + JSON.stringify(a.model,null,2))+'</pre></details></td><td>'+(a.solutionRevealed?'Yes':'No')+'</td></tr>').join('')+'</tbody></table>':'').join('')}

            <h2>Portal exercise predictions</h2><table class="data-table"><thead><tr><th>Pseudonymous ID</th><th>Event</th><th>Prediction (m)</th><th>Worked solution for this drawing</th></tr></thead><tbody>${records.filter(a=>a.step === 'portal_absolute_moment').slice(-30).map(a=>`<tr><td>${escape(a.courseId)}</td><td>${escape(a.event.replaceAll('_',' '))}</td><td>${escape(a.answer)}</td><td>${a.solutionRevealed?'Worked solution shown':'No reveal recorded'}</td></tr>`).join('')}</tbody></table>
            <p class="small">Each edited drawing has its own first prediction. A reveal row records when the student opened that drawing’s worked solution.</p>
            <h2>Recent attempts</h2><div style="overflow:auto"><table class="data-table"><thead><tr><th>Course ID</th><th>Step</th><th>Attempt</th><th>Answer</th><th>Result</th><th>Recorded aid</th></tr></thead><tbody>${rows.slice(-30).reverse().map(({attempt: a, ordinal, assisted}) => `<tr><td>${escape(a.courseId)}</td><td>${escape(a.step.replaceAll('_', ' '))}</td><td>${ordinal === 1 ? 'First' : `Retry ${ordinal - 1}`}</td><td>${escape(predictionSummary(a))} ${escape(a.units)}</td><td>${escape(a.result?.status || 'unresolved')}</td><td>${assisted ? 'Hint / explanation shown' : 'None recorded'}</td></tr>`).join('')}</tbody></table></div>
            <p class="small">First and retry counts use the records available in this view. Concepts are grouped by question; numerical steps are grouped by model and section. Error categories describe answer patterns and require instructor interpretation.</p>
            <div class="dialog-buttons"><button id="refresh-insights">Refresh</button><button id="export-attempts">Export all available records</button></div>`;
        for (const table of panel.querySelectorAll('table')) {
            const headings = Array.from(table.querySelectorAll('thead th'), cell => cell.textContent || '');
            for (const row of table.querySelectorAll<HTMLTableRowElement>('tbody tr'))
                Array.from(row.cells).forEach((cell,index) => cell.dataset.heading = headings[index]);
        }
        $<HTMLSelectElement>('submission-group').value = insightGroup;
        $('submission-group').onchange = () => {
            insightGroup = $<HTMLSelectElement>('submission-group').value as SubmissionGroup;
            void renderInsights();
        };
        $('export-attempts').onclick = () => download('cv2011-attempts.json', { exportedAt: new Date().toISOString(), scope, attempts: records });
        $('refresh-insights').onclick = () => void renderInsights();
        panel.insertAdjacentHTML('beforeend', '<button id="sync-attempts">Verify and upload queued attempts for my ID</button>');
        $('sync-attempts').onclick = async () => {
            if (!online) {
                toast('Connect your course verifier first.');
                return;
            }
            let count = 0;
            for (const attempt of attempts.filter(a => !a.synced && canSend(a) && (a.courseId === config.courseId || a.courseId === 'local-unassigned'))) {
                try {
                    const response = await api('/api/attempts', { ...attempt, courseId: config.courseId, section: attempt.section ?? 0.5 });
                    attempt.courseId = config.courseId;
                    attempt.result = response.result;
                    attempt.synced = true;
                    count++;
                }
                catch (error) {
                    toast(String(error));
                    break;
                }
            }
            saveAttempts();
            toast(`${count} queued events verified and recorded.`);
            void renderInsights();
        };
    }

    return {
        get connected() { return online; },
        get courseId() { return config.courseId || 'local-unassigned'; },
        request: api,
        record,
        sawPracticeAid: (model: Model, steps: string[], event: 'hint' | 'reveal') => {
            const source = JSON.stringify(model);
            return attempts.some(a => a.courseId === (config.courseId || 'local-unassigned') &&
                a.event === event && steps.includes(a.step) && JSON.stringify(a.model) === source);
        },
        practiceAttempt: (id: string) => attempts.find(a => a.id === id && a.event === 'submit' && a.courseId === (config.courseId || 'local-unassigned')),
        beamEvents: () => attempts.filter(a => a.step === 'simple_beams' && a.courseId === (config.courseId || 'local-unassigned')),
        sectionEvents: () => attempts.filter(a => a.step === 'week04_sections' && a.courseId === (config.courseId || 'local-unassigned')),
        portalHistory(model:Model) {
            const source = JSON.stringify(model);
            const courseId = config.courseId || 'local-unassigned';
            const events = attempts.filter(a => a.step === 'portal_absolute_moment' &&
                a.courseId === courseId && JSON.stringify(a.model) === source);
            return { predictions:events.filter(a=>a.event === 'first_prediction' || a.event === 'retry').length,
                revealed:events.some(a=>a.event === 'reveal') };
        },
        conceptWasAssisted: (step: string) => conceptWasAssisted(attempts, config.courseId || 'local-unassigned', step),
        connect,
        updateStatus: updateSession,
        renderInsights,
    };
}
