// One-way tributary strip. Lengths are in metres, loads in kilonewtons.
export const slabCases = [2, 2.5, 3].map(spacing => {
    const line = 4 * spacing + 1;
    return { spacing, width: spacing / 2, area: spacing * 6, line, total: 6 * line };
});

export function slabCase(search: string) {
    const spacing = Number(new URLSearchParams(search).get('spacing'));
    return slabCases.find(item => item.spacing === spacing) ?? slabCases[0];
}
