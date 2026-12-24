// Only offer a transfer when the editable truss has the same geometry,
// supports and member labels as the independent problem.
interface PracticeTruss {
    id: string;
    week: 2 | 3;
    lesson: string;
    title: string;
    joint: string;
    loads: Record<string, { fx?: number; fy?: number }>;
    task: string;
}

const cases: PracticeTruss[] = [
    {
        id: 'independent-lateral', week: 2, lesson: 'triangle-truss', title: 'Two components',
        joint: 'C', loads: { C: { fx: 3, fy: -8 } },
        task: 'Remove the horizontal force at $C$. Predict how the two reactions and the forces in the diagonals will change. Check at joints $A$ and $B$.',
    },
    {
        id: 'independent-panel', week: 2, lesson: 'braced-truss', title: 'Horizontal load',
        joint: 'C', loads: { C: { fx: 4 } },
        task: 'Reverse the horizontal load at $C$. Which members still carry zero force? Check the direction of the force in $AC$.',
    },
    {
        id: 'independent-cantilever', week: 3, lesson: 'week02-cantilever', title: 'Two loads',
        joint: 'G', loads: { A: { fy: -2 }, G: { fy: -1 } },
        task: 'Remove the load at $G$. Which member forces change? Check $GF$ using the same section under both loadings.',
    },
    {
        id: 'independent-roof', week: 3, lesson: 'roof-truss', title: 'Unequal loads',
        joint: 'U', loads: { U: { fy: -6 }, V: { fy: 0 }, W: { fy: -12 } },
        task: 'Exchange the loads at $U$ and $W$. Predict the sign of the force in $UC$, then check the three cut forces.',
    },
];

export function practiceTruss(lesson: string | null, query: URLSearchParams) {
    return cases.find(item => item.lesson === lesson && item.id === query.get('case'));
}

export function practiceTrussPath(id: string) {
    const item = cases.find(entry => entry.id === id);
    if (!item) return;
    const query = new URLSearchParams({ lesson: item.lesson, exercise: 'ideal-planar-truss', case: id });
    return '?' + query + '#sandbox';
}
