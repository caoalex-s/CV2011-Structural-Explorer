import assert from 'node:assert/strict';
import test from 'node:test';
import { motionPattern, permittedMotion } from '../web/permitted-motion.ts';

const panel = [
    {id:'A',x:0,y:0}, {id:'B',x:4,y:0},
    {id:'C',x:4,y:3}, {id:'D',x:0,y:3}
];
const motion = velocity => panel.map(joint=>({...joint,...velocity(joint)}));

test('uniform motions distinguish horizontal, vertical and inclined translations',()=>{
    assert.equal(motionPattern(motion(()=>({ux:0,uy:0}))),undefined);
    assert.equal(motionPattern(motion(()=>({ux:-1,uy:0}))).name,'Horizontal translation');
    assert.equal(motionPattern(motion(()=>({ux:0,uy:2}))).name,'Vertical translation');
    assert.equal(motionPattern(motion(()=>({ux:1,uy:-1}))).name,'Translation');
});

test('rigid rotation about an external point differs from panel shear',()=>{
    const rotation = motion(({x,y})=>({ux:2*(y-1),uy:-2*(x+3)}));
    const sway = motion(({y})=>({ux:y,uy:0}));
    assert.equal(motionPattern(rotation).name,'Rigid-body rotation');
    assert.equal(motionPattern(sway).name,'Relative motion between parts');
});

test('one scale projects the whole rotation with upward motion decreasing SVG y',()=>{
    const rotation = motion(({x,y})=>({ux:-y,uy:x}));
    const view = permittedMotion(rotation,[['A','B'],['B','C']],({x,y})=>({x:10*x,y:80-10*y}),10);
    assert.match(view.markup,/M0 80L40 72 M40 72L34 42/);
});
