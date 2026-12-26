// Run with the Playwright module URL and the local preview root.
import assert from 'node:assert/strict';

const [moduleUrl, base] = process.argv.slice(2);
const { chromium } = await import(moduleUrl);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
    for (const width of [390, 1280]) {
        const touch = width === 390;
        const page = await browser.newPage({ viewport: { width, height: 800 }, hasTouch: touch });
        page.setDefaultTimeout(4000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const visit = path => page.goto(new URL(path, base).href);
        const button = name => page.getByRole('button', { name, exact: true });
        const dialog = page.locator('dialog[open]');
        const press = (x, y) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
        async function dismiss() {
            await dialog.waitFor();
            await press(3, 4);
            await dialog.waitFor({ state: 'hidden' });
        }

        await visit('#sandbox');
        await button('Examples').click();
        await dialog.getByText('Week 02', { exact: true }).click();
        const box = await dialog.boundingBox();
        // Padding belongs to the dialog. A drag out of it is not a backdrop click.
        await press(box.x + 4, box.y + 12);
        await page.mouse.move(box.x + 4, box.y + 12);
        await page.mouse.down();
        await page.mouse.move(3, 4, { steps: 5 });
        await page.mouse.up();
        assert.ok(await dialog.isVisible());
        await dialog.locator('.gallery-content').hover();
        await page.mouse.wheel(0, 220);
        await dismiss();
        assert.ok(await button('Examples').evaluate(node => document.activeElement === node));

        await button('Workspace').click();
        await dismiss();
        for (const command of ['#help-button', '#settings-button']) {
            await button('Workspace').click();
            await dialog.locator(command).click();
            if (command === '#settings-button') await dialog.locator('#course-id').fill('unsaved');
            await dismiss();
        }
        assert.notEqual(await page.evaluate(() => localStorage.getItem('cv2011-id')), 'unsaved');

        await visit('?exercise=ideal-planar-truss&lesson=week02-cantilever&case=independent-cantilever#sandbox');
        await button('Examples').click();
        await dismiss();
        await page.locator('[data-activity=solve]').click();
        await page.locator('.method-summary button').click();
        await dialog.locator('[role=radio]:visible').first().waitFor();
        await dismiss();

        await visit('learn/week-4/');
        const figure = page.locator('#internal-actions [data-beam="week04-midspan"]');
        await figure.locator('.enlarge').click();
        await dialog.locator('.figure-zoom').click();
        await dismiss();
        await figure.waitFor();
        await figure.locator('.enlarge').click();
        await page.keyboard.press('Escape');
        await figure.waitFor();
        assert.deepEqual(errors, []);
        console.log('Checked dialog dismissal and figure restoration at', width);
        await page.close();
    }
} finally {
    await browser.close();
}
