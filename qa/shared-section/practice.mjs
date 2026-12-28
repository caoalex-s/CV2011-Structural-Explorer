// Run against the built folder. Arguments match site-frame.mjs.
import assert from 'node:assert/strict';
const [moduleUrl,base] = process.argv.slice(2);
const {chromium}=await import(moduleUrl);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
const root=new URL('practice/',base);

// Reference answers from independent equilibrium calculations, including
// exact fractions and rounded inputs at the tolerance boundary.
const responses={
    s3:['0','4','8'], s4:['4','4','5.66','-4','8'], h6:['4','4','12','4'],
    j8:['6','6','0','-10','8'], j9:['6','6','12','0','6'],
    t8:['8','10','-32/3','40/3'], t9:['12','0','0','-20'],
    m8:['18','4','6','12','3.46','13.86'], m9:['-3','3','-3','-9','-3','9'],
    m10:['9','18','27','6','-6'], m11:['4','4','-8','4','12','8'],
    s1:['3','3','1','4','4'],
    j1:['0','0','1','2','9','6','1'],
    t3:['10','8','-40/3'],
    t5:['10','8','-2','11.10'],
    t6:['8','10','6','16/3','-16/3'],
    t7:['12','8','-12','12','-4'],
    m3:['3','9','11','1','20','6','22'],
    l2:['2','4','10','20','240'],
    h5:['2.5','2.5','-11/6','13/3','8.25','0.25'],
    s2:['8','8','1'],
    j3:['0','6'],
    j7:['0','0','-10','12.5','7.5'],
    t4:['11.67','25/3','3'],
    m4:['−2','32','-10','-24','-12','-32'],
    m7:['-2.5','3.75','-5','7.5','1.5','0.63'],
};

const sets={
    quiz:['l2','s1','s3','s4','j1','s2','j3','j8','j9','t3','t4','t5','t7','t9','m3','m4','m9','m10'],
    exam:['h5','h6','j7','t6','t8','m7','m8','m11'],
};
const difficulties={
    Easy:['s3','j8','m10','l2','s1','j1','s2','t3'],
    Medium:['s4','h6','j9','t9','m9','j3','t4','t5','m3','m4'],
    Difficult:['t8','m8','m11','h5','j7','t6','t7','m7'],
};

try {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(4000);
    await page.goto(root.href);
    assert.doesNotMatch(await page.locator('.bank-note').innerText(),/Each problem gives its source/);
    for(const width of [320,390,820,1280]) {
        await page.setViewportSize({width,height:850});
        assert.ok(await page.locator('.bank-menu nav').evaluate(nav=>nav.scrollWidth<=nav.clientWidth), 'filters at '+width);
    }
    const groups=await page.locator('.bank-week').evaluateAll(groups=>groups.map(group=>
        [...group.querySelectorAll('.problem-number')].map(number=>number.textContent)));
    assert.deepEqual(groups,[6,6,7,7].map((n,i)=>Array.from({length:n},(_,j)=>(i+1)+'.'+(j+1))));
    const labels=await page.locator('.bank-list a').evaluateAll(links=>Object.fromEntries(
        links.map(link=>[link.pathname.split('/').at(-2),link.querySelector('.meta').textContent])
    ));
    for (const [id,values] of Object.entries(responses)) {
        await page.goto(new URL(id+'/',root).href);
        await page.evaluate(()=>document.fonts.ready);
        assert.equal(await page.locator('.site-header [aria-current=page]').innerText(),'Practice');
        const difficulty=Object.keys(difficulties).find(key=>difficulties[key].includes(id));
        const rating=difficulty+' · '+(sets.exam.includes(id)?'Exam':'Quiz')+' level';
        assert.equal(await page.locator('.problem-head .eyebrow').textContent(),rating,id);
        assert.ok(labels[id].endsWith(rating),id);
        assert.match(await page.locator('.credit').innerText(),/Adapted from|Original problem/);
        assert.ok(await page.locator('#solution').isHidden());
        const lesson=await page.locator('[data-course]').getAttribute('href');
        const target=new URL(lesson,base);
        const chapter=await page.request.get(target.href);
        assert.ok(chapter.ok() && (await chapter.text()).includes('id="'+target.hash.slice(1)+'"'),lesson);
        // Check the words students read, including hidden hints and solutions.
        // Include conditional retry prompts even if the current answer
        // does not trigger them. Check prose separately from SVG labels.
        const unformatted=await page.locator('.problem-body, #solution').evaluateAll(regions=>{
            const matches=[];
            for (const region of regions) {
                const walker=document.createTreeWalker(region,NodeFilter.SHOW_TEXT);
                while (walker.nextNode()) {
                    const node=walker.currentNode;
                    if (node.parentElement.closest('.katex,svg,style,script')) continue;
                    const text=node.textContent.trim();
                    // Ignore sentence-initial articles and Roman case numbers.
                    if (/\b(?:[B-HJ-Z]|[A-H]{2,3}|[pqxywv])\b|\b(?:at|about|nearer|joint|beam) A\b|\d\s*(?:kN|m)\b|[$\\]/.test(text))
                        matches.push(text);
                }
            }
            return matches;
        });
        assert.deepEqual(unformatted,[],id+' has a symbol or unit outside the maths renderer');
        if (id==='j8') assert.deepEqual(await page.locator('fieldset label annotation').allTextContents(),['A','B','D']);
        const prose = await page.locator('article.bank').textContent();
        assert.doesNotMatch(prose, /\b(?:point force|concentrated force|applied couple|distributed load|counterclockwise|bars?)\b/i, id);
        if (id === 'l2') {
            const symbols = await page.locator('.entry annotation').allTextContents();
            for (const term of ['w_A','w_B','W']) assert.ok(symbols.includes(term), term);
        }
        const submit=page.locator('#attempt [type=submit]');
        const letters = await page.locator('.problem-body section:first-child > .part-list .part-letter').allTextContents();
        assert.ok(letters.length >= 3);
        assert.deepEqual(letters, ['(a)','(b)','(c)','(d)','(e)'].slice(0,letters.length));
        assert.deepEqual(await page.locator('#attempt .part-letter').allTextContents(), letters);
        assert.equal(await page.locator('.part-results > div:empty').count(), 0);
        assert.deepEqual(await page.locator('#hint .part-letter').allTextContents(), letters);
        assert.deepEqual(await page.locator('.bank-step h3 > span:first-child').allTextContents(), letters);
        await submit.click();
        assert.match(await page.locator('#outcome').innerText(), /Enter a result/);
        const first=page.locator('.entry input').first();
        if(await first.getAttribute('type')==='radio') await first.check();
        else await first.fill(values[0]);
        await submit.click();
        assert.match(await page.locator('#outcome').innerText(), /Correct so far/);
        assert.equal(await page.locator('.entry[data-correct]').count(),1);
        const fill=async answers=>{
            for(const [index,value] of answers.entries()) {
                const entry = page.locator('.entry').nth(index);
                if(await entry.locator('fieldset').count()) await entry.locator('input').nth(Number(value)).check();
                else await entry.locator('input').fill(value);
            }
            await submit.click();
        };
        await fill(values.map(value=>value==='0'?'1':'0'));
        assert.equal(await page.locator('.entry-tip:visible').count(),values.length);
        assert.equal(await page.locator('.entry [data-verdict=incorrect]:visible').count(),values.length);
        await page.locator('[aria-controls=hint]').click();
        assert.ok(await page.locator('#hint').isVisible());
        await fill(values);
        assert.match(await page.locator('#outcome').innerText(),/^Correct\./,id);
        assert.equal(await page.locator('.entry[data-correct=true]').count(), values.length);
        assert.equal(await page.locator('.entry [data-verdict=correct]:visible').count(),values.length);
        if (id.startsWith('m')) {
            // Numerical answers alone cannot establish that a sketch was made.
            assert.match(await page.locator('.part-progress').textContent(),/In progress/,id);
            const reviews=page.locator('[data-review]');
            assert.equal(await reviews.count(),id==='m4'?2:1);
            for (const box of await reviews.all()) await box.check();
            assert.match(await page.locator('.part-progress').textContent(),/Completed/,id);
        }
        await page.locator('[aria-controls=solution]').click();
        assert.ok(await page.locator('#solution').isVisible());
        assert.equal(await page.locator('.katex-error').count(),0);
        assert.equal(await page.locator('#hint figure:visible').count(),1);
        assert.equal(await page.locator('.bank-step > figure:visible').count(),letters.length);
        // Check the visual sequence independently of the answer fields.
        const steps = page.locator('.bank-step');
        if (id.startsWith('m')) {
            const comparison=steps.last().locator('svg.beam-study');
            assert.equal(await comparison.count(),1,id);
            assert.match(await comparison.textContent(),/V \(kN\).*M \(kN m\).*Deflection/s);
            if (id==='m10') assert.equal(await steps.locator('svg.beam-study').count(),3);
        }
        const paired = {h5:'m7',m7:'h5',j7:'t4',t4:'j7'}[id];
        if (paired) {
            const link = await page.locator('#solution a:not(.practice-models a)').getAttribute('href');
            assert.equal(new URL(link,base).href,new URL(paired+'/',root).href);
        }
        if (id==='l2') {
            assert.equal(await steps.first().locator('figure div > svg').count(),2);
            assert.match(await steps.last().locator('figure').textContent(),/60 kN.*120 kN.*240 kN/s);
        }
        if (id==='j7') {
            const directions = await steps.nth(2).locator('figure').textContent();
            assert.match(directions,/Assumed tension.*Compression/s);
        }
        if (id==='m7') {
            assert.doesNotMatch(await steps.nth(2).textContent(),/0[.]625/);
            assert.match(await steps.nth(3).locator('figure').textContent(),/0[.]625/);
            assert.equal(await page.locator('.bank-step .beam-study.stacked-plot').count(),1);
        }
        for(const width of [320,390,820,1280]){
            await page.setViewportSize({width,height:850});
            assert.deepEqual(await page.evaluate(()=>[
                document.documentElement.scrollWidth>innerWidth,
                ...Array.from(document.querySelectorAll('.bank-figure div > svg')).filter(svg => {
                    const bounds = svg.getBBox();
                    const view = svg.viewBox.baseVal;
                    return bounds.x < -0.5 || bounds.y < -0.5 ||
                        bounds.x + bounds.width > view.width + 0.5 ||
                        bounds.y + bounds.height > view.height + 0.5;
                }).map(svg => svg.closest('figure').innerText),
                ...Array.from(document.querySelectorAll('.bank-figure div > svg')).flatMap(svg => {
                    const labels = Array.from(svg.querySelectorAll('text'));
                    return labels.flatMap((label,index)=>{
                        const a = label.getBoundingClientRect();
                        return labels.slice(index+1).filter(other=>{
                            const b = other.getBoundingClientRect();
                            return Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 &&
                                Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
                        }).map(other=>label.textContent+' overlaps '+other.textContent);
                    });
                }),
                ...Array.from(document.querySelectorAll('.equation.display'))
                    .filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.innerText)
            ]),[false],id+' at '+width);
        }
        for (const selector of ['.problem-body > section:first-child', '#hint', '#solution']) {
            const figure = page.locator(selector+' .bank-figure').last();
            await figure.locator('.enlarge').click();
            await page.locator('.figure-zoom').click();
            assert.ok(await page.locator('.figure-stage.zoomed .bank-figure svg').first().isVisible());
            await page.keyboard.press('Escape');
            await page.locator('.figure-viewer').waitFor({state:'hidden'});
            await figure.waitFor({state:'visible'});
        }
        await page.locator('[type=reset]').click();
        assert.ok(await page.locator('#solution').isHidden());
        assert.ok(await page.locator('#hint').isHidden());
    }
    await page.goto(root.href);
    for (const [filter,count] of Object.entries({'week-1':6,'week-2':6,'week-3':7,'week-4':7,all:26,quiz:18,exam:8})) {
        await page.goto(root.href+'#all');
        await page.locator('[data-filter="'+filter+'"]').click();
        await page.locator('[data-filter="'+filter+'"][aria-current=true]').waitFor();
        assert.equal(await page.locator('.bank-list li:visible').count(),count,filter);
        assert.equal(await page.locator('.bank-week:visible').count(),filter.startsWith('week-')?1:4,filter);
    }
    for(const [filter,ids] of Object.entries({...sets,'week-3':['t3','t4','t5','t6','t7','t8','t9']})) {
        await page.goto(root.href+'#all');
        await page.locator('[data-filter="'+filter+'"]').click();
        await page.locator('[data-filter="'+filter+'"][aria-current=true]').waitFor();
        await page.locator('.bank-list li:visible a').first().click();
        const back=new URL('#'+filter,root).href;
        for (const [index,id] of ids.entries()) {
            await page.waitForURL(new URL(id+'/#'+filter,root).href);
            assert.deepEqual(await page.locator('[data-back]').evaluateAll(links=>links.map(link=>link.href)),[back,back]);
            assert.ok((await page.locator('[data-back]').first().innerText()).endsWith((index+1)+' of '+ids.length));
            assert.equal(await page.locator('[data-previous]:visible').count(),index ? 2 : 0);
            if (index) {
                const prev=new URL(ids[index-1]+'/#'+filter,root).href;
                assert.deepEqual(await page.locator('[data-previous]').evaluateAll(links=>links.map(link=>link.href)),[prev,prev]);
            }
            await page.locator('[data-next]').nth(index%2).click();
        }
        await page.waitForURL(back);
    }
    await page.goto(root.href+'#week-4');
    await page.locator('[data-filter=exam]').click();
    await page.waitForURL(root.href+'#week-4-exam');
    await page.locator('[data-filter=exam][aria-current=true]').waitFor();
    assert.deepEqual(await page.locator('.bank-list li:visible').evaluateAll(rows=>rows.map(row=>row.dataset.id)),['m7','m8','m11']);
    await page.locator('[data-id=m8] a').click();
    await page.locator('[data-course]').click();
    await page.locator('.practice-return:visible').click();
    await page.waitForURL(new URL('m8/#week-4-exam',root).href);
    await page.locator('[data-next]').first().click();
    await page.waitForURL(new URL('m11/#week-4-exam',root).href);
    await page.locator('[aria-controls=solution]').click();
    await page.locator('.practice-models a').click();
    await page.locator('.bank-return a').click();
    await page.waitForURL(new URL('m11/#week-4-exam',root).href);
    await page.locator('[data-back]').first().click();
    await page.locator('[data-filter=exam]').click();
    await page.waitForURL(root.href+'#week-4');
    await page.locator('[data-filter=exam][aria-current=false]').waitFor();
    assert.equal(await page.locator('.bank-list li:visible').count(),7);
    // Keep the first visible lesson link correct even before modules arrive.
    const early=await browser.newPage({viewport:{width:390,height:830}});
    let resumeModules;
    const delayed=new Promise(resolve=>{resumeModules=resolve;});
    await early.route('**/_astro/*.js',async route=>{await delayed;await route.continue();});
    try {
        await early.goto(new URL('m3/#week-4-quiz',root).href,{waitUntil:'commit'});
        const link=early.locator('[data-course]');
        await link.waitFor();
        const destination=new URL(await link.getAttribute('href'),base);
        assert.equal(destination.searchParams.get('set'),'week-4-quiz');
        assert.equal(destination.hash,'#mixed-load');
    } finally {
        resumeModules();
        await early.waitForLoadState('load');
        await early.close();
    }
    assert.deepEqual(errors,[]);
    console.log('Twenty-six practice problems, answer checks, lesson links, figure controls, widths and filters passed.');
} finally {
    await browser.close();
}
