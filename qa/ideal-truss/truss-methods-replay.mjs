// Synthetic browser checks for the course solution generator, with empty storage.
import assert from 'node:assert/strict';

const [playwright, base] = process.argv.slice(2);
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const { chromium } = await import(playwright);
const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    const errors = [];
    page.on('pageerror',error => errors.push(error.message));
    page.on('request',request => {
        if (request.method() === 'POST') errors.push('Unexpected upload');
    });
    const open = async (lesson,exercise = 'ideal-planar-truss') => {
        await page.goto(new URL('?lesson='+lesson+'&exercise='+exercise+'#sandbox',base).href);
        await page.locator('.sandbox-course-reference').waitFor({state:'attached'});
    };
    const attempts = () => page.evaluate(() => JSON.parse(localStorage.getItem('cv2011-attempts') || '[]'));
    const generate = page.locator('.sandbox-course-method button[type=submit]').first();
    const method = page.locator('.sandbox-course-method [name=method]');
    const result = page.locator('[data-truss-method-output]');
    const equations = () => result.locator('annotation').allTextContents();
    const activity = key=>page.locator('[data-activity='+key+']').click();
    const predict = async () => {
        await activity('solve');
        if (!await page.locator('#prediction').isVisible()) await page.locator('.truss-classification > summary').click();
        await page.selectOption('#prediction [name=ideal]','Two-force member');
        await page.selectOption('#prediction [name=state]','Stable and determinate');
        await page.fill('#prediction [name=count]','0');
        await page.fill('#prediction [name=motion]','none');
        await page.click('#prediction button');
    };
    await open('week02-triangle');
    await page.selectOption('#choose','C');
    await activity('solve');
    await generate.click();
    assert.ok((await equations()).some(line => line.startsWith('F_{AC}=-10')));
    await predict();
    assert.deepEqual((await attempts()).map(a => [a.event,a.solutionRevealed]),[['reveal',true],['retry',true]]);
    await page.click('#replay');
    assert.match(await page.locator('#history').innerText(),/assisted retry/);
    await activity('model');
    await page.fill('#joint-edit [name=fy]','12');
    assert.equal(await generate.isDisabled(),true);
    assert.deepEqual(await equations(),[]);
    assert.equal(await page.locator('[data-activity=solve]').isDisabled(),true);
    assert.equal(await page.locator('[data-activity=analyse]').isDisabled(),true);
    assert.equal(await page.locator('[data-truss-virtual]').isVisible(),false);
    assert.equal(await generate.isDisabled(),true);
    await page.click('#joint-edit button');
    await predict();
    assert.equal((await attempts()).at(-1).event,'first_prediction');
    await generate.click();
    assert.ok((await equations()).some(line => line.startsWith('F_{AC}=10')));
    // A rejected edit must leave generation blocked until the draft is discarded.
    await activity('model');
    await page.fill('#joint-edit [name=x]','0');
    await page.fill('#joint-edit [name=y]','0');
    await page.click('#joint-edit button');
    assert.equal(await generate.isDisabled(),true);
    await page.selectOption('#choose','A');
    assert.equal(await generate.isEnabled(),true);
    await activity('solve');
    await method.selectOption('virtual');
    assert.equal(await page.locator('[data-truss-virtual]').isVisible(),true);
    assert.match((await attempts()).at(-1).answer,/Virtual work/);

    await open('k-truss');
    await activity('solve');
    const prior = (await attempts()).length;
    await page.fill('[name=retained]','A B L M');
    await generate.click();
    assert.equal(await result.locator('[data-unresolved]').count(),1);
    assert.equal((await attempts()).length,prior);
    await page.fill('[name=retained]','A B L');
    await generate.click();
    assert.equal((await attempts()).at(-1).event,'reveal');
    assert.equal(await result.locator('[data-trial=true]').count(),4);

    await open('truss-section','week04-truss-sections');
    await activity('solve');
    await page.locator('.sandbox-course-reference summary').first().click();
    await page.selectOption('#section-centre','C');
    await page.selectOption('#section-side','right');
    for (const name of ['BC','GC','GF']) await page.selectOption('#predict-'+name,'T');
    await page.click('#record-section');
    const latest = (await attempts()).at(-1);
    assert.equal(latest.event,'retry');
    assert.equal(latest.solutionRevealed,true);
    assert.deepEqual(errors,[]);
    console.log('Verified draft invalidation, signed results, virtual work, partial cuts and assisted predictions.');
} finally {
    await browser.close();
}
