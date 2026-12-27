// Run with the Playwright module URL and the local installation root.
import assert from 'node:assert/strict';

const [moduleUrl, base] = process.argv.slice(2);
const { chromium } = await import(moduleUrl);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
    const page = await browser.newPage();
    const lesson = new URL('learn/week-4/#superposition', base);
    const example = page.locator('#uniform-and-tip');
    const cut = example.locator('input[type=range]').first();
    const solution = page.locator('#sandbox-worked-methods');
    await page.goto(lesson.href);
    await example.locator('details[data-solution] summary').first().click();
    await example.locator('[data-prediction] button').first().click();

    // Reuse the same tab. A previous visit stores a separate view for each
    // load case, which must not override a fresh cut sent by the lesson.
    for (const [name, tenths, moment] of [
        ['superposition', 20, -11],
        ['distributed', 13, -8.67],
        ['tip', 13, -13.6],
        ['superposition', 13, -22.27],
    ]) {
        await cut.evaluate((input, value) => {
            input.value = value;
            input.dispatchEvent(new Event('input'));
        }, String(tenths));
        await example.locator('a[href*="lesson=week04-' + name + '"]').click();
        await page.locator('#sandbox-solution-action').click();
        await solution.locator('form > button').click();
        const equations = await solution.locator('annotation').allTextContents();
        assert.ok(equations.some(tex => tex.startsWith('M=' + moment + '\\,')), name + ' at ' + tenths / 10);
        await page.locator('a.lesson-return').first().click();
        await page.waitForURL(lesson.href);
        assert.equal(await cut.inputValue(), String(tenths));
        assert.equal(await example.locator('[data-prediction] button').first().getAttribute('aria-pressed'), 'true');
    }
    await page.goto(new URL('learn/', base).href);
    await page.locator('.resume-link').click();
    await page.waitForURL(lesson.href);
    assert.equal(await cut.inputValue(), '13');

    // A page reload is distinct from following a new link.
    await example.locator('a[href*="lesson=week04-superposition"]').click();
    const grip = page.locator('#sandbox-cut-grip');
    await grip.waitFor({ state: 'attached' });
    assert.equal(await page.locator('#moment-side').isVisible(), false);
    await page.locator('#lesson-results').click();
    assert.equal(await page.locator('#moment-side').inputValue(), 'compression');
    await page.locator('#moment-side + .workspace-choices [data-value=tension]').click();
    await page.reload();
    await grip.waitFor({ state: 'attached' });
    assert.equal(await page.locator('#moment-side').isVisible(), false);
    await page.locator('#lesson-results').click();
    assert.equal(await page.locator('#moment-side').inputValue(), 'tension');
    console.log('Verified fresh cuts, individual and combined moments, lesson return and reload.');
} finally {
    await browser.close();
}
