// The private preview and the published reader supply different loaders.
// Everything after unlock follows the same projection and locking behaviour.
function accessError(message){
  const error=new Error(message);
  error.name='AccessError';
  return error;
}

const gate=document.querySelector('#gate'), room=document.querySelector('#room');
const input=document.querySelector('#key'), error=document.querySelector('#error');
let active=0, frame=0, idle, attempt;
const weeks=()=>[...room.querySelectorAll('article')];
const plates=week=>[...week.querySelectorAll('[data-plate]')];
let paintModel;
// Keep one drawing in the accessibility tree and restore the final frame
// immediately if the lecturer changes the example during the movement.
function showRotation(panel){
  const frames=panel.querySelector('[data-rotation]')?.content.children;
  if(!frames||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const final=panel.querySelector('[data-solution] .girder-pair');
  const start=performance.now();
  let current=final;
  function draw(time){
    const i=Math.floor((time-start)*frames.length/650);
    if(i>=frames.length){
      current.replaceWith(final);
      panel.stopRotation=null;
      return;
    }
    const next=frames[Math.max(0,i)].cloneNode(true);
    current.replaceWith(next);
    current=next;
    const request=requestAnimationFrame(draw);
    panel.stopRotation=()=>{cancelAnimationFrame(request);current.replaceWith(final);panel.stopRotation=null;};
  }
  draw(start);
}
function choosePanel(group,index,stage=0){
  const phases=['question','solution','reason'];
  group.dataset.stage=stage;
  for(const button of group.querySelectorAll('[data-option]'))
    button.setAttribute('aria-pressed',button.dataset.option===index);
  const action=group.querySelector('[data-compare]');
  for(const panel of group.querySelectorAll('[data-panel]')){
    panel.stopRotation?.();
    panel.hidden=panel.dataset.panel!==index;
    if(panel.hidden)continue;
    const staged=panel.querySelector('[data-question]');
    action.hidden=!staged;
    if(!staged)continue;
    for(const phase of phases)panel.querySelector('[data-'+phase+']').hidden=phase!==phases[stage];
    action.textContent=[action.dataset.test,'Explain',action.dataset.undo][stage];
    if(stage===1)showRotation(panel);
  }
}
function workshopCase(index){
  const workshop=plates(weeks()[active])[frame].querySelector('.workshop');
  if(!workshop)return;
  const current=workshop.querySelector('[data-case][aria-pressed="true"]');
  const target=Number(current?.dataset.case)===index?-1:index;
  for(const control of workshop.querySelectorAll('[data-case]'))
    control.setAttribute('aria-pressed',Number(control.dataset.case)===target);
  for(const card of workshop.querySelectorAll('[data-exercise]')){
    card.hidden=Number(card.dataset.exercise)!==target;
    const button=card.querySelector('[data-discuss]');
    if(button)showExplanation(button,false);
  }
}
function showExplanation(button,shown){
  const card=button.closest('[data-exercise], .investigation');
  button.setAttribute('aria-pressed',shown);
  button.textContent=shown?'Hide explanation':button.dataset.show||'Show explanation';
  card.querySelector('[data-before]').hidden=shown;
  card.querySelector('[data-after]').hidden=!shown;
}
function select(index,position){
  const series=weeks();
  active=index;
  const views=plates(series[index]);
  const buttons=[...series[index].querySelectorAll('[data-step]')];
  frame=Math.max(0,Math.min(position,views.length-1));
  series.forEach((week,i)=>{week.hidden=i!==active;});
  room.querySelectorAll('[data-week]').forEach((button,i)=>button.setAttribute('aria-pressed',i===index));
  if(frame===0){
    for(const zoom of series[index].querySelectorAll('[data-zoom]')){
      zoom.setAttribute('aria-pressed','false');
      zoom.setAttribute('aria-label','Enlarge the suspended span');
    }
  }
  const current=buttons.findLast(b=>Number(b.dataset.step)<=frame);
  buttons.forEach(b=>b.setAttribute('aria-pressed',b===current));
  views.forEach((plate,i)=>{plate.hidden=i!==frame;});
  paintModel?.(views[frame]);
  if(frame===0&&index===0){
    for(const group of room.querySelectorAll('[data-choice]'))choosePanel(group,'0');
    for(const button of room.querySelectorAll('[data-discuss]'))showExplanation(button,false);
    room.querySelector('[data-extension-view="0"]')?.click();
    const current=room.querySelector('[data-case][aria-pressed="true"]');
    if(current){
      current.setAttribute("aria-pressed","false");
      for(const card of room.querySelectorAll("[data-exercise]"))card.hidden=card.dataset.exercise!=="-1";
    }
  }
  room.querySelector('[data-position]').textContent=(frame+1)+' / '+views.length;
  room.querySelector('[data-back]').disabled=frame===0;
  room.querySelector('[data-next]').disabled=frame===views.length-1;
  room.querySelector('[role=status]').textContent='Week '+(index+1)+', '+views[frame].dataset.name;
}
function refreshLock(){
  clearTimeout(idle);
  if(!room.hidden) idle=setTimeout(lock,90*60*1000);
}
function lock(){
  paintModel=undefined;
  attempt?.abort();
  clearTimeout(idle);
  room.replaceChildren();
  room.hidden=true;gate.hidden=false;
  input.value='';error.textContent='';
  document.body.classList.remove('project');
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  document.querySelector('#entry button').disabled=false;
}
document.querySelector('#entry').addEventListener('submit',async e=>{
  e.preventDefault();
  const submit=e.currentTarget.querySelector('button');
  submit.disabled=true;submit.textContent='Opening…';
  error.textContent='';
  const request=new AbortController();
  attempt=request;
  try {
    const {markup,models}=await loadLecture(input.value.trim(),request.signal);
    if(request.signal.aborted)return;
    room.innerHTML=markup;
    for(const copy of room.querySelectorAll('[data-repeat]')){
      copy.src=room.querySelector('#'+(copy.dataset.repeat||'historical')).src;
    }
    paintModel=models.mountModels(room,models);
    gate.hidden=true;room.hidden=false;
    select(0,0);refreshLock();
    room.querySelector('[data-week]').focus({preventScroll:true});
    window.scrollTo(0,0);
  }catch(err){
    if(request.signal.aborted)return;
    lock();
    error.textContent=err.name==='AccessError'?err.message:'Could not open the lecture. Reload the page and try again.';
    input.focus();
  }
  finally{if(request===attempt){input.value='';submit.disabled=false;submit.textContent='Unlock';}}
});
function project(on){
  document.body.classList.toggle('project',on);
  const button=room.querySelector('[data-project]');
  button.textContent=on?'Exit presentation':'Present';
  if(on) document.documentElement.requestFullscreen?.().catch(()=>{});
  else if(document.fullscreenElement) document.exitFullscreen().catch(()=>{});
}
document.addEventListener('fullscreenchange',()=>{
  if(!document.fullscreenElement&&!room.hidden)project(false);
});
// A pointer drag should leave the arrow keys free for the presenter.
room.addEventListener('pointerup',event=>{
  if(event.target.matches('input[type="range"]'))event.target.blur();
});
room.addEventListener('input',event=>{
  const control=event.target;
  const scene=control.closest('[data-motion]');
  if(!scene)return;
  const frames=scene.querySelector('template').content.children;
  scene.querySelector('svg').replaceWith(frames[control.valueAsNumber].cloneNode(true));
});
room.addEventListener('click',event=>{
  const b=event.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-extension-view')){
    const example=b.closest('[data-extension]');
    const index=Number(b.dataset.extensionView);
    for(const [i,option] of example.querySelectorAll('[data-extension-view]').entries()){
      option.setAttribute('aria-pressed',i===index);
      example.children[i].hidden=i!==index;
    }
    return;
  }
  const group=b.closest('[data-choice]');
  if(group){
    if(b.hasAttribute('data-option'))return choosePanel(group,b.dataset.option);
    const option=group.querySelector('[data-option][aria-pressed="true"]');
    return choosePanel(group,option.dataset.option,(Number(group.dataset.stage)+1)%3);
  }
  if(b.hasAttribute('data-discuss'))return showExplanation(b,b.getAttribute('aria-pressed')!=='true');
  if(b.hasAttribute('data-case'))return workshopCase(Number(b.dataset.case));
  if(b.hasAttribute('data-lock')){lock();input.focus();return;}
  if(b.hasAttribute('data-zoom')){
    const zoomed=b.getAttribute('aria-pressed')!=='true';
    b.setAttribute('aria-pressed',String(zoomed));
    b.setAttribute('aria-label',zoomed?'Show the whole bridge':'Enlarge the suspended span');
    return;
  }
  if(b.hasAttribute('data-project'))return project(!document.body.classList.contains('project'));
  if(b.hasAttribute('data-week'))return select(Number(b.dataset.week),0);
  if(b.hasAttribute('data-step'))return select(active,Number(b.dataset.step));
  if(b.hasAttribute('data-back'))return select(active,frame-1);
  if(b.hasAttribute('data-next'))return select(active,frame+1);
});
document.addEventListener('keydown',e=>{
  if(room.hidden||e.ctrlKey||e.altKey||e.metaKey)return;
  // A presenter remote sends paging keys. Leave the arrow keys available
  // for keyboard adjustment of a focused range control.
  if(e.target.matches('input')&&!['PageUp','PageDown','Escape'].includes(e.key))return;
  if(/^[1-7]$/.test(e.key))return workshopCase(Number(e.key)-1);
  if(e.key==='Escape'&&document.body.classList.contains('project'))project(false);
  if(['ArrowRight','ArrowLeft','PageDown','PageUp'].includes(e.key)){
    e.preventDefault();
    select(active,frame+(['ArrowRight','PageDown'].includes(e.key)?1:-1));
  }
});
for(const event of ['pointerdown','keydown','wheel'])document.addEventListener(event,refreshLock,{passive:true});
window.addEventListener('pagehide',lock);
window.addEventListener('pageshow',e=>{if(e.persisted)lock();});


// Static publication format v1. The password stays in this browser. A fresh
// random salt and IV accompany each authenticated, compressed package.
async function loadLecture(password,signal){
  if(!crypto.subtle || !globalThis.DecompressionStream)
    throw accessError('Use a current browser and open the HTTPS site.');
  const response=await fetch('lecture.bin',{credentials:'omit',cache:'no-store',signal});
  if(!response.ok)throw new Error('Lecture unavailable');
  const data=new Uint8Array(await response.arrayBuffer());
  if(new TextDecoder().decode(data.subarray(0,4))!=='CVL1'||data.length<48)
    throw accessError('The lecture file could not be loaded. Please reload.');
  const secret=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),
    'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({
    name:'PBKDF2',hash:'SHA-256',salt:data.subarray(4,20),iterations:600000
  },secret,{name:'AES-GCM',length:256},false,['decrypt']);
  signal.throwIfAborted();
  let decrypted;
  try{
    decrypted=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.subarray(20,32),
      additionalData:data.subarray(0,32)},key,data.subarray(32));
  }catch{
    throw accessError('Unable to unlock. Check the password and try again.');
  }
  const stream=new Blob([decrypted]).stream().pipeThrough(new DecompressionStream('gzip'));
  const {markup,source}=await new Response(stream).json();
  signal.throwIfAborted();
  const moduleURL=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  try{
    const models=await import(moduleURL);
    return {markup,models};
  }finally{
    URL.revokeObjectURL(moduleURL);
  }
}
