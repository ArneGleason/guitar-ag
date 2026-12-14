const $=id=>document.getElementById(id)
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
const note=p=>names[p%12]+(Math.floor(p/12)-1)
const format=(key,v)=>key==='ring'?(.12*200**(v/100)).toFixed(2)+' s':['focus','build'].includes(key)?v.toFixed(1)+' ×':v+'%'
const sounds=presetStore(),userBank='My sounds'
const opening=sounds.factory.find(s=>s.patch.name===loopSounds[openingPhrase][0])
const slots=[structuredClone(opening.patch),{...presets[2]}]
let active=0,open=-1,playing=false,view,showPreview=true,selected=-1
const current=()=>slots[active]
const memory='six-strings.0132'
const fingers=new Set()
const qualityKey='six-string-theory.quality'
let economy=false
try{economy=localStorage.getItem(qualityKey)==='Economy'}catch{}
$('quality').value=economy?'Economy':'Full'
const livePatch=()=>({...current(),volume:+$('volume').value,touching:fingers.size>0,economy})
$('quality').onchange=()=>{
  economy=$('quality').value==='Economy'
  try{localStorage.setItem(qualityKey,$('quality').value)}catch{}
  send({type:'patch',value:{economy}})
  if(showPreview)preview()
}
const panLabel=value=>value===0?'C':(value<0?'L':'R')+Math.abs(value)
const stereoKeys=['pan','width']
function remember(){
  try{sessionStorage.setItem(memory,JSON.stringify({slots,previous,active,open,phrase:$('phrase').value,hideTry:$('trySounds').hidden}))}catch{}
}
let armed=null
let upcoming=null
function showStroke(next,cue){
  if(next===upcoming&&cue===armed)return
  upcoming=next
  armed=cue
  for(const button of $('cues').children){
    const direction=button.dataset.pick
    button.classList.toggle('upcoming',direction===next)
    button.setAttribute('aria-pressed',direction===cue)
  }
}
const backend=browserBackend(snapshot=>{
  if(snapshot.error){$('status').textContent=snapshot.error;return}
  showStroke(snapshot.nextStroke,snapshot.cue)
  if(showPreview)return
  view=snapshot
  display()
})
function send(m){
  backend.send(m,livePatch()).catch(e=>{
    playing=false;transport();$('status').textContent='Audio unavailable · '+e.message
  })
}
function preview(){
  const synth=new Instrument(44100,livePatch())
  if(armed)synth.message({type:'cue',direction:armed})
  showStroke(synth.nextStroke(),armed)
  const first=sequence(+$('phrase').value,44100).events[0]
  synth.message(first)
  const sweep=current().gather?(first.notes.length-1)*current().gap:0
  synth.render(new Float32Array(4096+Math.ceil(44.1*sweep)))
  view=synth.snapshot()
  display()
}
function apply(){
  send({type:'patch',value:livePatch()})
  if(showPreview)preview()
  refresh()
}
function change(key,v){
  const p=current()
  p[key]=v
  if(key==='material')Object.assign(p,materials[v])
  if(key==='stiffness'||key==='loss')p.material='Custom'
  if(key==='feed'&&v>0&&p.path==='Off')p.path='Hold'
  if(key==='path'&&v==='Off')p.feed=0
  if(key==='path'&&v!=='Off'&&!p.feed)p.feed=85
  if(key==='swell'||key==='build'){
    p.path='Feedback'
    if(!p.feed)p.feed=100
  }
  apply()
}
for(const id of ['phrase','libLoop'])scores.forEach(([name],i)=>$(id).add(new Option(name,i)))
$('phrase').value=scores.findIndex(([name])=>name===openingPhrase)
for(const key of ['material','source','path','damping','damper'])$(key).onchange=()=>change(key,$(key).value)
$('pickMode').onchange=e=>{
  const p=current()
  if(p.gather)p.lastGather=p.gather
  change('gather',e.target.value==='Manual'?0:p.lastGather||30)
}
for(const button of $('gather').children)button.onclick=()=>change('gather',+button.dataset.ms)
$('strumStart').onchange=e=>change('timing',e.target.value)
$('stroke').onchange=e=>change('stroke',e.target.value)
$('balance').oninput=e=>change('balance',+e.target.value)
$('balance').ondblclick=()=>change('balance',0)
function cueStroke(direction){
  if(direction)showStroke(direction,direction)
  send({type:'cue',direction})
}
for(const button of $('cues').children)button.onclick=()=>{
  const direction=button.dataset.pick
  cueStroke(armed===direction?null:direction)
}
$('gap').oninput=e=>change('gap',+e.target.value)
$('gap').ondblclick=()=>change('gap',home('gap'))
$('swellMain').oninput=e=>change('swell',+e.target.value)
for(const key of stereoKeys){
  $(key).oninput=e=>change(key,+e.target.value)
  $(key).ondblclick=()=>change(key,0)
}
const fingerFields=['amount','point','delay','duration']
for(const key of fingerFields){
  $(key).oninput=e=>{
    const x=+e.target.value
    change(key,timeScale[key]?timeFromSlider(key,x):key==='amount'?pressureFromSlider(x):x)
  }
  if(timeScale[key])$(key).onkeydown=e=>{
    const delta={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key]
    if(!delta)return
    e.preventDefault()
    change(key,clamp(current()[key]+delta,...ranges[key]))
  }
  $(key).ondblclick=()=>change(key,home(key))
}
for(const button of $('nodes').children)button.onclick=()=>change('point',100/+button.dataset.node)
function touch(id,down){
  if(down)fingers.add(id)
  else if(!fingers.delete(id))return
  $('touch').setAttribute('aria-pressed',!!fingers.size)
  send({type:'patch',value:{touching:!!fingers.size}})
  if(showPreview)preview()
}
$('touch').onpointerdown=e=>{
  if(e.button!==0)return
  $('touch').setPointerCapture(e.pointerId)
  touch(e.pointerId,true)
}
$('touch').onlostpointercapture=e=>touch(e.pointerId,false)
$('touch').onkeydown=e=>{
  if(['Enter','Space'].includes(e.code)){e.preventDefault();e.stopPropagation();if(!e.repeat)touch(e.code,true)}
}
for(let i=5;i>=0;i--)$('follow').add(new Option('',i))
$('follow').onchange=()=>display()
let movingFinger=false
function pointAt(e){
  const r=$('wave').getBoundingClientRect()
  const point=100*(e.clientX-r.left)/r.width
  if(movingFinger){
    const snap=[25,100/3,50,200/3,75].find(v=>Math.abs(point-v)<1)
    change('point',snap??clamp(Math.round(point*10)/10,2,98))
  }else change('position',clamp(Math.round(point),3,48))
}
$('wave').onpointerdown=e=>{
  const r=$('wave').getBoundingClientRect()
  movingFinger=e.shiftKey||e.clientY>r.bottom-18&&Math.abs(e.clientX-r.left-r.width*shownValue('point')/100)<15
  $('wave').setPointerCapture(e.pointerId);pointAt(e)
}
$('wave').onpointermove=e=>{if($('wave').hasPointerCapture(e.pointerId))pointAt(e)}
let mine=[],storageIssue=''
try{mine=sounds.read(localStorage)}catch{storageIssue='My sounds could not be read. Check browser storage.'}
const catalog=()=>[...sounds.factory,...mine.map(patch=>({bank:userBank,patch,about:describePatch(patch)}))]
function lookup(name){
  const original=sounds.factory.find(s=>s.patch.name===name)
  if(original)return original
  const patch=mine.find(p=>p.name===name)
  if(patch)return {bank:userBank,patch,about:describePatch(patch)}
}
function describePatch(p){
  const moving=Object.values(p.mods).filter(m=>m.enabled&&m.amount).length
  return [p.material,p.source,p.path==='Off'?null:p.path,p.body==='Off'?null:p.body+' plate',
    p.damper==='Manual'?null:p.damper,moving?moving+' modulated':null].filter(Boolean).join(' · ')
}
const previous=[null,null]
let browsing,menuBank,saveMode
function loadSound(name){
  const entry=lookup(name)
  if(!entry)return
  if(!previous[active]||isEdited(current()))previous[active]=current()
  slots[active]=structuredClone(entry.patch)
  if(JSON.stringify(previous[active])===JSON.stringify(slots[active]))previous[active]=null
  apply()
}
function returnSound(){
  if(!previous[active])return
  slots[active]=previous[active]
  previous[active]=null
  apply()
}
function baseline(p){return lookup(p.name)?.patch||presets[0]}
function isEdited(p){
  const def=baseline(p)
  return Object.keys(def).some(k=>k==='mods'?JSON.stringify(def.mods)!==JSON.stringify(p.mods):def[k]!==p[k])
}
function switchSound(step){
  const menu=$('preset')
  loadSound(menu.options[(menu.selectedIndex+step+menu.length)%menu.length].value)
}
function showSound(){
  const p=current(),entry=lookup(p.name),bank=entry?.bank||userBank
  const menu=$('preset'),title=p.name+(isEdited(p)?' *':'')
  if(menuBank!==bank){
    menuBank=bank
    menu.replaceChildren()
    for(const item of catalog().filter(s=>s.bank===bank))menu.add(new Option(item.patch.name,item.patch.name))
    $('bankLabel').textContent=bank
  }
  if(menu.value!==p.name||menu.dataset.last!==p.name){
    menu.dataset.last=p.name
    for(const option of menu.options)if(option.textContent!==option.value)option.textContent=option.value
    menu.value=p.name
  }
  if(menu.selectedOptions[0]?.textContent!==title&&menu.selectedIndex>=0)menu.selectedOptions[0].textContent=title
  menu.title=entry?.about||''
  const old=previous[active]
  for(const id of ['returnSound','libReturn']){
    $(id).hidden=!old
    $(id).title=old?'Return to '+old.name:''
  }
  for(const b of $('trySounds').children)b.setAttribute('aria-pressed',b.textContent===p.name)
  $('libCurrent').textContent=(active?'B':'A')+'  ·  '+title
  $('deleteSound').hidden=entry?.bank!==userBank
  $('deleteSound').title='Delete '+p.name+' from My sounds'
  for(const b of $('soundList').children)if(b.value)b.setAttribute('aria-pressed',b.value===p.name)
}
function makeButton(parent,label,onClick){
  const b=document.createElement('button')
  b.textContent=label;b.onclick=onClick;parent.append(b)
  return b
}
function suggestions(){
  const loop=scores[+$('phrase').value][0]
  $('trySounds').replaceChildren()
  for(const name of loopSounds[loop]){
    const item=lookup(name)
    const b=makeButton($('trySounds'),name,()=>loadSound(name))
    b.setAttribute('aria-pressed',name===current().name)
    b.title=item.bank+' · '+item.about
  }
  $('libLoop').value=$('phrase').value
}
$('toggleTry').onclick=()=>{
  $('trySounds').hidden=!$('trySounds').hidden
  $('toggleTry').setAttribute('aria-expanded',!$('trySounds').hidden)
  remember()
}
$('returnSound').onclick=returnSound
$('libReturn').onclick=()=>{returnSound();listBank(lookup(current().name).bank)}
$('preset').onchange=()=>loadSound($('preset').value)
$('prev').onclick=()=>switchSound(-1)
$('next').onclick=()=>switchSound(1)
$('libPlay').onclick=()=>$('play').click()
$('libLoop').onchange=()=>{
  $('phrase').value=$('libLoop').value
  $('phrase').onchange()
}
$('banks').onclick=()=>{
  $('library').showModal()
  listBank(lookup(current().name).bank)
}
$('closeLibrary').onclick=$('keepSound').onclick=()=>$('library').close()
function listBank(bank){
  browsing=bank
  $('searchSounds').value=''
  listSounds()
}
function listSounds(){
  const all=catalog(),q=$('searchSounds').value.trim().toLowerCase()
  const nav=$('bankList'),list=$('soundList')
  nav.replaceChildren();list.replaceChildren()
  const banks=[...new Set(sounds.factory.map(s=>s.bank)),userBank]
  for(const bank of banks){
    const b=makeButton(nav,bank,()=>listBank(bank))
    b.setAttribute('aria-current',!q&&bank===browsing)
    const count=document.createElement('span')
    count.textContent=all.filter(x=>x.bank===bank).length
    b.append(count)
  }
  const matches=all.filter(({patch,bank,about})=>q?
    [patch.name,bank,about,describePatch(patch)].join(' ').toLowerCase().includes(q):bank===browsing)
  for(const {patch,bank,about} of matches){
    const b=makeButton(list,'',()=>loadSound(patch.name))
    b.value=patch.name
    const name=document.createElement('strong')
    name.textContent=patch.name
    const detail=document.createElement('span')
    detail.textContent=about
    const tag=document.createElement('small')
    if(bank===sideDemo){
      const sweep=patch.mods.spacing
      tag.textContent=patch.upperBeats+' · '+(sweep?'Sweep '+sweep.speed+' Hz':'Spacing '+patch.spacing+'%')
    }else tag.textContent=q?bank:patch.source+' · '+(patch.path==='Off'?patch.material:patch.path)
    b.append(name,tag,detail)
  }
  if(!matches.length)element('emptyList',list,q?'No matches. Try “wood” or “strike”.':'Save your current sound here, or import a bank file.')
  $('libInfo').textContent=storageIssue||(!q&&browsing===sideDemo?
    'Depth 200% · Try the Side modes phrase.':'Choose a sound to load it.')
  $('exportSounds').disabled=!mine.length
  showSound()
  list.scrollTop=0
  list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
}
$('searchSounds').oninput=listSounds
function savePrompt(mode){
  saveMode=mode
  const remove=mode==='delete',name=current().name
  $('saveTitle').textContent=remove?'Delete “'+name+'”?':'Save to My sounds'
  $('saveHint').textContent=remove?'The saved copy will be removed from this browser. Your current settings will stay in the editor.':
    'Saved in this browser. Export My sounds from Banks for a backup.'
  $('soundName').hidden=remove
  $('soundName').required=!remove
  $('soundName').value=lookup(name).bank===userBank?name:''
  $('soundName').placeholder=('My '+name).slice(0,48)
  $('saveError').textContent=''
  saveLabel()
  $('saveDialog').showModal()
  if(!remove)$('soundName').select()
  else $('cancelSave').focus()
}
function saveLabel(){
  const update=mine.some(p=>sounds.sameName(p.name,current().name)&&sounds.sameName(p.name,$('soundName').value.trim()))
  $('confirmSave').textContent=saveMode==='delete'?'Delete':update?'Update existing':'Save new'
  $('confirmSave').classList.toggle('danger',saveMode==='delete')
}
$('soundName').oninput=saveLabel
$('saveSound').onclick=$('libSave').onclick=()=>savePrompt('save')
$('deleteSound').onclick=()=>savePrompt('delete')
$('cancelSave').onclick=()=>$('saveDialog').close()
function persist(next){
  if(storageIssue)throw Error(storageIssue)
  mine=sounds.write(localStorage,mine,next)
  menuBank=null
}
function saveMessage(error){
  return error instanceof DOMException?'Unable to save. Check browser storage and free space.':error.message
}
$('saveForm').onsubmit=e=>{
  e.preventDefault()
  const p=current()
  try{
    if(saveMode==='delete'){
      persist(mine.filter(x=>x.name!==p.name))
      // Detached working copies remain playable in either slot after deletion.
      for(const copy of [...slots,...previous])if(copy?.name===p.name)copy.name=presets[0].name
    }else{
      const patch=sounds.normalize({...p,name:$('soundName').value})
      const match=catalog().find(s=>sounds.sameName(s.patch.name,patch.name))
      if(match){
        if(match.bank!==userBank||match.patch.name!==p.name)throw Error('That name is taken. Choose another name.')
        patch.name=p.name
        persist(mine.map(x=>x.name===p.name?patch:x))
      }else persist([...mine,patch])
      slots[active]=patch
      previous[active]=null
    }
    $('saveDialog').close()
    refresh()
    if($('library').open)listBank(userBank)
  }catch(error){$('saveError').textContent=saveMessage(error)}
}
$('exportSounds').onclick=()=>{
  const a=document.createElement('a')
  a.download='Six-String-Theory-My-sounds.json'
  a.href=URL.createObjectURL(new Blob([sounds.encode(mine)],{type:'application/json'}))
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('importSounds').onclick=()=>$('bankFile').click()
$('bankFile').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  try{
    const incoming=sounds.decode(await file.text())
    const before=mine.length
    persist(sounds.merge(mine,incoming))
    listBank(userBank)
    $('libInfo').textContent='Added '+(mine.length-before)+' to My sounds.'
  }catch(error){$('libInfo').textContent=error instanceof SyntaxError?'Invalid bank file.':saveMessage(error)}
  e.target.value=''
}
for(const [i,id] of ['a','b'].entries())$(id).onclick=()=>{active=i;apply()}
$('copy').onclick=()=>{slots[1-active]=structuredClone(current());previous[1-active]=null;remember();$('status').textContent=active?'Copied B to A':'Copied A to B'}
$('volume').oninput=()=>send({type:'patch',value:{volume:+$('volume').value}})
$('reference').onclick=()=>$('guide').showModal()
$('close').onclick=()=>$('guide').close()
function transport(){
  $('libPlay').textContent=playing?'■ Stop':'▶ Play'
  $('play').textContent=playing?'■':'▶'
  $('play').setAttribute('aria-label',playing?'Stop phrase':'Play phrase')
  const [,bpm,bars]=scores[+$('phrase').value]
  $('tempo').textContent=bpm+' BPM · '+bars+' bars'
  $('bar').textContent='Bar 1'
}
function start(){
  showPreview=false;playing=true;selected=-1;transport()
  send({type:'start',index:+$('phrase').value})
}
function stop(){
  upcoming=armed=null;playing=false;showPreview=true;selected=-1;send({type:'stop'});transport();preview()
}
$('play').onclick=()=>playing?stop():start()
$('stop').onclick=stop
$('phrase').onchange=()=>{suggestions();remember();if(playing)start();else{stop()}}
function trigger(id,pitch,pin,velocity=.9,stamp){
  showPreview=false;selected=-1
  send({type:'on',stamp,notes:[{pitch,id,pin,velocity}]})
}
const release=id=>send({type:'off',id})
const keymap='awsedftgyhujk'
const held=new Set()
document.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.metaKey||e.ctrlKey||$('guide').open||$('theory').open||$('saveDialog').open||e.target===$('searchSounds'))return
  if($('library').open&&e.code==='Space'&&e.target.matches('button'))return
  if(e.code==='KeyZ'){e.preventDefault();touch(e.code,true);return}
  if(e.code==='Space'&&!e.target.matches('select')){e.preventDefault();$('play').click();return}
  const k=keymap.indexOf(e.key.toLowerCase())
  if(k<0||e.key.length!==1)return
  e.preventDefault()
  held.add(e.code);trigger(e.code,48+k,null,.9,e.timeStamp)
})
document.addEventListener('keyup',e=>{touch(e.code,false);if(held.delete(e.code))release(e.code)})
window.addEventListener('blur',()=>{held.forEach(release);held.clear();for(const id of fingers)touch(id,false)})
$('midi').onclick=async()=>{
  try{
    if(!navigator.requestMIDIAccess)throw Error('MIDI requires a compatible browser')
    const midi=await navigator.requestMIDIAccess({sysex:false})
    const menu=document.createElement('select')
    menu.id='input';menu.setAttribute('aria-label','MIDI input')
    let port
    function devices(){
      const last=menu.value
      menu.replaceChildren(new Option('MIDI off',''))
      for(const input of midi.inputs.values())menu.add(new Option(input.name,input.id))
      if(port&&!midi.inputs.has(last)){port.onmidimessage=null;port=null;stop()}
      menu.value=port?last:''
      if(!midi.inputs.size)$('status').textContent='Connect a MIDI keyboard'
    }
    menu.onchange=()=>{
      if(port)port.onmidimessage=null
      stop()
      port=midi.inputs.get(menu.value)
      if(port)port.onmidimessage=({data:[status,pitch,v],timeStamp})=>{
        const kind=status>>4,id='m'+(status&15)+'-'+pitch
        const cue=midiStroke(status,pitch,v)
        if(cue)cueStroke(cue)
        else if(kind===9&&v&&pitch>=28&&pitch<=88)trigger(id,pitch,null,v/127,timeStamp)
        else if(kind===8||kind===9)release(id)
        else if(kind===11&&(pitch===123||pitch===120))stop()
      }
    }
    midi.onstatechange=devices;devices();$('midi').replaceWith(menu)
  }catch(e){$('status').textContent=e.message}
}

const macros=[
  ['Force','force',0,120,'Energy of the next contact',[['Edge hardness','edge',0,100,1],['Fret pressure','pressure',0,100,1]]],
  ['Position','position',3,48,'Contact point measured from the bridge',[['Stiffness','stiffness',0,100,1],['Intonation','intonation',0,100,1]]],
  ['Ring','ring',0,100,'Time for the fundamental to decay by 60 dB',[['Upper loss','loss',0,100,1],['Ring','ring',0,100,1]]],
  ['Feed','feed',0,100,'Energy returned to vibrating partials',[['Harmonic focus','focus',1,8,.1],['Swell level','swell',1,100,1],['Build speed','build',.5,4,.1],['Feed','feed',0,100,1]]],
  ['Side modes','sideModes',0,200,'Amount sets beat depth. Spacing sets beat speed.',[['Amount','sideModes',0,200,1],['Spacing','spacing',10,200,1]]]
]
function home(key){return baseline(current())[key]}
const {ranges,modValue,mountX,Instrument}=sixStringModel()
const plateKeys=['substance','size','thickness','spread','coupling','bodyMix']
const plateLabel=(key,v)=>key==='size'?v.toFixed(1)+' cm':key==='thickness'?v.toFixed(1)+' mm':
  key==='substance'?({0:'Wood',50:'Plastic',100:'Metal'}[v]||Math.round(v)+'%'):Math.round(v)+'%'
$('body').onchange=e=>change('body',e.target.value)
for(const b of $('materials').children)b.onclick=()=>{
  if(current().body==='Off')current().body='Shared'
  change('substance',+b.dataset.material)
}
for(const key of plateKeys){
  $(key).oninput=e=>change(key,+e.target.value)
  $(key).ondblclick=()=>change(key,home(key))
}
function spreadMounts(e){
  const r=$('mounts').getBoundingClientRect()
  change('spread',clamp(Math.round(Math.abs((e.clientX-r.left)/r.width-.47)*100/.42),0,100))
}
$('mounts').onpointerdown=e=>{
  if(e.button!==0)return
  $('mounts').setPointerCapture(e.pointerId)
  spreadMounts(e)
}
$('mounts').onpointermove=e=>{if($('mounts').hasPointerCapture(e.pointerId))spreadMounts(e)}
const panel=$('modPanel')
let modKey=null,modButton=null
const modNames={volume:'Output',balance:'Force balance',gap:'Per string',amount:'Damper pressure',
  point:'Damper point',pressure:'Fret pressure',position:'Pick position',swell:'Swell level',substance:'Plate material'}
const defaultMod={enabled:false,amount:10,speed:.5}
function setMod(values){
  const p=current()
  // Immutable edits keep A/B copies and the original preset independent.
  p.mods={...p.mods,[modKey]:{...defaultMod,...p.mods[modKey],...values}}
  apply()
}
function closeMod(){
  if(modButton)modButton.setAttribute('aria-expanded','false')
  modButton=modKey=null
  panel.hidden=true
}
function attachMod(anchor,key,name,section){
  const b=document.createElement('button')
  const label=modNames[key]||name
  b.className='modButton'
  b.dataset.key=key
  b.title='Modulate '+label
  b.setAttribute('aria-label',b.title)
  b.setAttribute('aria-controls','modPanel')
  b.setAttribute('aria-expanded','false')
  b.innerHTML='<svg viewBox="0 0 20 14" aria-hidden="true"><path d="M1 7C4 -1 7 -1 10 7S16 15 19 7"/></svg>'
  anchor.after(b)
  b.onclick=()=>{
    if(modButton===b){closeMod();return}
    closeMod()
    modKey=key;modButton=b
    section.after(panel)
    $('modName').textContent=label
    b.setAttribute('aria-expanded','true')
    panel.hidden=false
    if(!current().mods[key])setMod({enabled:true})
    else refreshMods()
  }
}
function refreshMods(){
  const mods=current().mods
  for(const b of document.querySelectorAll('.modButton')){
    const m=mods[b.dataset.key]
    b.classList.toggle('running',!!m?.enabled&&m.amount>0)
  }
  if(!modButton)return
  if(!modButton.isConnected||modButton.closest('[hidden]')){closeMod();return}
  const m=mods[modKey]||defaultMod
  $('modOn').setAttribute('aria-pressed',m.enabled)
  $('modOn').textContent=m.enabled?'On':'Off'
  $('modDepth').value=m.amount
  $('modDepth').nextElementSibling.textContent=m.amount+'%'
  $('modRate').value=Math.log(m.speed/.02)/Math.log(500)*1000
  const rate=m.speed.toFixed(2)+' Hz'
  $('modRate').nextElementSibling.textContent=rate
  $('modRate').setAttribute('aria-valuetext',rate)
}
$('modOn').onclick=()=>setMod({enabled:!current().mods[modKey]?.enabled})
$('modDepth').oninput=e=>setMod({amount:+e.target.value,enabled:true})
$('modRate').oninput=e=>setMod({speed:Math.round(2*500**(+e.target.value/1000))/100})
$('modClose').onclick=()=>{modButton?.focus();closeMod()}
for(const input of document.querySelectorAll('main input[type=range]')){
  if(panel.contains(input))continue
  const key=input.id==='swellMain'?'swell':input.id
  const anchor=key==='volume'?input.parentElement:document.querySelector('output[for="'+input.id+'"]')
  attachMod(anchor,key,input.labels[0].textContent,input.closest('.model')||input.closest('section'))
}
function shownValue(key){
  const p=current(),m=p.mods[key]
  const base=key==='volume'?+$('volume').value:p[key]
  if(!m?.enabled||!m.amount)return base
  if(!showPreview)return view.modulation[key]??base
  return modValue(key,base,m.amount,Math.sin(performance.now()*.002*Math.PI*m.speed))
}
function showModValue(){
  if(!modKey)return
  const key=modKey,value=shownValue(key),[lo,hi]=ranges[key]
  const text=plateKeys.includes(key)?plateLabel(key,value):['duration','delay','gap'].includes(key)?Math.round(value)+' ms':
    key==='pan'?panLabel(Math.round(value)):format(key,+value.toFixed(1))
  if($('modNow').textContent!==text)$('modNow').textContent=text
  panel.style.setProperty('--progress',100*(value-lo)/(hi-lo)+'%')
}
const fine=[]
function details(index){
  open=index
  $('details').hidden=index<0
  $('dampRow').hidden=macros[index]?.[1]!=='feed'
  $('bypassSide').hidden=macros[index]?.[1]!=='sideModes'
  $('beatRow').hidden=$('bypassSide').hidden
  $('fields').replaceChildren()
  fine.length=0
  if(open>=0){
    const [name,,,,description,fields]=macros[open]
    $('detailTitle').textContent=name+' detail';$('explain').textContent=description
    for(const [label,key,min,max,step] of fields){
      const field=document.createElement('div')
      field.className='row'
      field.innerHTML='<label for="'+key+'">'+label+'</label><input type="range" id="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'"><output for="'+key+'"></output>'
      $('fields').append(field)
      $(key).oninput=()=>change(key,+$(key).value)
      $(key).ondblclick=()=>change(key,home(key))
      fine.push({key,value:field.lastElementChild})
      attachMod(field.lastElementChild,key,label,$('details'))
    }
  }
  refresh()
}
$('bypassSide').onclick=()=>change('bypassSide',!current().bypassSide)
for(const button of $('upperBeats').children)
  button.onclick=()=>change('upperBeats',button.textContent)
$('reset').onclick=()=>{
  const [,key,,,,fields]=macros[open]
  const mods={...current().mods}
  for(const item of [key,...fields.map(x=>x[1])]){
    current()[item]=home(item)
    if(home('mods')[item])mods[item]=home('mods')[item]
    else delete mods[item]
  }
  current().mods=mods
  if(key==='feed'){current().path=home('path');current().damping=home('damping')}
  if(key==='sideModes'){
    current().bypassSide=home('bypassSide')
    current().upperBeats=home('upperBeats')
  }
  current().material=Object.keys(materials).find(x=>Object.keys(materials[x]).every(k=>current()[k]===materials[x][k]))||'Custom'
  apply()
}
const dials=macros.map(([name,key,min,max],i)=>{
  const panel=document.createElement('div')
  panel.className='macro'
  const point=(r,a)=>[60+r*Math.sin(a*Math.PI/180),60-r*Math.cos(a*Math.PI/180)].join(',')
  const ticks=Array.from({length:41},(_,i)=>{
    const a=-135+i*6.75
    if(key==='sideModes'&&i===20)return '<path d="M60 1 V10" stroke="#c2a8ff" stroke-width="3"/>'
    return '<path d="M'+point(i%5?54:51,a)+' L'+point(57,a)+'" stroke="'+(i%5?'#75817f':'#dde5de')+'"/>'
  }).join('')
  const arc='M'+point(46,-135)+' A46 46 0 1 1 '+point(46,135)
  panel.innerHTML='<strong>'+name+'</strong><div class="dial" role="slider" tabindex="0" aria-label="'+name+'" aria-valuemin="'+min+'" aria-valuemax="'+max+'"><svg viewBox="0 0 120 120" fill="none">'+ticks+'<g stroke-width="4" stroke-linecap="round"><path stroke="#11191b" d="'+arc+'"/><path pathLength="100" stroke="#ffad60" d="'+arc+'"/></g></svg><i></i></div><output></output><button aria-label="'+name+' details"></button>'
  $('dials').append(panel)
  const dial=panel.querySelector('.dial'),button=panel.querySelector('button')
  const actions=element('row macroActions',panel)
  actions.append(button)
  attachMod(button,key,name,$('dials'))
  if(key==='sideModes')dial.title='Violet tick = 100% · Turn past it for deeper beating'
  let drag
  const turn=v=>change(key,clamp(Math.round(v),min,max))
  dial.onpointerdown=e=>{
    dial.setPointerCapture(e.pointerId);dial.focus();drag={y:e.clientY,x:e.clientX,v:current()[key]}
  }
  dial.onpointermove=e=>{if(drag)turn(drag.v+(drag.y-e.clientY+e.clientX-drag.x)*(max-min)/(e.shiftKey?640:144))}
  dial.onlostpointercapture=()=>{drag=null}
  dial.ondblclick=()=>change(key,home(key))
  dial.onkeydown=e=>{
    const delta={ArrowUp:1,ArrowRight:1,ArrowLeft:-1,ArrowDown:-1,Home:min-max,End:max-min}
    if(Object.hasOwn(delta,e.key)){e.preventDefault();turn(current()[key]+delta[e.key])}
  }
  button.onclick=()=>details(open===i?-1:i)
  return p=>{
    const fraction=(p[key]-min)/(max-min)
    dial.style.setProperty('--angle',270*fraction-135+'deg')
    dial.setAttribute('aria-valuenow',p[key])
    dial.setAttribute('aria-valuetext',format(key,p[key]))
    panel.querySelector('g path:last-child').setAttribute('stroke-dasharray',100*fraction+' 101')
    const bypassed=key==='sideModes'&&p.bypassSide
    panel.classList.toggle('bypassed',bypassed)
    panel.querySelector('output').textContent=bypassed?'Bypass':format(key,p[key])
    button.textContent=open===i?'Hide −':'Fine tune +'
    button.setAttribute('aria-expanded',open===i)
  }
})
function refresh(){
  const p=current()
  remember()
  $('body').value=p.body
  $('plateFields').hidden=$('mounts').hidden=$('bodyHz').hidden=p.body==='Off'
  for(const b of $('materials').children)b.setAttribute('aria-pressed',p.body!=='Off'&&p.substance===+b.dataset.material)
  for(const key of plateKeys){
    const label=plateLabel(key,p[key])
    $(key).value=p[key]
    $(key).nextElementSibling.textContent=label
    $(key).setAttribute('aria-valuetext',label)
  }
  $('pickMode').value=p.gather?'Strum':'Manual'
  $('strumOptions').hidden=!p.gather
  for(const button of $('gather').children)button.setAttribute('aria-pressed',+button.dataset.ms===p.gather)
  $('strumStart').value=p.timing
  $('stroke').value=p.stroke
  $('balance').value=p.balance
  const accent=p.balance?(p.balance<0?'Down ':'Up ')+Math.abs(p.balance)+'%':'Even'
  $('accent').textContent=accent
  $('balance').setAttribute('aria-valuetext',accent)
  $('gap').value=p.gap
  $('gap').nextElementSibling.textContent=p.gap+' ms'
  for(const k of ['source','material','path','damping','damper'])$(k).value=p[k]
  $('swellMain').value=p.swell
  $('swellValue').textContent=p.path==='Feedback'?p.swell+'%':'Off'
  $('swellRow').classList.toggle('inactive',p.path!=='Feedback')
  for(const key of stereoKeys){
    const control=$(key)
    const label=key==='pan'?panLabel(p.pan):p.width+'%'
    control.value=p[key]
    control.nextElementSibling.textContent=label
    control.setAttribute('aria-valuetext',label)
  }
  for(const k of fingerFields){
    $(k).value=timeScale[k]?sliderFromTime(k,p[k]):k==='amount'?sliderFromPressure(p[k]):p[k]
    const label=timeScale[k]?p[k]+' ms':Number(p[k].toFixed(1))+'%'
    $(k).setAttribute('aria-valuetext',label)
    $(k).nextElementSibling.textContent=label
  }
  for(const button of $('nodes').children)button.setAttribute('aria-pressed',p.point===100/+button.dataset.node)
  $('timing').hidden=p.damper==='Manual'
  $('duration').parentElement.hidden=p.damper!=='Timed touch'
  $('timingHint').textContent={'Hold':'Stays down after the delay.','Timed touch':'Lifts after the duration.','Full stop':'Stops all harmonics and feedback after the delay.'}[p.damper]||''
  showSound()
  $('a').setAttribute('aria-pressed',active===0)
  $('b').setAttribute('aria-pressed',active===1)
  $('bypassSide').setAttribute('aria-pressed',p.bypassSide)
  for(const button of $('upperBeats').children)
    button.setAttribute('aria-pressed',button.textContent===p.upperBeats)
  $('showSides').disabled=p.bypassSide||!p.sideModes
  $('copy').textContent=active?'B → A':'A → B'
  dials.forEach(f=>f(p))
  refreshMods()
  for(const {key,value} of fine){$(key).value=p[key];value.textContent=format(key,p[key])}
  if(macros[open]?.[1]==='feed'){
    const feedback=p.path==='Feedback'
    $('explain').textContent=feedback?'Swell level sets the target. Build speed sets the rise.':'Moving Swell level or Build speed selects Feedback.'
    $('dampHint').textContent={
      'Normal':'Short release after each note.',
      'Held only':'Quick mute on release. Held open strings can ring.',
      'Fretted only':'Quick mute on release. Excludes open strings, including the lowest note.'
    }[p.damping]
  }
}

// Draw from mapper snapshots. Nothing here assigns a pitch to a string.
let columns=0
const rows=[]
function element(cls,parent,text=''){
  const node=document.createElement('div');node.className=cls;node.textContent=text;parent.append(node);return node
}
function buildBoard(size){
  columns=size
  const board=$('board')
  board.replaceChildren();element('',board)
  const labels=element('fretLabels',board)
  element('',board)
  const scale=element('panScale',board)
  for(const label of ['L','C','R'])element('',scale,label)
  const centre=f=>(100*(f+.5)/size)+'%'
  for(let f=0;f<size;f++){
    if(size>13&&f%2&&f!==1)continue
    const label=document.createElement('span')
    label.textContent=f;label.style.left=centre(f);labels.append(label)
  }
  for(let i=5;i>=0;i--){
    const label=element('tune',board)
    const track=element('track',board)
    track.style.setProperty('--gauge',(1+(5-i)*.32)+'px')
    const info=element('readout',board)
    const lane=element('panLane',board)
    const dot=element('panDot',lane)
    for(let j=1;j<size;j++){
      const line=document.createElement('i')
      if(j===1)line.className='nut'
      line.style.left=100*j/size+'%'
      track.append(line)
      if((i===3&&[3,5,7,9,15,17,19,21].includes(j))||([12,24].includes(j)&&[1,4].includes(i))){
        const dot=element('dot',track);dot.style.left=centre(j)
      }
    }
    const mark=element('mark',track)
    track.onpointerdown=e=>{
      if(e.button!==0)return
      const rect=track.getBoundingClientRect()
      const fret=clamp(Math.floor((e.clientX-rect.left)/rect.width*size),0,size-1)
      track.setPointerCapture(e.pointerId)
      trigger('tap'+e.pointerId,view.open[i]+fret,i)
    }
    track.onlostpointercapture=e=>release('tap'+e.pointerId)
    rows[i]={track,label,info,mark,lane,dot}
  }
}
function put(el,text){if(el.textContent!==text)el.textContent=text}
function display(){
  const {strings,open:roots,position,running,progress}=view
  const count=strings.filter(a=>a?.held).length
  const follow=+$('follow').value
  const size=strings.some(a=>a?.fret>12)?25:13
  if(size!==columns)buildBoard(size)
  for(let i=0;i<6;i++){
    const a=strings[i],{label,track,info,mark,lane,dot}=rows[i]
    track.classList.toggle('followed',i===follow)
    const option=$('follow').options[6-i]
    if(option.text!==note(roots[i]))option.text=note(roots[i])
    put(label,note(roots[i]))
    put(info,a?note(a.pitch)+' · '+a.fret:'-')
    const hot=a&&!showPreview&&a.age<.15
    const colour=hot?'#ffad60':a?'#87e1ca':'#607072'
    dot.style.left=(50+50*view.pans[i])+'%'
    dot.style.backgroundColor=colour
    lane.title=label.textContent+' · '+panLabel(Math.round(view.pans[i]*100))
    track.style.setProperty('--wire',colour)
    info.style.color=colour
    mark.hidden=!a
    if(a){
      mark.classList.toggle('hot',hot)
      mark.style.opacity=a.held?'1':String(clamp(a.level*2,0,.45))
      mark.style.left=100*(a.fret+.5)/size+'%'
      put(mark,note(a.pitch))
    }
  }
  selected=-1
  for(let i=0;i<6;i++)if(strings[i]&&(!strings[selected]||strings[i].held>strings[selected].held||
    strings[i].held===strings[selected].held&&strings[i].serial>strings[selected].serial))selected=i
  if(follow>=0)selected=follow
  const a=strings[selected]
  put($('beatReadout'),a?.fastestBeat?'Fastest pair  '+a.fastestBeat.toFixed(1)+' Hz':'No active pair')
  put($('mapping'),showPreview?'PREVIEW':running?'PLAYING':'LIVE')
  put($('lastNote'),a?note(a.pitch)+' → '+note(roots[selected])+' string · fret '+a.fret:follow>=0?note(roots[follow])+' · resting':'')
  put($('allocation'),count+' / 6 strings'+(view.dropped?' · '+view.dropped+' unassigned':''))
  const group=view.strum
  put($('caught'),!current().gather?'Direct':showPreview||!group?'Ready':
    group.count+' key'+(group.count===1?'':'s')+' · '+Number(group.span.toFixed(1))+' ms')
  put($('hand'),'Hand position '+position.toFixed(1)+' · Click any fret to play')
  put($('status'),showPreview?'Ready · Press Play to audition':running?'Playing · '+scores[+$('phrase').value][0]:count?'Live input':'Ready')
  put($('bar'),'Bar '+(1+Math.floor(progress*scores[+$('phrase').value][2])))
  document.querySelector('.progress i').style.width=progress*100+'%'
  put($('scopeTag'),a?note(a.pitch)+' · '+a.attack:'Idle')
  $('finger').classList.toggle('engaged',!!a&&(a.contact>.01||a.stopped))
  put($('motionReadout'),a&&a.feed>.01?'Focus '+a.focus.toFixed(1)+'×':'')
  put($('dominant'),a&&a.level>.001?'Peak '+(1+a.levels.indexOf(Math.max(...a.levels)))+'×':'')
}
function canvas(id){
  const el=$(id),scale=window.devicePixelRatio||1
  const w=el.clientWidth,h=el.clientHeight
  if(el.width!==Math.round(w*scale)||el.height!==Math.round(h*scale)){
    el.width=Math.round(w*scale);el.height=Math.round(h*scale)
  }
  const g=el.getContext('2d')
  g.setTransform(scale,0,0,scale,0,0);g.clearRect(0,0,w,h)
  return {g,w,h}
}
let showSides=true,inspect=-1,lastFrame=0,traceSerial=-1
const drift=new Float64Array(13),sideMotion=new Float64Array(13)
const motion=new Float64Array(16)
let waveWidth=0,shapes,lastDraw=0
function prepareWave(w){
  if(w===waveWidth)return
  waveWidth=w
  shapes=new Float64Array((w+1)*16)
  for(let i=0;i<=w;i++)for(let k=1;k<=16;k++)shapes[i*16+k-1]=Math.sin(k*i*Math.PI/w)
}
$('showSides').onclick=()=>{
  showSides=!showSides
  $('showSides').setAttribute('aria-pressed',showSides)
}
$('spectrum').onpointermove=e=>{
  const r=e.currentTarget.getBoundingClientRect()
  inspect=clamp(Math.floor(16*(e.clientX-r.left)/r.width),0,15)
}
$('spectrum').onpointerleave=()=>{inspect=-1}
function drawPlate(){
  if(current().body==='Off')return
  const plate=view.plate
  const label=plate?Math.round(plate.low)+' Hz':'—'
  if($('bodyHz').textContent!==label)$('bodyHz').textContent=label
  const {g,w,h}=canvas('mounts')
  const spread=showPreview?shownValue('spread'):plate?.spread??current().spread
  const shared=current().body==='Shared'
  for(let i=0;i<6;i++){
    const y=shared?h/2:2+(h-4)*(i+.5)/6
    if(!shared||!i){
      g.fillStyle='#485653'
      g.fillRect(0,y-.5,w,1)
    }
    const x=w*mountX(i,spread)
    const level=Math.min(1,Math.sqrt(plate?.levels[i]||0)*2)
    g.fillStyle='rgba(255,189,103,'+(.42*level)+')'
    g.beginPath();g.arc(x,y,2+level*10,0,Math.PI*2);g.fill()
    g.fillStyle=view.strings[i]?.held?'#ffc581':'#98b5ae'
    g.beginPath();g.arc(x,y,shared?3.5:2.1,0,Math.PI*2);g.fill()
  }
}
function animate(time){
  requestAnimationFrame(animate)
  if($('theory').open||$('library').open||$('saveDialog').open)return
  if(time-lastDraw<(economy?1000/24:1000/60)-1)return
  lastDraw=time
  showModValue()
  drawPlate()
  const a=view.strings[selected]
  const {g,w,h}=canvas('wave')
  const nextPoint=shownValue('position')/100
  const point=a?.point??nextPoint,x=point*w
  const phase=showPreview?.95:time*.004
  const dt=showPreview?0:Math.min(.1,(time-lastFrame)/1000)
  lastFrame=time
  const strongest=a?Math.max(...a.sides):0
  const paired=strongest>1e-6&&!$('showSides').disabled
  const index=inspect>=0?inspect-3:paired?a.sides.indexOf(strongest):-1
  const key=paired&&index>=0?(index+4)+'× +'+a.beatHz[index].toFixed(1)+' Hz':
    inspect>=0?(inspect+1)+'× only':''
  if($('sideKey').textContent!==key)$('sideKey').textContent=key
  g.strokeStyle='#385153';g.beginPath();g.moveTo(0,h/2);g.lineTo(w,h/2);g.stroke()
  if(a&&Math.abs(a.point-nextPoint)>.001){
    const next=w*nextPoint
    g.strokeStyle='#ffad60';g.strokeRect(next-3,5,6,6)
  }
  if(a&&a.feed>.01){
    const centre=w*.62,glow=g.createRadialGradient(centre,h/2,0,centre,h/2,46)
    glow.addColorStop(0,'rgba(79,229,194,'+a.feed*.34+')');glow.addColorStop(1,'transparent')
    g.fillStyle=glow;g.fillRect(0,0,w,h)
    g.strokeStyle='#86e2c8';g.beginPath();g.arc(centre,h/2,6+5*a.feed+2*Math.sin(phase*3),0,Math.PI*2);g.stroke()
  }
  if(a&&w){
    prepareWave(w)
    for(let layer=3;layer>=0;layer--){
      g.beginPath()
      for(let k=1;k<=16;k++)motion[k-1]=Math.sin((phase-layer*.17)*k)
      for(let i=0;i<=w;i+=2){
        let y=0
        for(let j=0;j<16;j++)y+=a.levels[j]*shapes[16*i+j]*motion[j]
        g.lineTo(i,h/2+27*Math.tanh(1.45*y))
      }
      g.strokeStyle=layer?'rgba(115,225,199,.23)':'#94f2d7'
      g.lineWidth=layer?1:1.65;g.stroke()
    }
    // Slow the frequency gaps 20x for the illustration. Keep integrating
    // while hidden so showing the overlay doesn't restart the motion.
    if(showPreview||traceSerial!==a.serial){drift.fill(0);traceSerial=a.serial}
    for(let j=0;j<a.sides.length;j++){
      drift[j]+=dt*2*Math.PI*a.beatHz[j]/20
      sideMotion[j]=inspect<0||j===index?a.sides[j]*Math.sin(phase*(j+4)+drift[j]):0
    }
    if(paired&&showSides&&(inspect<0||index>=0)){
      g.beginPath()
      for(let i=0;i<=w;i++){
        let y=0
        for(let j=0;j<sideMotion.length;j++)y+=sideMotion[j]*shapes[16*i+j+3]
        g.lineTo(i,h/2+27*Math.tanh(1.45*64*y))
      }
      g.strokeStyle='#c2a8ff';g.lineWidth=1.5;g.stroke()
    }
  }else{
    traceSerial=-1
  }
  const hit=a&&!showPreview?Math.max(0,1-a.age/.25):.3
  const y=8+hit*13
  g.fillStyle='#ffad60';g.beginPath();g.moveTo(x-5,y);g.lineTo(x+5,y);g.lineTo(x,y+9);g.fill()
  g.strokeStyle='#ffad6088';g.beginPath();g.moveTo(x,y+10);g.lineTo(x,h-4);g.stroke()
  const fingerX=w*shownValue('point')/100,depth=a?.contact||0
  const tip=h-10-depth*(h/2-10)
  g.fillStyle='#ffa0bc';g.strokeStyle='#ffa0bc'
  g.beginPath();g.moveTo(fingerX,tip);g.lineTo(fingerX,h-4);g.stroke()
  g.beginPath();g.arc(fingerX,tip,3+depth*3,0,Math.PI*2);g.fill()
  g.fillRect(fingerX-6,h-4,12,3)
  const spec=canvas('spectrum')
  const width=spec.w/16,gap=Math.min(2,width*.15)
  const barHeight=value=>Math.min(51,51*Math.log1p(500*value)/Math.log(401))
  for(let i=0;i<16;i++){
    const left=i*width+gap/2,span=width-gap
    const split=paired&&i>=3,mainWidth=split?span*.6:span
    spec.g.fillStyle=i===inspect?'#556568':'#273a3d'
    spec.g.fillRect(left,9,span,51)
    const height=a?barHeight(a.levels[i]):0
    spec.g.fillStyle=a&&a.feed>.02&&Math.abs(a.focus-i-1)<.55?'#ffad60':'#85dac6'
    spec.g.fillRect(left,60-height,mainWidth,height)
    if(split){
      const sideHeight=barHeight(a.sides[i-3])
      spec.g.fillStyle='#c2a8ff'
      spec.g.fillRect(left+mainWidth,60-sideHeight,span-mainWidth,sideHeight)
    }
  }
}
let restored=-1
try{
  const saved=JSON.parse(sessionStorage.getItem(memory))
  if(saved?.slots?.length===2){
    for(const [i,p] of saved.slots.entries()){
      // 0134 used one menu for both collection timing and sweep direction.
      if(p.stroke==='First key')p.stroke='Alternate'
      else if(!p.timing&&p.stroke)p.timing='Whole chord'
      const def=baseline(p)
      slots[i]={...def,...p,name:def.name}
      const old=saved.previous?.[i]
      if(old&&lookup(old.name))previous[i]={upperBeats:'Original',...old}
    }
    active=saved.active===1?1:0
    if(scores[saved.phrase])$('phrase').value=saved.phrase
    if(macros[saved.open])restored=saved.open
    $('trySounds').hidden=!!saved.hideTry
    $('toggleTry').setAttribute('aria-expanded',!saved.hideTry)
  }
}catch{}
suggestions();transport();details(restored);preview();requestAnimationFrame(animate)
