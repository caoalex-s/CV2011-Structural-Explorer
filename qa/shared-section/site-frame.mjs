// Pass the Playwright module URL and local preview root.
import assert from 'node:assert/strict';

const [moduleUrl, base] = process.argv.slice(2);
const { chromium } = await import(moduleUrl);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });

async function pageFrame(page, path, active) {
    await page.goto(new URL(path, base).href);
    await page.locator('.learn-header, .new-drawing').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    const header = page.locator('.site-header');
    assert.equal(await header.locator('[aria-current=page]').innerText(), active);
    assert.equal(await header.locator('nav [aria-current=page]').count(), 1);
    const sizes = {};
    for (const width of [320, 390, 600, 755, 768, 1280, 1600]) {
        await page.setViewportSize({width, height: 850});
        sizes[width] = await page.evaluate(() => {
            const selector = '.site-header,.site-title,.site-header nav :is(a,button),.site-footer,.site-footer span';
            return Array.from(document.querySelectorAll(selector), element => {
                const box = element.getBoundingClientRect();
                const style = getComputedStyle(element);
                return [element.innerText.trim(), box.x, box.width, box.height, style.fontFamily, style.fontSize, style.fontWeight];
            });
        });
    }
    return sizes;
}

try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const course = await pageFrame(page, 'learn/', 'Course');
    assert.deepEqual(await pageFrame(page, 'practice/', 'Practice'), course);
    for (const week of [1, 2, 3, 4]) {
        assert.deepEqual(await pageFrame(page, 'learn/week-' + week + '/', 'Course'), course);
    }
    assert.deepEqual(await pageFrame(page, '?exercise=ideal-planar-truss#sandbox', 'Sandbox'), course);
    assert.deepEqual(await pageFrame(page, '#sandbox', 'Sandbox'), course);
    console.log('Course and Sandbox headers and footers match at seven widths.');

    const examples = page.getByRole('button', {name: 'Examples', exact: true});
    await examples.click();
    await page.locator('[data-preset=frame]').click();
    const corner = page.locator('#canvas [data-joint-symbol=rigid][data-id=B]');
    const hit = corner.locator('.node-hit');
    await hit.waitFor();
    await page.mouse.move(0, 0);
    assert.equal(await corner.locator('circle:not(.node-hit)').count(), 0);
    assert.equal(await hit.evaluate(e => getComputedStyle(e).stroke), 'none');
    await hit.hover();
    assert.notEqual(await hit.evaluate(e => getComputedStyle(e).stroke), 'none');
    await hit.click();
    await page.mouse.move(0, 0);
    assert.ok(await corner.locator('.node-hit.selected').isVisible());
    await examples.click();
    await page.locator('[data-preset=hinge]').click();
    await page.locator('#canvas [data-joint-symbol=pinned] circle[fill=white]').waitFor();
    console.log('Checked rigid joint hover, selection and open hinge symbol.');
} finally {
    await browser.close();
}
