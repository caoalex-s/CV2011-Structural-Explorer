import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({resolve(specifier, context, next) {
    if (context.parentURL?.includes('/web/') && specifier.startsWith('./') && specifier.endsWith('.js'))
        return next(specifier.replace(/\.js$/, '.ts'), context);
    return next(specifier, context);
}});

const {practiceBeamModel:beam, practiceTrussModel:truss} = await import('../web/practice-models.ts');
const {analyse} = await import('../web/engine.ts');
const {solve,validate} = await import('../web/ideal-truss.ts');
const {sectionCentres} = await import('../web/section-centres.ts');
const {trussByJoints,retainedSection,renderRetainedSection} = await import('../web/truss-course-statics.ts');

function close(actual,expected) {
    assert.ok(Math.abs(actual-expected)<1e-8, actual+' should equal '+expected);
}

test('Practice beam reactions and support directions match the problems',()=>{
    assert.equal(analyse(beam('s1-wall')).status,'unstable');
    for (const [id,expected] of Object.entries({
        s1:[4,4], l2:[60,60], 'l2-edge':[30,30], h5:[-11/6,13/3,8.25,.25],
        m3:[9,11], m4:[-2,32], m7:[-11/6,13/3,15,2.5],
    })) {
        const result=analyse(beam(id));
        assert.equal(result.status,'stable',id);
        assert.equal(result.reactions.length,expected.length);
        expected.forEach((value,index)=>close(result.reactions[index].fy,value));
    }
});

test('Only the flat stability case has a truss mechanism',()=>{
    for (const id of ['s2','s2-flat','j1','j3','j7','t3','t4','t5','t6','t7']) {
        const model=truss(id);
        validate(model);
        assert.equal(solve(model).motions.length,id==='s2-flat'?1:0,id);
    }
});

function memberForce(model,ids,centre,name) {
    const {section}=retainedSection(model,[...ids],centre);
    const index=section.unknowns.findIndex(force=>force.display==='F_{'+name+'}');
    assert.notEqual(index,-1,name);
    return section.values[index];
}

test('The added point load at B changes BF from zero to tension',()=>{
    close(trussByJoints(truss('j3')).solved.get('BF'),0);
    close(trussByJoints(truss('j3-loaded')).solved.get('BF'),6);
});

test('The external moment centre is independent of the structural model',()=>{
    const retained=new Set('ABE');
    const parallel=truss('t3');
    assert.equal(sectionCentres(parallel,retained).length,0);
    close(memberForce(parallel,'ABE','B','EF'),-40/3);
    const drawing=truss('t5');
    const original=structuredClone(drawing);
    const [centre]=sectionCentres(drawing,retained);
    assert.equal(centre.key,'@BC-EF');
    close(centre.point.x,-2);
    close(centre.point.y,0);
    close(memberForce(drawing,'ABE',centre.key,'BF'),52*Math.sqrt(41)/30);
    assert.deepEqual(drawing,original);

    // Moving F gives a fractional arm, then a line through the existing pin A.
    const top=drawing.joints.find(node=>node.id==='F');
    top.y=6.5;
    close(sectionCentres(drawing,retained)[0].point.x,4/7);
    const html=renderRetainedSection(drawing,[...retained],centre.key);
    assert.match(html,/\\frac\{4\}\{7\}/);
    assert.doesNotMatch(html,/math-error|NaN/);
    top.y=6;
    assert.equal(sectionCentres(drawing,retained).length,0);
    assert.equal(retainedSection(drawing,[...retained],centre.key),undefined);
    assert.equal(drawing.joints.length,6);
});

test('Two moment centres isolate the two K-truss chords',()=>{
    close(memberForce(truss('t6'),'ABL','L','BC'),16/3);
    close(memberForce(truss('t6'),'ABL','B','LK'),-16/3);
});

test('Compound truss pin components use the edited member forces',()=>{
    const drawing=truss('t7');
    close(memberForce(drawing,'AB','C','BD'),-12);
    const pin=()=>renderRetainedSection(drawing,['A','B'],'C','C');
    assert.match(pin(),/C_x=9\+3=12/);
    assert.match(pin(),/C_y=0-4=-4/);
    const right=renderRetainedSection(drawing,['C','D','E'],'C','C');
    assert.match(right,/C_x=-9-3=-12/);
    assert.match(right,/C_y=0\+4=4/);
    const rightPart=retainedSection(drawing,['C','D','E'],'C');
    const leftPart=retainedSection(drawing,['A','B'],'C');
    const pinLoads=[...rightPart.section.known,...leftPart.section.known].filter(f=>f.point.id==='C');
    assert.deepEqual(pinLoads.map(f=>f.y),[-12]);
    for(const node of drawing.joints) node.fy*=2;
    assert.match(pin(),/C_x=18\+6=24/);
    assert.match(pin(),/C_y=0-8=-8/);
});
