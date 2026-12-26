// Exercise both editors in fresh browser storage, independent of lesson drawings.
import assert from 'node:assert/strict';

const [moduleUrl, root] = process.argv.slice(2);
assert.ok(['localhost','127.0.0.1'].includes(new URL(root).hostname));
const { chromium } = await import(moduleUrl);
const browser = await chromium.launch({ executablePath:process.env.CHROME_PATH });
try {
    for (const width of [390,1280,320]) {
        const page = await browser.newPage({ viewport:{width,height:850} });
        page.setDefaultTimeout(4000);
        const errors = [];
        page.on('pageerror',error=>errors.push(error.message));
        const click = name=>page.getByRole('button',{name,exact:true}).click();
        const activity = name=>page.locator('[data-activity='+name+']').click();
        const beam = page.locator('#canvas [data-object=member]');
        const joints = page.locator('#truss-canvas [data-node]');
        const checkLayout = async name=>{
            await page.evaluate(()=>document.fonts.ready);
            assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,name);
            assert.deepEqual(errors,[]);
        };
        const checkHeader = async ()=>{
            const buttons = page.locator('.workspace-actions .open-workspace-dialog:visible');
            assert.deepEqual(await buttons.allTextContents(),['New drawing','Examples','Workspace']);
            assert.equal(await buttons.locator('svg[aria-hidden=true]:visible').count(),3);
            const rows = await buttons.evaluateAll(items=>new Set(items.map(item=>item.offsetTop)).size);
            assert.equal(rows,1,'Keep the three commands together at '+width);
            assert.equal(await page.locator('.drawing-types svg,.beam-activities svg').count(),0);
        };
        const restore = async ()=>{
            await click('Workspace');
            await click('Restore previous drawing');
        };
        const solve = async (output,methods)=>{
            await activity('solve');
            const choices = page.locator('.direct-methods [name=method] + .workspace-choices [role=radio]:visible');
            assert.deepEqual(await choices.evaluateAll(items=>items.map(item=>item.dataset.value).sort()),methods);
            await page.locator('.direct-methods [name=method] + .workspace-choices [data-value='+methods[0]+']').click();
            await page.locator('.direct-methods button[type=submit]').click();
            assert.ok(await page.locator(output+' annotation').count()>1,output);
            await checkLayout(output);
            const navigation = page.locator('.beam-activities');
            const reader = page.locator(output+' [tabindex="-1"]').first();
            const bar = await navigation.boundingBox();
            assert.ok((await reader.boundingBox()).y >= bar.y+bar.height-1,'First solution step clears navigation');
            await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
            assert.ok(Math.abs((await navigation.boundingBox()).y)<1,'Activities stay at the top');
            await activity('analyse');
            const canvas = await page.locator('#canvas:visible,#truss-canvas:visible').boundingBox();
            assert.ok(canvas.y>=bar.height && canvas.y<450,'Switching activity returns to the drawing');
            await activity('model');
        };

        await page.goto(new URL('#sandbox',root).href);
        await page.locator('.new-drawing').waitFor();
        await checkLayout('beam');
        await checkHeader();
        const fit = page.getByRole('button',{name:'Auto fit',exact:true});
        const focus = page.getByRole('button',{name:'Focus view',exact:true});
        await click('Zoom in');
        assert.equal(await fit.getAttribute('aria-pressed'),'false');
        await click('Zoom out');
        await fit.press('Enter');
        assert.equal(await fit.getAttribute('aria-pressed'),'true');
        const expandIcon = await focus.locator('svg').innerHTML();
        await focus.click();
        assert.notEqual(await focus.locator('svg').innerHTML(),expandIcon);
        await page.keyboard.press('Escape');
        assert.equal(await focus.locator('svg').innerHTML(),expandIcon);
        await click('Examples');
        const gallery = page.locator('dialog.example-gallery');
        for (const week of ['Week 01','Week 02','Week 03','Week 04']) {
            await gallery.getByText(week,{exact:true}).click();
            const cards = gallery.locator('.example-tile:visible');
            assert.ok(await cards.count());
            assert.equal(await cards.count(),await cards.locator('svg').count(),week);
        }
        await page.keyboard.press('Escape');
        await click('New drawing');
        assert.equal(await beam.count(),0);
        await page.reload();
        await page.locator('.new-drawing').waitFor();
        assert.equal(await beam.count(),0);
        await checkLayout('empty-beam');
        const canvas = page.locator('#canvas');
        await canvas.click({position:{x:50,y:100}});
        assert.match(await page.locator('#tool-hint').innerText(),/other end/);
        await canvas.click({position:{x:210,y:100}});
        assert.equal(await beam.count(),1);
        await click('Undo');
        assert.equal(await beam.count(),0);
        await click('Redo');
        assert.equal(await beam.count(),1);
        await restore();
        assert.equal(await beam.count(),1);
        await solve('[data-method-output]',['sections','stability']);

        await page.locator('.drawing-types a[href]').click();
        await page.locator('#truss-canvas').waitFor();
        await checkLayout('truss');
        await checkHeader();
        await click('Examples');
        assert.ok(await gallery.isVisible());
        await page.keyboard.press('Escape');
        assert.equal(await joints.count(),4);
        await click('New drawing');
        assert.equal(await joints.count(),0);
        await page.reload();
        await page.fill('#truss-x','2');
        await page.fill('#truss-y','3');
        await page.click('#truss-add-joint button');
        assert.equal(await joints.count(),1);
        await restore();
        assert.equal(await joints.count(),4);
        await solve('[data-truss-method-output]',['joints','sections','stability']);
        await restore();
        assert.equal(await joints.count(),1);
        await page.locator('.drawing-types a[href]').click();
        await beam.first().waitFor({state:'attached'});
        assert.equal(await beam.count(),1);
        await checkLayout('return');
        await click('Workspace');
        await page.getByRole('link',{name:'All weeks'}).click();
        await activity('solve');
        await page.getByRole('button',{name:'Change solution options'}).click();
        assert.ok(await page.locator('[data-value=virtual-work]').isVisible());
        assert.deepEqual(errors,[]);
        await page.close();
        console.log('Standalone beam and truss workflows passed at '+width+' px');
    }
} finally {
    await browser.close();
}
