// Check the actual static artifact, including deployment under a Pages subpath.
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';

const base = process.env.EXPLORER_BASE || '/';
let references = 0;
const courseViews = new Set();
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
    if (route === 'learn/week-1/' || route === 'learn/week-2/') {
        const anchors = route === 'learn/week-1/' ? ['idealisation', 'free-bodies', 'equilibrium', 'stability', 'beam-equilibrium', 'compound-beam', 'extensions', 'example-1']
            : ['truss-introduction', 'truss-stability', 'method-of-joints'];
        for (const anchor of anchors) assert.ok(html.includes('id="' + anchor + '"'), route + anchor);
        assert.ok(!html.includes('learn/week-0/'));
    }
    if (route === 'learn/week-1/' || route === 'learn/week-4/') {
        const tutorial = route === 'learn/week-1/' ? '01' : '05';
        const ids = new Set(Array.from(html.matchAll(/\bid="([^"]+)"/g), match => match[1]));
        for (const match of html.matchAll(/href="#([^"]+)"/g)) {
            assert.ok(ids.has(match[1]), route + ' missing target ' + match[1]);
        }
        for (let question = 1; question <= 8; question++) {
            const anchor = 'tutorial-' + tutorial + '-q' + question;
            assert.ok(ids.has(anchor), 'Missing ' + anchor);
        }
    }
    if (route === 'learn/week-1/') {
        assert.ok(html.includes('id="overhang-practice"'));
        assert.ok(html.includes(base + 'learn/week-4/#roller-moment'));
        const cases = [...html.matchAll(/\bid="(week01-[a-z-]+)"/g)].map(match => match[1]);
        assert.equal(new Set(cases).size, 19);
        for (const id of cases) assert.ok(html.includes('lesson=' + id + '#sandbox'), id);
        assert.equal([...html.matchAll(/<g data-motion\b/g)].length, 4);
        assert.ok(!html.includes('id="truss-introduction"'));
        assert.ok(!html.includes('exercise=ideal-planar-truss'));
        const views = [...html.matchAll(/<img\b[^>]*\/week01\/([^"]+)\.svg"[^>]*>/g)];
        assert.deepEqual(views.map(match => match[1]), ['bracket', 'rigid', 'hinge', 'two-rollers',
            'pin-roller', 'propped', 'three-rollers', 'six-metre', 'overhang', 'eight-metre',
            'single-hinge', 'compound-a', 'compound-b', 'load-on-ac', 'load-on-ce', 'corner']);
        assert.ok(html.includes('week01/single-hinge-stacked.svg'), 'Stacked free bodies on narrow screens');
        for (const [tag, name] of views) assert.match(tag, /alt="[^"]+"/, name);
        assert.ok(html.indexOf('id="beam-equilibrium"') < html.indexOf('id="compound-beam"'));
        const options = [...html.matchAll(/<option value="week01-[^"]+"[^>]*>3\(([a-d])\)/g)];
        assert.equal(options.map(match => match[1]).join(''), 'abcd');
        const firstProblem = html.slice(html.indexOf('id="free-bodies"'), html.indexOf('id="equilibrium"'));
        assert.ok(!firstProblem.includes('Stability and static determinacy'));
    }
    if (route === 'learn/week-2/') {
        assert.ok(html.includes('lesson=week02-triangle'));
        assert.ok(html.includes('/week01/joint.svg'));
        assert.ok(html.includes('Check the new count'));
    }
    if (route === 'learn/week-3/' || route === 'learn/week-4/') {
        for (const anchor of ['truss-sections', 'tutorial-04']) {
            assert.equal(html.includes('id="' + anchor + '"'), route === 'learn/week-3/', route + anchor);
        }
        assert.ok(html.includes('id="example-2"'), route + 'missing Sandbox return target');
    }
    if (route === 'learn/week-4/') {
        assert.ok(html.includes('id="roller-moment"') && html.includes('lesson=week01-overhang#sandbox'));
        assert.ok(html.includes('id="compare-loads"') && html.includes('comparison-reading'));
        const sections = [...html.matchAll(/<img\b[^>]*src="[^"]*\/week04\/([^"]+)\.svg"[^>]*>/g)];
        assert.equal(new Set(sections.map(match => match[1])).size, 9, 'Week 4 beam views');
        for (const [image, name] of sections) assert.match(image, /alt="[^"]+"/, name);
        const lessonMarkup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
        assert.equal(lessonMarkup.match(/\$[^$<>]+\$/)?.[0], undefined, 'Week 4 inline maths must be typeset');
        // The solved diagrams can be correct even when the beam sketch omits a force.
        for (const anchor of ['practice-e', 'practice-f']) {
            const start = html.indexOf('id="' + anchor + '"');
            assert.ok(start >= 0);
            const plot = html.slice(start, html.indexOf('</figure>', start));
            assert.equal([...plot.matchAll(/data-point-load=/g)].length, 2, anchor);
            assert.ok(plot.includes('data-point-load="P2"'), anchor);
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
console.log(`Checked ${routes.length} Learn routes and ${references} local links/assets at base ${base}`);
