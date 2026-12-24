import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({resolve(specifier, context, next) {
    if (context.parentURL?.includes('/web/') && specifier.startsWith('./') && specifier.endsWith('.js'))
        return next(specifier.replace(/\.js$/, '.ts'), context);
    return next(specifier, context);
}});
const {rectangle, rectangleCase, solve, joint, overlappingBars} = await import('../web/ideal-truss.ts');
const {agrees, packet} = await import('../web/truss-check.ts');
const encode = text => new TextEncoder().encode(text);

test('Force agreement rejects a sign change, a load edit and extra report rows', () => {
    const model = rectangle();
    // P = 4. Bar unknowns are axial force divided by length, in drawing order.
    const lines = ['TRUSS1','8','F,0,1','F,-1,1','F,0,1','F,0,1','F,1,1','F,-4,1','F,-3,1','F,3,1'];
    const report = encode(lines.join('\n'));
    assert.ok(agrees(model, report));
    assert.equal(agrees(model, encode([...lines,'F,0,1'].join('\n'))), false);
    assert.equal(agrees(model, encode(lines.join('\n').replace('F,-1,1','F,1,1'))), false);
    const original = packet(model);
    model.joints[2].fx = -4;
    assert.notDeepEqual(packet(model), original);
    assert.equal(agrees(model, report), false);
});

test('Mechanism agreement requires the same nonzero scaling of velocity and work', () => {
    const model = rectangle();
    model.bars.pop();
    const report = row => encode('TRUSS1\n7\nM,' + row);
    assert.ok(agrees(model,report('-8,0,0,0,0,2,0,2,0')));
    assert.equal(agrees(model,report('8,0,0,0,0,2,0,2,0')),false);
    assert.equal(agrees(model,report('0,0,0,0,0,0,0,0,0')),false);
});

test('Reference theorem selection depends on the entire load and support pattern', () => {
    const model = rectangle();
    model.bars.reverse().forEach(bar => bar.reverse());
    assert.equal(rectangleCase(model),'braced');
    model.joints[0].fy = 1;
    assert.equal(rectangleCase(model),undefined);
    model.joints[0].fy = 0;
    model.joints[1].rx = 1;
    assert.equal(rectangleCase(model),undefined);
    assert.equal(solve(model).rank,8);
});

test('Collinear members may share a joint but cannot share a length', () => {
    for (const [x, y] of [[1, 0], [0, 1], [-2, 3]]) {
        const joints = [...'ABCD'].map((name, i) => joint(name, i*x, i*y));
        const drawing = { joints, bars: [['A','B'], ['B','C']] };
        assert.equal(overlappingBars(drawing).size, 0);
        drawing.bars.push(['C','A']);
        assert.equal(overlappingBars(drawing).size, 2);
        drawing.bars = [['A','C'], ['D','B']];
        assert.equal(overlappingBars(drawing).size, 1);
    }
    const crossed = rectangle();
    crossed.bars.push(['B','D']);
    assert.equal(overlappingBars(crossed).size, 0);
});

test('Half units stay exact in equilibrium and cannot enter a whole-number check packet', async () => {
    const { validate,hasHalfUnits } = await import('../web/ideal-truss.ts');
    const model = rectangle();
    assert.equal(hasHalfUnits(model),false);
    assert.ok(packet(model));
    model.joints[2].fx = 7.5;
    model.joints[2].y = 4.5;
    validate(model);
    assert.equal(hasHalfUnits(model),true);
    assert.equal(solve(model).forces.find(f => f.name === 'By').value,8.4375);
    assert.throws(() => packet(model),/whole/);
    model.joints[2].x = 0.25;
    assert.throws(() => validate(model),/0.5/);
    model.joints[2].x = 4;
    model.joints[1].ry = 0.5;
    assert.throws(() => validate(model),/roller direction/);
});
