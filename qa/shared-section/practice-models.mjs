// Run against a local build with the same arguments as practice.mjs.
import assert from 'node:assert/strict';
const [moduleUrl,base] = process.argv.slice(2);
const {chromium} = await import(moduleUrl);
const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
const root = new URL('practice/',base);
const exercises = ['s3','s4','h6','j8','j9','t8','t9','m8','m9','m10','m11','m7','s1','l2','h5','s2','j1','j3','j7','t3','t4','t5','t6','t7','m3','m4'];

try {
    for (const width of [390,1280]) {
        const page = await browser.newPage({viewport:{width,height:850}});
        const errors = [];
        page.on('pageerror',error=>errors.push(error.message));
        page.setDefaultTimeout(12000);
        const seen = new Set();
        for (const id of exercises) {
            const filter = width===390 ? (['h5','h6','j7','t6','t8','m7','m8','m11'].includes(id)?'#exam':'#quiz') : '';
            const url = new URL(id+'/'+filter,root).href;
            await page.goto(url);
            await page.locator('[aria-controls=solution]').click();
            const links = await page.locator('.practice-models a').evaluateAll(items=>items.map(a=>a.href));
            assert.equal(links.length,['s1','l2','s2','j3'].includes(id)?2:1,id);
            for (const href of links) {
                const params = new URL(href).searchParams;
                const model = params.get('practice');
                assert.equal(model.split('-')[0],id);
                seen.add(model);
                await page.goto(href);
                const back = page.locator('.bank-return a');
                await back.waitFor();
                if (id==='m7') {
                    await page.locator('[data-activity=analyse]').click();
                    await page.locator('.section-response [role=radio][data-value=FG]').click();
                    await page.locator('#cut-distance').fill('1.5');
                    assert.match(await page.locator('#section-results').innerText(),/0[.]625/);
                    await page.locator('[data-layer=V]').click();
                    assert.match(await page.locator('#section-results .is-current strong').innerText(),/^0\s*kN$/);
                }
                await page.locator('[data-activity=solve]').click();
                const truss = params.get('exercise')==='ideal-planar-truss';
                if (id==='t5') {
                    const choice = page.locator('[data-intersection="@BC-EF"]');
                    await choice.click();
                    assert.equal(await choice.getAttribute('aria-pressed'),'true');
                    assert.equal(await page.locator('[data-node="O"]').count(),0);
                    assert.equal(await page.locator('[data-cut-preview] line[stroke-dasharray]').count(),3);
                    assert.ok(await page.locator('[data-cut-preview]').evaluate(group=>{
                        const b=group.getBBox(),v=group.ownerSVGElement.viewBox.baseVal;
                        return b.x>=v.x && b.y>=v.y && b.x+b.width<=v.x+v.width && b.y+b.height<=v.y+v.height;
                    }));
                }
                const submit = truss ? '.sandbox-course-method form > button[type=submit]' : '#sandbox-worked-methods form > button';
                await page.locator(submit).first().click();
                const output = page.locator(truss?'[data-truss-method-output]':'[data-method-output]').first();
                assert.ok((await output.textContent()).trim(),model);
                assert.equal(await output.locator('.math-error,.katex-error,[data-unresolved]').count(),0,model);
                if (id==='h6'||id==='m11') {
                    const bodies=await output.locator('svg[aria-label^="Free body of"]').evaluateAll(items=>items.map(node=>node.getAttribute('aria-label')));
                    assert.deepEqual(bodies,['Free body of HC','Free body of AH'],id);
                }
                if (id==='m7'||id==='m11') {
                    assert.equal(await output.locator('.beam-interval').count(),id==='m11'?4:7);
                    assert.equal(await output.locator('.critical-figure').last().locator('rect').count(),id==='m11'?1:2);
                    assert.match(await output.textContent(),/The hinge permits different rotations/);
                }
                if (id==='m10') assert.equal(await page.locator('#sandbox-worked-methods select[name=method]').inputValue(),'force-superposition');
                if (id==='t5') assert.equal(await output.locator('.truss-free-body [aria-label*="Moment centre O"]').count(),1);
                if (id==='t7') {
                    assert.match(await output.textContent(),/C_y=0-4=-4/);
                    for (const joint of 'CABDE') await page.locator('[data-node="'+joint+'"]').click();
                    await page.locator(submit).first().click();
                    assert.match(await output.textContent(),/C_y=0\+4=4/);
                }
                await back.click();
                await page.waitForURL(url);
            }
        }
        assert.equal(seen.size,30);
        assert.deepEqual(errors,[]);
        console.log('Verified all 30 Practice models, solutions and return links at '+width);
        await page.close();
    }
} finally {
    await browser.close();
}
