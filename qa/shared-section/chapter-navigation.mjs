// Usage follows course-study.mjs. All requests stay on the local build.
import assert from 'node:assert/strict';

const [moduleUrl, base] = process.argv.slice(2);
const { chromium } = await import(moduleUrl);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const errors = [];
try {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => errors.push(error.message));
    const menu = page.locator('.chapter-toggle');
    const practice = page.locator('.practice-nav a');
    const questions = page.locator('.practice-study .case-picker a');
    for (const week of [1, 2, 3, 4]) {
        await page.goto(new URL('learn/week-' + week + '/', base).href);
        await page.evaluate(() => document.fonts.ready);
        const chapters = await page.locator('#chapter-list a').evaluateAll(links => links.map(link => link.hash));
        assert.equal(chapters.length, [7, 8, 8, 9][week - 1]);
        for (const width of [320, 390, 768, 1024, 1440]) {
            await page.setViewportSize({width, height: width < 768 ? 740 : 830});
            for (const [index, hash] of chapters.entries()) {
                await page.evaluate(anchor => location.hash = anchor, hash);
                await page.locator(hash).waitFor();
                const issues = await page.evaluate(({index, hash, narrow}) => {
                    const result = [];
                    const active = document.querySelector('.lesson-section:not([hidden])');
                    const links = [...document.querySelectorAll('#chapter-list a')];
                    if (links[index].getAttribute('aria-current') !== 'step') result.push('section marker');
                    if (document.querySelectorAll('.lesson-section:not([hidden])').length !== 1) result.push('visible chapters');
                    if (document.querySelector('.reading-link').hash !== '#' + active.querySelector('.book-reading').id)
                        result.push('reading link');
                    if (document.documentElement.scrollWidth > innerWidth + 1) result.push('page width');
                    if (narrow) {
                        const steps = [...document.querySelectorAll('.chapter-step')];
                        const pager = [...document.querySelectorAll('.next-actions a')];
                        if (steps.some((step, i) => step.href !== pager[i].href)) result.push('prev/next');
                        const top = active.getBoundingClientRect().top;
                        const toggle = document.querySelector('.chapter-toggle');
                        toggle.click();
                        if (top !== active.getBoundingClientRect().top) result.push('menu moved page');
                        const bounds = links[index].getBoundingClientRect();
                        if (bounds.bottom > innerHeight || bounds.top < toggle.getBoundingClientRect().bottom - 1)
                            result.push('current menu entry');
                        toggle.click();
                    }
                    return result.map(issue => [innerWidth, hash, issue]);
                }, {index, hash, narrow:width < 761});
                errors.push(...issues);
            }
            // Choose a question, switch sets, then consult its method and return.
            await practice.first().click();
            await questions.nth(4).click();
            const selected = await questions.nth(4).getAttribute('href');
            const question = page.locator(selected);
            await question.waitFor();
            await practice.nth(1).click();
            await page.locator('#transfer').waitFor();
            const heading = page.locator('.lesson-section:visible > h2');
            if (width >= 761) assert.ok((await heading.boundingBox()).y >= 0, 'practice heading is clipped');
            else assert.ok((await practice.first().boundingBox()).y >= (await menu.boundingBox()).height - 1,
                'practice choices are hidden by the chapter controls');
            const second = page.locator('#transfer .case-picker a').nth(1);
            await second.click();
            await page.locator(await second.getAttribute('href')).waitFor();
            if (week === 1 || week === 4) {
                await practice.nth(2).click();
                await page.locator('#further').waitFor();
            }
            await practice.first().click();
            await question.waitFor();
            await question.locator('.study-actions a').first().click();
            const back = page.locator('.practice-return');
            await back.waitFor();
            assert.equal(await back.getAttribute('href'), selected);
            await back.click();
            await question.waitFor();
            if (width < 761) {
                await menu.click();
                await page.keyboard.press('Escape');
                assert.equal(await menu.getAttribute('aria-expanded'), 'false');
                await page.locator('.chapter-step.previous').click();
                await page.locator(chapters.at(-2)).waitFor();
                await page.locator('.chapter-step.next').click();
                await question.waitFor();
            }
        }
        console.log('Week', week, 'checked at five widths');
    }
    assert.deepEqual(errors, []);
} finally {
    await browser.close();
}
