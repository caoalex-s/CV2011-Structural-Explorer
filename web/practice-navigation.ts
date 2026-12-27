// Keep the public problem numbers consistent across Practice, Course and
// Sandbox. The short IDs in existing links and saved drawings stay unchanged.
const weeklyOrder = [
    ['l2','s1','h5','s3','s4','h6'],
    ['j1','s2','j3','j7','j8','j9'],
    ['t3','t4','t5','t6','t7','t8','t9'],
    ['m3','m4','m7','m8','m9','m10','m11'],
];
export const practiceOrder = weeklyOrder.flatMap((ids,index) =>
    ids.map((id,position) => ({id, week:index+1, number:(index+1)+'.'+(position+1)})));

// Existing week-only and assessment-only bookmarks remain valid.
export function matchesPracticeSet(set:string,week:string,level:string) {
    return set===week || set===level || set===week+'-'+level;
}

// The destination is always local, even for a hand-edited return URL.
export function practiceSetHash(set:string|null, week:number) {
    const valid=['quiz','exam'].some(level=>matchesPracticeSet(set??'','week-'+week,level));
    return valid?'#'+set:'';
}
