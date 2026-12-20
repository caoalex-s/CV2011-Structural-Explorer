/** Run at the project root after compiling figures/course/models.tex.
 * Page names in the TeX file are the manifest. Never infer IDs from page numbers. */
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';

const source = 'figures/course/models';
const names = [...readFileSync(source + '.tex','utf8').matchAll(/^\\begin\{courseview\}\{([a-z0-9-]+)\}/gm)]
    .map(match => match[1]);
const pdf = source + '.pdf';
const info = execFileSync('pdfinfo',[pdf],{encoding:'utf8'});
if (!names.length || Number(/^Pages:\s+(\d+)/m.exec(info)?.[1]) !== names.length ||
    new Set(names).size !== names.length) throw Error('Each named view needs exactly one PDF page.');
mkdirSync('public/course',{recursive:true});
for (const [i,name] of names.entries()) {
    const page = String(i+1);
    execFileSync('pdftocairo',['-svg','-f',page,'-l',page,pdf,`public/course/${name}.svg`]);
}
console.log(`Exported ${names.length} named course views.`);
