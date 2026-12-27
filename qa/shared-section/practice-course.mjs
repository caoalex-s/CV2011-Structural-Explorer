// Follow each problem into its actual lesson, including nested examples.
import assert from 'node:assert/strict';
const [moduleUrl,base]=process.argv.slice(2);
const {chromium}=await import(moduleUrl);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
const root=new URL('practice/',base);
try {
    for (const width of [320,1280]) {
        const page=await browser.newPage({viewport:{width,height:820}});
        const errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        page.setDefaultTimeout(12000);
        await page.goto(root.href);
        const rows=await page.locator('.bank-list li').evaluateAll(items=>items.map(row=>({
            url:row.querySelector('a').href,
            week:row.dataset.week,
            level:row.dataset.assessment,
            number:row.querySelector('.problem-number').textContent,
        })));
        assert.equal(rows.length,15);
        for (const {url,week,level,number} of rows) {
            const hash='#'+(width===320?week:level);
            await page.goto(url+hash);
            assert.equal(await page.locator('h1 .problem-number').innerText(),number);
            assert.ok(await page.locator('.bank-pager').first().evaluate(nav=>nav.scrollWidth<=nav.clientWidth),number);
            await page.locator('[data-course]').click();
            await page.locator('.practice-return:visible').waitFor();
            const link=page.locator('.lesson-section:not([hidden]) .section-practice-link');
            await link.waitFor();
            assert.equal(await link.evaluate(a=>a.href),url+hash,number);
            assert.equal(await page.locator('.practice-return:visible').evaluate(a=>a.href),url+hash,number);
            assert.equal(await page.locator('.site-header a[href$="practice/'+hash+'"]').count(),1);
            await page.locator(width===320?'.practice-return':'.lesson-section:not([hidden]) .section-practice-link').click();
            await page.waitForURL(url+hash);
            assert.equal(await page.locator('[data-back]').first().evaluate(a=>a.href),root.href+hash);
        }
        assert.deepEqual(errors,[]);
        console.log('Verified all 15 Course round trips at '+width);
        await page.close();
    }
} finally {
    await browser.close();
}
