// Run with the Playwright module URL and a local preview root.
import assert from 'node:assert/strict';

const [moduleUrl, base] = process.argv.slice(2);
const { chromium } = await import(moduleUrl);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
    for (const width of [390,1280]) {
        const page = await browser.newPage({ viewport:{width,height:844} });
        const errors = [];
        page.on('pageerror', error=>errors.push(error.message));
        const visit = async query => {
            await page.goto(new URL(query+'#sandbox',base).href);
            await page.locator('#drawing-object,#truss-tool').first().waitFor({state:'attached'});
        };
        const activity = key=>page.locator('[data-activity='+key+']').click();
        const truss = async lesson => {
            await visit('?exercise=ideal-planar-truss&lesson='+lesson);
            await activity('solve');
        };
        const submit = page.locator('.sandbox-course-method form > button').first();
        const body = page.locator('#section-free-body');
        const results = page.locator('#lesson-results');
        const output = page.locator('[data-truss-method-output]');
        const task = page.locator('.sandbox-course-task');

        await visit('');
        assert.equal(await results.count(),0);
        await visit('?lesson=tributary-load&spacing=2.5');
        assert.equal(await page.locator('#reactions').isVisible(),false);
        assert.equal(await page.locator('.cut-marker').count(),0);
        assert.match(await page.locator('.lesson-lengths annotation').first().textContent(),/AB=6/);
        await results.click();
        assert.ok(await page.locator('#reactions').isVisible());
        await page.locator('#beam-model').click();
        assert.equal(await page.locator('#reactions').isVisible(),false);

        await visit('?exercise=ideal-planar-truss&lesson=week02-triangle');
        assert.equal(await page.locator('.truss-analysis').isVisible(),false);
        assert.equal(await page.locator('#truss-canvas [data-state]').count(),0);
        await activity('analyse');
        assert.equal(await page.locator('#truss-canvas [data-state=compression]').count(),2);
        assert.equal(await page.locator('#truss-canvas [data-state=tension]').count(),1);
        await activity('solve');
        assert.equal(await page.locator('#truss-canvas [data-state]').count(),0);
        const forces = page.locator('.truss-attempt');
        await forces.locator('summary').first().click();
        assert.equal(await forces.locator('.truss-direction:visible').count(),2);
        await forces.locator('[data-force=AC]').fill('10');
        await forces.locator('[data-force=BC]').fill('-10');
        await forces.locator('button').click();
        assert.match(await forces.innerText(),/Check the sign/);
        assert.match(await forces.innerText(),/Correct/);
        await forces.locator('[data-force=AC]').fill('-10');
        await forces.locator('[data-force=AC]').press('Enter');
        assert.equal(((await forces.innerText()).match(/Correct/g)??[]).length,2);
        assert.equal(await output.innerText(),'');
        await page.locator('#inspect-joint').selectOption('A');
        assert.equal(await forces.locator('[data-force=AC]').inputValue(),'');
        assert.equal(await forces.locator('[role=status]').innerText(),'');
        await truss('braced-truss&panel=open');
        await submit.click();
        assert.match(await output.innerText(),/moves horizontally/);
        assert.ok(await output.locator('svg[aria-label^="Permitted motion"]').isVisible());

        await truss('week02-cantilever&joint=G');
        for (const joint of ['G','C']) {
            await page.locator('#inspect-joint').selectOption(joint);
            assert.equal(await output.locator('.selected-joint').count(),0);
            assert.equal(await task.locator('annotation').first().textContent(),joint);
            await submit.click();
            assert.equal(await output.locator('.selected-joint').getAttribute('data-joint'),joint);
            assert.ok(await output.locator('.selected-joint .joint-body svg').isVisible());
        }
        await truss('week02-cantilever&case=independent-cantilever');
        const cut = page.locator('#truss-canvas [data-region=cut]');
        assert.deepEqual(await cut.evaluateAll(lines=>lines.map(l=>l.dataset.member).sort()),['BC','GC','GF']);
        await forces.locator('[data-force=GF]').fill('0');
        await page.locator('[name=side]').selectOption('right');
        assert.equal(await forces.locator('[data-force=GF]').inputValue(),'');
        assert.equal(await page.locator('[data-member=AB]').getAttribute('data-region'),'other');
        await page.locator('[name=centre]').selectOption('G');
        assert.equal(await page.locator('.cut-preview annotation').last().textContent(),'G');
        await page.locator('[name=method]').selectOption('joints');
        assert.equal(await cut.count(),0);

        await visit('?lesson=week04-mixed');
        assert.equal(await body.isVisible(),false);
        await results.click();
        const slider = page.locator('.plot-cut');
        assert.ok(await slider.isVisible());
        assert.equal(await slider.getAttribute('aria-valuenow'),'4');
        await slider.press('ArrowRight');
        assert.ok(Number(await slider.getAttribute('aria-valuenow'))>4);
        await page.locator('.plot-links button').first().click();
        assert.equal(await slider.getAttribute('aria-valuenow'),'4');
        await page.locator('#sandbox-solution-action').click();
        assert.equal(await slider.isVisible(),false);
        assert.equal(await body.isVisible(),false);
        const trial = page.locator('.beam-attempt');
        await trial.locator('summary').last().click();
        assert.ok(await trial.locator('#section-fbd-trial').isVisible());
        assert.equal(await page.locator('.fbd-values:visible').count(),0);
        await trial.locator('input').first().fill('75');
        await trial.locator('input').last().fill('300');
        await trial.locator('button').click();
        assert.match(await trial.innerText(),/Check the sign/);
        await trial.locator('input').first().fill('-75');
        await trial.locator('input').first().press('Enter');
        assert.equal((await trial.innerText()).match(/Correct\./g)?.length,2);
        assert.equal(await page.locator('.study-reader').count(),0);
        await page.locator('#frame-side').selectOption('left');
        assert.equal(await trial.locator('input').first().inputValue(),'');
        assert.equal(await trial.locator('[role=status]').innerText(),'');
        await page.locator('#frame-side').selectOption('right');
        await submit.click();
        const navigation = page.locator('.study-nav');
        const figure = page.locator('[data-method-output] #section-fbd');
        assert.equal(await page.locator('.study-step:visible').count(),1);
        assert.ok(await page.locator('.study-model').isVisible());
        assert.equal(await figure.isVisible(),false);
        await navigation.getByRole('button',{name:/Free body/}).click();
        assert.ok(await figure.isVisible());
        await page.locator('.study-next').click();
        assert.ok(await figure.isVisible());
        assert.equal(await navigation.getByRole('button',{name:/Equilibrium/}).getAttribute('aria-pressed'),'true');
        await navigation.getByRole('button',{name:'All steps'}).click();
        assert.equal(await page.locator('.study-step:visible').count(),5);
        assert.equal(await figure.count(),1);
        await navigation.getByRole('button',{name:/Reactions/}).click();
        assert.equal(await figure.isVisible(),false);
        await submit.click();
        await navigation.getByRole('button',{name:/Free body/}).click();
        assert.ok(await figure.isVisible());
        await page.locator('#beam-model').click();
        assert.equal(await body.isVisible(),false);
        await page.locator('#drawing-object').selectOption({index:2});
        const load = page.locator('#inspector [data-property=magnitude]');
        await load.fill('1');
        await load.press('Tab');
        await page.locator('#sandbox-solution-action').click();
        assert.equal(await page.locator('.beam-expressions').count(),0);
        await submit.click();
        await navigation.getByRole('button',{name:/Intervals/}).click();
        assert.ok(await page.locator('.critical-figure svg:visible').isVisible());
        assert.match(await page.locator('.beam-expressions').innerText(),/Signed areas/);
        assert.match(await page.locator('.beam-expressions').innerText(),/shear keeps the same sign/);
        await navigation.getByRole('button',{name:/Critical sections/}).click();
        assert.ok(await page.locator('.critical-figure svg:visible').isVisible());
        assert.match(await page.locator('.critical-sections').textContent(),/136\.504/);
        assert.equal(await page.locator('.math-error').count(),0);
        await visit('?lesson=week04-superposition');
        await page.locator('#sandbox-solution-action').click();
        await submit.click();
        // Distributed load, point force, signed sum and independent check.
        const actions = [[6,-3],[8,-8],[14,-11],[14,-11]];
        for (const [index,[shear,moment]] of actions.entries()) {
            await navigation.locator('button').nth(index).click();
            const values = await page.locator('.study-figures .fbd-values:visible annotation').allTextContents();
            assert.ok(values.includes('V = '+shear+'\\,\\mathrm{kN}'));
            assert.ok(values.includes('M = '+moment+'\\,\\mathrm{kN}\\,\\mathrm{m}'));
            assert.equal(await page.locator('.study-figures .section-fbd-plot:visible').count(),1);
        }
        await navigation.getByRole('button',{name:'All steps'}).click();
        assert.equal(await page.locator('.study-reader .section-fbd-plot:visible').count(),3);
        assert.equal(await page.locator('#section-fbd').count(),1);
        assert.deepEqual(errors,[]);
        await page.close();
        console.log('Verified lesson questions, selected joints, cuts and edited beam at '+width);
    }
} finally {
    await browser.close();
}
