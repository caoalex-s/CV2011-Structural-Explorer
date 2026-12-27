// Keep the public problem numbers consistent across Practice, Course and
// Sandbox. The short IDs in existing links and saved drawings stay unchanged.
const weeklyOrder = [
    ['l2','s1','h5'],
    ['j1','s2','j3','j7'],
    ['t3','t4','t5','t6','t7'],
    ['m3','m4','m7'],
];
export const practiceOrder = weeklyOrder.flatMap((ids,index) =>
    ids.map((id,position) => ({id, week:index+1, number:(index+1)+'.'+(position+1)})));

// The destination is always local, even for a hand-edited return URL.
export function practiceSetHash(set:string|null, week:number) {
    return set==='quiz' || set==='exam' || set==='week-'+week ? '#'+set : '';
}
