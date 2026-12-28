// Run against the built preview, using the same arguments as practice.mjs.
// Optional third argument saves review screenshots in an existing directory.
import assert from 'node:assert/strict';
const [moduleUrl,base,output]=process.argv.slice(2);
const {chromium}=await import(moduleUrl);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
try {
    for (const [width,height] of [[1280,820],[768,1024],[390,820],[320,680]]) {
        const touch=width<=768;
        const page=await browser.newPage({viewport:{width,height},hasTouch:touch});
        page.setDefaultTimeout(4000);
        const errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        await page.goto(new URL('practice/m3/#week-4',base).href);
        const primary=page.locator('.figure-action [data-sketch-launch]');
        const open=(button=primary)=>touch?button.tap():button.click();
        const dialog=page.locator('.beam-sketch dialog');
        const plot=dialog.locator('.plot svg');
        const click=selector=>touch?dialog.locator(selector).tap():dialog.locator(selector).click();
        const check=async key=>{
            await click('[data-check]');
            assert.equal(await dialog.locator('[data-prompt]:visible').getAttribute('data-prompt'),key);
            const verdict=dialog.locator('[data-prompt]:visible .answer-verdict');
            assert.equal(await verdict.getAttribute('data-verdict'),key.endsWith('OK')?'correct':key==='span'?'missing':'incorrect');
        };
        async function position(x,y) {
            const box=await plot.boundingBox();
            return [box.x+box.width*(68+60*x)/616,box.y+box.height/2-(box.height/2-14)*y];
        }
        async function point(x,y) {
            const [px,py]=await position(x,y);
            if (touch) await page.touchscreen.tap(px,py);
            else await page.mouse.click(px,py);
        }
        const session=touch?await page.context().newCDPSession(page):null;
        async function finger(type,x,y) {
            const touchPoints=type==='touchEnd' || type==='touchCancel'?[]:[{x,y,id:1}];
            await session.send('Input.dispatchTouchEvent',{type,touchPoints});
        }
        async function dragFinger(from,to,cancel=false) {
            await finger('touchStart',...from);
            await finger('touchMove',...to);
            await finger(cancel?'touchCancel':'touchEnd');
        }
        const saved=()=>page.evaluate(()=>{
            const attempt=JSON.parse(localStorage.getItem('cv2011-practice-v1:'+document.body.dataset.base+':m3'));
            return JSON.parse(attempt.sketch);
        });
        const screenshot=async name=>{
            if (output) await page.screenshot({path:output+'/'+name+width+'.png'});
        };
        const task=page.locator('.problem-body .part-list > li').nth(3);
        const launch=task.locator('.launch');
        const count=task.locator('[data-sketch-count]');
        const heading=dialog.locator('#sketch-title [data-task]:visible');
        assert.match(await task.innerText(),/Sketch the shear force diagram, the bending moment diagram and the deflected beam/);
        assert.equal((await launch.innerText()).trim(),'Start sketching');
        const target=await primary.boundingBox();
        assert.ok(target.y>=0 && target.y+target.height<=height,'Sketching is visible on arrival at '+width);
        assert.ok(target.height>=44 && (await launch.boundingBox()).height>=44);
        assert.equal((await primary.innerText()).trim(),'Start sketching');
        assert.equal(await dialog.count(),1);
        await open();
        assert.equal(await heading.innerText(),'Sketch the shear force diagram');
        assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth));
        // Verify the overlay independently of the solver. The deflected
        // beam follows from integrating EI v'' = M with v(0) = v(8) = 0.
        const reference=JSON.parse(await dialog.getAttribute('data-reference'));
        const limits=reference.V.filter(p=>p.x===6);
        assert.equal(limits.length,2);
        assert.ok(Math.abs(limits[0].y-1/11)<1e-5);
        assert.equal(limits[1].y,-1);
        assert.equal(reference.M.find(p=>p.x===6).y,1);
        const deflection=x=>1.5*x**3-x**4/12+Math.max(x-4,0)**4/12-2*Math.max(x-6,0)**3-54*x;
        const depth=Math.max(...reference.uy.map(p=>-deflection(p.x)));
        for (const {x,y} of reference.uy) assert.ok(Math.abs(deflection(x)/depth-y)<.0001);
        if (touch) {
            for (const control of await dialog.locator('button').all()) {
                const {width,height}=await control.boundingBox();
                assert.ok(width>=44 && height>=44,await control.innerText()+' target '+width+' x '+height);
            }
            const [ax,ay]=await position(0,.7);
            await page.touchscreen.tap(ax+13,ay);
            assert.equal(await plot.locator('.knots circle').count(),1,'Snap a near miss to A');
            const initial=(await saved()).V;
            // Hold the point off-centre and move vertically with a little horizontal drift.
            await dragFinger([ax+16,ay],[ax+20,ay+25]);
            const moved=(await saved()).V;
            assert.equal(moved[0].x,0);
            assert.ok(moved[0].y<initial[0].y-.15);
            await click('[data-undo]');
            assert.deepEqual((await saved()).V,initial);
            await dragFinger([ax,ay],[ax+16,ay+30],true);
            assert.deepEqual((await saved()).V,initial);
            const [cx,cy]=await position(4,0), [dx]=await position(6,0);
            await page.touchscreen.tap(cx-12,cy-6);
            await page.touchscreen.tap(dx+11,cy-9);
            const nearAxis=(await saved()).V;
            assert.deepEqual(nearAxis.map(p=>p.x),[0,4,6]);
            assert.ok(nearAxis[1].y>0,'Small positive shear survives snapping');
            assert.equal(nearAxis[1].y,nearAxis[2].y,'Snap to the preceding horizontal level');
            const [,below]=await position(6,-.7);
            await page.touchscreen.tap(dx-12,below);
            assert.equal((await saved()).V[3].x,6,'Keep a jump vertical');
            await click('[data-clear]');
        }
        await point(0,.72); await point(4,.1); await point(6,.1); await point(8,-.88);
        assert.match(await page.locator('.part-progress').textContent(),/In progress/);
        await check('jump');
        await click('[data-undo]');
        await point(6,-.88); await point(8,-.88);
        await check('shearOK');
        await click('[data-compare]');
        assert.ok(await dialog.locator('.reference').getAttribute('d'));
        const legend=dialog.locator('[data-guide=compare] span');
        assert.deepEqual(await legend.allTextContents(),['Your sketch','Calculated curve']);
        assert.equal((await legend.first().boundingBox()).y,(await legend.last().boundingBox()).y);
        await screenshot('shear');
        await click('[data-close]');
        assert.equal((await launch.innerText()).trim(),'Continue sketching');
        assert.equal(await count.innerText(),'1 of 3 drawn');
        assert.equal((await primary.innerText()).trim(),'Continue sketching');
        assert.ok(await primary.evaluate(b=>b===document.activeElement));
        if (output) await page.locator('.problem-body section[aria-label=Problem]').screenshot({path:output+'/task'+width+'.png'});
        await open(launch);
        assert.equal(await heading.innerText(),'Sketch the bending moment diagram');
        await click('[data-field=V]');
        assert.equal(await dialog.locator('.knots circle').count(),5);
        await click('[data-field=M]');
        await point(0,0);
        await click('[data-shape=parabola]');
        await point(4,.8);
        const handle=dialog.locator('.knots rect');
        const box=await handle.boundingBox();
        if (touch) {
            const before=(await saved()).M;
            await dragFinger([box.x+13,box.y+5],[box.x+13,box.y+30]);
            const after=(await saved()).M;
            assert.equal(after[1].x,before[1].x);
            assert.equal(after[1].y,before[1].y);
            assert.ok(after[1].bow<before[1].bow-.15);
            await click('[data-undo]');
            assert.deepEqual((await saved()).M,before);
        } else {
            await page.mouse.move(box.x+5,box.y+5);
            await page.mouse.down();
            await page.mouse.move(...await position(2,.55),{steps:4});
            await page.mouse.up();
            await click('[data-undo]');
            assert.equal(await handle.count(),1);
        }
        await click('[data-shape=line]');
        await point(6,.9); await point(8,0);
        await check('momentOK');
        await screenshot('moment');
        await click('[data-field=uy]');
        assert.equal(await heading.innerText(),'Sketch the deflected beam');
        if (touch) {
            const [ax,ay]=await position(0,0), [bx,by]=await position(8,0);
            await page.touchscreen.tap(ax+7,ay-8);
            await point(4.2,-.85);
            await page.touchscreen.tap(bx-9,by+8);
            const curve=(await saved()).uy;
            assert.equal(curve[0].y,0);
            assert.ok(curve[1].x>4.1 && curve[1].x<4.3,'A low point near C stays independent of C');
            assert.equal(curve[2].y,0);
        } else {
            await point(0,0); await point(4,-.85); await point(8,0);
        }
        await check('deflectionOK');
        await click('[data-compare]');
        await screenshot('deflection');
        await click('[data-clear]');
        assert.equal(await dialog.locator('.knots circle').count(),0);
        await click('[data-undo]');
        await page.keyboard.press('Escape');
        assert.ok(!await dialog.isVisible());
        assert.ok(await launch.evaluate(b=>b===document.activeElement));
        await page.reload();
        assert.equal((await launch.innerText()).trim(),'Review sketches');
        assert.equal(await count.innerText(),'3 of 3 drawn');
        assert.equal((await primary.innerText()).trim(),'Review sketches');
        await open();
        assert.equal(await dialog.locator('.knots circle').count(),5);
        assert.equal(await dialog.locator('.reference').getAttribute('d'),'');
        await click('[data-field=uy]');
        assert.equal(await dialog.locator('.knots circle').count(),3);
        await page.mouse.click(1,1);
        assert.ok(!await dialog.isVisible());
        assert.ok(!await page.locator('[data-review]').isChecked());
        await page.locator('.entry input').first().fill('3');
        const help=await page.evaluate(()=>JSON.parse(localStorage.getItem(
            'cv2011-practice-v1:'+document.body.dataset.base+':m3')).answers[0].help);
        assert.equal(help,'solution');
        await page.locator('#attempt [type=reset]').click();
        assert.equal((await launch.innerText()).trim(),'Start sketching');
        assert.ok(!await count.isVisible());
        assert.equal((await primary.innerText()).trim(),'Start sketching');
        await open();
        assert.equal(await dialog.locator('.knots circle').count(),0);
        await plot.focus();
        for (const key of ['ArrowUp','ArrowUp','Enter','Shift+ArrowRight','Enter'])
            await page.keyboard.press(key);
        assert.equal(await dialog.locator('.knots circle').count(),2);
        await page.keyboard.press('Backspace');
        assert.equal(await dialog.locator('.knots circle').count(),1);
        await click('[data-close]');
        if (!touch) {
            await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{
                get() { throw new Error('storage blocked'); },
            }));
            await page.reload();
            await open();
            await point(0,0); await point(8,0);
            await check('flat');
            assert.ok(await dialog.locator('[data-unsaved]').isVisible());
        }
        assert.deepEqual(errors,[]);
        console.log('Sketch controls, feedback, comparison and reset passed at '+width+' px.');
        await page.close();
    }
} finally {
    await browser.close();
}
