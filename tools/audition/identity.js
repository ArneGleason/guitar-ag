// Rendered into the standalone page. Share only the master volume and audio
// context with the labelled comparisons. Keep the blind transport separate.
const groups=Object.keys(identityBank)
// Start outside the earlier high E calibration, then revisit both open Es.
const frettedStart=groups.findIndex(g=>g.startsWith('D4 '))
if(frettedStart>0)groups.unshift(...groups.splice(frettedStart,1))
const permutations=new Map(), ratings=new Map(), revealed=new Set()
const groupName=()=>$('trial').value
const trialKey=()=>[groupName(),$('window').value,$('processing').value].join(' / ')
const trialState=()=>{
  const key=trialKey()
  if(!ratings.has(key))ratings.set(key,{
    group:groupName(),ids:permutations.get(groupName()),votes:['','',''],note:'',seen:false
  })
  return ratings.get(key)
}
for(const group of groups){
  const ids=Object.keys(identityBank[group])
  for(let i=ids.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[ids[i],ids[j]]=[ids[j],ids[i]]
  }
  permutations.set(group,ids)
  $('trial').add(new Option(group,group))
}
$('trial').value=groups[0]
const cards=[]
for(let i=0;i<3;i++){
  const panel=document.createElement('section')
  panel.className='round'
  const listen=document.createElement('button')
  listen.className='listen'
  listen.textContent='▶  Clip '+(i+1)
  listen.onclick=()=>playBlind([i])
  const buttons=document.createElement('div')
  buttons.className='rating'
  const options=['Yes','Unsure','No'].map(value=>{
    const b=document.createElement('button')
    b.textContent=value
    b.setAttribute('aria-label','Clip '+(i+1)+' · '+value)
    b.onclick=()=>{
      const state=trialState()
      state.votes[i]=state.votes[i]===value?'':value
      state.seen||=revealed.has(state.group)
      showVotes()
    }
    buttons.append(b)
    return b
  })
  const source=document.createElement('span')
  source.className='source'
  panel.append(listen,buttons,source)
  $('rounds').append(panel)
  cards.push({listen,options,source})
}
function showVotes(){
  const state=trialState(),known=revealed.has(state.group)
  cards.forEach(({options,source},i)=>{
    source.textContent=known?state.ids[i]:''
    for(const b of options)b.setAttribute('aria-pressed',state.votes[i]===b.textContent)
  })
  $('reveal').disabled=known||!state.votes.every(Boolean)
  $('reveal').textContent=known?'Sources revealed':'Reveal sources'
  $('progress').textContent=state.votes.filter(Boolean).length+' of 3 rated'
}
function blindReport(){
  const lines=[]
  for(const [key,s] of ratings){
    if(!s.note&&!s.votes.some(Boolean))continue
    const results=s.ids.map((id,i)=>(i+1)+' '+id+' = '+(s.votes[i]||'unrated'))
    lines.push(key+(s.seen?' (edited after reveal)':'')+' — '+results.join(' · ')+' '+s.note)
  }
  return lines
}
let blindGeneration=0, playingBlind=false, live=null
function stopBlind(){
  blindGeneration++
  playingBlind=false
  if(live){
    live.gain.gain.setTargetAtTime(0,ctx.currentTime,.003)
    live.source.onended=null
    live.source.stop(ctx.currentTime+.016)
    live=null
  }
  for(const c of cards)c.listen.setAttribute('aria-pressed',false)
  $('sequence').textContent='▶ Play all'
}
function decodedBuffer(bank,group,id,processed){
  const key=JSON.stringify([bank===identityBank?'identity':bank===toneBank?'phrase':'single',group,id,processed])
  if(!cache.has(key)){
    const bytes=Uint8Array.from(atob(bank[group][id][processed]),c=>c.charCodeAt(0))
    cache.set(key,ctx.decodeAudioData(bytes.buffer))
  }
  return cache.get(key)
}
async function blindBuffer(state,i){
  const processed=$('processing').value==='compressed'?1:0
  const part=$('window').value
  const full=await decodedBuffer(identityBank,state.group,state.ids[i],processed)
  if(part==='whole')return full
  const first=part==='first',rate=full.sampleRate
  const start=first?0:Math.round(.35*rate)
  const length=first?Math.round(.1*rate):full.length-start
  const clip=ctx.createBuffer(1,length,rate),x=clip.getChannelData(0)
  x.set(full.getChannelData(0).subarray(start,start+length))
  const fade=Math.round(.005*rate)
  for(let j=0;j<fade;j++)x[first?length-1-j:j]*=j/fade
  return clip
}
async function playBlind(indices){
  stopBlind()
  const token=blindGeneration,state=trialState()
  playingBlind=true
  $('sequence').textContent='■ Stop'
  $('blindStatus').textContent=''
  try{
    await ctx.resume()
    if(token!==blindGeneration)return
    const buffers=await Promise.all(indices.map(i=>blindBuffer(state,i)))
    function step(n){
      if(token!==blindGeneration)return
      if(n===indices.length){stopBlind();return}
      const source=ctx.createBufferSource(),gain=ctx.createGain()
      live={source,gain}
      source.buffer=buffers[n]
      source.connect(gain).connect(master)
      cards[indices[n]].listen.setAttribute('aria-pressed',true)
      source.onended=()=>{
        if(token!==blindGeneration)return
        live=null
        cards[indices[n]].listen.setAttribute('aria-pressed',false)
        setTimeout(()=>step(n+1),n+1===indices.length?0:350)
      }
      source.start(ctx.currentTime+.015)
    }
    step(0)
  }catch(e){
    if(token!==blindGeneration)return
    stopBlind()
    $('blindStatus').textContent='Audio unavailable. '+e.message
  }
}
function refreshBlind(){
  stopBlind()
  const group=groupName()
  $('blindNote').value=trialState().note
  $('blindStatus').textContent=''
  $('roundStatus').textContent='Group '+(groups.indexOf(group)+1)+' of '+groups.length+' · '+
    (group.includes('Model only')?'All three are modeled. Judge each pluck independently.':
      'Rate each sound independently. You can say yes to more than one.')
  showVotes()
}
$('trial').onchange=$('window').onchange=$('processing').onchange=refreshBlind
$('sequence').onclick=()=>playingBlind?stopBlind():playBlind([0,1,2])
$('blindNote').oninput=()=>{
  const s=trialState()
  s.note=$('blindNote').value
  s.seen||=revealed.has(s.group)
}
$('reveal').onclick=()=>{
  if(!trialState().votes.every(Boolean))return
  revealed.add(groupName())
  showVotes()
}
$('nextTrial').onclick=()=>{
  $('trial').value=groups[(groups.indexOf(groupName())+1)%groups.length]
  refreshBlind()
}
$('blindVolume').oninput=()=>{
  $('vol').value=$('blindVolume').value
  $('vol').oninput()
}
$('classic').onclick=()=>{
  stopBlind()
  $('blind').hidden=true
  $('legacy').hidden=false
  return load()
}
$('returnBlind').onclick=()=>{
  gen++
  resumeAfterLoad=false
  halt(0)
  ready=false
  $('legacy').hidden=true
  $('blind').hidden=false
  $('blindVolume').value=$('vol').value
  refreshBlind()
}
function blindKey(e){
  if(e.target.matches('select,input'))return
  if(['1','2','3'].includes(e.key)){e.preventDefault();playBlind([Number(e.key)-1])}
  if(e.code==='Space'){e.preventDefault();$('sequence').click()}
}
refreshBlind()
