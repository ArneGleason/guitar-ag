const $=id=>document.getElementById(id)
const make=(tag,cls,parent,text)=>{
  const el=document.createElement(tag)
  el.className=cls
  if(text!=null)el.textContent=text
  parent.append(el)
  return el
}
const storageKey='guitar-ag/gen2/controls/1'
const presets=factory.map(patch)
let slots=[copy(presets[0]),copy(presets[1])], active=0, group=0
let stored=true, passage=harbourName
const groups=new Map()
const recent=new Map()
for(const {group,name} of catalog.values()){
  if(!groups.has(group))groups.set(group,[])
  groups.get(group).push(name)
}
const withPlayer=p=>({...stringDefaults,...playerDefaults,...p})
try{
  const last=JSON.parse(localStorage.getItem(storageKey))
  if(last){
    if(Array.isArray(last.user))presets.push(...last.user.map(withPlayer).filter(valid))
    if(last.slots?.length===2 && last.slots.map(withPlayer).every(valid))slots=last.slots.map(withPlayer)
    if(passages.includes(last.passage))passage=last.passage
    for(const [key,names] of groups)if(names.includes(last.recent?.[key]))recent.set(key,last.recent[key])
    active=last.active===1?1:0
  }
}catch{stored=false}
const sound=()=>slots[active]
const message=text=>$('status').textContent=text
const saveSession=()=>{
  try{
    localStorage.setItem(storageKey,JSON.stringify({user:presets.slice(factory.length),slots,active,passage,
      recent:Object.fromEntries(recent)}))
    stored=true
  }catch{stored=false;message('Storage unavailable · session only')}
}
const back=[]
let lastEdit='',lastTime=0
function edit(change,key){
  const before=copy(slots)
  change(sound())
  if(same(slots,before))return
  const time=performance.now()
  if(!key||key!==lastEdit||time-lastTime>800){
    back.push({slots:before,active})
    if(back.length>60)back.shift()
  }
  lastEdit=key
  lastTime=time
  refresh()
  saveSession()
  queueAudio()
}
function presetsMenu(){
  $('preset').replaceChildren()
  presets.forEach((p,i)=>$('preset').add(new Option(p.name,i)))
}
function loadPreset(i){
  edit(()=>{slots[active]=copy(presets[i])})
}
$('preset').onchange=e=>loadPreset(+e.target.value)
$('prev').onclick=()=>loadPreset(($('preset').selectedIndex+presets.length-1)%presets.length)
$('next').onclick=()=>loadPreset(($('preset').selectedIndex+1)%presets.length)
for(const [i,id] of ['A','B'].entries())$(id).onclick=()=>{
  active=i;lastEdit='';refresh();saveSession();queueAudio()
}
$('copy').onclick=()=>{
  edit(p=>{slots[1-active]=copy(p)})
  message(active?'Copied B to A':'Copied A to B')
}
$('undo').onclick=()=>{
  const s=back.pop()
  if(!s)return
  active=s.active;slots=s.slots;lastEdit='';refresh();saveSession();queueAudio()
}
$('save').onclick=()=>{
  $('saveName').value=(sound().name+' edit').slice(0,40)
  $('saveName').setCustomValidity('')
  $('saveBox').showModal()
  $('saveName').select()
}
$('saveName').oninput=()=>$('saveName').setCustomValidity('')
$('cancel').onclick=()=>$('saveBox').close()
$('saveForm').onsubmit=e=>{
  e.preventDefault()
  const name=$('saveName').value.trim()
  if(!name||presets.some(p=>p.name.toLowerCase()===name.toLowerCase())){
    $('saveName').setCustomValidity('Choose a new preset name.')
    $('saveName').reportValidity()
    return
  }
  presets.push({...copy(sound()),name})
  presetsMenu()
  edit(p=>{p.name=name})
  $('saveBox').close()
  if(stored)message('Saved · '+name)
}
$('help').onclick=()=>$('guide').showModal()
$('closeGuide').onclick=()=>$('guide').close()
function setRange(el,v){
  el.value=v
  el.style.setProperty('--x',100*(v-el.min)/(el.max-el.min)+'%')
}
function pressed(id,on){$(id).setAttribute('aria-pressed',String(on))}
const face=controls.map((c,k)=>{
  const container=make('div','macro',$('macros'))
  make('h2','',container,c.name)
  const dial=make('div','dial',container)
  dial.tabIndex=0
  dial.setAttribute('role','slider')
  dial.setAttribute('aria-label',c.name)
  dial.setAttribute('aria-valuemin','0')
  dial.setAttribute('aria-valuemax','100')
  dial.title='Drag vertically · Shift for precision · Double-click to reset'
  const point=(r,a)=>[64+Math.sin(a*Math.PI/180)*r,64-Math.cos(a*Math.PI/180)*r].join(',')
  const ticks=Array.from({length:41},(_,i)=>{
    const a=-135+i*6.75
    return '<path d="M'+point(i%5?58:55,a)+' L'+point(61,a)+'" stroke="'+(i%5?'#858a8a':'#e0dfd7')+'"/>'
  }).join('')
  const arc='M'+point(50,-135)+' A50 50 0 1 1 '+point(50,135)
  dial.innerHTML='<svg viewBox="0 0 128 128" fill="none">'+ticks+
    '<g stroke-width="4" stroke-linecap="round"><path stroke="#111417" d="'+arc+'"/><path stroke="var(--orange)" pathLength="100" d="'+arc+'"/></g></svg><i class="rim"></i><i class="cap"></i><i class="pointer"></i>'
  const sweep=dial.querySelector('g path:last-child')
  const value=make('span','value',container)
  const ends=make('div','ends',container)
  make('span','',ends,c.lo);make('span','',ends,c.hi)
  const open=make('button','open',container)
  open.setAttribute('aria-controls','fine')
  open.setAttribute('aria-label',c.name+' details')
  open.onclick=()=>details(group===k?-1:k)
  const turn=v=>edit(p=>p.macros[k]=bound(Math.round(v),0,100),'dial'+k)
  let drag=null
  dial.onpointerdown=e=>{
    if(e.button!==0)return
    dial.setPointerCapture(e.pointerId)
    dial.focus()
    if(group>=0 && group!==k)details(k)
    lastEdit=''
    drag={x:e.clientX,y:e.clientY,start:sound().macros[k]}
  }
  dial.onpointermove=e=>{
    if(!drag)return
    const delta=drag.y-e.clientY+e.clientX-drag.x
    turn(drag.start+delta/(e.shiftKey?6:1.4))
  }
  dial.onlostpointercapture=()=>{drag=null}
  dial.ondblclick=()=>turn(c.home)
  dial.onkeydown=e=>{
    const inc={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageUp:10,PageDown:-10}
    if(Object.hasOwn(inc,e.key))turn(sound().macros[k]+inc[e.key])
    else if(e.key==='Home'||e.key==='End')turn(e.key==='End'?100:0)
    else return
    e.preventDefault()
    if(group>=0 && group!==k)details(k)
  }
  return {sweep,value,open,dial}
})
let fields=[]
function details(k){
  group=k
  $('fine').hidden=k<0
  $('fields').replaceChildren()
  fields=[]
  if(k>=0){
    $('sectionName').textContent=controls[k].name+' detail'
    $('description').textContent=controls[k].description
    fields=controls[k].fields.map(([name,min,max,step,unit],i)=>{
      const row=make('div','field',$('fields'))
      const label=make('label','',row,name)
      const input=make('input','',row)
      Object.assign(input,{id:'f'+i,type:'range',min,max,step})
      label.htmlFor=input.id
      const output=make('output','',row)
      output.setAttribute('for',input.id)
      input.oninput=()=>edit(p=>adjust(p,k,i,+input.value),k+'f'+i)
      input.ondblclick=()=>edit(p=>p.trims[k][i]=0)
      return {label,input,output,unit,step}
    })
  }
  refresh()
}
$('clear').onclick=()=>edit(p=>p.trims[group].fill(0))
$('pickup').onchange=e=>edit(p=>p.pickup=e.target.selectedIndex)
$('depth').oninput=e=>edit(p=>{p.depth=+e.target.value;p.bypass=false},'depth')
$('bypass').onclick=()=>edit(p=>p.bypass=!p.bypass)
for(const [id,d] of [['dry',10],['half',50],['full',100]])$(id).onclick=()=>edit(p=>{p.depth=d;p.bypass=false})
function refresh(){
  const p=sound()
  refreshPlayer(p)
  const idx=presets.findIndex(x=>x.name===p.name)
  Array.from($('preset').options).forEach((opt,i)=>{
    opt.textContent=presets[i].name+(idx===i&&!same(p,presets[i])?'  *':'')
  })
  $('preset').selectedIndex=idx
  pressed('A',!active);pressed('B',!!active)
  $('copy').textContent=active?'B → A':'A → B'
  $('undo').disabled=!back.length
  $('pickup').selectedIndex=p.pickup
  setRange($('depth'),p.depth)
  $('depthValue').textContent=p.depth+'%'
  pressed('bypass',p.bypass)
  for(const [id,d] of [['dry',10],['half',50],['full',100]])pressed(id,!p.bypass&&p.depth===d)
  face.forEach(({dial,sweep,value,open},k)=>{
    const v=p.macros[k]
    dial.style.setProperty('--angle',(v*2.7-135)+'deg')
    dial.setAttribute('aria-valuenow',v)
    sweep.setAttribute('stroke-dasharray',v+' 101')
    value.textContent=v
    open.textContent=(group===k?'Hide':'Fine tune')+(group===k?'  −':'  +')
    open.classList.toggle('manual',p.trims[k].some(Boolean))
    open.setAttribute('aria-expanded',String(group===k))
  })
  if(group<0)return
  $('clear').disabled=!p.trims[group].some(Boolean)
  fields.forEach(({label,input,output,unit,step},i)=>{
    const v=effective(p,group,i)
    setRange(input,v)
    output.textContent=(v>0&&+input.min<0?'+':'')+v.toFixed(step===1?0:1)+' '+unit
    input.setAttribute('aria-valuetext',output.textContent)
    label.classList.toggle('manual',!!p.trims[group][i])
    input.title='Offset '+p.trims[group][i]+' '+unit+' · Double-click to clear'
  })
}

for(const [key,names] of groups)$('category').add(new Option(key+'  ·  '+names.length,key))
$('category').onchange=e=>{
  const key=e.target.value
  choosePassage(recent.get(key)??groups.get(key)[0])
}
styles.forEach((s,i)=>$('style').add(new Option(s,i)))
$('style').onchange=e=>edit(p=>p.style=+e.target.value)
$('motion').onchange=e=>edit(p=>{
  p.motion=e.target.selectedIndex
  if(p.motion!==2)p.legato=false
})
$('legato').onclick=()=>edit(p=>{
  p.legato=!p.legato
  if(p.legato)p.motion=2
})
const handFields=['down','up','intonation','pressure']
for(const key of handFields){
  $(key).oninput=e=>edit(p=>p[key]=+e.target.value,key)
  $(key).ondblclick=()=>edit(p=>p[key]=stringDefaults[key])
}
for(const key of ['expression','freedom']){
  $(key).oninput=e=>edit(p=>p[key]=+e.target.value,key)
}
function refreshPlayer(p){
  const demo=catalog.get(passage)
  if($('passage').dataset.group!==demo.group){
    $('passage').dataset.group=demo.group
    $('category').value=demo.group
    $('passage').replaceChildren()
    for(const name of groups.get(demo.group))$('passage').add(new Option(name,name))
  }
  recent.set(demo.group,passage)
  $('passage').value=passage
  $('style').value=String(p.style)
  const harbour=passage===harbourName, lead=passage==='Hold the bend'
  $('motion').selectedIndex=p.motion
  pressed('legato',p.legato)
  for(const key of handFields){
    const disabled=harbour&&!p.motion&&(key==='intonation'||key==='pressure')
    $(key).disabled=disabled
    $(key).parentElement.title=disabled?'Choose Fresh or Continuous for pitch changes on Glass Harbour':'Double-click to reset'
    setRange($(key),p[key])
    $(key+'Value').textContent=disabled?'Off':p[key]+'%'
  }
  const writtenBend=passage==='One bent string'
  const enabled=p.style>0 && !writtenBend
  const free=(lead||passage==='Blue Hour') && p.style===1 && p.expression>0
  for(const key of ['expression','freedom']){
    const available=key==='expression'?enabled:free
    $(key).disabled=!available
    setRange($(key),p[key])
    $(key+'Value').textContent=available?p[key]+'%':'Off'
  }
  const notes=harbour?[]:performanceNotes(p,passage)
  let summary
  if(writtenBend)summary='Written bend · E4 rises to F♯4 while A3 stays steady in every style.'
  else if(!demo.sentences)summary=demo.hint+['',' · Accented offbeats',' · Lighter offbeats',' · Shorter tails'][p.expression?p.style:0]
  else if(!p.style||!p.expression)summary=(demo.hint||'As written')+' · '+notes.length+' attacks · Try a lead style.'
  else if(p.style===3)summary='Tight rhythm · Shorter notes with a separate attack on every cue.'
  else {
    const bends=notes.filter(n=>n.auto).map(n=>pitchName(n.pitch)+' → '+pitchName(n.pitch+n.bend))
    const moves=[notes.length+' attacks',...bends,p.style===1?'Wide vibrato':'Light vibrato']
    if(free)moves.push(notes.some(n=>n.skipped)?'Holding through the soft D4':'Soft D4 picked · Hold at 60% freedom')
    summary=moves.join(' · ')
  }
  if(p.legato){
    const step=audioData.rate*15/demo.bpm
    const strokes=scheduleNotes(p,passage,audioData.rate,step,Math.round(step*demo.ticks),harbour?audioData.harbour:undefined)
    const h=strokes.filter(n=>n.slur==='hammer').length
    const r=strokes.filter(n=>n.slur==='pull').length
    summary=h+r?(strokes.length-h-r)+' picked · '+h+' hammer-ons · '+r+' pull-offs':
      'No linked pitch changes on one string · Try Hammer & Pull with Written.'
  }
  $('gesture').textContent=summary
  $('demo').hidden=lead&&p.style===1&&p.expression>0
  $('tempo').textContent=demo.meter+' · '+demo.bpm+' BPM'
  $('tempo').title=demo.bars+' bars · Quarter notes per minute'
  $('strip').classList.toggle('lead',!harbour)
  const beats=demo.bars===2
  const count=beats?8:demo.bars
  $('strip').setAttribute('aria-label','Play from a '+(beats?'beat':'bar'))
  if(chords.length!==count){
    $('bars').replaceChildren()
    $('bars').style.gridTemplateColumns='repeat('+count+',minmax(0,1fr))'
    chords=Array.from({length:count},(_,i)=>{
      const bar=make('button','',$('bars'))
      bar.onclick=()=>play(i)
      return bar
    })
  }
  chords.forEach((bar,i)=>{
    bar.textContent=harbour?audioData.chords[i]:''
    bar.title='Start at '+(beats?'beat ':'bar ')+(i+1)
    bar.setAttribute('aria-label',bar.title)
  })
  if(!harbour)pitchStrip(notes,demo)
}
function pitchStrip(notes,demo){
  const canvas=$('waves'),w=canvas.width,h=canvas.height
  const g=canvas.getContext('2d')
  const low=Math.min(...notes.map(n=>n.pitch))-1
  const high=Math.max(...notes.map(n=>n.pitch+n.bend))+1
  const x=t=>w*t/demo.ticks, y=p=>h*(high-p)/(high-low)
  g.clearRect(0,0,w,h)
  g.fillStyle='#627275'
  const score=demo.events??demo.sentences.flatMap((part,i)=>part.map(([t,pitch,len])=>
    ({start:t+i*32,end:t+i*32+len,pitch})))
  for(const {start,end,pitch} of score)g.fillRect(x(start),y(pitch)-3,x(end-start)-3,6)
  for(const n of notes){
    g.beginPath()
    g.moveTo(x(n.start),y(n.pitch))
    for(const [tick,delta] of n.curve)g.lineTo(x(tick),y(n.pitch+delta))
    g.lineTo(x(n.end)-2,y(n.pitch+(n.curve.at(-1)?.[1]||0)))
    g.strokeStyle='#ffb361';g.lineWidth=3;g.stroke()
    g.fillStyle='#ffda9c'
    g.fillRect(x(n.start),y(n.pitch)-4,5,8)
  }
}
let chords=[]
let ctx,master,voice,epoch=0,playing=false,buffer=null,queued=false,busy=false,rev=0,pendingBar=0
let seconds=audioData.frames/audioData.rate
function choosePassage(name){
  if(name===passage)return
  passage=name
  fadeOut()
  buffer=null
  pendingBar=0
  $('needle').hidden=true
  refresh()
  saveSession()
  queueAudio()
}
$('passage').onchange=e=>choosePassage(e.target.value)
function tryHands(legato){
  choosePassage(legato?'Hammer & Pull':'Second Touch')
  edit(p=>Object.assign(p,{motion:2,style:0,legato}))
  play()
}
$('tryHands').onclick=()=>tryHands(false)
$('tryLegato').onclick=()=>tryHands(true)
$('demo').onclick=()=>{
  choosePassage('Hold the bend')
  edit(p=>Object.assign(p,playerDefaults,{style:1}))
  play()
}
function waveform(samples){
  const canvas=$('waves'),w=canvas.width,h=canvas.height
  const g=canvas.getContext('2d')
  g.clearRect(0,0,w,h)
  g.fillStyle='#7ed2c2'
  for(let x=0;x<w;x+=5){
    let peak=0
    for(let i=Math.floor(x*samples.length/w);i<Math.floor((x+5)*samples.length/w);i+=3)peak=Math.max(peak,Math.abs(samples[i]))
    const y=Math.min(h,Math.max(2,h*peak*1.6))
    g.fillRect(x,(h-y)/2,3,y)
  }
}
function fadeOut(){
  if(!voice)return
  const now=ctx.currentTime
  const gain=voice.g.gain
  gain.cancelScheduledValues(now)
  gain.setTargetAtTime(0,now,.004)
  voice.source.stop(now+.035)
  voice=null
}
function switchVoice(bar){
  const start=ctx.currentTime+.012
  const offset=bar===null?(start-epoch+seconds)%seconds:bar*seconds/chords.length
  const source=ctx.createBufferSource(),g=ctx.createGain()
  source.buffer=buffer
  source.loop=true
  source.connect(g).connect(master)
  if(voice){
    voice.g.gain.setTargetAtTime(0,start,.005)
    voice.source.stop(start+.04)
  }
  g.gain.setValueAtTime(0,start)
  g.gain.setTargetAtTime(1,start,.005)
  source.start(start,offset)
  voice={source,g}
  epoch=start-offset
}
function draw(){
  if(!playing)return
  if(voice){
    const pos=Math.max(0,ctx.currentTime-epoch)%seconds/seconds
    $('needle').hidden=false
    $('needle').style.left=(100*pos)+'%'
    chords.forEach((b,i)=>b.classList.toggle('active',Math.floor(chords.length*pos)===i))
  }
  requestAnimationFrame(draw)
}
function updateVolume(){
  const level=+$('volume').value/100
  $('gainValue').textContent=level?Math.round(20*Math.log10(level))+' dB':'Mute'
  setRange($('volume'),level*100)
  if(master)master.gain.setTargetAtTime(level,ctx.currentTime,.008)
}
$('volume').oninput=updateVolume
function stop(){
  playing=false;fadeOut()
  $('needle').hidden=true
  chords.forEach(b=>b.classList.remove('active'))
  $('play').setAttribute('aria-label','Play loop')
  $('play').querySelector('path').setAttribute('d','M5 2 22 12 5 22Z')
  message('Gen 2 · Loop preview')
}
async function play(bar=0){
  try{
    if(!ctx){
      ctx=new AudioContext()
      master=ctx.createGain()
      master.connect(ctx.destination)
      master.gain.value=+$('volume').value/100
    }
    await ctx.resume()
    pendingBar=bar
    if(!playing){playing=true;draw()}
    $('play').setAttribute('aria-label','Stop loop')
    $('play').querySelector('path').setAttribute('d','M4 4H20V20H4Z')
    if(buffer){switchVoice(bar);message('Gen 2 · Playing loop')}
    else message('Preparing strings…')
  }catch(err){stop();message(err.message)}
}
$('play').onclick=()=>playing?stop():play()
document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]')||e.target.matches('input,select')||e.repeat)return
  if(e.code==='Space'){e.preventDefault();$('play').click()}
})
// Render control changes away from the UI and audio clocks. Keep only
// the latest outstanding edit during a quick drag.
const workerURL=URL.createObjectURL(new Blob([$('workerModel').textContent],{type:'text/javascript'}))
const worker=new Worker(workerURL)
worker.onerror=e=>{stop();message('Loop preview unavailable');console.error(e.message)}
worker.postMessage({data:audioData})
audioData.bank=null
audioData.leads=null
function sendPatch(){
  if(busy)return
  queued=false;busy=true
  worker.postMessage({patch:sound(),rev,passage})
}
// Keep recent loops for instant comparisons after the first solve.
const recentAudio=new Map()
const renderKey=()=>JSON.stringify([passage,sound()])
function useAudio(next){
  buffer=next
  seconds=buffer.duration
  if(passage===harbourName)waveform(buffer.getChannelData(0))
  if(playing){
    switchVoice(voice?null:pendingBar)
    message('Gen 2 · Playing loop')
  }else message('Gen 2 · Loop preview')
}
function queueAudio(){
  rev++
  const cached=recentAudio.get(renderKey())
  if(cached){
    queued=false
    useAudio(cached)
    return
  }
  buffer=null
  if(sound().motion)message('Preparing strings…')
  queued=true
  if(!busy)sendPatch()
}
worker.onmessage=({data})=>{
  busy=false
  if(data.rev===rev){
    const next=new AudioBuffer({length:data.samples.length,numberOfChannels:1,sampleRate:audioData.rate})
    next.copyToChannel(data.samples,0)
    recentAudio.set(renderKey(),next)
    if(recentAudio.size>6)recentAudio.delete(recentAudio.keys().next().value)
    useAudio(next)
  }
  if(queued)sendPatch()
}
presetsMenu();details(0);updateVolume();queueAudio()

