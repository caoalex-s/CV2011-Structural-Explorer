Compile each standalone figure with pdfLaTeX and `cv2011figures`. Define `\spacingValue` and `\lineLoad` before loading the source file. Convert each PDF with `pdftocairo -svg` and save the figure in `public/week01`. For example, `floor-plan-25.svg` shows the plan at a beam spacing of 2.5 m.

| Spacing (m) | Line load (kN/m) | Filename suffix |
| --- | --- | --- |
| 2 | 9 | 20 |
| 2.5 | 11 | 25 |
| 3 | 13 | 30 |

The section is schematic. The plan uses the same scale in both directions.

For the axonometric views, compile `floor-3d.tex` at each spacing. Set `\liftValue` to 0 for `floor-3d` and 2.6 for `floor-lifted`. The lift is a graphical separation. All three beam centrelines, the six-metre span and the half-spacing boundaries remain fixed between the paired views.
