// Open the Week 04 entries from the actual Sandbox picker. Supply Playwright
// and the local preview root as for chapter-navigation.mjs.
import assert from 'node:assert/strict';

const [moduleUrl, root] = process.argv.slice(2);
const { chromium } = await import(moduleUrl);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(new URL('#sandbox', root).href);
    const group = page.locator('select[name=example] optgroup[label^="Week 4 "]');
    await group.waitFor({ state: 'attached' });
    const examples = await group.locator('option').evaluateAll(options => options.map(option => option.value));
    assert.equal(examples.length, 23);
    const panel = page.locator('#sandbox-worked-methods');
    const picker = panel.locator('[name=portion]');
    const body = page.locator('#section-fbd');
    const output = panel.locator('[data-method-output]');

    async function checkCut() {
        const portion = await picker.inputValue();
        assert.equal(await body.getAttribute('data-portion'), portion);
        const label = (await picker.locator('option:checked').textContent()).split(' ')[0].toLowerCase();
        await panel.locator('form > button').click();
        const selection = await output.textContent();
        assert.ok(selection.includes('Keep the ' + label + ' portion'), page.url());
        const values = await page.locator('#section-free-body .fbd-values annotation').allTextContents();
        const equations = await output.locator('annotation').allTextContents();
        // The last equation for each action is the combined check in superposition.
        for (const value of values) {
            const formatted = value.replaceAll(' ', '');
            const result = equations.filter(line => line.startsWith(formatted[0] + '=')).at(-1);
            assert.equal(result, formatted, page.url() + ' ' + portion + ' ' + formatted);
        }
        return values;
    }

    for (const width of [390, 1240]) {
        await page.setViewportSize({ width, height: 844 });
        let swaps = 0;
        for (const query of examples) {
            await page.goto(new URL(query, root).href);
            await page.click('#sandbox-solution-action');
            const initial = await checkCut();
            if (await picker.isEnabled()) {
                await picker.selectOption(await picker.inputValue() === 'start' ? 'end' : 'start');
                assert.equal(await output.textContent(), '');
                assert.deepEqual(await checkCut(), initial);
                swaps++;
            }
        }
        assert.equal(swaps, 19);
        console.log(width, examples.length, 'starting cuts,', swaps, 'changes of retained segment');
    }
    assert.deepEqual(errors, []);
} finally {
    await browser.close();
}
