// Pass the Playwright module URL and local preview root. Use the lesson link
// itself so a missing or stale cut in the outgoing URL also fails the test.
import assert from 'node:assert/strict';

const [moduleUrl, base] = process.argv.slice(2);
const { chromium } = await import(moduleUrl);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const selectedStyle = locator => locator.evaluate(element => {
    const style = getComputedStyle(element);
    return [style.backgroundColor, style.color, style.borderColor, style.fontFamily];
});

try {
    for (const width of [320, 390, 1280]) {
        const page = await browser.newPage({ viewport: { width, height: 880 } });
        page.setDefaultTimeout(5000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(new URL('learn/week-4/', base).href);
        const figure = page.locator('#internal-actions [data-beam="week04-midspan"]');
        const slider = figure.locator('input[type=range]');
        await slider.waitFor();
        const moment = figure.locator('[data-response=M]');
        assert.ok(await figure.locator('input[value=compression]').isChecked());
        assert.equal(await figure.locator('[data-ordinates=V] circle:visible').count(), 2);
        assert.equal(await moment.locator('circle:visible').count(), 1);
        assert.equal(await moment.getAttribute('transform'), 'scale(1 1)');

        for (let step = 0; step < 10; step++) await slider.press('ArrowLeft');
        assert.equal(await slider.getAttribute('aria-valuetext'), '2 m');
        assert.equal(await figure.locator('[data-ordinates=V] circle:visible').count(), 1);
        const tension = figure.locator('input[value=tension] + span');
        await tension.click();
        assert.equal(await moment.getAttribute('transform'), 'scale(1 -1)');
        const style = await selectedStyle(tension);
        await page.locator('#internal-actions a[href*="week04-midspan"]').first().click();
        await page.locator('[data-activity=analyse]').click();
        assert.equal(await page.locator('#moment-side').inputValue(), 'tension');
        assert.deepEqual(await selectedStyle(page.locator('#moment-side + .choice-strip [aria-checked=true]')), style);
        assert.match(await page.locator('#section-distance annotation').first().textContent(), /^x = 2\\,/);
        assert.equal(await page.locator('.beam-plots .cut-ordinate:visible').count(), 2);
        assert.equal(await page.locator('.workspace-actions .command-icon:visible').count(), 2);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

        await page.locator('.lesson-return').first().click();
        await page.waitForSelector('#internal-actions input[aria-valuetext="2 m"]');
        assert.ok(await figure.locator('input[value=tension]').isChecked());
        assert.deepEqual(errors, []);
        await page.close();
        console.log('Checked the Week 04 cut, plot orientation and return at', width);
    }
} finally {
    await browser.close();
}
