// Mix notes and conditions without giving away a source by its slot.
function shuffled(items){
  const result=items.slice()
  for(let i=result.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[result[i],result[j]]=[result[j],result[i]]
  }
  return result
}
function makeRun(bank,conditions){
  const notes=shuffled(Object.keys(bank))
  if(!notes.length)return []
  // Balance both halves by condition, including the recording controls.
  const halves=[[],[]]
  shuffled(conditions??Object.keys(bank[notes[0]])).forEach((source,j)=>{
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
const controls=['Pick closer','Pickup closer']
const runs={
  balance:makeRun(toneBank,[...controls,'Midpoint']),
  phrase:makeRun(toneBank,[...controls,'Original','Both closer']),
  single:makeRun(placementBank)
}
const answers=Array.from({length:10},(_,i)=>i+1)
const saved=Object.fromEntries(Object.keys(runs).map(name=>[name,{cursor:0,finished:false}]))
let setName='balance',runList=runs.balance,steps=[]
let cursor=0,finished=false,soloGeneration=0,soloAudio=null
const activeClip=()=>runList[cursor]
const promptText=$('soloPrompt').textContent
function switchSet(name){
  stopSolo()
  saved[setName]={cursor,finished}
  setName=runs[name]?.length?name:'balance'
  $('soloSet').value=setName
  runList=runs[setName]
  cursor=saved[setName].cursor
  finished=saved[setName].finished
  $('steps').replaceChildren()
  steps=runList.map((item,i)=>{
    const b=document.createElement('button')
    b.onclick=()=>goTo(i)
    $('steps').append(b)
    return b
  })
  $('preview').hidden=setName==='single'
  $('setHint').textContent={
    balance:'Three tones on four notes. Same five strokes each time. Score the sound you’d want to play.',
    phrase:'The four 0119 tones in a fresh order. Each set keeps its own scores.',
    single:'The original 0118 clips in a fresh order. These scores are kept separate from the phrases.'
  }[setName]
  $('soloStatus').textContent=''
  $('results').hidden=!finished
  if(finished)showRankings()
  drawSolo()
}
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
  $('soloAnswer').textContent=finished?clip.note+' · '+clip.source+' · '+clip.vote+'/10':''
  for(const value of answers){
    const b=$('vote'+value)
    b.disabled=finished||!clip.heard.size
    b.setAttribute('aria-pressed',clip.vote===value)
  }
  $('soloNote').value=finished?clip.followup:clip.comment
  $('soloPrompt').textContent=finished?'Follow-up after reveal. Original note was “'+(clip.comment||'none')+'”':promptText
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
async function playSolo(preview=false){
  stopSolo()
  const token=soloGeneration,clip=activeClip(),mode=$('soloProcessing').value
  $('soloStatus').textContent=''
  try{
    await ctx.resume()
    if(token!==soloGeneration)return
    const bank=setName==='single'?placementBank:toneBank
    let buffer=await decodedBuffer(bank,clip.note,clip.source,mode==='compressed'?1:0)
    if(token!==soloGeneration)return
    if(preview){
      const rate=buffer.sampleRate,length=Math.round(.24*rate)
      const head=ctx.createBuffer(1,length,rate)
      const samples=head.getChannelData(0)
      samples.set(buffer.getChannelData(0).subarray(0,length))
      const fade=Math.round(.012*rate)
      for(let j=0;j<fade;j++)samples[length-1-j]*=j/fade
      buffer=head
    }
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
    if(!finished)clip.heard.add(preview?mode+' attack':mode)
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
  if(finished||!clip.heard.size||!answers.includes(value))return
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
  return Object.entries(runs).flatMap(([name,list])=>list.flatMap((c,i)=>{
    if(!c.vote&&!c.comment)return []
    const label=c.vote?c.note+' / '+c.source+' / '+c.mode:'unrated'
    return [name+' '+(i+1)+' / '+label+' — '+(c.vote?c.vote+'/10':'')+' '+c.comment+
      (c.followup?' (after reveal) '+c.followup:'')]
  }))
}
function rankings(list){
  return [...new Set(list.map(c=>c.source))].map(source=>{
    const clips=list.filter(c=>c.source===source)
    const top=clips.reduce((a,b)=>a.vote>=b.vote?a:b)
    return {source,average:clips.reduce((s,c)=>s+c.vote,0)/clips.length,
            best:top.vote,index:list.indexOf(top)}
  }).sort((a,b)=>b.average-a.average||b.best-a.best)
}
function showRankings(){
  $('scores').replaceChildren()
  const ranked=rankings(runList)
  for(const {source,average,best,index} of ranked){
    const row=document.createElement('tr')
    for(const value of [source,average.toFixed(2),best+'/10']){
      const cell=document.createElement('td')
      cell.textContent=value
      row.append(cell)
    }
    const cell=document.createElement('td'),button=document.createElement('button')
    button.textContent='▶ '+(index+1)
    button.setAttribute('aria-label','Replay clip '+(index+1)+' · '+source)
    button.onclick=()=>goTo(index)
    cell.append(button)
    row.append(cell)
    $('scores').append(row)
  }
  // Keep the pitch-by-pitch split visible when equal averages hide different favourites.
  $('byNote').replaceChildren()
  const head=document.createElement('tr')
  const notes=Object.keys(setName==='single'?placementBank:toneBank)
  for(const label of ['Tone',...notes.map(note=>note.split(' ')[0])]){
    const th=document.createElement('th')
    th.textContent=label
    head.append(th)
  }
  $('byNote').append(head)
  for(const {source} of ranked){
    const row=document.createElement('tr'),label=document.createElement('th')
    label.textContent=source
    row.append(label)
    for(const note of notes){
      const i=runList.findIndex(c=>c.note===note&&c.source===source)
      const cell=document.createElement('td'),button=document.createElement('button')
      button.textContent=runList[i].vote
      button.setAttribute('aria-label','Replay '+note+' · '+source+' · '+runList[i].vote+' out of 10')
      button.onclick=()=>goTo(i)
      cell.append(button)
      row.append(cell)
    }
    $('byNote').append(row)
  }
  $('balanceInfo').hidden=setName!=='balance'
}
$('finish').onclick=()=>{
  if(finished||!runList.every(c=>c.vote))return
  finished=true
  showRankings()
  $('soloStatus').textContent='Results below. Select a bar to review.'
  $('results').hidden=false
  drawSolo()
  $('results').scrollIntoView({block:'nearest'})
}
for(const value of answers){
  const b=document.createElement('button')
  b.id='vote'+value
  b.textContent=value
  b.setAttribute('aria-label',value+' out of 10')
  b.onclick=()=>rateSolo(value)
  $('soloVotes').append(b)
}
$('soloSet').onchange=()=>switchSet($('soloSet').value)
$('soloPlay').onclick=$('soloProcessing').onchange=()=>playSolo()
$('preview').onclick=()=>playSolo(true)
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
  if(/^[0-9]$/.test(e.key)){e.preventDefault();rateSolo(Number(e.key)||10)}
  if(e.code==='Space'){e.preventDefault();playSolo()}
  if(e.key==='ArrowRight'){e.preventDefault();goTo(cursor+1)}
  if(e.key==='ArrowLeft'){e.preventDefault();goTo(cursor-1)}
}
if(runList.length){
  $('soloSet').options[2].disabled=!runs.single.length
  switchSet('balance')
  $('backSolo').hidden=false
  $('backSolo').onclick()
}
