import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({resolve(specifier, context, next) {
    if (context.parentURL?.includes('/web/') && specifier.startsWith('./') && specifier.endsWith('.js'))
        return next(specifier.replace(/\.js$/, '.ts'), context);
    return next(specifier, context);
}});

const {practiceBeamModel:beam, practiceTrussModel:truss} = await import('../web/practice-models.ts');
const {analyse,evaluateSection} = await import('../web/engine.ts');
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
        s3:[8,4], s4:[8,4], h6:[4,12,4], m8:[6,12], m9:[-3,3], m10:[12,12], m11:[4,12,4],
        m3:[9,11], m4:[-2,32], m7:[-11/6,13/3,15,2.5],
    })) {
        const result=analyse(beam(id));
        assert.equal(result.status,'stable',id);
        assert.equal(result.reactions.length,expected.length);
        expected.forEach((value,index)=>close(result.reactions[index].fy,value));
    }
});

test('Only the flat stability case has a truss mechanism',()=>{
    for (const id of ['s2','s2-flat','j1','j3','j7','t3','t4','t5','t6','t7','j8','j9','t8','t9']) {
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

test('Inclined bearing components and paired truss loads agree with equilibrium',()=>{
    const {reactions}=analyse(beam('s4'));
    close(reactions[0].fx,-4);
    close(reactions[1].fx,4);
    for (const [id,expected] of Object.entries({
        j8:{AD:-10,AB:8,BD:0}, j9:{BD:12},
        t8:{EF:-32/3,BC:40/3}, t9:{BF:0,CF:0,FD:-20},
    })) {
        const forces=trussByJoints(truss(id)).solved;
        for (const [name,value] of Object.entries(expected)) {
            close(forces.get(name)??forces.get([...name].reverse().join('')),value);
        }
    }
});

test('Practice shear and moment diagrams match both faces of the Sandbox cuts',()=>{
    // Use the engine fields directly so the same check covers the hinged beam.
    function cut(elements,x,face) {
        for (const element of elements) {
            const start=evaluateSection(element,0).x;
            const end=evaluateSection(element,1).x;
            if (face==='left'?start<x && x<=end:start<=x && x<end)
                return evaluateSection(element,(x-start)/(end-start));
        }
        assert.fail('Missing '+face+' face at '+x);
    }
    // station, shear on the left and right, moment on the left and right
    const stations={
        m8:[[Math.sqrt(12),0,0,8*Math.sqrt(3),8*Math.sqrt(3)]],
        m9:[[3,-3,-3,-9,9]],
        m10:[[3,6,-6,27,27]],
        m11:[[2,4,-8,8,8],[4,-8,4,-8,-8],[6,4,4,0,0],[8,0,0,4,4]],
    };
    for (const [id,sections] of Object.entries(stations)) {
        const {elements}=analyse(beam(id));
        for (const [x,before,after,leftMoment,rightMoment] of sections) {
            const left=cut(elements,x,'left'), right=cut(elements,x,'right');
            close(left.V,before);
            close(right.V,after);
            close(left.M,leftMoment);
            close(right.M,rightMoment);
        }
    }
});

test('Single hinge starts with HC and transfers the current hinge force to AH',async()=>{
    const {renderStability}=await import('../web/week01-stability.ts');
    for (const id of ['m11','h6']) {
        const model=beam(id);
        if (id==='h6') model.loads[1].t=.25;
        const analysis=analyse(model);
        const html=renderStability(model,analysis);
        assert.doesNotMatch(html,/classification-only|undefined|NaN|math-error/);
        assert.deepEqual([...html.matchAll(/aria-label="Free body of (\w+)"/g)].map(m=>m[1]),['HC','AH']);
        const hinge=id==='h6'?6:4;
        assert.ok(html.includes('{H}_y='+hinge+'\\,'));
        assert.ok(html.includes(hinge+' kN downwards'));
        for (const [index,label] of ['A','B','C'].entries()) {
            const value=Math.round(analysis.reactions[index].fy);
            assert.ok(html.includes('{'+label+'}_y='+value+'\\,'),label);
        }
    }
});

test('Compound diagrams follow the current loading on one and two hinge beams',async()=>{
    const {renderStability}=await import('../web/week01-stability.ts');
    const cases=[
        // id, intensity, hinge names, final interval equations and limiting moments
        ['m11',2,'H','4-2u','4u-u^2',8,-8],
        ['m11',3,'H','6-3u','6u-1.5u^2',6,-12],
        ['m7',5,'DE','7.5-5u','-5+7.5u-2.5u^2',3.75,-5],
        ['m7',3,'DE','5-3u','-4+5u-1.5u^2',3.75,-4],
    ];
    for (const [id,intensity,hinges,shear,moment,maximum,minimum] of cases) {
        const model=beam(id);
        for(const load of model.loads) if(load.kind==='distributed') load.fy=load.qEnd=-intensity;
        const analysis=analyse(model);
        const member=model.members.at(-1).id;
        const html=renderStability(model,analysis,{model,member,station:.5,side:'right'});
        assert.doesNotMatch(html,/undefined|NaN|math-error|Infinity/);
        assert.ok(html.includes('V(X)='+shear+'<'));
        assert.ok(html.includes('M(X)='+moment+'<'));
        assert.ok(html.includes('M_{\\max}='+maximum+'\\,'));
        assert.ok(html.includes('M_{\\min}='+minimum+'\\,'));
        for(const h of hinges) assert.ok(html.includes('M('+h+'^-)=0,\\quad M('+h+'^+)=0'));
        assert.ok(html.includes('The hinge permits different rotations'));
        assert.equal((html.match(/class="beam-interval"/g)??[]).length,id==='m7'?7:4);
        // The numerical engine assembles the members independently of the
        // free-body calculation. Compare the peak and trough at actual cuts.
        const samples=analysis.elements.flatMap(e=>Array.from({length:101},(_,i)=>evaluateSection(e,i/100).M));
        close(Math.max(...samples),maximum);
        close(Math.min(...samples),minimum);
        assert.doesNotMatch(renderStability(model,analysis),/class="beam-interval"/);
    }
});
