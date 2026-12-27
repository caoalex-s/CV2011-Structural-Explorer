// Exercise the other six beams in the built site. Each point is [x, height,
// optional incoming shape, optional height at the middle of the parabola].
// Heights are approximate sketches, independent of the overlay samples.
import assert from 'node:assert/strict';
const cases={
    m4:{
        V:[[0,-.1],[2,-.1],[2,-.4],[6,-.4],[6,.9],[8,.4]],
        M:[[0,0],[2,-.12],[4,-.72],[4,-.36],[6,-.96],[8,0,'parabola',-.39]],
        uy:[[0,0],[3.5,.39],[6,0],[8,-.95]],
    },
    m7:{
        V:[[0,-.23],[3,-.23],[3,.3],[5.5,.3],[5.5,-.3],[7,-.3],[8,-.9],[8,.9],[10,-.3]],
        M:[[0,0],[2,-.66],[2,-.12],[3,-.45],[4,0],[5.5,.675],[7,0],
            [8,-.9,'parabola',-.34],[10,0,'parabola',0]],
        uy:[[0,0],[1.5,.35],[3,0],[4,-.55],[5.5,-.9],[7,-.46],[8,0],[9,.1],[10,0]],
    },
    m8:{
        V:[[0,.45],[6,-.9,'parabola',.11]],
        M:[[0,0],[3.5,.9,'cubic'],[6,0,'cubic']],
        uy:[[0,0],[3.1,-.9],[6,0]],
    },
    m9:{
        V:[[0,-.5],[6,-.5]],
        M:[[0,0],[3,-.8],[3,.8],[6,0]],
        uy:[[0,0],[1.75,.9],[3,0],[4.25,-.9],[6,0]],
    },
    m10:{
        V:[[0,.9],[3,.45],[3,-.45],[6,-.9]],
        M:[[0,0],[3,.9,'parabola',.53],[6,0,'parabola',.53]],
        uy:[[0,0],[3,-.9],[6,0]],
    },
    m11:{
        V:[[0,.45],[2,.45],[2,-.9],[4,-.9],[4,.45],[6,.45],[10,-.45]],
        M:[[0,0],[2,.88],[4,-.88],[6,0],[10,0,'parabola',.44]],
        uy:[[0,0],[1.75,-.7],[4,0],[6,-.68],[7.5,-.95],[10,0]],
    },
};
const [moduleUrl,base,output]=process.argv.slice(2);
const {chromium}=await import(moduleUrl);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
const verdict={V:'shearOK',M:'momentOK',uy:'deflectionOK'};
const failures=[];
try {
    for (const width of [320,1280]) {
        const touch=width===320;
        const page=await browser.newPage({viewport:{width,height:touch?720:880},hasTouch:touch});
        page.setDefaultTimeout(5000);
        page.on('pageerror',error=>failures.push(error.message));
        const session=await page.context().newCDPSession(page);
        const dialog=page.locator('.beam-sketch dialog');
        const plot=dialog.locator('.plot svg');
        const click=async selector=>{
            const control=page.locator(selector);
            if (touch) await control.tap();
            else await control.click();
        };
        for (const [id,drawings] of Object.entries(cases)) {
            await page.goto(new URL('practice/'+id+'/#week-4',base).href);
            await click('.figure-action .launch');
            const layout=JSON.parse(await dialog.getAttribute('data-layout'));
            const span=layout.stations.at(-1);
            assert.equal(span,drawings.V.at(-1)[0]);
            assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
            for (const [field,points] of Object.entries(drawings)) {
                await click('[data-field='+field+']');
                const box=await plot.boundingBox();
                const screenX=x=>box.x+box.width*(layout.left+layout.width*x/span);
                const screenY=y=>box.y+box.height/2-(box.height/2-14)*y;
                let current=field==='uy'?'cubic':'line';
                for (const [x,y,shape=current,mid] of points) {
                    if (current!==shape) {
                        await click('[data-shape='+shape+']');
                        current=shape;
                    }
                    if (touch) await page.touchscreen.tap(screenX(x),screenY(y));
                    else await page.mouse.click(screenX(x),screenY(y));
                    if (mid===undefined) continue;
                    const handle=await plot.locator('.knots rect').last().boundingBox();
                    const start={x:handle.x+5,y:handle.y+5};
                    if (touch) {
                        for (const [type,touchPoints] of [
                            ['touchStart',[start]],['touchMove',[{...start,y:screenY(mid)}]],['touchEnd',[]],
                        ]) await session.send('Input.dispatchTouchEvent',{type,touchPoints});
                    } else {
                        await page.mouse.move(start.x,start.y);
                        await page.mouse.down();
                        await page.mouse.move(start.x,screenY(mid),{steps:4});
                        await page.mouse.up();
                    }
                }
                if (!touch && id==='m11' && field==='M') {
                    const handle=plot.locator('.knots rect').last();
                    const before=await handle.boundingBox();
                    await plot.focus();
                    await page.keyboard.press('Shift+ArrowUp');
                    assert.ok((await handle.boundingBox()).y<before.y);
                    await page.keyboard.press('Backspace');
                    assert.equal((await handle.boundingBox()).y,before.y);
                }
                await click('[data-check]');
                const key=await dialog.locator('[data-prompt]:visible').getAttribute('data-prompt');
                if (key!==verdict[field]) {
                    const attempt=await page.evaluate(id=>JSON.parse(JSON.parse(localStorage.getItem(
                        'cv2011-practice-v1:'+document.body.dataset.base+':'+id)).sketch),id);
                    failures.push([width,id,field,key,attempt[field].map(p=>[+p.x.toFixed(2),+p.y.toFixed(2),+p.bow.toFixed(2)])]);
                }
                await click('[data-compare]');
                assert.ok(await plot.locator('.reference').getAttribute('d'));
                if (output) await dialog.screenshot({path:output+'/'+id+'-'+field+'-'+width+'.png'});
                await click('[data-clear]');
                await page.keyboard.press('Escape');
                await click('.figure-action .launch');
                await click('[data-field='+field+']');
                await click('[data-undo]');
                assert.equal(await plot.locator('.knots circle').count(),points.length);
            }
            await page.keyboard.press('Escape');
            assert.equal(await page.locator('[data-sketch-count]').innerText(),'3 of 3 drawn');
            assert.ok(!await page.locator('[data-review]').last().isChecked());
            console.log(width,id,'sketches drawn and restored');
        }
        await page.close();
    }
    if (failures.length) throw new Error(JSON.stringify(failures));
} finally { await browser.close(); }
