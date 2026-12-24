// Run with the Playwright module URL and the local installation root.
import assert from 'node:assert/strict';

const [moduleUrl, base] = process.argv.slice(2);
const { chromium } = await import(moduleUrl);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });

const cases = [
    { week:2, anchor:'independent-lateral', id:'triangle-truss', fields:{ '#choose':'C', '[name=fx]':'3', '[name=fy]':'-8', '[name=method]':'joints' } },
    { week:2, anchor:'independent-panel', id:'braced-truss', fields:{ '#choose':'C', '[name=fx]':'4', '[name=method]':'joints' } },
    { week:3, anchor:'independent-cantilever', id:'week02-cantilever', fields:{ '#choose':'G', '[name=fy]':'-1', '[name=method]':'sections', '[name=cut]':'3' } },
    { week:3, anchor:'independent-roof', id:'roof-truss', fields:{ '#choose':'U', '[name=fy]':'-6', '[name=method]':'sections', '[name=cut]':'4.5' } },
    { week:1, anchor:'idealisation', name:'slab-spacing', index:1, id:'tributary-load', query:{ spacing:'2.5' } },
    { week:2, anchor:'joint-g', id:'week02-cantilever', fields:{ '#choose':'G', '[name=method]':'joints' } },
    { week:2, anchor:'zero-force', name:'joint-load', index:2, id:'zero-force-truss', fields:{ '#choose':'D', '[name=fy]':'2' } },
    { week:2, anchor:'panel-wall', id:'braced-truss', query:{ panel:'wall' } },
    { week:3, anchor:'section-practice', name:'retained-body', index:1, id:'week02-cantilever',
        fields:{ '[name=side]':'right', '[name=cut]':'3', '[name=centre]':'C' } },
    { week:3, anchor:'moment-centres', name:'centre', index:1, id:'truss-section', fields:{ '#section-centre':'C' } },
    { week:3, anchor:'joint-and-section', name:'k-cut', index:0, id:'k-truss', fields:{ '[name=retained]':'A, B, L, M' } },
    { week:3, anchor:'joint-and-section', name:'k-cut', index:1, id:'k-truss', fields:{ '[name=retained]':'A, B, L' } },
    { week:3, anchor:'applications', id:'roof-truss', fields:{ '[name=method]':'sections', '[name=cut]':'4.5' } },
];

try {
    for (const width of [390,1280]) {
        const page = await browser.newPage({ viewport:{width,height:844} });
        page.setDefaultTimeout(7000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        for (const item of cases) {
            const { week,anchor,name,index,id } = item;
            const lesson = new URL('learn/week-'+week+'/#'+anchor,base);
            await page.goto(lesson.href);
            const practice = anchor.startsWith('independent-');
            if (practice) {
                const task = page.locator('#' + anchor);
                assert.equal(await task.locator('a[href*="case="]:visible').count(), 0);
                await task.getByRole('button', {name:'Worked solution'}).click();
            }
            if (id === 'tributary-load') {
                await page.locator('#example-1>summary').click();
                await page.locator('[data-lift-slab]:visible').check();
            }
            const choice = name && page.locator('label:has(input[name="'+name+'"])').nth(index);
            if (choice) await choice.click();
            const link = page.locator('a[href*="lesson='+id+'"]:visible').first();
            await link.click();
            const back = page.locator('.lesson-return').first();
            await back.waitFor({state:'attached'});
            const query = new URL(page.url()).searchParams;
            if (practice) {
                assert.equal(query.get('case'),anchor);
                assert.equal(await page.locator('.sandbox-course-reference').count(),0);
                assert.equal(await page.locator('.sandbox-course-state').isVisible(),false);
            }
            for (const [key,value] of Object.entries(item.query ?? {})) assert.equal(query.get(key),value);
            for (const [key,value] of Object.entries(item.fields ?? {}))
                assert.equal(await page.locator(key).first().inputValue(),value,anchor);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width,anchor);
            if (item.fields?.['[name=method]'] || item.fields?.['[name=retained]'] || item.fields?.['[name=side]']) {
                await page.locator('[data-activity=solve]').click();
                const action = page.locator('.sandbox-course-method form>button').first();
                if (width === 390) {
                    const attempt = page.locator('.truss-attempt');
                    assert.ok((await attempt.boundingBox()).y < 1000,anchor);
                    assert.ok((await action.boundingBox()).y < 1350,anchor);
                }
                await action.click();
                const output = page.locator('[data-truss-method-output]');
                await output.locator(item.fields?.['[name=method]'] === 'joints' ? '.truss-direction' : 'figure').first().waitFor({state:'attached'});
                assert.equal(await output.locator('[data-unresolved]').count(),Number(id === 'k-truss' && index === 0));
                assert.equal(await output.locator('.math-error').count(),0);
            }
            await back.click();
            // Reading state is restored on pageshow, after the first layout.
            await page.waitForURL(lesson.href);
            await link.waitFor();
            assert.equal(new URL(page.url()).pathname,lesson.pathname);
            assert.equal(new URL(page.url()).hash,lesson.hash);
            if (choice) assert.ok(await choice.locator('input').isChecked(),anchor);
            if (id === 'tributary-load') {
                const floor = page.locator('.floor-view:visible');
                assert.ok(await floor.locator('input').isChecked());
                assert.match(await floor.locator('img:visible').getAttribute('src'), /floor-lifted-25\.svg$/);
                await floor.locator('input').uncheck();
                assert.match(await floor.locator('img:visible').getAttribute('src'), /floor-3d-25\.svg$/);
            }
        }
        await page.goto(new URL('learn/week-2/#truss-introduction',base).href);
        const roof = page.locator('#truss-introduction [data-comparison]');
        for (const [i,view] of ['roof-3d','roof-frame','roof'].entries()) {
            await roof.locator('label').nth(i).click();
            const image = roof.locator('img:visible');
            assert.ok((await image.getAttribute('src')).endsWith('/'+view+'.svg'));
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width,view);
        }
        assert.deepEqual(errors,[]);
        await page.close();
        console.log('Verified',cases.length,'lesson round trips at',width);
    }
} finally {
    await browser.close();
}
