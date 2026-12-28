// Check the actual static artifact, including deployment under a Pages subpath.
import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';

// Inspect text nodes outside the rendered equations. Attributes include
// accessible descriptions, numerical model data and slider bounds.
function checkBeamNotation(content) {
    const markup = content.replace(/<(svg|style|head)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    let spans = 0;
    for (const [token] of markup.matchAll(/<[^>]+>|[^<]+/g)) {
        if (spans) {
            if (token.startsWith('<span ') || token === '<span>') spans++;
            if (token === '</span>') spans--;
        } else if (/^<span class="equation\b/.test(token)) {
            spans = 1;
        } else if (!token.startsWith('<')) {
            assert.doesNotMatch(token, /\b(?:kN|mrad|[VNMqvxw]|EI|AB|BC|AC|CB|BD|[BCD])\b|\d\s*m\b|[θκΔ]/,
                'Use Math or CourseProse for Week 4 notation in ' + token.slice(0, 100));
        }
    }
    assert.equal(spans, 0, 'Unclosed equation');
}

const base = process.env.EXPLORER_BASE || '/';
let references = 0;
const courseViews = new Set();
const weekRoutes = Array.from({ length: 13 }, (_, index) => 'learn/week-' + (index + 1) + '/');
const problemRoutes = (await readdir('dist/practice', { withFileTypes: true }))
    .filter(entry => entry.isDirectory())
    .map(entry => 'practice/' + entry.name + '/');
assert.ok(problemRoutes.length > 0, 'Missing Practice problems');
const routes = ['learn/', 'learn/beam-basics/', ...weekRoutes, 'practice/', ...problemRoutes];
for (const route of routes) {
    const html = await readFile(`dist/${route}index.html`, 'utf8');
    assert.ok(html.includes('<h1'), `${route}: missing heading`);
    assert.ok(!/class="(?:math-error|katex-error)/.test(html), `${route}: equation rendering error`);
    if (route.startsWith('practice/')) {
        assert.ok(html.includes('href="' + base + 'practice/" aria-current="page">Practice</a>'), route);
    }
    if (route === 'learn/') {
        assert.ok(html.includes('href="' + base + 'CV2011-weeks-01-04.pdf"'), 'Missing offline study reference');
        // All thirteen weeks stay in the outline. Only the four pilot
        // weeks should offer a chapter link or any activity shortcuts.
        for (const [index, weekRoute] of weekRoutes.entries()) {
            const row = html.split('<li id="week-' + (index + 1) + '"')[1]?.split('</li>')[0];
            assert.ok(row?.includes('<h4>'), weekRoute);
            if (index < 4) assert.ok(row.includes('href="' + base + weekRoute + '"'), weekRoute);
            else {
                assert.ok(row.includes('class="outside-pilot"'), weekRoute);
                assert.ok(!row.includes('<a '), weekRoute);
            }
        }
    } else if (weekRoutes.includes(route)) {
        assert.ok(/<summary\b[^>]*>Show worked solution<\/summary>/.test(html), `${route}: missing worked solution`);
    }
    const content = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    if (['learn/week-1/', 'learn/week-2/', 'learn/week-3/', 'learn/week-4/'].includes(route)) {
        for (const later of weekRoutes.slice(4)) assert.ok(!content.includes('href="' + base + later), route);
        assert.doesNotMatch(content, /\b(?:worksheets?|tutorials?|lecture notes|lectures? \d+|problems? \d+|pages? \d+)\b/i);
        assert.equal((content.match(/class="chapter-group"/g) ?? []).length, 3);
        assert.equal((content.match(/<article data-transfer/g) ?? []).length, ['learn/week-2/', 'learn/week-3/'].includes(route) ? 4 : 3);
        assert.ok(content.includes('class="figure-viewer"') && content.includes('id="transfer"'));
        for (const [, task] of content.matchAll(/<article data-transfer([\s\S]*?)<\/article>/g)) {
            assert.match(task, /<img[^>]+>[\s\S]*?Hint<\/summary>[\s\S]*?(?:Free bod(?:y|ies)|Member arrangement)<\/summary>[\s\S]*?Cross-check<\/summary>[\s\S]*?data-solution/);
            assert.match(task, /Cross-check<\/summary>[\s\S]*?data-calculation="[^"]+"[\s\S]*?Check value[\s\S]*?data-solution/);
            assert.equal((task.match(/role="radiogroup"/g) ?? []).length, 2);
            assert.ok(task.includes('data-clear') && task.includes('class="case-pager"'));
        }
        const practice = route === 'learn/week-1/' ? 'reaction-practice' : route === 'learn/week-2/' ? 'joint-practice' : route === 'learn/week-3/' ? 'section-questions' : 'cut-practice';
        assert.equal((html.match(/class="practice-setup"/g) ?? []).length, practice === 'reaction-practice' ? 8 : 0, route + ' practice setups');
        const ids = new Set(Array.from(html.matchAll(/\bid="([^"]+)"/g), match => match[1]));
        for (const match of html.matchAll(/href="#([^"]+)"/g)) {
            assert.ok(ids.has(match[1]), route + ' missing target ' + match[1]);
        }
        for (let question = 1; question <= 8; question++) {
            const anchor = practice + '-q' + question;
            assert.ok(ids.has(anchor) && html.includes('href="#' + anchor + '"'), 'Missing question or link ' + anchor);
        }
    }
    if (route === 'learn/week-1/') {
        checkBeamNotation(content);
        assert.ok(html.includes('id="overhang-practice"'));
        assert.ok(html.includes(base + 'learn/week-4/#roller-moment'));
        const cases = [...html.matchAll(/\bid="(week01-[a-z-]+)"/g)].map(match => match[1]);
        assert.equal(new Set(cases).size, 19);
        for (const id of cases) assert.ok(html.includes('lesson=' + id + '#sandbox'), id);
        assert.equal([...html.matchAll(/<g data-motion\b/g)].length, 4);
        assert.ok(!html.includes('id="truss-introduction"'));
        assert.ok(!html.includes('exercise=ideal-planar-truss'));
        for (const id of ['internal-roller','closed-frames']) assert.ok(html.includes('id="' + id + '"'), id);
        const views = [...html.matchAll(/<img\b[^>]*\/week01\/([^"]+)\.svg"[^>]*>/g)];
        const freeBodies = [['1'], ['2'], ['3-global','3'], ['4-ac','4-cb'], ['5'], ['6-ab','6-bc'], ['7-cd','7-bc','7-ab'], ['8']];
        assert.deepEqual(views.map(match => match[1]), [
            'floor-3d-20', 'bearing-pin', 'reaction-pin', 'bearing-roller', 'reaction-roller', 'bearing-fixed', 'reaction-fixed', 'girder', 'girder-model', 'girder-forces',
            ...[20,25,30].flatMap(s => ['3d','lifted','section','plan','beam'].map(view => 'floor-' + view + '-' + s)),
            'elbow-rigid', 'elbow-hinged',
            'bracket', 'elbow-parts', 'rigid', 'hinge', 'motion-x', 'motion-y', 'motion-turn',
            'two-rollers', 'pin-roller', 'propped', 'three-rollers', 'portal-left', 'portal-right',
            'normal-reaction', 'force-moments', 'couple', 'resultant', 'six-metre', 'overhang', 'eight-metre',
            'primary-secondary', 'single-hinge', 'compound-a', 'contact-5', 'contact-6', 'contact-8',
            'compound-b', 'load-on-ac', 'load-on-ce',
            ...freeBodies.flatMap((parts, i) => ['practice-' + (i + 1), ...parts.map(p => 'forces-' + p), ...parts.map(p => 'forces-' + p)]),
            'independent', 'independent-parts', 'mixed-beam', 'mixed-forces', 'wall-beam', 'wall-forces', 'corner',
        ]);
        assert.equal((html.match(/data-prediction="week01-/g) ?? []).length, 7);
        assert.equal((html.match(/class="book-reading"/g) ?? []).length, 7);
        assert.ok(html.includes('practice-return'), 'Week 01 method links need a return to the question');
        const practice = html.split(/id="reaction-practice-q\d"/).slice(1);
        assert.equal(practice.length, freeBodies.length);
        practice.forEach((question, i) => {
            const panels = question.split('</details>');
            const drawing = panels.find(panel => panel.includes('Free body</summary>'));
            const solution = panels.find(panel => panel.includes('data-solution'));
            assert.ok(solution?.includes('data-balance') && solution.includes('verification'), 'Worked equilibrium and check');
            assert.ok(!solution.includes('All applied forces act vertically'));
            for (const part of freeBodies[i]) {
                const path = 'week01/forces-' + part + '.svg';
                assert.ok(drawing?.includes(path) && solution.includes(path), 'Missing isolated body ' + path);
                assert.ok(!panels[0].includes(path), 'First attempt must conceal ' + path);
            }
        });
        assert.ok(practice[2].includes('Ws_G=W_1(L/2)+W_2(2L/3)') && practice[2].includes('65(L/3)'), 'Centroid and local check');
        assert.ok(practice[2].includes(String.raw`A_x=-\tfrac{125}{6}`) && practice[2].includes('A_y=50'));
        assert.ok(practice[3].includes('M_B+8(4.5)+9(3)') && practice[3].includes('M_B=-63'));
        assert.ok(practice[7].includes('W=10(3)=30'));
        for (const id of ['independent-beam','independent-loading','independent-wall']) {
            assert.ok(html.includes('href="#' + id + '"'), id);
        }
        assert.ok(html.includes('data-displacement="turn"') && html.includes('data-fibres'));
        assert.ok(html.includes(base + 'learn/week-4/#distributed-load'));
        assert.ok(html.includes('week01/single-hinge-stacked.svg'), 'Stacked free bodies on narrow screens');
        for (const [tag, name] of views) assert.match(tag, /alt="[^"]+"/, name);
        assert.ok(html.indexOf('id="beam-equilibrium"') < html.indexOf('id="compound-beam"'));
        for (const label of ['Two rollers', 'Pin and roller', 'Fixed end and roller', 'Three rollers']) {
            assert.ok(html.includes(label), 'Missing support arrangement ' + label);
        }
        assert.ok(!html.includes('<select'), 'Week 01 exposes its choices directly');
        assert.ok(html.includes('data-example') && html.includes('id="roller-contact"'));
        const firstProblem = html.slice(html.indexOf('id="free-bodies"'), html.indexOf('id="equilibrium"'));
        assert.ok(!firstProblem.includes('Stability and static determinacy'));
    }
    if (route === 'learn/week-2/') {
        assert.ok(html.includes('lesson=week02-triangle'));
        assert.ok(html.includes('/week01/joint.svg'));
        for (const view of ['roof-3d','roof-frame','roof'])
            assert.ok(html.includes('/week02/' + view + '.svg'), 'Missing roof view ' + view);
        assert.ok(html.includes('Check the new count'));
        for (const id of ['axial-forces','classification','determinacy','compound-count','zero-force','panel-wall','panel-cross']) {
            assert.ok(html.includes('id="' + id + '"'), 'Missing truss section ' + id);
        }
        assert.ok(html.includes('lesson=zero-force-truss') && html.includes('lesson=week02-cantilever'));
        assert.equal((content.match(/class="book-reading"/g) ?? []).length, 8);
        assert.equal((content.match(/data-prediction="week02-/g) ?? []).length, 8);
        for (const joint of 'abgcfed') assert.ok(html.includes('id="joint-' + joint + '"'));
    }
    if (route === 'learn/week-3/') {
        for (const topic of ['internal', 'body', 'centre', 'curved', 'load', 'roof', 'end']) {
            assert.ok(content.includes('data-prediction="week03-' + topic + '"'));
        }
        for (const centre of ['G', 'B', 'C']) assert.ok(content.includes('data-route-centre="' + centre + '"'));
        assert.ok(content.includes('method=sections#sandbox'));
        const practice = html.split('id="section-practice"')[1].split('<details')[0];
        assert.ok(practice.includes('week02/cantilever.svg') && !practice.includes('section-truss.svg'));
        assert.ok(html.includes('week-2/#joint-g'));
        assert.ok(html.includes('lesson=week02-cantilever') && html.includes('lesson=truss-section'));
        assert.equal((content.match(/class="book-reading"/g) ?? []).length, 8);
        for (const id of ['joint-sequence','moment-centres','inclined-members','joint-and-section','compound-trusses','applications']) {
            assert.ok(html.includes('id="' + id + '"'), 'Missing section ' + id);
        }
    }
    if (route === 'learn/week-3/' || route === 'learn/week-4/') {
        for (const anchor of ['truss-sections', 'section-practice']) {
            assert.equal(html.includes('id="' + anchor + '"'), route === 'learn/week-3/', route + anchor);
        }
        if (route === 'learn/week-4/') assert.ok(html.includes('id="example-2"'), route + 'missing Sandbox return target');
    }
    if (route === 'learn/week-4/') {
        assert.ok(html.includes('id="roller-moment"') && html.includes('lesson=week01-overhang#sandbox'));
        checkBeamNotation(content);
        // Require the actual signed equilibrium check, not just the reaction values.
        const checks = [...content.matchAll(/class="balance-row verification"[^>]*data-balance="M_B"[^>]*>([\s\S]*?)<\/div>/g)];
        for (const substitution of ['8(3)-4(6)', '12(4)-8(6)', '120(6)+90(4)-135(8)']) {
            assert.ok(checks.some(([, row]) => row.includes('\\sum M_B=0') && row.includes(substitution + '=0')),
                'Missing moment check about B for ' + substitution);
        }
        for (const action of ['normal', 'shear', 'moment', 'load']) {
            assert.ok(content.includes('/week04/element-' + action + '.svg'), 'Missing element ' + action);
        }
        assert.equal((content.match(/data-prediction="week04-/g) ?? []).length, 18);
        assert.ok(content.includes(base + 'learn/week-1/#week01-reactions') && content.includes(base + 'learn/week-1/#load-resultants'));
        assert.ok(content.includes('data-resultant') && content.includes('data-arm'));
        assert.equal((content.match(/aria-label="Show shear for /g) ?? []).length, 5);
        for (const action of ['normal', 'shear', 'moment']) await stat('dist/week04/faces-' + action + '.svg');
        assert.ok(content.includes('shape-comparison'), 'Show the diagram shapes alongside the load');
        // The lesson remains usable without access to either textbook.
        const readingNotes = [...content.matchAll(/<aside class="book-reading"[^>]*>([\s\S]*?)<\/aside>/g)];
        assert.equal(readingNotes.length, 9);
        for (const [, note] of readingNotes) {
            assert.match(note, /Main text[\s\S]*Hibbeler[\s\S]*8th[\s\S]*9th[\s\S]*Supporting text[\s\S]*Gere[\s\S]*6th/);
            assert.doesNotMatch(note, /file:|\/Users\/|\.pdf|solution manual/i);
        }
        assert.ok(content.includes('§4.3, Example 4.11, p. 158') && content.includes('§4.3, Example 4.10, p. 158'));
        assert.ok(html.includes('class="figure-viewer"'));
        assert.ok(html.includes('class="figure-zoom"'));
        assert.equal((html.match(/class="case-pager"/g) ?? []).length, 5 + 6 + 8 + 3);
        assert.equal((html.match(/src="[^"]*\/week04\/off-centre\.svg"/g) ?? []).length, 2);
        for (let i = 1; i <= 8; i++) {
            const start = html.indexOf('id="cut-practice-q' + i + '"');
            const question = html.slice(start, html.indexOf('</nav>', start));
            assert.ok(question.indexOf('/week04/') >= 0 && question.indexOf('/week04/') < question.indexOf('<details'),
                'Show the beam before the hint in question ' + i);
            assert.ok(question.includes('data-solution') && question.includes('class="worked-steps"'), 'Solution ' + i);
            if (i > 1) assert.ok(question.includes('href="#cut-practice-q' + (i - 1) + '"'));
            if (i < 8) assert.ok(question.includes('href="#cut-practice-q' + (i + 1) + '"'));
            assert.ok(question.includes('data-balance="F_y"') && /data-balance="M_(cut|C|D)"/.test(question),
                'State force and moment equilibrium at the cut in question ' + i);
            assert.match(question, /Free body<\/summary>[\s\S]*?week04\/[\w-]+\.svg[\s\S]*?data-solution/);
            if (i === 5) assert.ok(question.includes('M(C)=-3.75'));
        }
        assert.ok(html.includes('aria-controls="chapter-list"'));
        assert.equal((html.match(/class="lesson-section"/g) ?? []).length, 9);
        const plots = html.match(/class="plot-controls"/g) ?? [];
        assert.ok(plots.length > 0);
        assert.equal((html.match(/name="plot-side"/g) ?? []).length, plots.length * 2);
        assert.ok(!html.includes('<select'), 'Both plotting conventions should be visible');
        assert.ok(html.includes('id="compare-loads"'));
        assert.equal((html.match(/class="small comparison-reading"/g) ?? []).length, 2);
        assert.ok(html.includes('data-other="18\\,\\mathrm{kN}\\text{ at }1.5\\,\\mathrm{m}"'));
        const sections = [...html.matchAll(/<img\b[^>]*src="[^"]*\/week04\/([^"]+)\.svg"[^>]*>/g)];
        assert.equal(new Set(sections.map(match => match[1])).size, 52, 'Week 4 beam views');
        for (const [image, name] of sections) assert.match(image, /alt="[^"]+"/, name);
        const lessonMarkup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
        assert.equal(lessonMarkup.match(/\$[^$<>]+\$/)?.[0], undefined, 'Week 4 inline maths must be typeset');
        // The solved diagrams can be correct even when the beam sketch omits a force.
        assert.equal((html.match(/class="addition"/g) ?? []).length, 13, 'Week 4 component comparisons');
        for (const anchor of ['practice-e', 'practice-f', 'interchanged']) {
            const start = html.indexOf('id="' + anchor + '"');
            assert.ok(start >= 0);
            const plot = html.slice(start, html.indexOf('</figure>', start));
            const [individual, combined] = plot.split('class="columns total"');
            for (const part of [individual, combined]) {
                assert.deepEqual([...part.matchAll(/data-point-load="([^"]+)"/g)].map(match => match[1]), ['P1', 'P2'], anchor);
            }
        }
        assert.ok(html.includes('data-applied-couple="M1"'));
        assert.equal([...html.matchAll(/<rect\b[^>]*\bdata-shear-area\b/g)].length, 2);
    }
    for (const match of html.matchAll(/(?:href|src|srcset)="([^"]+)"/g)) {
        const url = new URL(match[1].replaceAll('&amp;', '&'), `https://lesson.invalid${base}${route}`);
        if (url.origin !== 'https://lesson.invalid') continue;
        assert.ok(url.pathname.startsWith(base), `${route}: link escapes deployment base: ${url.pathname}`);
        const relative = decodeURIComponent(url.pathname.slice(base.length));
        if (relative.startsWith('course/') && relative.endsWith('.svg')) courseViews.add(relative.slice(7,-4));
        const target = `dist/${relative}${relative.endsWith('/') || relative === '' ? 'index.html' : ''}`;
        assert.ok((await stat(target)).isFile(), `${route}: missing ${target}`);
        references++;
    }
}
const source = await readFile('figures/course/models.tex','utf8');
const declared = [...source.matchAll(/^\\begin\{courseview\}\{([a-z0-9-]+)\}/gm)].map(match => match[1]);
assert.equal(declared.length, new Set(declared).size, 'Each TikZ view has a unique name');
assert.deepEqual([...courseViews].sort(), declared.sort(), 'Static teaching figures must match the course TikZ views');
console.log(`Checked ${routes.length} Course and Practice routes and ${references} local links/assets at base ${base}`);
