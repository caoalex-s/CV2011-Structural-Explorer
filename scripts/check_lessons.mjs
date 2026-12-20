// Check the actual static artifact, including deployment under a Pages subpath.
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';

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
const weekRoutes = Array.from({ length: 13 }, (_, index) => 'learn/week-' + (index + 1) + '/');
const routes = ['learn/', 'learn/beam-basics/', ...weekRoutes];
for (const route of routes) {
    const html = await readFile(`dist/${route}index.html`, 'utf8');
    assert.ok(html.includes('<h1'), `${route}: missing heading`);
    assert.ok(!/class="(?:math-error|katex-error)/.test(html), `${route}: equation rendering error`);
    if (route === 'learn/') {
        for (const weekRoute of weekRoutes) assert.ok(html.includes('href="' + base + weekRoute + '"'), weekRoute);
    } else if (weekRoutes.includes(route)) {
        assert.ok(/<summary\b[^>]*>Show worked solution<\/summary>/.test(html), `${route}: missing worked solution`);
    }
    if (route === 'learn/week-3/') {
        assert.ok(html.includes('id="example-3"') && html.includes('lesson=truss-section'));
    }
    if (route === 'learn/week-4/') {
        const content = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
        assert.doesNotMatch(content, /\b(?:worksheets?|tutorials?|lecture notes|lectures? \d+|problems? \d+)\b/i);
        const ids = new Set(Array.from(html.matchAll(/\bid="([^"]+)"/g), match => match[1]));
        for (const match of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(match[1]), 'Missing target ' + match[1]);
        assert.ok(html.includes('id="roller-moment"') && html.includes('lesson=week01-overhang#sandbox'));
        assert.equal((html.match(/class="chapter-group"/g) ?? []).length, 3);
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
        assert.equal((content.match(/data-prediction="week04-/g) ?? []).length, 15);
        assert.equal((content.match(/<article data-transfer/g) ?? []).length, 3);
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
        assert.equal((html.match(/class="case-pager"/g) ?? []).length, 5 + 6 + 8);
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
        assert.equal((content.match(/name="plot-side"/g) ?? []).length, plots.length * 2);
        assert.ok(!html.includes('<select'), 'Both plotting conventions should be visible');
        assert.ok(html.includes('id="compare-loads"'));
        assert.equal((html.match(/class="small comparison-reading"/g) ?? []).length, 2);
        assert.ok(html.includes('data-other="18\\,\\mathrm{kN}\\text{ at }1.5\\,\\mathrm{m}"'));
        const sections = [...html.matchAll(/<img\b[^>]*src="[^"]*\/week04\/([^"]+)\.svg"[^>]*>/g)];
        assert.equal(new Set(sections.map(match => match[1])).size, 49, 'Week 4 beam views');
        for (const [image, name] of sections) assert.match(image, /alt="[^"]+"/, name);
        assert.equal(content.match(/\$[^$<>]+\$/)?.[0], undefined, 'Week 4 inline maths must be typeset');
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
    for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
        const url = new URL(match[1].replaceAll('&amp;', '&'), `https://lesson.invalid${base}${route}`);
        if (url.origin !== 'https://lesson.invalid') continue;
        assert.ok(url.pathname.startsWith(base), `${route}: link escapes deployment base: ${url.pathname}`);
        const relative = decodeURIComponent(url.pathname.slice(base.length));
        const target = `dist/${relative}${relative.endsWith('/') || relative === '' ? 'index.html' : ''}`;
        assert.ok((await stat(target)).isFile(), `${route}: missing ${target}`);
        references++;
    }
}
console.log(`Checked ${routes.length} Learn routes and ${references} local links/assets at base ${base}`);
