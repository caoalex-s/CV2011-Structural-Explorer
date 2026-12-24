// Synthetic browser check. Run with the Playwright module URL and installation root.
import assert from 'node:assert/strict';
const [moduleUrl, base] = process.argv.slice(2);
const { chromium } = await import(moduleUrl);

// Each case gives a result computed from the free body and a common mistake.
const examples = [
    [
        ['independent-beam', (12 * 2 + 4 * 6) / 4, 6],
        ['independent-loading', (9 * 2 + 8 * 4.5) / 6, 7.5],
        ['independent-wall', -8 * 3, 0],
    ],
    [
        ['independent-lateral', -6 * 5 / 4, 7.5],
        ['independent-panel', 4 * 5 / 4, 4],
        ['independent-bracing', 13 + 3, 13],
        ['independent-capacity', 5 * 8 / 5, 10],
    ],
    [
        ['independent-cantilever', -(2 * 4 + 1 * 2) / 2, -4],
        ['independent-roof', (7.5 - 6) * 5 / 4, 1.5],
        ['independent-warren', (18 - 16) * Math.sqrt(13) / 3, 2],
        ['independent-range', 3 * 12 - 12, 12],
    ],
    [
        ['transfer-point', 10 - 16, 10],
        ['transfer-cantilever', 4 - 6 / 2, 2.5],
        ['transfer-mixed', 14 / 4, 4],
    ],
];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    for (const [index, tasks] of examples.entries()) {
        const week = index + 1;
        await page.goto(new URL('learn/week-' + week + '/', base).href);
        await page.evaluate(() => document.fonts.ready);
        assert.equal(await page.locator('[data-calculation]').count(), tasks.length);
        assert.equal(await page.locator('.katex-error').count(), 0);
        for (const width of [1280, 390, 320]) {
            await page.setViewportSize({ width, height: 844 });
            for (const [id, expected, mistake] of tasks) {
                await page.evaluate(anchor => location.hash = anchor, id);
                const task = page.locator('#' + id);
                const form = task.locator('[data-calculation]');
                await task.waitFor();
                assert.equal(await form.isVisible(), false, id + ' reveals the quantity to check');
                await task.getByRole('button', { name: 'Cross-check', exact: true }).click();
                await form.waitFor();
                const field = form.locator('input');
                for (const [value, response] of [['?', 3], [999, 2], [mistake, 1], [expected.toFixed(2), 0]]) {
                    await field.fill(String(value).replace('-', '−'));
                    assert.equal(await form.locator('p:visible').count(), 0);
                    await field.press('Enter');
                    assert.ok(await form.locator('p').nth(response).isVisible(), id + ' with ' + value);
                }
                const solution = task.locator('details[data-solution]');
                assert.equal(await solution.evaluate(el => el.open), false);
                const reveal = task.locator('button[aria-controls="' + await solution.getAttribute('id') + '"]');
                await reveal.click();
                assert.equal(await solution.evaluate(el => el.open), true);
                const overflow = await task.evaluate(article => {
                    const issues = [...article.querySelectorAll('.balance-row .equation')].filter(node =>
                        node.clientWidth && node.scrollWidth > node.clientWidth + 4);
                    return issues.map(node => node.querySelector('annotation')?.textContent);
                });
                if (overflow.length) errors.push({ width, id, overflow });
                assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id);
                await reveal.click();
                await task.locator('[data-clear]').click();
                assert.equal(await field.inputValue(), '');
                assert.equal(await form.locator('p:visible').count(), 0);
            }
        }
        console.log('Checked Week', week, 'at three widths.');
    }
    assert.deepEqual(errors, []);
} finally {
    await browser.close();
}
