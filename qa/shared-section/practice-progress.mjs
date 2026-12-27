// Exercise the student-facing controls. Each browser context is disposable.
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
        const visit=path=>page.goto(new URL(path,root).href);
        const field=i=>page.locator('.entry input[type=text]').nth(i);
        const check=()=>page.locator('#attempt [type=submit]').click();
        const reset=()=>page.locator('#attempt [type=reset]').click();
        const solution=()=>page.locator('[aria-controls=solution]').click();
        const status=()=>page.locator('.part-progress').textContent();
        const resume=page.locator('.continue-practice');
        const layout=async()=>{
            await page.evaluate(()=>document.fonts.ready);
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),page.url());
            assert.equal(await page.locator('.math-error,.katex-error').count(),0);
        };
        // Reading alone never earns progress. A draft survives a round trip,
        // including the selected set and each field's check state.
        await visit('t3/#week-3');
        await solution();
        await visit('#week-3');
        assert.ok(await resume.isHidden());
        assert.equal(await page.locator('[data-id=t3]').getAttribute('data-state'),'new');
        await visit('t3/#week-3');
        await reset();
        await field(0).fill('10');
        await field(1).fill('8');
        await check();
        await field(2).fill('40/3');
        await page.locator('[data-back]').first().click();
        assert.match(await resume.innerText(),/3\.1 Upper chord \(b\)/);
        await page.locator('[data-filter=exam]').click();
        await resume.waitFor({state:'hidden'});
        await page.locator('[data-filter=all]').click();
        await resume.click();
        await page.locator('#part-2:focus').waitFor();
        assert.equal(new URL(page.url()).hash,'#week-3');
        assert.equal(await page.evaluate(()=>document.activeElement.id),'part-2');
        assert.equal(await field(2).inputValue(),'40/3');
        assert.equal(await page.locator('[data-correct=true]').count(),2);
        assert.equal(await page.locator('.entry-tip:visible').count(),0);
        await check();
        assert.equal(await page.locator('.member-signs:visible').count(),1);
        await layout();
        await field(2).fill('-40/3');
        await check();
        assert.match(await status(),/2 of 3/);
        await page.locator('[data-review]').check();
        assert.match(await status(),/Completed · After feedback/);
        await solution();
        await page.reload();
        assert.match(await status(),/Completed · After feedback/);
        assert.ok(await page.locator('#solution').isHidden());
        assert.ok(await page.locator('[data-review]').isChecked());
        await field(2).fill('-13.33');
        assert.match(await status(),/2 of 3/);
        await check();
        assert.match(await status(),/Completed · After viewing the solution/);
        await visit('');
        assert.equal(await page.locator('[data-id=t3]').getAttribute('data-state'),'complete');
        assert.ok(await resume.isHidden());

        // Radio choices, invalid fractions and completed answers written before help.
        await visit('s1/#quiz');
        for (const [i,value] of ['3','3','4','4'].entries()) await field(i).fill(value);
        await page.locator('.entry input[type=radio]').last().check();
        await page.reload();
        assert.ok(await page.locator('.entry input[type=radio]').last().isChecked());
        await solution();
        await check();
        assert.match(await status(),/Completed · Without help/);
        await reset();
        await page.reload();
        assert.ok(await page.locator('.part-progress').isHidden());
        assert.equal(await field(0).inputValue(),'');
        assert.equal(await page.locator('input:checked').count(),0);
        await visit('l2/');
        await field(0).fill('1/0');
        await check();
        assert.match(await page.locator('.entry-tip:visible').innerText(),/denominator/);
        await field(0).fill('4');
        await check();
        assert.equal(await page.locator('.retry-figure:visible').count(),1);
        await layout();
        await page.locator('[aria-controls=hint]').click();
        for (const [i,value] of ['2','4','10','20','240'].entries()) await field(i).fill(value);
        await check();
        assert.match(await status(),/Completed · With hints/);
        // A saved pre-sketch attempt should reopen with just its paper check pending.
        await visit('m9/');
        for (const [i,value] of ['-3','3','-3','-9','-3','9'].entries()) await field(i).fill(value);
        await check();
        await page.evaluate(()=>{
            const key='cv2011-practice-v1:'+document.body.dataset.base+':m9';
            const saved=JSON.parse(localStorage.getItem(key));
            saved.complete.pop();
            saved.reviews.pop();
            localStorage.setItem(key,JSON.stringify(saved));
        });
        await page.reload();
        assert.equal(await field(3).inputValue(),'-9');
        assert.match(await status(),/In progress · 3 of 4 parts/);
        await page.locator('[data-review]').check();
        assert.match(await status(),/Completed · Without help/);
        await page.reload();
        assert.ok(await page.locator('[data-review]').isChecked());
        await reset();
        assert.equal(await page.locator('[data-review]').isChecked(),false);
        await visit('m4/');
        await field(4).fill('-24');
        await check();
        assert.match(await page.locator('.entry-tip:visible').innerText(),/applied moment/);
        assert.equal(await page.locator('.retry-figure:visible svg').count(),2);
        await layout();
        await visit('t3/');
        assert.match(await status(),/Completed · After viewing the solution/);
        assert.deepEqual(errors,[]);
        await page.close();
        console.log('Progress, filters, self-checks, assistance and feedback passed at '+width);
    }
    const blocked=await browser.newPage();
    await blocked.addInitScript(()=>{
        Object.defineProperty(window,'localStorage',{get(){throw new Error('Storage unavailable');}});
    });
    await blocked.goto(new URL('j3/',root).href);
    await blocked.locator('.entry input').first().fill('0');
    await blocked.locator('#attempt [type=submit]').click();
    assert.ok(await blocked.locator('.storage-warning').isVisible());
    assert.match(await blocked.locator('#outcome').innerText(),/Correct so far/);
    console.log('Checking remains available without browser storage.');
} finally {
    await browser.close();
}
