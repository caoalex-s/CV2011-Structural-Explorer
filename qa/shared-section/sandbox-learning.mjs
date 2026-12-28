import assert from 'node:assert/strict';

const [moduleUrl, base] = process.argv.slice(2);
const { chromium } = await import(moduleUrl);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });

try {
    for (const width of [320,390,1280]) {
        const page = await browser.newPage({ viewport: {width,height:880} });
        page.setDefaultTimeout(5000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const click = selector => page.locator(selector).click();
        const stage = name => click('[data-activity='+name+']');
        const command = name => page.getByRole('button',{name,exact:true}).click();
        await page.goto(new URL('#sandbox',base).href);
        await page.locator('#canvas .model-dimensions').waitFor();
        assert.deepEqual(await page.locator('.model-dimensions text').allTextContents(),['4 m','4 m']);
        await stage('solve');
        const handle = await page.locator('#sandbox-cut-grip .cut-tab').boundingBox();
        const chain = await page.locator('#canvas .model-dimensions').boundingBox();
        assert.ok(handle.y+handle.height < chain.y, 'The cut handle must clear the dimension line');
        const distance = page.locator('#cut-distance');
        assert.equal(await distance.inputValue(),'4');
        const trial = page.locator('.beam-attempt');
        const fields = trial.locator('input:visible');
        await fields.first().fill('10');
        await fields.last().fill('40');
        await click('.beam-attempt button');
        assert.match(await trial.locator('[role=status]').innerText(),/Check the sign/);
        assert.deepEqual(await trial.locator('.answer-verdict').allInnerTexts(),['Incorrect.','Correct.']);
        assert.ok(await trial.locator('#section-fbd-trial').isVisible());

        // Changing the free body preserves the station and limit. Changing
        // the limit preserves the free body but swaps point-load inclusion.
        const prompt = trial.locator('p').first();
        const highlight = () => page.locator('.retained-span').getAttribute('d');
        const original = await highlight();
        assert.match(await prompt.innerText(),/Include/);
        await click('[name=portion] + .workspace-choices [data-value=end]');
        assert.notEqual(await highlight(),original);
        assert.match(await prompt.innerText(),/Exclude/);
        await click('#frame-side + .workspace-choices [data-value=left]');
        assert.match(await prompt.innerText(),/Include/);
        await distance.fill('2');
        await distance.press('Enter');
        assert.equal(Number(await page.locator('#frame-parameter').inputValue()),.25);
        assert.ok(await page.locator('#frame-side-label').isHidden());
        assert.match(await page.locator('#sandbox-cut-grip').getAttribute('aria-valuetext'),/2 m from A/);

        await stage('model');
        await command('New drawing');
        for (const x of [55,width<600 ? width-100 : 550]) {
            await page.locator('#canvas').click({position:{x,y:100}});
        }
        await stage('analyse');
        await page.locator('#canvas .permitted-motion').waitFor();
        await stage('model');
        await click('.drawing-types a[href]');
        await page.locator('#truss-canvas').waitFor();
        assert.ok((await page.locator('.truss-force-value').allTextContents()).includes('4 kN'));
        await stage('solve');
        await click('.direct-methods button[type=submit]');
        await page.locator('.joint-route').waitFor();
        assert.equal(await page.locator('.joint-route li').count(),4);
        assert.ok(await page.locator('.known-forces').count()>0);

        // Same geometry, first without a brace, then braced, then with
        // the roller turned so the reactions cannot resist rotation.
        for (const [action,expected] of [['diagonal',/Relative motion/],['diagonal',null],['rotate',/Rigid-body rotation/]]) {
            await stage('model');
            await command('Workspace');
            await click('#'+action);
            await stage('analyse');
            const titles = await page.locator('#truss-canvas .permitted-motion title').allTextContents();
            if (expected) assert.match(titles[0],expected);
            else assert.deepEqual(titles,[]);
        }
        assert.deepEqual(errors,[]);
        await page.close();
        console.log('Checked beam cuts, truss steps and permitted motions at',width);
    }
} finally {
    await browser.close();
}
