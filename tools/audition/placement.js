// Mix notes and conditions without giving away a source by its slot.
function shuffled(items){
  const result=items.slice()
  for(let i=result.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[result[i],result[j]]=[result[j],result[i]]
  }
  return result
}
function makeRun(bank){
  const notes=shuffled(Object.keys(bank))
  if(!notes.length)return []
  // Balance both halves by condition, including the recording controls.
  const halves=[[],[]]
  shuffled(Object.keys(bank[notes[0]])).forEach((source,j)=>{
    notes.forEach((note,i)=>halves[(i+j)%2].push({
      note,source,vote:'',comment:'',followup:'',heard:new Set(),mode:''
    }))
  })
  const run=[]
  for(const half of halves){
    let order
    for(let attempt=0;attempt<200;attempt++){
      order=shuffled(half)
      if(order.every((item,i)=>item.note!==(i?order[i-1]:run.at(-1))?.note))break
    }
    run.push(...order)
  }
  return run
}
const runList=makeRun(placementBank)
const answers=['Yes','Unsure','No']
let cursor=0,finished=false,soloGeneration=0,soloAudio=null
const activeClip=()=>runList[cursor]
const steps=runList.map((item,i)=>{
  const b=document.createElement('button')
  b.onclick=()=>goTo(i)
  $('steps').append(b)
  return b
})
function drawSolo(){
  const clip=activeClip()
  const n=runList.filter(c=>c.vote).length
  $('soloNumber').textContent='Clip '+(cursor+1)+' of '+runList.length
  $('soloCount').textContent=n+' rated'
  steps.forEach((button,i)=>{
    button.className=runList[i].vote?'done':''
    button.setAttribute('aria-current',i===cursor)
    button.title='Clip '+(i+1)+(runList[i].vote?' · rated':'')
    button.setAttribute('aria-label',button.title)
  })
  $('soloAnswer').hidden=!finished
  $('soloAnswer').textContent=finished?clip.note+' · '+clip.source+' · '+clip.vote:''
  for(const value of answers){
    const b=$('vote'+value)
    b.disabled=finished||!clip.heard.size
    b.setAttribute('aria-pressed',clip.vote===value)
  }
  $('soloNote').value=finished?clip.followup:clip.comment
  if(finished)$('soloPrompt').textContent='Follow-up after reveal. Original note: '+(clip.comment||'none')
  $('soloPrev').disabled=cursor===0
  $('soloNext').disabled=cursor===runList.length-1
  $('finish').disabled=finished||n!==runList.length
  $('advance').disabled=finished
  $('soloPlay').textContent=soloAudio?'↻ Replay':clip.heard.size?'▶ Replay':'▶ Play'
}
function stopSolo(){
  soloGeneration++
  if(!soloAudio)return
  const {source,gain}=soloAudio
  source.onended=null
  gain.gain.setTargetAtTime(0,ctx.currentTime,.003)
  source.stop(ctx.currentTime+.016)
  soloAudio=null
}
async function playSolo(){
  stopSolo()
  const token=soloGeneration,clip=activeClip(),mode=$('soloProcessing').value
  $('soloStatus').textContent=''
  try{
    await ctx.resume()
    if(token!==soloGeneration)return
    const buffer=await decodedBuffer(placementBank,clip.note,clip.source,mode==='compressed'?1:0)
    if(token!==soloGeneration)return
    const source=ctx.createBufferSource(),gain=ctx.createGain()
    source.buffer=buffer
    source.connect(gain).connect(master)
    soloAudio={source,gain}
    source.onended=()=>{
      if(token!==soloGeneration)return
      soloAudio=null
      $('soloPlay').textContent='▶ Replay'
    }
    source.start(ctx.currentTime+.015)
    if(!finished)clip.heard.add(mode)
    drawSolo()
  }catch(error){
    if(token===soloGeneration)$('soloStatus').textContent='Audio unavailable. '+error.message
  }
}
function goTo(index){
  if(index<0||index>=runList.length)return
  cursor=index
  drawSolo()
  return playSolo()
}
function rateSolo(value){
  const clip=activeClip()
  if(finished||!clip.heard.size)return
  clip.vote=value
  clip.mode=Array.from(clip.heard).join('+')
  drawSolo()
  if(!$('finish').disabled){
    $('soloStatus').textContent='All rated. Reveal when ready.'
    return
  }
  if($('advance').checked){
    const next=runList.findIndex((item,i)=>i>cursor&&!item.vote)
    return goTo(next<0?runList.findIndex(item=>!item.vote):next)
  }
}
function soloReport(){
  return runList.flatMap((c,i)=>{
    if(!c.vote&&!c.comment)return []
    const label=c.vote?c.note+' / '+c.source+' / '+c.mode:'unrated'
    return ['Clip '+(i+1)+' / '+label+' — '+(c.vote||'')+' '+c.comment+
      (c.followup?' (after reveal) '+c.followup:'')]
  })
}
$('finish').onclick=()=>{
  if(finished||!runList.every(c=>c.vote))return
  finished=true
  for(const source of Object.keys(placementBank[runList[0].note])){
    const row=document.createElement('tr')
    const counts=answers.map(value=>runList.filter(c=>c.source===source&&c.vote===value).length)
    for(const value of [source,...counts]){
      const cell=document.createElement('td')
      cell.textContent=value
      row.append(cell)
    }
    $('scores').append(row)
  }
  $('soloStatus').textContent='Results below. Select a bar to review.'
  $('results').hidden=false
  drawSolo()
  $('results').scrollIntoView({block:'nearest'})
}
for(const value of answers)$('vote'+value).onclick=()=>rateSolo(value)
$('soloPlay').onclick=$('soloProcessing').onchange=playSolo
$('soloNote').oninput=()=>{activeClip()[finished?'followup':'comment']=$('soloNote').value}
$('soloCopy').onclick=()=>copyNotes($('soloCopy'),$('soloStatus'))
$('soloNext').onclick=()=>goTo(cursor+1)
$('soloPrev').onclick=()=>goTo(cursor-1)
$('soloVolume').oninput=()=>{
  $('vol').value=$('soloVolume').value
  $('vol').oninput()
}
$('openGroups').onclick=()=>{
  stopSolo()
  $('solo').hidden=true
  $('blind').hidden=false
  $('blindVolume').value=$('vol').value
}
$('backSolo').onclick=()=>{
  stopBlind()
  $('blind').hidden=true
  $('solo').hidden=false
  $('soloVolume').value=$('vol').value
  drawSolo()
}
function soloKey(e){
  if(e.target.matches('select,input'))return
  if(['1','2','3'].includes(e.key)){e.preventDefault();rateSolo(answers[Number(e.key)-1])}
  if(e.code==='Space'){e.preventDefault();playSolo()}
  if(e.key==='ArrowRight'){e.preventDefault();goTo(cursor+1)}
  if(e.key==='ArrowLeft'){e.preventDefault();goTo(cursor-1)}
}
if(runList.length){
  $('backSolo').hidden=false
  $('backSolo').onclick()
}
