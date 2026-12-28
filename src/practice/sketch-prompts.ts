// The editor gives one prompt at a time, before the optional overlay.
import type {Field,checkBeamSketch} from './sketch.js';

const tex=String.raw;
type Prompts=Partial<Record<ReturnType<typeof checkBeamSketch>,string>>;
export const common:Prompts={
    flat:'Which loads act on the beam? Check the reactions before sketching.',
    closure:'Show the values just inside the beam. Only the shear diagram can close vertically to zero at the ends.',
    shearJump:tex`Use $\Delta V=\sum F_y$ at each station. Include the support reactions. An applied moment does not change $V$.`,
    momentJump:'Only an applied moment causes a jump in $M$. A clockwise moment gives an upward jump when moving to the right.',
    shearSign:'Sum the vertical forces to the left of the cut. Check the sign of $V$ on each side of each load.',
    momentSign:'Check the sign of $M$ at the load changes. Draw positive moments above the beam and negative moments below.',
    ends:'Take a cut just inside each end. Is there an applied moment at either end?',
    hingeMoment:'An internal hinge transmits shear. What bending moment can it transmit?',
    levelShear:tex`Where $q=0$, $\mathrm dV/\mathrm dx=0$. Which parts of the diagram should be horizontal?`,
    straightShear:tex`Under a uniform line load, $\mathrm dV/\mathrm dx=-q$. Check the direction and slope of each straight segment.`,
    straightMoment:tex`Where $V$ is constant, $\mathrm dM/\mathrm dx=V$ gives a straight segment.`,
    momentSlope:tex`The slope $\mathrm dM/\mathrm dx=V$ has the sign of the shear force. Where should $M$ increase?`,
    curvedMoment:tex`Under a uniform line load, $V$ varies linearly. Use $\mathrm dM/\mathrm dx=V$ to choose the shape of $M$.`,
    unbroken:'The two sides of a section meet at the same point. Remove the vertical jump in the deflected beam.',
    supports:'Mark zero vertical displacement at each pin support and roller.',
    smooth:'Use cubic segments through the high and low points. The tangent is continuous except at internal hinges.',
    hingeRotation:'Place a point at each internal hinge. The adjoining parts meet there and may rotate independently.',
    bend:tex`Use $\kappa=M/(EI)$. Where should the beam curve upwards? Where should it curve downwards?`,
};
type Case={questions:Record<Field,string>; feedback:Prompts};
export const sketchCases:Record<string,Case>={
    m4:{
        questions:{V:'Which forces change the shear at $C$, $B$ and $E$?',M:'What changes across $D$? Where is the largest negative moment?',uy:'Which way does the free end move?'},
        feedback:{
            parallel:tex`At $D$, the applied moment changes $M$ but leaves $V$ unchanged. Since $\mathrm dM/\mathrm dx=V$, how should the slopes on $CD$ and $DB$ compare?`,
            shearOK:'The shear drops at $C$, rises at the roller and decreases linearly along the overhang.',
            momentOK:'The moment jumps upwards at $D$ and stays negative on both sides. The greatest negative moment occurs at $B$.',
            deflectionSign:'The roller holds $B$ at zero displacement. Use the negative curvature on both sides of $B$ to locate the free end.',
            deflectionOK:'The beam rises between the supports and the overhang bends downwards. The tangent continues through $B$.',
        },
    },
    m7:{
        questions:{V:'Where does the shear change sign on $DE$ and $FG$?',M:'Which section has the greatest moment magnitude?',uy:'Where can the slope change abruptly?'},
        feedback:{
            afterHinge:tex`At hinge $E$, $M=0$. The shear is negative throughout $EF$. Use $\mathrm dM/\mathrm dx=V$ to decide which way the curve leaves $E$.`,
            twoPeaks:'Check the area under $V$ from $F$ to the zero of $V$ on $FG$. Compare the moment there with the moments at $F$ and at midspan of $DE$.',
            shearOK:'The point load reverses the shear between the hinges. On $FG$ the line load brings the shear through zero.',
            momentOK:'The moment vanishes at both hinges. Its greatest magnitude occurs at $F$. A smaller positive peak lies inside $FG$.',
            deflectionSign:'Check the sag between the hinges. At $F$ the beam passes through the roller with a continuous tangent. Which way does it move just beyond $F$?',
            deflectionOK:'The suspended span sags. The beam meets at each hinge and passes through the supports at $C$ and $F$.',
        },
    },
    m8:{
        questions:{V:'Where is the shear diagram horizontal?',M:'Where is the tangent horizontal?',uy:'Does the lowest point coincide with the greatest moment?'},
        feedback:{
            extraPeak:tex`The shear changes sign only once. Since $\mathrm dM/\mathrm dx=V$, how many turning points can the moment diagram have?`,
            order:tex`Compare your two sketches. The lowest point of the beam lies just to the left of the maximum moment. At the lowest point, $\mathrm dv/\mathrm dx=0$.`,
            risingShear:tex`Shear rises in the marked interval. With a downward line load, what sign must $\mathrm dV/\mathrm dx=-q$ have?`,
            curvedShear:tex`Here $q$ increases from zero. Use $\mathrm dV/\mathrm dx=-q$ to draw a parabola that starts horizontally and steepens towards $B$.`,
            cubicMoment:tex`A parabolic shear gives a cubic moment. Place the peak where $V=0$. Is it to the left or right of midspan?`,
            lowest:'Find the horizontal tangent to the deflected beam. It lies near midspan, before the section of greatest bending moment.',
            shearOK:'The shear decreases along a parabola. It passes through zero to the right of midspan.',
            momentOK:'The cubic rises to a maximum where the shear vanishes and falls to zero at $B$.',
            deflectionSign:'Check the sign of the bending moment and the direction of the line load.',
            deflectionOK:'The beam sags. Its lowest point lies to the left of the maximum moment.',
        },
    },
    m9:{
        questions:{V:'Does the applied moment change the shear?',M:'What are the signs of the moments on either side of $C$?',uy:'How does the change of curvature affect the tangent at $C$?'},
        feedback:{
            rotation:'The two halves have equal and opposite moments at equal distances from $C$. Where should the deflected beam cross the original axis?',
            shearOK:'The shear is constant and negative across both halves of the beam.',
            momentOK:'The applied moment gives an upward jump at $C$. Both straight segments have negative slope.',
            deflectionSign:'Compare the signs of $M$ on the two halves. Which half bends upwards?',
            deflectionOK:'The two halves bend in opposite directions. The tangent stays continuous at $C$.',
        },
    },
    m10:{
        questions:{V:'How does the point load change the shear at $C$?',M:'How do the slopes on the two sides of $C$ compare?',uy:'Where does symmetry give a horizontal tangent?'},
        feedback:{
            midspan:'The shear jumps from positive to negative at $C$. The two parabolas meet at a corner with different slopes.',
            symmetry:'Reflect the loads and supports about $C$. Where must the lowest point lie?',
            shearOK:'The line load gives the same slope on both sides of $C$. The point load gives a downward jump.',
            momentOK:'The two parabolas meet at $C$. The point load changes the slope of the moment diagram there.',
            deflectionSign:'Check the sign of the combined bending moment. Which way does the beam deflect?',
            deflectionOK:'The deflected beam sags with a horizontal tangent at midspan.',
        },
    },
    m11:{
        questions:{V:'Does the shear jump at the internal hinge?',M:'Where does the moment vanish between the supports?',uy:'How does the hinge at $H$ differ from the roller at $B$?'},
        feedback:{
            twoPeaks:'Compare the moment under the point load with the peak on $HC$. Use the area under the shear diagram to locate the zero on $AB$.',
            shearOK:'The shear jumps at the point load and the roller. At $H$ the line load changes the slope of the shear diagram.',
            momentOK:'The moment passes through zero on $AB$ and vanishes at $H$. The greater positive maximum is under the point load.',
            deflectionSign:'The roller restrains vertical movement at $B$. The hinge at $H$ can move. Use the direction of the force transmitted to $BH$.',
            deflectionOK:'The suspended span sags, and both parts meet below the original beam axis at $H$.',
        },
    },
};
