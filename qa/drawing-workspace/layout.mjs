import assert from 'node:assert/strict';
const [moduleUrl, root = 'http://127.0.0.1:8765/'] = process.argv.slice(2);
const { chromium } = await import(moduleUrl || '../../.data/student-tools/node_modules/playwright/index.mjs');

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
    for (const width of [1440, 900, 390, 320]) {
        const page = await browser.newPage({ viewport: { width, height: width > 750 ? 1000 : 844 } });
        await page.goto(new URL('#sandbox', root).href);
        await page.locator('[data-activity=analyse]').waitFor();
        await page.evaluate(() => document.fonts.ready);
        const beam = await page.locator('#canvas [data-object="member"]').first().boundingBox();
        assert.ok(beam && beam.y > 0 && beam.y + beam.height < (width > 750 ? 1000 : 844), 'Beam must fit on opening at ' + width);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        assert.equal(await page.locator('[data-activity=model]').getAttribute('aria-pressed'),'true');
        assert.ok(await page.locator('#section-results').isHidden());
        await page.locator('[data-activity=analyse]').click();
        assert.ok(await page.locator('#snap').isHidden());
        assert.ok(await page.locator('#show-reactions').isVisible());
        const reaction = page.locator('#canvas .reaction-label-left');
        assert.ok(await reaction.count());
        await page.locator('#show-reactions').uncheck();
        assert.equal(await reaction.count(),0);
        await page.locator('#show-reactions').check();
        const convention = page.locator('#moment-options');
        assert.ok(await convention.isVisible());
        const plot = page.locator('.beam-charts .beam-plots');
        for (const side of ['tension','compression']) {
            await convention.locator('[data-value='+side+']').click();
            assert.match(await plot.getAttribute('aria-label'),new RegExp('on the '+side+' side'));
        }
        const station = [String.raw`x = 4\,\mathrm{m}`, String.raw`L = 8\,\mathrm{m}`];
        const tex = 'annotation[encoding="application/x-tex"]';
        assert.deepEqual(await page.locator('#section-distance').locator(tex).allTextContents(), station);
        if (width <= 750) {
            const strip = page.locator('.cut-readout');
            assert.deepEqual((await strip.locator(tex).allTextContents()).slice(0, 2), station);
            assert.ok(await strip.evaluate(e => e.scrollWidth <= e.clientWidth));
        }
        const layers = page.locator('#layers');
        assert.ok(await layers.isVisible());
        assert.ok(await page.locator('#section-member').isHidden());
        assert.ok((await layers.boundingBox()).y < (await page.locator('#canvas').boundingBox()).y);
        assert.equal(await layers.locator('button[data-layer]:visible').count(), 2);
        assert.ok(await layers.locator('#pair-diagrams').isVisible());
        assert.deepEqual(await layers.locator(tex).allTextContents(),['V,M','M','V','N','v']);
        await page.locator('#pair-diagrams').press('Enter');
        const colours = await page.locator('.beam-charts .beam-plots path[fill-opacity]').evaluateAll(paths=>
            Array.from(new Set(paths.map(path=>path.getAttribute('fill')))));
        assert.deepEqual(colours,['#16334A','#2F6F73'], 'Course shear and moment colours');
        await page.locator('[data-plot=M]').press('Enter');
        assert.equal(await page.locator('[data-layer=M]').getAttribute('aria-pressed'),'true');
        await page.locator('[data-activity=model]').click();
        assert.ok(await layers.isHidden());
        assert.ok(await page.locator('.model-options #snap').isVisible());
        assert.ok(await page.locator('.model-options #grid-spacing').isVisible());
        assert.ok(await page.locator('#show-reactions').isHidden());
        assert.ok(await page.locator('#moment-options').isHidden());
        assert.equal(await page.locator('.zoom-controls button:visible').evaluateAll(buttons=>
            new Set(buttons.map(button=>button.offsetTop)).size),1);
        await page.locator('#snap').uncheck();
        await page.locator('#grid-spacing').fill('0.25');
        await page.locator('#grid-spacing').press('Tab');
        await page.locator('#snap').check();
        assert.ok(await page.locator('#pin-diagram').isHidden());
        const toolRows = await page.locator('#tools button:visible').evaluateAll(buttons=>
            new Set(buttons.map(button=>button.offsetTop)).size);
        assert.ok(toolRows <= (width===1440 ? 1 : 2),'Compact tools at '+width);
        assert.equal(await page.locator('#tools button:visible').count(),6);
        // The family button must show the tool it will resume, even when
        // closed. Exercise every variant because their SVG bounds differ.
        const families = {Support:['pin','roller','fixed','guided'], Load:['force','moment','distributed']};
        const select = page.locator('#tools [data-tool=select]');
        for (const [name,variants] of Object.entries(families)) {
            const trigger = page.getByRole('button',{name,exact:true});
            await trigger.click();
            assert.equal(await page.locator('.tool-variants button:visible').count(),variants.length);
            for (const kind of variants) {
                const tool = page.locator('#tools [data-tool='+kind+']');
                await tool.click();
                const graphic = tool.locator('svg');
                assert.ok(await graphic.evaluate(svg=>{
                    const box = svg.getBBox(), view = svg.viewBox.baseVal;
                    return box.x>=view.x && box.y>=view.y && box.x+box.width<=view.x+view.width &&
                        box.y+box.height<=view.y+view.height;
                }),kind+' icon fits its viewBox');
                await select.click();
                assert.equal(await trigger.locator('svg').innerHTML(),await graphic.innerHTML());
                assert.equal(await trigger.getAttribute('aria-description'),await tool.getAttribute('title'));
                await trigger.press('Enter');
                assert.equal(await tool.getAttribute('aria-pressed'),'true');
                assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
            }
            await select.click();
        }
        assert.equal(await page.locator('.tool-variants button:visible').count(),0);
        assert.equal(await page.locator('select:visible:not([size])').count(),0);
        const picker = page.locator('#drawing-object');
        assert.ok(await picker.evaluate(field=>field.size>1));
        await picker.focus();
        // Type ahead to the first point force in the object list.
        await picker.press('p');
        const force = page.locator('#inspector [data-property="magnitude"]');
        for (let i = 0; i < 5 && !await force.evaluate(e => e === document.activeElement); i++)
            await page.keyboard.press('Tab');
        assert.ok(await force.evaluate(e => e === document.activeElement), 'Tab from object selector to force magnitude at ' + width);
        await force.fill('30');
        await page.keyboard.press('Tab');
        await page.locator('[data-activity=analyse]').click();
        await page.waitForFunction(() => document.querySelector('#section-results .is-current strong')?.textContent.includes('60'));
        await page.waitForFunction(() => document.activeElement !== document.body);
        const workspace = page.getByRole('button',{name:'Workspace',exact:true});
        await workspace.click();
        assert.equal(await page.locator('dialog[open] :is(#snap,#grid-spacing,#show-reactions,#moment-side)').count(),0);
        await page.locator('[data-mode="practice"]').click();
        assert.equal(await page.locator('#drawing-object').count(), 0);
        await page.locator('[data-mode="sandbox"]').click();
        await page.locator('[data-activity=model]').click();
        assert.equal(await page.locator('#grid-spacing').inputValue(),'0.25');
        await picker.press('p');
        assert.equal(await page.locator('[data-property="fy"]').inputValue(), '-30');
        await workspace.click();
        await page.keyboard.press('Escape');
        assert.ok(await page.locator('dialog[aria-label=Workspace]').isHidden());
        assert.ok(await workspace.evaluate(button=>button===document.activeElement));
        await page.locator('[data-activity=solve]').click();
        assert.equal(await page.locator('.direct-methods [name=method] + .workspace-choices [role=radio]').count(),2);
        const segment = page.locator('select[name=portion] + .workspace-choices');
        await segment.locator('[aria-checked=true]').press('End');
        assert.equal(await page.locator('select[name=portion]').inputValue(),'end');
        assert.ok(await segment.locator('[aria-checked=true]').evaluate(button=>button===document.activeElement));

        // The visible list and native keyboard control share one selection.
        await page.goto(new URL('?lesson=week04-mixed#sandbox',root).href);
        await page.locator('[data-activity=model]').click();
        const rows = page.locator('.object-rows');
        const reference = page.locator('dialog.sandbox-course-reference');
        const viewOriginal = page.locator('.open-reference');
        assert.equal(await page.locator('.sandbox-course-notes details').count(),0);
        assert.ok(await viewOriginal.isHidden());
        assert.deepEqual((await rows.locator(tex).allTextContents()).slice(0,5),['w_{1}','P_{1}','AB','A','B']);
        assert.ok(await rows.evaluate(list=>list.parentElement.offsetWidth<=1));
        await workspace.click();
        await page.locator('#show-object-list').check();
        assert.ok(await page.locator('#snap').isVisible());
        await page.keyboard.press('Escape');
        await rows.locator('[data-index="2"]').click();
        assert.equal(await picker.evaluate(field=>field.selectedIndex),2);
        const label = page.locator('#inspector [data-property=label]');
        await label.fill('P_12');
        await label.press('Tab');
        assert.equal(await rows.locator('.selected').locator(tex).textContent(),'P_{12}');
        assert.equal(await page.locator('#inspector h3').locator(tex).textContent(),'P_{12}');
        await picker.press('End');
        assert.deepEqual(await rows.locator('.selected').locator(tex).allTextContents(),['AB','t = 1']);
        assert.ok(await rows.evaluate(list=>list.querySelector('.selected').getBoundingClientRect().bottom<=list.getBoundingClientRect().bottom+1));
        assert.equal(await page.locator('.math-error,.katex-error').count(),0);

        await page.locator('[data-activity=solve]').click();
        const hints = page.locator('.beam-attempt > details > summary');
        assert.equal(await hints.count(),1);
        await hints.click();
        assert.ok(await page.locator('#section-fbd-trial').isVisible());
        assert.equal(await page.locator('.beam-attempt figcaption').locator(tex).first().textContent(),'AB');
        await viewOriginal.click();
        assert.ok(await reference.isVisible());
        assert.ok(await reference.locator('ol li').count()>0);
        assert.ok(await reference.evaluate(dialog=>dialog.scrollWidth<=dialog.clientWidth));
        await page.keyboard.press('Escape');
        assert.ok(await viewOriginal.evaluate(button=>button===document.activeElement));
        await workspace.click();
        await page.locator('#restart-lesson').click();
        assert.ok(await viewOriginal.isHidden());
        assert.equal(await rows.locator('[data-index="2"]').locator(tex).textContent(),'P_{1}');

        await page.goto(new URL('?lesson=k-truss&exercise=ideal-planar-truss&keep=ABL#sandbox',root).href);
        await page.locator('[data-activity=model]').click();
        const tool = page.locator('#truss-tool + .workspace-choices');
        assert.equal(await tool.locator('[role=radio] svg[aria-hidden=true]').count(),4);
        await tool.locator('[aria-checked=true]').press('ArrowRight');
        assert.equal(await page.locator('#truss-tool').inputValue(),'joint');
        await tool.locator('[aria-checked=true]').press('Home');
        assert.equal(await page.locator('#truss-tool').inputValue(),'edit');
        const joint = page.locator('#truss-canvas [data-node=B]');
        assert.ok(await page.locator('#joint-edit').isHidden());
        await joint.press('Enter');
        assert.ok(await page.locator('#joint-edit').isVisible());
        await page.getByRole('button',{name:'Close joint editor'}).click();
        await workspace.click();
        await page.locator('#show-object-list').check();
        await page.keyboard.press('Escape');
        await tool.locator('[data-value=bar]').click();
        await page.locator('#truss-connect button').click();
        assert.ok(await page.locator('#bar-start + .workspace-choices').evaluate(group=>group.contains(document.activeElement)));
        for (const [name,joint] of [['bar-start','A'],['bar-end','B']]) {
            await page.locator('#'+name+' + .workspace-choices [data-value='+joint+']').click();
            assert.equal(await page.locator('#'+name).inputValue(),joint);
        }
        await tool.locator('[data-value=edit]').click();
        await page.locator('#choose + .workspace-choices [data-value=C]').click();
        await page.locator('#choose + .workspace-choices [data-value=B]').click();
        assert.equal(await page.locator('#choose').inputValue(),'B');
        assert.equal(await page.locator('#choose + .workspace-choices [aria-checked=true]').locator(tex).textContent(),'B');
        assert.deepEqual((await page.locator('#joint-edit label > span:first-child').locator(tex).allTextContents()).slice(0,4),['x','y','F_x','F_y']);
        assert.equal(await page.locator('#truss-tools select:visible').count(),0);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        await page.close();
    }
} finally { await browser.close(); }
