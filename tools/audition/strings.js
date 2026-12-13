// Labelled, independent comparisons. Each grid cell always uses the same
// source clip whether played by itself, across its row or down its column.
const stringNames={40:'Low E',45:'A',50:'D',55:'G',59:'B',64:'High E'}
const pitchName=n=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][n%12]+(Math.floor(n/12)-1)
const stringVersions=['current','split','tuned','flexible','bare','real']
const beatNames={original:'Original',slow:'Slow',settle:'Settling'}
let sideAmount=50,beatSpeed='original'
const tunedName=()=>sideAmount+'% · '+beatNames[beatSpeed]
const tunedClip=()=>sideAmount===100&&beatSpeed==='original'?'split':sideAmount+'-'+beatSpeed
const observations=new Map()
const explorerCells=new Map()
let region='upper',version='tuned',pathKeys=[],pathTitle='',selectedAxis=null
let stringGeneration=0,stringNodes=[],stringTimers=[],stringPlaying=false
let harbourPlaying=false,harbourMix='audio'
const mixButtons={balancedMix:'audio',magneticMix:'magnetic',rawMix:'raw'}
const harbourKeys=Object.values(mixButtons)
const harbourParts=Object.keys(harbourLoop.renders).flatMap(amount=>
  harbourKeys.map(key=>({key,amount:Number(amount),tag:'harbour/'+amount+'/'+key})))
const depthKey='guitar-ag/glass-harbour/side-modes'
const harbourPresets={harbourDry:10,harbourReset:50,harbourFull:100}
let harbourDepth=harbourPresets.harbourDry,harbourBypassed=false
try{
  const saved=localStorage.getItem(depthKey)
  if(saved!==null && /^([0-9]{1,2}|100)$/.test(saved))harbourDepth=Number(saved)
}catch{} // Some browsers disable storage for standalone files.

function harbourWeight(part){
  if(part.key!==harbourMix)return 0
  // These are highly correlated renders. Linear weights keep the
  // shared signal at unity throughout a sweep.
  const depth=harbourBypassed?0:harbourDepth
  return Math.max(0,1-Math.abs(depth-part.amount)/25)
}
function updateHarbour(){
  $('harbourDepth').value=String(harbourDepth)
  $('harbourDepth').setAttribute('aria-valuetext',harbourDepth+'%')
  $('harbourValue').textContent=harbourDepth+'%'
  $('harbourBypass').setAttribute('aria-pressed',harbourBypassed)
  $('harbourBypass').textContent=harbourBypassed?'Bypassed':'Bypass'
  for(const [id,amount] of Object.entries(harbourPresets)){
    $(id).setAttribute('aria-pressed',!harbourBypassed && harbourDepth===amount)
  }
  if(!harbourPlaying)return
  const now=ctx.currentTime
  for(const node of stringNodes){
    node.gain.gain.setTargetAtTime(harbourWeight(node),Math.max(now,node.start),.008)
  }
}
function saveDepth(){
  try{localStorage.setItem(depthKey,String(harbourDepth))}catch{}
}
$('harbourDepth').oninput=()=>{
  harbourDepth=Number($('harbourDepth').value)
  harbourBypassed=false
  updateHarbour()
}
$('harbourDepth').onchange=saveDepth
$('harbourBypass').onclick=()=>{
  harbourBypassed=!harbourBypassed
  updateHarbour()
}
for(const [id,amount] of Object.entries(harbourPresets)){
  $(id).onclick=()=>{
    harbourDepth=amount
    harbourBypassed=false
    updateHarbour()
    saveDepth()
  }
}
updateHarbour()
for(const [id,key] of Object.entries(mixButtons)){
  $(id).onclick=()=>{
    harbourMix=key
    for(const [button,mix] of Object.entries(mixButtons))$(button).setAttribute('aria-pressed',key===mix)
    if(!harbourPlaying)return playHarbour()
    updateHarbour()
  }
}
const chordButtons=harbourLoop.chords.map((name,i)=>{
  const b=document.createElement('button')
  b.textContent=name
  b.setAttribute('aria-label','Play from bar '+(i+1)+' · '+name)
  b.onclick=()=>playHarbour(i)
  $('chordStrip').append(b)
  return b
})
async function playHarbour(bar=0){
  stopStrings()
  const token=stringGeneration
  harbourPlaying=true
  $('harbourPlay').textContent='■ Stop loop'
  $('harbourStatus').textContent='Loading…'
  try{
    await ctx.resume()
    if(token!==stringGeneration)return
    const buffers=await Promise.all(harbourParts.map(({amount,key,tag})=>{
      if(!cache.has(tag)){
        const data=harbourLoop.renders[amount][key]
        const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(data):Uint8Array.from(atob(data),c=>c.charCodeAt(0))
        cache.set(tag,ctx.decodeAudioData(bytes.buffer))
      }
      return cache.get(tag)
    }))
    if(token!==stringGeneration)return
    const start=ctx.currentTime+.015,seconds=buffers[0].duration/chordButtons.length
    buffers.forEach((buffer,i)=>{
      const source=ctx.createBufferSource(),gain=ctx.createGain(),part=harbourParts[i]
      source.buffer=buffer
      source.loop=true
      source.connect(gain).connect(master)
      gain.gain.setValueAtTime(0,start)
      gain.gain.setTargetAtTime(harbourWeight(part),start,.002)
      stringNodes.push({source,gain,...part,start})
      source.start(start,bar*seconds)
    })
    let last=-1
    function follow(){
      if(token!==stringGeneration)return
      const i=(bar+Math.floor(Math.max(0,ctx.currentTime-start)/seconds))%chordButtons.length
      if(last!==i){
        chordButtons.forEach((b,j)=>b.setAttribute('aria-current',i===j))
        $('harbourStatus').textContent='Bar '+(i+1)+' / '+chordButtons.length
        last=i
      }
      requestAnimationFrame(follow)
    }
    follow()
  }catch(error){
    if(token!==stringGeneration)return
    stopStrings()
    for(const {tag} of harbourParts)cache.delete(tag)
    $('harbourStatus').textContent='Audio unavailable. '+error.message
  }
}
$('harbourPlay').onclick=()=>harbourPlaying?stopStrings():playHarbour()
const observationKey=()=>pathTitle+' / '+(version==='tuned'?'C · '+tunedName():version)
function stringReport(){
  return [...observations].filter(([,text])=>text.trim()).map(([key,text])=>key+' — '+text)
}
function lightCell(key){
  for(const [id,button] of explorerCells){
    button.className=id===key?'sounding':pathKeys.includes(id)?'selected':''
  }
}
function showSelection(){
  $('tunedLabel').textContent=tunedName()
  for(const amount of [25,50,100])$('amount'+amount).setAttribute('aria-pressed',amount===sideAmount)
  for(const speed of Object.keys(beatNames))$('speed'+speed).setAttribute('aria-pressed',speed===beatSpeed)
  $('stringPath').textContent=pathTitle
  $('stringLabel').textContent='Notes · '+observationKey()
  $('stringNote').value=observations.get(observationKey())||''
  $('spacing').disabled=pathKeys.length<2
  for(const id of stringVersions)$(id).setAttribute('aria-pressed',version===id)
  for(const button of $('board').children){
    if(button.className==='axis')button.setAttribute('aria-pressed',selectedAxis===button)
  }
  lightCell(null)
}
function stopStrings(){
  stringGeneration++
  harbourPlaying=false
  $('harbourPlay').textContent='▶ Play loop'
  $('harbourStatus').textContent=''
  for(const b of chordButtons)b.setAttribute('aria-current',false)
  stringPlaying=false
  for(const timer of stringTimers)clearTimeout(timer)
  stringTimers=[]
  for(const {source,gain} of stringNodes){
    source.onended=null
    gain.gain.cancelScheduledValues(ctx.currentTime)
    gain.gain.setTargetAtTime(0,ctx.currentTime,.003)
    source.stop(ctx.currentTime+.02)
  }
  stringNodes=[]
  $('stringStatus').textContent=''
  lightCell(null)
}
async function stringBuffer(key,id){
  const tag='strings/'+key+'/'+id
  if(!cache.has(tag)){
    const data=['real','bare'].includes(id)?
      bank[key==='40/40'?'low-down':'high-up'][id]:stringBank.clips[key][id]
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
    cache.set(tag,ctx.decodeAudioData(bytes.buffer))
  }
  return cache.get(tag)
}
async function playStrings(){
  stopStrings()
  const token=stringGeneration,keys=pathKeys.slice(),id=version==='tuned'?tunedClip():version
  const gap=Number($('spacing').value)
  stringPlaying=true
  try{
    await ctx.resume()
    if(token!==stringGeneration)return
    const buffers=await Promise.all(keys.map(key=>stringBuffer(key,id)))
    if(token!==stringGeneration)return
    const start=ctx.currentTime+.025
    buffers.forEach((buffer,i)=>{
      const source=ctx.createBufferSource(),gain=ctx.createGain()
      const when=start+i*gap, last=i===keys.length-1
      const seconds=last?2:gap-.025
      // The earlier bank was matched to 0.1 RMS, the new bank to 0.085.
      const level=['bare','real'].includes(id) ? .85 : 1
      source.buffer=buffer
      source.connect(gain).connect(master)
      gain.gain.setValueAtTime(level,when)
      gain.gain.setValueAtTime(level,when+seconds-.025)
      gain.gain.linearRampToValueAtTime(0,when+seconds)
      stringNodes.push({source,gain})
      stringTimers.push(setTimeout(()=>{
        if(token!==stringGeneration)return
        lightCell(keys[i])
        $('stringStatus').textContent=last?'Ringing':(i+1)+' of '+keys.length
      },Math.max(0,(when-ctx.currentTime)*1000)))
      if(last)source.onended=()=>{
        if(token!==stringGeneration)return
        stringNodes=[]
        if($('loopString').checked)playStrings()
        else stopStrings()
      }
      source.start(when,0,seconds)
    })
  }catch(error){
    if(token!==stringGeneration)return
    stopStrings()
    $('stringStatus').textContent='Audio unavailable. '+error.message
  }
}
function selectStrings(keys,title,axis=null,play=true){
  pathKeys=keys
  pathTitle=title
  selectedAxis=axis
  showSelection()
  if(play)return playStrings()
}
function boardButton(text,keys,title,axis=true){
  const b=document.createElement('button')
  b.textContent=text
  b.className=axis?'axis':''
  b.setAttribute('aria-label','Play '+title)
  b.onclick=()=>selectStrings(keys,title,axis?b:null)
  $('board').append(b)
  return b
}
function selectOpen(midi,play=true){
  $('openLow').setAttribute('aria-pressed',midi===40)
  $('openHigh').setAttribute('aria-pressed',midi===64)
  return selectStrings([midi+'/'+midi],stringNames[midi]+' · Open',null,play)
}
function setRegion(name){
  stopStrings()
  region=name
  const open=region==='openEs'
  $('board').hidden=$('gridHint').hidden=open
  $('openCompare').hidden=$('historic').hidden=!open
  for(const id of ['upper','lower','openEs'])$(id).setAttribute('aria-pressed',id===region)
  $('board').replaceChildren()
  explorerCells.clear()
  if(open)return selectOpen(40,false)
  if(['bare','real'].includes(version))version='current'
  const [opens,pitches]=stringBank.regions[region]
  const corner=document.createElement('span')
  corner.className='corner'
  corner.textContent='String / Pitch'
  $('board').append(corner)
  for(const pitch of pitches){
    boardButton('▶ '+pitchName(pitch)+' ↓',opens.map(n=>n+'/'+pitch),
      pitchName(pitch)+' on '+opens.map(n=>stringNames[n]).join(' → '))
  }
  for(const midi of opens){
    const keys=pitches.map(n=>midi+'/'+n)
    const title=stringNames[midi]+' string · '+pitches.map(pitchName).join(' → ')
    const axis=boardButton('▶ '+stringNames[midi]+' →',keys,title)
    for(const pitch of pitches){
      const key=midi+'/'+pitch, fret=pitch-midi
      const button=boardButton(pitchName(pitch),[key],
        stringNames[midi]+' string · '+pitchName(pitch)+' · fret '+fret,false)
      const small=document.createElement('small')
      small.textContent='Fret '+fret
      button.append(small)
      explorerCells.set(key,button)
    }
    if(midi===opens[1])selectStrings(keys,title,axis,false)
  }
  showSelection()
}
for(const id of ['upper','lower','openEs'])$(id).onclick=()=>setRegion(id)
for(const id of stringVersions)$(id).onclick=()=>{
  version=id
  showSelection()
  return playStrings()
}
for(const amount of [25,50,100])$('amount'+amount).onclick=()=>{
  sideAmount=amount
  return $('tuned').onclick()
}
for(const speed of Object.keys(beatNames))$('speed'+speed).onclick=()=>{
  beatSpeed=speed
  return $('tuned').onclick()
}
$('openLow').onclick=()=>selectOpen(40)
$('openHigh').onclick=()=>selectOpen(64)
$('replayString').onclick=playStrings
$('stopString').onclick=stopStrings
$('spacing').onchange=()=>{if(stringPlaying)return playStrings()}
$('stringVolume').oninput=()=>{
  $('vol').value=$('stringVolume').value
  $('vol').oninput()
}
$('stringNote').oninput=()=>observations.set(observationKey(),$('stringNote').value)
$('stringCopy').onclick=()=>copyNotes($('stringCopy'),$('stringStatus'))
$('pastTests').onclick=()=>{
  stopStrings()
  $('explore').hidden=true
  $('backSolo').onclick()
}
$('backExplorer').onclick=()=>{
  stopSolo()
  $('solo').hidden=true
  $('explore').hidden=false
  $('stringVolume').value=$('vol').value
}
function stringKey(e){
  if(e.target.matches('select,input'))return
  if(e.code==='Space' && e.target.closest('#harbour'))return
  const i=['a','b','c','d'].indexOf(e.key.toLowerCase())
  if(i>=0){e.preventDefault();$(stringVersions[i]).click()}
  if(e.code==='Space'){e.preventDefault();stringPlaying||harbourPlaying?stopStrings():playStrings()}
}
$('solo').hidden=true
$('blind').hidden=true
setRegion('upper')
