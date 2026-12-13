const $=id=>document.getElementById(id)
const modes=[...document.querySelectorAll('#panel button')]
const hints={
  Pluck:'One pick stroke. Listen to how quickly the upper partials disappear as the string rings freely.',
  Hold:'The same pluck starts the note. A steady drive feeds the string until the hand stops it.',
  Climb:'One pluck grows into an octave, then a fifth above it. Switch to Pluck mid-note to compare the natural decay.'
}
const cache=new Map()
let mode='Climb',ctx,master,voice,epoch,frameId
function sound(){
  const material=$('material').value
  const key=material+mode
  if(!cache.has(key)){
    const {pcm,trace}=study(material,mode)
    const buffer=ctx.createBuffer(1,pcm.length,rate)
    buffer.copyToChannel(pcm,0)
    cache.set(key,{buffer,trace})
  }
  return cache.get(key)
}
function position(){
  return Math.max(0,ctx.currentTime-epoch)%duration
}
function fade(start){
  if(!voice)return
  voice.volume.gain.setTargetAtTime(0,start,.005)
  voice.source.stop(start+.05)
  voice=null
}
function draw(t){
  const g=$('chart').getContext('2d')
  const row=Math.max(15,Math.floor(t*rate/block))*bins
  g.clearRect(0,0,1352,296)
  g.font='23px Consolas, monospace'
  g.textAlign='center'
  for(let j=0;j<bins;j++){
    const x=(j+.5)*1352/bins
    const value=voice?Math.sqrt(voice.trace[row+j]):0
    g.fillStyle='#233134'
    g.fillRect(x-32,26,64,214)
    g.fillStyle=j<3?'#ffab59':'#87dbca'
    const height=Math.min(214,Math.round(294*value))
    g.fillRect(x-32,240-height,64,height)
    g.fillStyle='#aebdbc'
    g.fillText(j===0?'Root':String(j+1),x,279)
  }
  $('phase').textContent=!voice?'Ready':t<.4?'Pick':t>6.55?'Release':mode==='Pluck'?'Free decay':mode==='Hold'?'Sustaining':'Moving drive'
  $('counter').textContent=t.toFixed(1)+' / 8.0 s'
}
function update(){
  draw(position())
  frameId=requestAnimationFrame(update)
}
function stop(){
  if(voice)fade(ctx.currentTime)
  cancelAnimationFrame(frameId)
  $('listen').textContent='▶ Play'
  draw(0)
}
function start(keepTime){
  const {buffer,trace}=sound()
  const source=ctx.createBufferSource(),volume=ctx.createGain()
  const when=ctx.currentTime+.012
  if(!keepTime)epoch=when
  const offset=(when-epoch)%duration
  fade(when)
  source.buffer=buffer
  source.loop=$('loop').checked
  source.connect(volume).connect(master)
  volume.gain.setValueAtTime(keepTime?0:1,when)
  if(keepTime)volume.gain.setTargetAtTime(1,when,.005)
  voice={source,volume,trace}
  source.onended=()=>{if(voice?.source===source)stop()}
  source.start(when,offset)
  $('listen').textContent='■ Stop'
  cancelAnimationFrame(frameId)
  update()
}
async function play(){
  try{
    if(!ctx){
      ctx=new AudioContext()
      master=ctx.createGain()
      master.connect(ctx.destination)
      master.gain.value=+$('volume').value/100
    }
    await ctx.resume()
    start(false)
  }catch(e){stop();$('phase').textContent=e.message}
}
function select(next){
  mode=next
  modes.forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===mode)))
  $('hint').textContent=hints[mode]
  if(voice)start(true)
}
for(const b of modes)b.onclick=()=>select(b.textContent)
$('material').onchange=()=>select(mode)
$('loop').onchange=()=>{if(voice)voice.source.loop=$('loop').checked}
$('listen').onclick=()=>voice?stop():play()
$('again').onclick=play
$('volume').oninput=()=>{
  const v=+$('volume').value/100
  $('volume').style.setProperty('--x',v*100+'%')
  if(master)master.gain.setTargetAtTime(v,ctx.currentTime,.01)
}
$('volume').oninput()
select(mode)
draw(0)
