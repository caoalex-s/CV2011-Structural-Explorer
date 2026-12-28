import { courseColors, forceSymbol, horizontalDimension, openJoint, symbolLabel } from '../../../web/symbols';

const { member, force, reaction, muted } = courseColors;
const label = (x:number, y:number, value:string) =>
    `<text x="${x}" y="${y}">${symbolLabel(value)}</text>`;

// Station spacing is 40 units per metre. Keep the assumed tension arrows
// directed towards the removed joints, including EF before its sign is known.
export function GET() {
    const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 449 288"
        fill="${member}" text-anchor="middle" font-family="serif" font-size="19">
      <style>.svg-variable{font-style:italic}.hit{display:none}</style>
      <path d="M135 75H295L375 195H215L135 75 M215 195L295 75"
        fill="none" stroke="${member}" stroke-width="3"/>
      ${openJoint(135,75)+openJoint(215,195)+openJoint(295,75)+openJoint(375,195)}
      ${label(135,58,'F')+label(215,220,'C')+label(271,63,'G')+label(395,201,'D')}
      ${forceSymbol(295,75,0,-1,force,'',43,6)+label(295,20,'6 kN')}
      ${forceSymbol(375,195,0,1,reaction,'',43,6)+label(337,235,'8 kN')}
      ${forceSymbol(135,75,-1,0,force,'',103,6,true)+label(72,62,'F_EF')}
      ${forceSymbol(135,75,-2,-3,force,'',91,6,true)+label(61,127,'F_BF')}
      ${forceSymbol(215,195,-1,0,force,'',119,6,true)+label(149,218,'F_BC')}
      <g stroke="${muted}" fill="none" stroke-width="1">
        <path d="M95 135H127V87 M121 135v-6h6"/>
        <path d="M412 75H426 M419 75V119 M419 148V195 M412 195H426"/>
      </g>
      ${label(111,154,'2')+label(139,118,'3')+label(419,140,'3 m')}
      ${horizontalDimension(135,295,275,'4 m')+horizontalDimension(295,375,275,'2 m')}
    </svg>`;
    return new Response(drawing, { headers: { 'Content-Type':'image/svg+xml' } });
}
