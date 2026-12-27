import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {newAttempt,parseAnswer,summary,strongest} from '../src/practice/progress.ts';

registerHooks({resolve(specifier,context,next) {
    if (/\/(web|src\/practice)\//.test(context.parentURL) && specifier.startsWith('.') && specifier.endsWith('.js'))
        return next(specifier.replace(/\.js$/,'.ts'),context);
    return next(specifier,context);
}});
const {problems}=await import('../src/practice/problems.ts');
const {feedbackFor}=await import('../src/practice/feedback.ts');

test('Practice accepts signed fractions and rejects invalid denominators and units',()=>{
    assert.equal(parseAnswer(' −11 / 6 '),-11/6);
    assert.equal(parseAnswer('0,625'),.625);
    assert.equal(parseAnswer('+.5'),.5);
    for (const raw of ['','1/0','0/0','2/3/4','3 kN','2e3','1/'+'9'.repeat(400)]) {
        assert.ok(!Number.isFinite(parseAnswer(raw)),raw);
    }
});

test('Opening help alone never counts as progress or reclassifies earlier answers',()=>{
    const state=newAttempt(2,3);
    state.help='solution';
    assert.equal(summary(state).status,'new');
    state.answers[0].raw='0';
    state.complete[0]=true;
    assert.equal(summary(state).next,1);
    assert.equal(summary(state).help,'first');
    state.reviews[1]='solution';
    state.complete[1]=true;
    assert.equal(summary(state).help,'solution');
    assert.equal(summary(state).next,2);
    assert.equal(strongest('feedback','hint','first'),'hint');
});

test('Every problem has diagnostic feedback and a single way to complete each part',()=>{
    let fields=0, reviews=0, prompts=0;
    for(const problem of problems) {
        let count=0;
        for (const [i,part] of problem.parts.entries()) {
            assert.notEqual(!!part.compare,!!part.answers?.length,problem.id);
            if (part.compare) reviews++;
            for (const [j,answer] of (part.answers??[]).entries()) {
                fields++;
                const name='('+String.fromCharCode(97+i)+')'+j;
                const rules=feedbackFor(problem.id,name,answer);
                const values=rules.map(rule=>rule.value);
                assert.equal(new Set(values).size,values.length);
                for (const value of values) {
                    assert.ok(Math.abs(value-answer.value)>(answer.unit ? .005000001 : 0),problem.id+name);
                    if (answer.choices) assert.ok(answer.choices[value]);
                }
                if(answer.label.startsWith('$F_{') && answer.value) {
                    assert.ok(rules.some(rule=>rule.value===-answer.value && rule.memberSign),problem.id+name);
                }
                count+=rules.length;
            }
        }
        assert.ok(count,problem.id);
        prompts+=count;
    }
    assert.equal(fields,125);
    assert.equal(reviews,13);
    console.log(prompts+' feedback cases for '+fields+' fields and '+reviews+' self-checks');
});
