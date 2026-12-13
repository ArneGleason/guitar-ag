const $=id=>document.getElementById(id)
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
const note=p=>names[p%12]+(Math.floor(p/12)-1)
const format=(key,v)=>key==='ring'?(.12*200**(v/100)).toFixed(2)+' s':key==='focus'?v.toFixed(1)+' ×':v+'%'
const slots=[{...presets[0]},{...presets[2]}]
let active=0,open=-1,playing=false,view,showPreview=true,selected=-1
const current=()=>slots[active]
const backend=browserBackend(snapshot=>{
  if(snapshot.error){$('status').textContent=snapshot.error;return}
  if(showPreview)return
  view=snapshot
  display()
})
function send(m){
  backend.send(m,current()).catch(e=>{
    playing=false;transport();$('status').textContent='Audio unavailable · '+e.message
  })
}
function preview(){
  const {Instrument}=sixStringModel(),synth=new Instrument(44100,current())
  const first=sequence(+$('phrase').value,44100).events[0]
  synth.message(first)
  synth.render(new Float32Array(4096))
  view=synth.snapshot()
  display()
}
function apply(){
  send({type:'patch',value:current()})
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
  apply()
}
presets.forEach((p,i)=>$('preset').add(new Option(p.name,i)))
scores.forEach(([name],i)=>$('phrase').add(new Option(name,i)))
for(const key of ['material','source','path'])$(key).onchange=()=>change(key,$(key).value)
for(let i=5;i>=0;i--)$('follow').add(new Option('',i))
$('follow').onchange=()=>display()
function pointAt(e){
  const r=$('wave').getBoundingClientRect()
  change('position',clamp(Math.round(100*(e.clientX-r.left)/r.width),3,48))
}
$('wave').onpointerdown=e=>{$('wave').setPointerCapture(e.pointerId);pointAt(e)}
$('wave').onpointermove=e=>{if($('wave').hasPointerCapture(e.pointerId))pointAt(e)}
function preset(i){slots[active]={...presets[(i+presets.length)%presets.length]};apply()}
$('preset').onchange=()=>preset(+$('preset').value)
$('prev').onclick=()=>preset(+$('preset').value-1)
$('next').onclick=()=>preset(+$('preset').value+1)
for(const [i,id] of ['a','b'].entries())$(id).onclick=()=>{active=i;apply()}
$('copy').onclick=()=>{slots[1-active]={...current()};$('status').textContent=active?'Copied B to A':'Copied A to B'}
$('volume').oninput=()=>backend.volume(+$('volume').value/100)
$('help').onclick=()=>$('guide').showModal()
$('close').onclick=()=>$('guide').close()
function transport(){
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
  playing=false;showPreview=true;selected=-1;send({type:'stop'});transport();preview()
}
$('play').onclick=()=>playing?stop():start()
$('stop').onclick=stop
$('phrase').onchange=()=>{if(playing)start();else{stop()}}
function trigger(id,pitch,pin,velocity=.9){
  showPreview=false;selected=-1
  send({type:'on',notes:[{pitch,id,pin,velocity}]})
}
const release=id=>send({type:'off',id})
const keymap='awsedftgyhujk'
const held=new Set()
document.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.metaKey||e.ctrlKey||$('guide').open)return
  if(e.code==='Space'&&!e.target.matches('select')){e.preventDefault();$('play').click();return}
  const k=keymap.indexOf(e.key.toLowerCase())
  if(k<0||e.key.length!==1)return
  e.preventDefault()
  held.add(e.code);trigger(e.code,48+k)
})
document.addEventListener('keyup',e=>{if(held.delete(e.code))release(e.code)})
window.addEventListener('blur',()=>{held.forEach(release);held.clear()})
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
      if(port)port.onmidimessage=({data:[status,pitch,v]})=>{
        const kind=status>>4,id='m'+(status&15)+'-'+pitch
        if(kind===9&&v&&pitch>=28&&pitch<=88)trigger(id,pitch,null,v/127)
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
  ['Feed','feed',0,100,'Energy returned to vibrating partials',[['Harmonic focus','focus',1,8,.1],['Feed','feed',0,100,1]]]
]
function home(key){return presets.find(x=>x.name===current().name)[key]}
const fine=[]
function details(index){
  open=index
  $('details').hidden=index<0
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
    }
  }
  refresh()
}
$('reset').onclick=()=>{
  const [,key,,,,fields]=macros[open]
  for(const item of [key,...fields.map(x=>x[1])])current()[item]=home(item)
  if(key==='feed')current().path=home('path')
  current().material=Object.keys(materials).find(x=>Object.keys(materials[x]).every(k=>current()[k]===materials[x][k]))||'Custom'
  apply()
}
const dials=macros.map(([name,key,min,max],i)=>{
  const panel=document.createElement('div')
  panel.className='macro'
  const point=(r,a)=>[60+r*Math.sin(a*Math.PI/180),60-r*Math.cos(a*Math.PI/180)].join(',')
  const ticks=Array.from({length:41},(_,i)=>{
    const a=-135+i*6.75
    return '<path d="M'+point(i%5?54:51,a)+' L'+point(57,a)+'" stroke="'+(i%5?'#75817f':'#dde5de')+'"/>'
  }).join('')
  const arc='M'+point(46,-135)+' A46 46 0 1 1 '+point(46,135)
  panel.innerHTML='<strong>'+name+'</strong><div class="dial" role="slider" tabindex="0" aria-label="'+name+'" aria-valuemin="'+min+'" aria-valuemax="'+max+'"><svg viewBox="0 0 120 120" fill="none">'+ticks+'<g stroke-width="4" stroke-linecap="round"><path stroke="#11191b" d="'+arc+'"/><path pathLength="100" stroke="#ffad60" d="'+arc+'"/></g></svg><i></i></div><output></output><button aria-label="'+name+' details"></button>'
  $('dials').append(panel)
  const dial=panel.querySelector('.dial'),button=panel.querySelector('button')
  let drag
  const turn=v=>change(key,clamp(Math.round(v),min,max))
  dial.onpointerdown=e=>{
    dial.setPointerCapture(e.pointerId);dial.focus();drag={y:e.clientY,x:e.clientX,v:current()[key]}
  }
  dial.onpointermove=e=>{if(drag)turn(drag.v+(drag.y-e.clientY+e.clientX-drag.x)*(max-min)/(e.shiftKey?640:144))}
  dial.onlostpointercapture=()=>{drag=null}
  dial.ondblclick=()=>change(key,home(key))
  dial.onkeydown=e=>{
    const delta={ArrowUp:1,ArrowRight:1,ArrowLeft:-1,ArrowDown:-1,Home:-150,End:150}
    if(Object.hasOwn(delta,e.key)){e.preventDefault();turn(current()[key]+delta[e.key])}
  }
  button.onclick=()=>details(open===i?-1:i)
  return p=>{
    const fraction=(p[key]-min)/(max-min)
    dial.style.setProperty('--angle',270*fraction-135+'deg')
    dial.setAttribute('aria-valuenow',p[key])
    dial.setAttribute('aria-valuetext',format(key,p[key]))
    panel.querySelector('g path:last-child').setAttribute('stroke-dasharray',100*fraction+' 101')
    panel.querySelector('output').textContent=format(key,p[key])
    button.textContent=open===i?'Hide −':'Fine tune +'
    button.setAttribute('aria-expanded',open===i)
  }
})
function refresh(){
  const p=current()
  for(const k of ['source','material','path'])$(k).value=p[k]
  $('preset').value=presets.findIndex(x=>x.name===p.name)
  for(const [i,o] of Array.from($('preset').options).entries()){
    const def=presets[i]
    o.textContent=def.name+(def.name===p.name&&Object.keys(def).some(k=>def[k]!==p[k])?' *':'')
  }
  $('a').setAttribute('aria-pressed',active===0)
  $('b').setAttribute('aria-pressed',active===1)
  $('copy').textContent=active?'B → A':'A → B'
  dials.forEach(f=>f(p))
  for(const {key,value} of fine){$(key).value=p[key];value.textContent=format(key,p[key])}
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
    rows[i]={track,label,info,mark}
  }
}
function display(){
  const {strings,open:roots,position,running,progress}=view
  const count=strings.filter(a=>a?.held).length
  const follow=+$('follow').value
  const size=strings.some(a=>a?.fret>12)?25:13
  if(size!==columns)buildBoard(size)
  for(let i=0;i<6;i++){
    const a=strings[i],{label,track,info,mark}=rows[i]
    track.classList.toggle('followed',i===follow)
    const option=$('follow').options[6-i]
    if(option.text!==note(roots[i]))option.text=note(roots[i])
    label.textContent=note(roots[i])
    info.textContent=a?note(a.pitch)+' · '+a.fret:'—'
    const hot=a&&!showPreview&&a.age<.15
    const colour=hot?'#ffad60':a?'#87e1ca':'#607072'
    track.style.setProperty('--wire',colour)
    info.style.color=colour
    mark.hidden=!a
    if(a){
      mark.classList.toggle('hot',hot)
      mark.style.opacity=a.held?'1':String(clamp(a.level*2,0,.45))
      mark.style.left=100*(a.fret+.5)/size+'%'
      mark.textContent=note(a.pitch)
    }
  }
  selected=-1
  for(let i=0;i<6;i++)if(strings[i]&&(!strings[selected]||strings[i].held>strings[selected].held||
    strings[i].held===strings[selected].held&&strings[i].serial>strings[selected].serial))selected=i
  if(follow>=0)selected=follow
  const a=strings[selected]
  $('mapping').textContent=showPreview?'PREVIEW':running?'PLAYING':'LIVE'
  $('lastNote').textContent=a?note(a.pitch)+' → '+note(roots[selected])+' string · fret '+a.fret:follow>=0?note(roots[follow])+' · resting':''
  $('allocation').textContent=count+' / 6 strings'+(view.dropped?' · '+view.dropped+' unassigned':'')
  $('hand').textContent='Hand position '+position.toFixed(1)+' · Click any fret to play'
  $('status').textContent=showPreview?'Ready · Press Play to audition':running?'Playing · '+scores[+$('phrase').value][0]:count?'Live input':'Ready'
  $('bar').textContent='Bar '+(1+Math.floor(progress*scores[+$('phrase').value][2]))
  document.querySelector('.progress i').style.width=progress*100+'%'
  $('scopeTag').textContent=a?note(a.pitch)+' · '+a.attack:'Idle'
  $('motionReadout').textContent=a&&a.feed>.01?'Focus '+a.focus.toFixed(1)+'×':''
  $('dominant').textContent=a&&a.level>.001?'Peak '+(1+a.levels.indexOf(Math.max(...a.levels)))+'×':''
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
function animate(time){
  const a=view.strings[selected]
  const {g,w,h}=canvas('wave')
  const point=a?.point??current().position/100,x=point*w
  const phase=showPreview?.95:time*.004
  g.strokeStyle='#385153';g.beginPath();g.moveTo(0,h/2);g.lineTo(w,h/2);g.stroke()
  if(a&&Math.abs(a.point-current().position/100)>.001){
    const next=w*current().position/100
    g.strokeStyle='#ffad60';g.strokeRect(next-3,5,6,6)
  }
  if(a&&a.feed>.01){
    const centre=w*.62,glow=g.createRadialGradient(centre,h/2,0,centre,h/2,46)
    glow.addColorStop(0,'rgba(79,229,194,'+a.feed*.34+')');glow.addColorStop(1,'transparent')
    g.fillStyle=glow;g.fillRect(0,0,w,h)
    g.strokeStyle='#86e2c8';g.beginPath();g.arc(centre,h/2,6+5*a.feed+2*Math.sin(phase*3),0,Math.PI*2);g.stroke()
  }
  if(a){
    for(let layer=3;layer>=0;layer--){
      g.beginPath()
      for(let i=0;i<=w;i+=2){
        let y=0
        for(let k=1;k<=12;k++)y+=a.levels[k-1]*Math.sin(k*i*Math.PI/w)*Math.sin((phase-layer*.17)*k)
        g.lineTo(i,h/2+27*Math.tanh(1.45*y))
      }
      g.strokeStyle=layer?'rgba(115,225,199,.23)':'#94f2d7'
      g.lineWidth=layer?1:1.65;g.stroke()
    }
  }
  const hit=a&&!showPreview?Math.max(0,1-a.age/.25):.3
  const y=8+hit*13
  g.fillStyle='#ffad60';g.beginPath();g.moveTo(x-5,y);g.lineTo(x+5,y);g.lineTo(x,y+9);g.fill()
  g.strokeStyle='#ffad6088';g.beginPath();g.moveTo(x,y+10);g.lineTo(x,h-4);g.stroke()
  const spec=canvas('spectrum')
  for(let i=0;i<12;i++){
    const width=spec.w/12
    spec.g.fillStyle='#273a3d'
    spec.g.fillRect(i*width+2,9,width-4,51)
    const height=a?Math.min(51,64*Math.sqrt(a.levels[i])):0
    spec.g.fillStyle=a&&a.feed>.02&&Math.abs(a.focus-i-1)<.55?'#ffad60':'#85dac6'
    spec.g.fillRect(i*width+2,60-height,width-4,height)
  }
  requestAnimationFrame(animate)
}
transport();refresh();preview();requestAnimationFrame(animate)
