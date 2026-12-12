import { phrases, pitchName, styles, picks, defaults, validate, interpret, midi } from './performance.mjs'

const $=id=>document.getElementById(id)
const snapshot=typeof embedded!=='undefined'
const ctx=new AudioContext()
const output=ctx.createGain()
output.connect(ctx.destination)
const keys=['a','b']
let notes, selected, topPitch, bpm=80, active=1, loop=true, playing=false, position=0, start=0
let takes=structuredClone(defaults), sounds=[], nodes=[], generation=0, timer, errorTimer
const volume=()=>output.gain.setTargetAtTime(Number($('volume').value)/100,ctx.currentTime,.01)
volume()
$('volume').oninput=volume
const duration=()=>480/bpm
const score=i=>({notes,bpm,source:$('source').value,...takes[i]})
const elapsed=()=>playing?Math.max(0,ctx.currentTime-start):position
const current=()=>loop?elapsed()%duration():elapsed()
const time=t=>Math.floor(t/60)+':'+(t%60).toFixed(1).padStart(4,'0')
function error(message){
  $('error').textContent=message
  clearTimeout(errorTimer)
  errorTimer=setTimeout(()=>$('error').textContent='',6000)
}
function showTime(){
  if(playing && !loop && elapsed()>=duration()+.65) stop(0)
  const t=current()
  $('time').textContent=time(t)
  $('head').style.left='calc(40px + (100% - 40px) * '+Math.min(t/duration(),1)+')'
  requestAnimationFrame(showTime)
}
function stop(at=current()){
  for(const {source,gain} of nodes){
    gain.gain.setTargetAtTime(0,ctx.currentTime,.004)
    source.stop(ctx.currentTime+.025)
  }
  nodes=[]
  playing=false
  position=at
  $('play').textContent='▶'
  $('play').setAttribute('aria-label','Play')
}
function play(){
  if(!sounds.length) return
  if(position>=duration() && loop) position=0
  start=ctx.currentTime+.015-position
  nodes=sounds.map(({buffer,level},i)=>{
    const source=ctx.createBufferSource(), gain=ctx.createGain()
    source.buffer=loop?sounds[i].loopBuffer:buffer
    source.loop=loop
    source.loopEnd=duration()
    gain.gain.value=i===active?level:0
    source.connect(gain).connect(output)
    source.start(start+position,position)
    return {source,gain}
  })
  playing=true
  $('play').textContent='Ⅱ'
  $('play').setAttribute('aria-label','Pause')
}
function seek(at){
  const resume=playing
  stop(at)
  if(resume) play()
}
$('play').onclick=()=>{ctx.resume(); if(playing)stop();else play()}
$('rewind').onclick=()=>seek(0)
$('loop').onclick=()=>{
  const at=current()
  loop=!loop
  $('loop').setAttribute('aria-pressed',loop)
  seek(at)
}
$('ticks').onclick=e=>seek(duration()*(e.clientX-$('ticks').getBoundingClientRect().left)/$('ticks').clientWidth)
function choose(i){
  active=i
  nodes.forEach(({gain},j)=>gain.gain.setTargetAtTime(i===j?sounds[j].level:0,ctx.currentTime,.006))
  draw()
}
keys.forEach((k,i)=>$(k).onclick=()=>choose(i))
document.onkeydown=e=>{
  if(e.repeat || e.metaKey || e.altKey || e.ctrlKey || e.target.matches('textarea,input:not([type=range])'))return
  if(e.code==='Space'){ e.preventDefault(); $('play').click() }
  if(keys.includes(e.key.toLowerCase()))choose(keys.indexOf(e.key.toLowerCase()))
}

async function load(s){
  let bytes
  if(snapshot){
    const data=embedded[[s.source,$('phrase').value,s.style,s.pick]]
    bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer
  } else {
    const response=await fetch('/render',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(s)})
    if(!response.ok)throw Error(await response.text())
    bytes=await response.arrayBuffer()
  }
  const buffer=await ctx.decodeAudioData(bytes.slice(0))
  const ch=buffer.getChannelData(0)
  let power=0,peak=0
  for(const sample of ch){power+=sample*sample;peak=Math.max(peak,Math.abs(sample))}
  if(!(peak>0))throw Error('Silent take. Check the host.')
  const level=Math.min(.85/peak,.1/Math.sqrt(power/ch.length))
  // Short boundary fades prevent a held note clicking when the grid repeats.
  const end=Math.round(buffer.sampleRate*480/s.bpm)
  const loopBuffer=ctx.createBuffer(buffer.numberOfChannels,end,buffer.sampleRate)
  for(let c=0;c<buffer.numberOfChannels;c++){
    const data=buffer.getChannelData(c)
    loopBuffer.copyToChannel(data,c)
    const loopData=loopBuffer.getChannelData(c)
    for(let i=0;i<100;i++){
      loopData[i]*=i/100
      loopData[end-i-1]*=i/100
    }
  }
  return {buffer,loopBuffer,level,bytes,key:JSON.stringify(s)}
}
let restart=false
function refresh(reset=false){
  restart=playing||restart
  stop(reset?0:Math.max(0,current()))
  const id=++generation
  clearTimeout(timer)
  $('state').textContent='Preparing takes'
  $('play').disabled=$('wav').disabled=true
  draw()
  timer=setTimeout(async()=>{
    try {
      const result=await Promise.all(keys.map((_,i)=>{
        const s=score(i)
        return sounds.find(item=>item.key===JSON.stringify(s))??load(s)
      }))
      if(id!==generation)return
      sounds=result
      $('state').textContent=snapshot?'Listening copy':'Ready'
      $('play').disabled=$('wav').disabled=false
      if(restart)play()
    }catch(e){
      if(id!==generation)return
      $('state').textContent='Render failed'
      error(e.message)
    } finally { if(id===generation)restart=false }
  },snapshot?0:145)
}
function draw(){
  const take=takes[active]
  document.body.classList.toggle('takeA',active===0)
  keys.forEach((k,i)=>{
    $(k).setAttribute('aria-pressed',i===active)
    $(k).querySelector('strong').textContent=styles[takes[i].style]
    $(k).querySelector('small').textContent=picks[takes[i].pick]
  })
  for(const field of ['style','pick','expression','freedom']) $(field).value=take[field]
  $('expression').disabled=snapshot||!take.style
  $('freedom').disabled=snapshot||take.style!==1
  $('ex').textContent=take.expression+'%'
  $('fr').textContent=take.style===1?take.freedom+'%':'Off'
  for(const opt of $('pick').options) opt.disabled=$('source').value==='vst' && opt.value>1
  $('pickInfo').textContent=$('source').value==='vst'?
    'Switch to Offline engine to isolate the noise layers.':
    ['Full pick transient and contact layers.','Reduced texture and bite. Both layers stay on.',
    'Pick transient off. Contact layer on.','Contact layer off. Pick transient on.',
    'Both noise layers off. String attack stays on.'][take.pick]
  $('count').textContent=notes.length+' notes'
  const played=interpret(score(active))
  const moves=[]
  const skipped=new Set()
  for(const n of played) {
    if(n.bend)moves.push((n.auto?'Bend ':'Written bend ')+pitchName(n.pitch)+' → '+pitchName(n.pitch+n.bend))
    if(n.skipped){moves.push('hold through the quiet '+pitchName(n.pitch));skipped.add(n.skipped)}
    if(!n.bend && n.curve.length)moves.push('vibrato on '+pitchName(n.pitch))
  }
  if(take.style===3 && take.expression)moves.push('shorter single notes and staggered chord attacks')
  if(take.style===2 && take.expression)moves.push('lighter offbeats')
  $('summary').textContent='Take '+keys[active].toUpperCase()+' · '+played.length+' attacks'
  $('detail').textContent=moves.length?moves.join(' · ')+'.':'All notes follow the written grid and velocities.'
  const grid=$('grid')
  grid.replaceChildren()
  $('keys').replaceChildren()
  const pitches=notes.map(n=>n[1])
  topPitch=Math.min(84,Math.max(...pitches)+2)
  const bottom=Math.max(40,Math.min(...pitches)-2)
  topPitch=Math.min(84,Math.max(topPitch,bottom+11))
  const rows=topPitch-Math.min(bottom,topPitch-11)+1
  const h=Math.max(14,Math.min(26,Math.floor(320/rows)))
  $('roll').style.setProperty('--h',h+'px')
  for(let i=0;i<rows;i++){
    const name=pitchName(topPitch-i)
    const lane=document.createElement('div'),key=document.createElement('div')
    lane.className='lane'+(name.includes('♯')?' black':'')
    key.textContent=name
    grid.append(lane)
    $('keys').append(key)
  }
  notes.forEach(([t,p,l,v,b=0],i)=>{
    const bar=document.createElement('button')
    bar.className='note'+(skipped.has(t)?' skip':'')+(i===selected&&!snapshot?' selected':'')
    bar.textContent=pitchName(p)+(b>0?' ↗'+b:b<0?' ↘'+(-b):'')
    bar.title=bar.textContent+' · Velocity '+v+' · '+l+'/16'+(skipped.has(t)?' · Skipped':'')
    Object.assign(bar.style,{left:(100*t/32)+'%',width:'calc('+100*l/32+'% - 2px)',
      top:((topPitch-p)*h+2)+'px',opacity:.5+.5*v/127})
    bar.onclick=e=>{e.stopPropagation(); if(!snapshot){selected=i;draw()}else seek(t*duration()/32)}
    grid.append(bar)
  })
  if(!snapshot){
    const [t,p,l,v,b=0]=notes[selected]
    $('which').value=p
    $('length').max=32-t
    $('length').value=l
    $('velocity').value=v
    $('bend').value=b
    $('remove').disabled=notes.length===1
  }
}
function edit(change,index=selected){
  const next=structuredClone(notes)
  change(next)
  try{validate({...score(active),notes:next})}catch(e){error(e.message);draw();return}
  notes=next
  selected=index
  refresh()
}
$('grid').onclick=e=>{
  if(snapshot)return
  const box=$('grid').getBoundingClientRect()
  const t=Math.floor(32*(e.clientX-box.left)/box.width)
  const p=topPitch-Math.floor((e.clientY-box.top)/$('grid').firstChild.offsetHeight)
  edit(list=>list.push([t,p,1,90]),notes.length)
}
for(let p=40;p<=84;p++) $('which').add(new Option(pitchName(p),p))
for(const [i,id] of ['which','length','velocity','bend'].entries())
  $(id).onchange=()=>edit(list=>{list[selected][i+1]=Number($(id).value)})
$('remove').onclick=()=>edit(list=>list.splice(selected,1),Math.max(0,selected-1))
$('bpm').onchange=()=>{
  bpm=Math.round(Math.max(50,Math.min(180,Number($('bpm').value))))
  $('bpm').value=bpm
  refresh(true)
}
function reset(){
  notes=structuredClone(phrases[$('phrase').value])
  selected=0
  refresh(true)
}
$('reset').onclick=$('phrase').onchange=reset
$('reload').onclick=()=>{sounds=[];refresh(true)}
$('source').onchange=()=>{
  if($('source').value==='vst')for(const t of takes)if(t.pick>1)t.pick=0
  refresh()
}
$('copy').onclick=()=>{takes[1]=structuredClone(takes[0]);choose(1);refresh()}
for(const id of ['pick','style','expression','freedom']) {
  $(id).oninput=()=>{
    const t=takes[active]
    t[id]=Number($(id).value)
    if(id==='style' && (!t.style || snapshot || !t.expression)){
      t.expression=t.freedom=t.style?75:0
    }
    refresh()
  }
}
function save(data,type,ext){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([data],{type}))
  link.download=$('phrase').value+' - '+keys[active].toUpperCase()+' - '+styles[takes[active].style]+'.'+ext
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),3000)
}
$('midi').onclick=()=>save(midi(score(active)),'audio/midi','mid')
$('wav').onclick=()=>save(sounds[active].bytes,snapshot?'audio/flac':'audio/wav',snapshot?'flac':'wav')
function session(){
  return JSON.stringify({phrase:$('phrase').value,source:$('source').value,bpm,notes,
    takes:takes.map(t=>({...t,style:styles[t.style],pick:picks[t.pick]})),listeningTo:keys[active].toUpperCase(),
    feedback:$('notes').value},null,2)
}
$('save').onclick=()=>save(session(),'application/json','json')
$('open').onclick=()=>$('file').click()
$('file').onchange=async()=>{
  const file=$('file').files[0]
  if(!file)return
  $('file').value=''
  try{
    if(file.size>65536)throw Error()
    const data=JSON.parse(await file.text())
    if(!Object.hasOwn(phrases,data.phrase) || !['vst','engine'].includes(data.source)
      || !Array.isArray(data.takes) || data.takes.length!==2 || typeof data.feedback!=='string'
      || !['A','B'].includes(data.listeningTo))throw Error()
    const next=data.takes.map(t=>{
      const settings={style:styles.indexOf(t.style),pick:picks.indexOf(t.pick),
        expression:t.expression,freedom:t.freedom}
      validate({notes:data.notes,bpm:data.bpm,...settings})
      if(data.source==='vst' && settings.pick>1)throw Error()
      return settings
    })
    $('phrase').value=data.phrase
    $('source').value=data.source
    $('notes').value=data.feedback
    notes=data.notes
    selected=0
    takes=next
    active=keys.indexOf(data.listeningTo.toLowerCase())
    $('bpm').value=bpm=data.bpm
    refresh(true)
  }catch{error('Choose a valid Guitar AG audition session JSON file.')}
}
$('report').onclick=async()=>{
  const report=session()
  try{
    await navigator.clipboard.writeText(report)
    $('report').textContent='Copied'
    setTimeout(()=>$('report').textContent='Copy settings & notes',1500)
  }catch{save(report,'application/json','json')}
}
for(const [id,items] of [['phrase',Object.keys(phrases)],['style',styles],['pick',picks]])
  items.forEach((text,i)=>$(id).add(new Option(text,id==='phrase'?text:i)))
for(let i=0;i<8;i++){
  const span=document.createElement('span')
  span.textContent=(i<4?'1.':'2.')+(i%4+1)
  $('ticks').append(span)
}
if(snapshot){
  $('bpm').disabled=true
  for(const id of ['edit','reset','reload','open'])$(id).hidden=true
  $('wav').textContent='Save FLAC'
  $('hint').textContent='Click a note to seek. Open Audition.cmd to edit the score, tempo and expression.'
}else{
  const available=await (await fetch('/sources')).json()
  $('physics').hidden=!available.physics
  for(const option of $('source').options)option.disabled=!available[option.value]
  if(!available.vst)$('source').value='engine'
}
reset()
showTime()
