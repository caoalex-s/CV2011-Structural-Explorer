import { tension, compression } from './truss-notation.js';
import type { WorkedExample } from './curriculum.js';
import { balance, check } from './beam-equilibrium.js';

const raw = String.raw;
const x = 'F_x', y = 'F_y';
const root = raw`\sqrt{2}`;

// Each figure uses tension arrows. A signed value therefore carries over
// directly when the member direction reverses at the adjoining joint.
export const cantileverSteps = [
    {
        title: 'Joint A', drawing: 'joint-a',
        text: raw`Start at the free end. The load $P_A=1\,\mathrm{kN}$ acts downwards. The direction triangle has legs $1$ and $1$ and hypotenuse $\sqrt2$. At $A$ the two components of $F_{AB}$ are each $F_{AB}/\sqrt2$.`,
        balances: [balance(y, raw`F_{AB}/\sqrt2-1`, tension('F_{AB}='+root)), balance(x, raw`F_{AG}+1`, compression('F_{AG}=-1'))],
    },
    {
        title: 'Joint B', drawing: 'joint-b',
        text: raw`Member $AB$ pulls $B$ towards $A$. Its components at $B$ are both $-1\,\mathrm{kN}$. Only $BC$ can balance the horizontal component.`,
        balances: [balance(x, 'F_{BC}-1', tension('F_{BC}=1')), balance(y, '-F_{BG}-1', compression('F_{BG}=-1'))],
    },
    {
        title: 'Joint G', drawing: 'joint-g',
        text: raw`The arrows for $AG$ and $BG$ point towards $A$ and $B$. Substituting their negative values gives a force to the right and a force downwards.`,
        balances: [balance(y,raw`-1+F_{GC}/\sqrt2`,tension('F_{GC}='+root)), balance(x,'1+1+F_{GF}',compression('F_{GF}=-2'))],
    },
    {
        title: 'Joint C', drawing: 'joint-c',
        text: raw`Both $BC$ and $GC$ pull to the left. Only $GC$ has a vertical component among these two forces.`,
        balances: [balance(x,'-1-1+F_{CD}',tension('F_{CD}=2')), balance(y,'-1-F_{CF}',compression('F_{CF}=-1'))],
    },
    {
        title: 'Joint F', drawing: 'joint-f',
        text: raw`Member $GF$ pushes to the right and $CF$ pushes downwards.`,
        balances: [balance(y,raw`-1+F_{FD}/\sqrt2`,tension('F_{FD}='+root)), balance(x,'2+1+F_{FE}',compression('F_{FE}=-3'))],
    },
    {
        title: 'Joint E', drawing: 'joint-e',
        text: raw`The roller bears against a vertical wall. Its reaction has no vertical component. Take $E_x$ as positive to the right.`,
        balances: [balance(y,'F_{DE}','F_{DE}=0'), balance(x,'3+E_x','E_x=-3')],
    },
    {
        title: 'Joint D', drawing: 'joint-d',
        text: raw`The pin carries both components. Check its reactions and the roller reaction on the complete truss. Take moments about $D$ with anticlockwise moments positive.`,
        balances: [balance(x,'D_x-2-1','D_x=3'), balance(y,'D_y-1','D_y=1'),
            check('M_D','1(6)-3(2)'), check(x,'3-3'), check(y,'1-1')],
    },
];

export const jointCantilever: WorkedExample = {
    title: 'Cantilever truss',
    problem: raw`A pin at $D$ and a roller at $E$ support three square panels of side $2\,\mathrm m$. A downward force of $1\,\mathrm{kN}$ acts at $A$. Find all member forces and reactions in kilonewtons.`,
    sandbox: { id: 'week02-cantilever', anchor: 'joint-sequence', exercise: 'ideal-planar-truss',
        task: raw`Double the load at $A$. Which forces change and which member still carries no force?` },
    steps: cantileverSteps,
};
