/** The limit selects which side of a discontinuity we evaluate. The portion
 * selects the free body used to reach that same result. At a member end
 * only the inward limit and the nonempty free body exist. */
export type Portion = 'start' | 'end';

export function retainedSegment(t: number, side: 'left' | 'right', portion: Portion) {
    const retainEnd = t === 0 || (t < 1 && portion === 'end');
    const from = retainEnd ? t : 0;
    const to = retainEnd ? 1 : t;
    function includes(station: number) {
        if (station !== t) return retainEnd ? station > t : station < t;
        if (t === 0 || t === 1) return false;
        return retainEnd ? side === 'left' : side === 'right';
    }
    return { retainEnd, from, to, includes };
}
