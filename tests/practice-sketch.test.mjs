import test from 'node:test';
import assert from 'node:assert/strict';
import {checkBeamSketch,checkPartSpan,emptyDrawing,interpolate,readDrawing,trace,risingInterval} from '../src/practice/sketch.ts';

const knot=(x,y,shape='line',bow=0)=>({x,y,shape,bow});
const shear=[knot(0,.72),knot(4,.08),knot(6,.08),knot(6,-.88),knot(8,-.88)];
const moment=[knot(0,0),knot(4,.8,'parabola',.16),knot(6,.88),knot(8,0)];
const deflection=[knot(0,0),knot(4,-.9,'cubic'),knot(8,0,'cubic')];

test('Part-span loading accepts a qualitative sketch at different vertical scales',()=>{
    for (const factor of [.12,.66,1]) {
        const scale=points=>points.map(p=>({...p,y:p.y*factor,bow:p.bow*factor}));
        assert.equal(checkPartSpan('V',scale(shear)),'shearOK');
        assert.equal(checkPartSpan('M',scale(moment)),'momentOK');
        assert.equal(checkPartSpan('uy',scale(deflection)),'deflectionOK');
    }
});

test('Shear can close at the supports but must jump at the point load',()=>{
    assert.equal(checkPartSpan('V',[knot(0,0),...shear,knot(8,0)]),'shearOK');
    assert.equal(checkPartSpan('V',[knot(0,-.2),...shear]),'closure');
    assert.equal(checkPartSpan('V',shear.toSpliced(2,1)),'jump');
    assert.equal(checkPartSpan('V',shear.with(3,knot(6,.4))),'shearSign');
    assert.equal(checkPartSpan('V',shear.with(1,knot(4,.08,'parabola',.1))),'loaded');
    assert.equal(checkPartSpan('V',shear.with(4,knot(8,-.2))),'unloaded');
    assert.equal(checkPartSpan('V',shear.slice(1)),'span');
});

test('Moment distinguishes a corner from a jump, and a parabola from a chord',()=>{
    assert.equal(checkPartSpan('M',moment.toSpliced(3,0,knot(6,.7))),'continuous');
    assert.equal(checkPartSpan('M',moment.with(2,knot(6,.4))),'peak');
    assert.equal(checkPartSpan('M',moment.with(1,knot(4,.8))),'parabolic');
    assert.equal(checkPartSpan('M',moment.with(1,knot(4,.8,'parabola',-.1))),'parabolic');
    assert.equal(checkPartSpan('M',moment.with(3,knot(8,0,'parabola',-.1))),'linear');
    assert.equal(checkPartSpan('M',moment.with(1,knot(4,-.8))),'sagging');
    assert.equal(checkPartSpan('M',moment.with(0,knot(0,.5))),'moments');
    assert.equal(interpolate(moment,1,.5).y,.56);
});

test('Deflection needs a smooth low point away from the moment maximum',()=>{
    assert.equal(checkPartSpan('uy',deflection.with(0,knot(0,.4))),'supports');
    assert.equal(checkPartSpan('uy',deflection.with(1,knot(4,.5,'cubic'))),'down');
    assert.equal(checkPartSpan('uy',deflection.with(1,knot(6,-.8,'cubic'))),'minimum');
    assert.equal(checkPartSpan('uy',deflection.with(1,knot(4,-.8))),'smooth');
    assert.ok(trace(deflection).every(p=>p.y>=-.9 && p.y<=0));
});

test('Saved diagrams require ordered, bounded points',()=>{
    const drawing={...emptyDrawing(),V:shear,M:moment,uy:deflection};
    assert.deepEqual(readDrawing(JSON.stringify(drawing),8),drawing);
    for (const bad of [knot(9,0),knot(0,2),knot(0,0,'spline'),knot(0,null),knot(0,0)]) {
        assert.throws(()=>readDrawing(JSON.stringify({...drawing,V:[...shear,bad]}),8));
    }
});

// Independent ordinates at load changes. Negative cases should elicit the
// structural prompt before numerical precision or the vertical scale matters.
test('A clockwise applied moment jumps upwards and leaves the shear unchanged',()=>{
    const layout={stations:[0,3,6],supports:[0,6],hinges:[]};
    const reference=[knot(0,0),knot(3,-1),knot(3,1),knot(6,0)];
    const check=points=>checkBeamSketch('m9','M',points,layout,reference);
    assert.equal(check(reference),'momentOK');
    assert.equal(check(reference.map(p=>({...p,y:-p.y}))),'momentJump');
    assert.equal(check(reference.toSpliced(2,1)),'momentJump');
    const constant=[knot(0,-1),knot(6,-1)];
    const wrong=[knot(0,-1),knot(3,-1),knot(3,.5),knot(6,.5)];
    assert.equal(checkBeamSketch('m9','V',wrong,layout,constant),'shearJump');
    assert.equal(checkBeamSketch('m9','V',constant,layout,constant),'shearOK');
});

test('An internal hinge allows different tangents but keeps one displacement',()=>{
    const points=[knot(0,0),knot(4,0,'cubic'),knot(6,-.6,'cubic'),knot(8,-.9,'cubic'),knot(10,0,'cubic')];
    const limits=hinges=>[
        (-.6-interpolate(points,2,.999,hinges).y)/.002,
        (interpolate(points,3,.001,hinges).y+.6)/.002,
    ];
    const regular=limits([]), hinged=limits([6]);
    assert.ok(Math.abs(regular[0]-regular[1])<.001);
    assert.ok(Math.abs(hinged[0]-hinged[1])>.05);
    assert.equal(interpolate(points,2,1,[6]).y,interpolate(points,3,0,[6]).y);
    const layout={stations:[0,2,4,6,10],supports:[0,4,10],hinges:[6]};
    const check=p=>checkBeamSketch('m11','uy',p,layout,trace(points,[6]));
    assert.equal(check(points.toSpliced(2,1)),'hingeRotation');
    assert.equal(check(points.toSpliced(2,0,knot(6,0))),'unbroken');
    assert.equal(check(points.with(1,knot(4,.2,'cubic'))),'supports');
});

test('A triangular load needs a parabolic shear and a cubic moment',()=>{
    const layout={stations:[0,6],supports:[0,6],hinges:[]};
    const reference=[knot(0,.5),knot(3,.125),knot(6,-1)];
    const check=p=>checkBeamSketch('m8','V',p,layout,reference);
    assert.equal(check([knot(0,.5),knot(6,-1)]),'curvedShear');
    assert.equal(check([knot(0,.5),knot(6,-1,'parabola',.375)]),'shearOK');
    assert.equal(check([knot(0,.2),knot(6,-.4,'parabola',.15)]),'shearOK');
    assert.equal(check([knot(0,0),knot(0,.5),knot(6,-1,'parabola',.375),knot(6,0)]),'shearOK');
    assert.equal(check([knot(0,.5),knot(1.5,-.35,'parabola',.25),
        knot(3,.12,'parabola',.25),knot(6,-.9,'parabola',.25)]),'risingShear');
    const peak=[knot(0,0),knot(3.5,.75,'cubic'),knot(6,0,'cubic')];
    const checkMoment=p=>checkBeamSketch('m8','M',p,layout,trace(peak));
    assert.equal(checkMoment(peak),'momentOK');
    assert.equal(checkMoment([knot(0,0),knot(6,0,'parabola',.75)]),'cubicMoment');
});

test('A point load at midspan makes a corner, not a moment jump',()=>{
    const layout={stations:[0,3,6],supports:[0,6],hinges:[]};
    const reference=[knot(0,0),knot(3,.9,'parabola',.075),knot(6,0,'parabola',.075)];
    const check=p=>checkBeamSketch('m10','M',p,layout,trace(reference));
    assert.equal(check(reference),'momentOK');
    assert.equal(check(reference.toSpliced(2,0,knot(3,.5))),'momentJump');
    assert.equal(check([knot(0,0),knot(6,0,'parabola',.9)]),'midspan');
    assert.equal(check([knot(0,0),knot(3,.9,'parabola',.225),knot(6,0,'parabola',.225)]),'midspan');
    assert.equal(check([knot(0,0),knot(3,.9),knot(6,0)]),'curvedMoment');
});

test('The applied moment at D changes the ordinate and preserves the slope',()=>{
    const layout={stations:[0,2,4,6,8],supports:[0,6],hinges:[]};
    const correct=[knot(0,0),knot(2,-.12),knot(4,-.72),knot(4,-.36),knot(6,-.96),knot(8,0,'parabola',.09)];
    const check=p=>checkBeamSketch('m4','M',p,layout,trace(correct));
    assert.equal(check(correct),'momentOK');
    assert.equal(check(correct.with(2,knot(4,-.48)).with(3,knot(4,-.12))),'parallel');
    assert.equal(check(correct.toSpliced(3,1)),'momentJump');
});

test('Negative shear immediately after hinge E requires a falling moment',()=>{
    const layout={stations:[0,2,3,4,5.5,7,8,10],supports:[0,3,8,10],hinges:[4,7]};
    const correct=[knot(0,0),knot(2,-.66),knot(2,-.12),knot(3,-.45),knot(4,0),
        knot(5.5,.675),knot(7,0),knot(8,-.9,'parabola',.1125),knot(10,0,'parabola',.45)];
    const check=p=>checkBeamSketch('m7','M',p,layout,trace(correct));
    assert.equal(check(correct),'momentOK');
    assert.equal(check(correct.with(7,knot(8,-.9,'parabola',.67))),'afterHinge');
});

test('A triangular load has one moment peak beyond the lowest deflection',()=>{
    const layout={stations:[0,6],supports:[0,6],hinges:[]};
    const cubic=(x,y)=>knot(x,y,'cubic');
    const moment=[cubic(0,0),cubic(3.5,.9),cubic(6,0)];
    const sag=[cubic(0,0),cubic(3.1,-.9),cubic(6,0)];
    const check=(p,other)=>checkBeamSketch('m8','M',p,layout,trace(moment),other);
    assert.equal(check(moment,sag),'momentOK');
    assert.equal(check(moment.toSpliced(1,0,cubic(1.5,.65),cubic(2.5,.3)),sag),'extraPeak');
    const early=moment.with(1,cubic(3.17,.9));
    const late=sag.with(1,cubic(3.33,-.9));
    assert.equal(check(early,late),'order');
    assert.equal(checkBeamSketch('m8','uy',late,layout,trace(sag),early),'order');
});

test('Shear feedback marks a significant reversal and ignores support closures and small ripples',()=>{
    const curve=[knot(0,0),knot(0,.5),knot(1,.45),knot(1.1,.47),knot(6,-1),knot(6,0)];
    assert.deepEqual(risingInterval(curve),[]);
    const rise=[knot(2,-.2),knot(2.5,-.18),knot(3,.1)];
    assert.deepEqual(risingInterval([...curve.slice(0,4),...rise,...curve.slice(4)]),rise);
});
