// Run with the Playwright module URL and the local installation root.
import assert from 'node:assert/strict';
const [moduleUrl,base]=process.argv.slice(2);
const {chromium}=await import(moduleUrl);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
const errors=[];
async function openPage(width) {
    const page=await browser.newPage({viewport:{width,height:820},hasTouch:true});
    page.setDefaultTimeout(6000);
    page.on('pageerror',error=>errors.push(error.message));
    return page;
}
try {
    for (const width of [320,390]) {
        const p=await openPage(width);
        const go=path=>p.goto(new URL(path,base).href);
        const tap=selector=>p.locator(selector).tap();
        for (const [week,task] of [[2,'bracing'],[3,'warren']]) {
            await go('learn/week-'+week+'/#independent-'+task);
            const plate=p.locator('#independent-'+task+' .compact-truss');
            await plate.waitFor();
            assert.match(await plate.getAttribute('aria-label'),week===2?/AF, EB and BG/:/18 kN.*6 kN/);
            const start=await plate.boundingBox();
            await tap('#independent-'+task+' .enlarge:visible');
            const enlarged=p.locator('.figure-viewer .compact-truss');
            assert.ok((await enlarged.boundingBox()).width>start.width*1.35);
            await tap('.figure-zoom');
            assert.ok((await enlarged.boundingBox()).width<=width);
            await p.keyboard.press('Escape');
        }
        for (const [id,choices] of [['s1',['y','x','xy']],['j9',['up','zero']]]) {
            await go('practice/'+id+'/');
            const verdict=row=>p.locator('[data-result-row="'+row+'"] .answer-verdict');
            const pick=(row,value)=>tap('[data-row="'+row+'"][data-choice="'+value+'"]');
            await pick(0,choices[0]);
            await tap('[data-check-choice]');
            assert.equal(await verdict(0).innerText(),'Correct');
            assert.equal(await verdict(1).innerText(),'Unanswered');
            await pick(1,id==='j9'?'down':'y');
            if (id==='s1') await pick(2,'x');
            await tap('[data-check-choice]');
            assert.equal(await verdict(0).innerText(),'Correct');
            assert.equal(await verdict(1).innerText(),'Incorrect');
            assert.equal(await p.locator('.decision .reason:visible').count(),choices.length-1);
            if (id==='j9') {
                const feedback=p.locator('[data-result-row="1"] .case-feedback');
                assert.equal(await feedback.locator('.answer-verdict').innerText(),'Incorrect');
                assert.deepEqual(await feedback.locator('annotation').allTextContents(),['D','B']);
            }
            assert.equal(await p.locator('[data-summary]').innerText(),'1 of '+choices.length+' correct');
            const count=await p.locator('[data-summary]').boundingBox();
            assert.ok(count.y>=0 && count.y+count.height<=820);
            await pick(1,choices[1]);
            assert.ok(await verdict(1).isHidden());
            assert.ok(await verdict(0).isVisible());
            assert.equal(await p.locator('[data-summary]').innerText(),'');
            if (id==='s1') await pick(2,'xy');
            await tap('[data-check-choice]');
            assert.ok(await p.locator('.decision .balance').isVisible());
            assert.equal(await p.locator('.decision [data-verdict=correct]:visible').count(),choices.length);
            await p.reload();
            assert.equal(await p.locator('[data-choice][aria-pressed=true]').count(),choices.length);
        }
        await go('practice/t3/#week-3');
        await p.locator('.entry input').first().fill('10');
        for (const joint of 'ABE') await tap('[data-choice='+joint+']');
        await p.locator('.decision [data-mode]').last().tap();
        await tap('[data-choice=C]');
        await tap('[data-check-choice]');
        assert.ok(await p.locator('.balance').isHidden());
        assert.deepEqual(await p.locator('.decision .answer-verdict:visible').allInnerTexts(),['Correct','Incorrect']);
        assert.deepEqual(await p.locator('[data-explanation] annotation').allTextContents(),['BF','C']);
        await tap('[data-choice=B]');
        await tap('[data-check-choice]');
        assert.ok(await p.locator('.balance').isVisible());
        await tap('.try-model a');
        await p.locator('.bank-return a').waitFor();
        assert.ok(await p.locator('[data-activity=model][aria-pressed=true]').isVisible());
        await tap('[data-activity=analyse]');
        await tap('.bank-return a');
        await p.locator('[data-selected]').waitFor();
        assert.equal(new URL(p.url()).hash,'#week-3');
        assert.equal(await p.locator('.entry input').first().inputValue(),'10');
        assert.deepEqual(await p.locator('[data-selected] annotation').allTextContents(),['A','B','E','B']);
        assert.ok(await p.locator('#solution').isHidden());
        const attempt=await p.evaluate(()=>JSON.parse(localStorage.getItem('cv2011-practice-v1:'+document.body.dataset.base+':t3')));
        assert.equal(attempt.help,'model');
        assert.equal(attempt.answers[0].help,'first');
        await go('practice/m3/#week-4');
        await tap('.predict-shape');
        assert.ok(await p.locator('[data-field=uy][aria-pressed=true]').isVisible());
        await p.keyboard.press('Escape');
        const fields=p.locator('.entry input');
        for (const [i,value] of ['3','9','11','1','20','6','22'].entries()) await fields.nth(i).fill(value);
        await tap('#attempt [type=submit]');
        for (const expected of ['Start sketching','Continue sketching']) {
            await go('practice/#week-4');
            await tap('.continue-practice');
            const launch=p.locator('.figure-action .launch');
            await launch.waitFor();
            await p.waitForFunction(()=>document.activeElement?.matches('.figure-action .launch'));
            assert.equal((await launch.innerText()).trim(),expected);
            const box=await launch.boundingBox();
            assert.ok(box.y>=0 && box.y+box.height<=820);
            await launch.tap();
            const plot=p.locator('.plot svg');
            await plot.focus();
            await p.keyboard.press('ArrowUp');
            await p.keyboard.press('Enter');
            await p.keyboard.press('Escape');
        }
        assert.deepEqual(errors,[]);
        await p.close();
        console.log('Verified truss figures, choices, Sandbox assistance and sketch resume at',width);
    }

    // Deny both storage getters, including during workspace initialisation.
    for (const path of ['#sandbox','?exercise=ideal-planar-truss#sandbox']) {
        const p=await openPage(390);
        await p.addInitScript(()=>{
            for (const key of ['localStorage','sessionStorage'])
                Object.defineProperty(window,key,{get(){throw new DOMException('blocked','SecurityError')}});
        });
        await p.goto(new URL(path,base).href);
        await p.locator('[data-activity=model]').waitFor();
        assert.equal(await p.locator('#temporary-storage').count(),1);
        const truss=path.startsWith('?');
        if (truss) {
            await p.getByRole('button',{name:'Workspace',exact:true}).click();
            await p.locator('#rotate').click();
        } else {
            await p.getByRole('button',{name:'New drawing',exact:true}).click();
            await p.getByRole('button',{name:'Workspace',exact:true}).click();
            await p.locator('.recover-drawing').click();
        }
        await p.locator('[data-activity=analyse]').click();
        await p.locator('[data-activity=solve]').click();
        const saving=p.waitForEvent('download');
        await p.locator('#temporary-storage button').click();
        const file=await saving;
        assert.match(file.suggestedFilename(),truss?/truss.json$/:/model.json$/);
        assert.deepEqual(errors,[]);
        await p.close();
        console.log('Verified storage fallback, editing and export for',path);
    }
} finally { await browser.close(); }
