import {strict as assert} from 'node:assert';
import {readFileSync,readdirSync} from 'node:fs';
import {test} from 'node:test';

const root=new URL('../public/lectures/',import.meta.url);
const read=name=>readFileSync(new URL(name,root),'utf8');

test('the lecture release contains only the reader and an encrypted package',()=>{
  assert.deepEqual(readdirSync(root).sort(),['index.html','lecture.bin','reader.js','ui.css']);
  const bytes=readFileSync(new URL('lecture.bin',root));
  assert.equal(bytes.subarray(0,4).toString(),'CVL1');
  assert.ok(bytes.length>48);
  for(const file of ['index.html','reader.js','ui.css','lecture.bin']){
    assert.doesNotMatch(read(file),/data:image\/jpeg;base64|<article hidden>|BEGIN PRIVATE KEY|password\.txt/);
  }
});

test('the static reader does not submit the password or retain a session',()=>{
  const html=read('index.html'),reader=read('reader.js');
  assert.match(html,/form-action 'none'/);
  assert.match(html,/method="dialog"/);
  assert.match(html,/id="room" hidden><\/section>/);
  assert.doesNotMatch(reader,/localStorage|sessionStorage|POST|sendBeacon/);
  assert.match(reader,/crypto\.subtle\.decrypt/);
  assert.match(reader,/room\.replaceChildren\(\)/);
  assert.match(reader,/addEventListener\('pagehide',lock\)/);
});
