/* The studio is a control study. It mixes the six Gen 2 string renders,
   with per-stroke preview envelopes for feel, attack and release. */
const controls = [
  {name:'Tone',lo:'Warm',hi:'Bright',home:50,description:'Balance the six strings at the pickup.',fields:
    ['Low E','A','D','G','B','High E'].map((name,i)=>
      [name,-12,12,.1,'dB',v=>(v-50)*[-.12,-.09,-.045,.035,.08,.12][i]])},
  {name:'Attack',lo:'Soft',hi:'Firm',home:50,description:'Shape the front of each picked note.',fields:[
    ['Pick bite',-9,9,.1,'dB',v=>(v-50)*.13],['Attack length',5,95,1,'ms',v=>25+v*.3],
    ['Chord brush',-6,6,.1,'dB',v=>(v-50)*.042],['Accent contrast',-70,100,1,'%',v=>v-50]]},
  {name:'Sustain',lo:'Muted',hi:'Open',home:75,description:'Set how each string rings between strokes.',fields:[
    ['Bass decay',-3,24,.1,'dB/s',v=>v<75?(75-v)*.2:(75-v)*.08],
    ['Treble decay',-3,24,.1,'dB/s',v=>v<75?(75-v)*.24:(75-v)*.10],
    ['Palm mute',0,100,1,'%',v=>Math.max(0,(75-v)*1.2)],
    ['Release',0,90,1,'ms',v=>Math.max(0,75-v)]]},
  {name:'Feel',lo:'Precise',hi:'Loose',home:0,description:'Move the pick around the written grid.',fields:[
    ['Timing variation',0,25,1,'ms',v=>.18*v],['Strum spacing',1,21,1,'ms',v=>9+.08*v],
    ['Offbeat delay',-12,36,1,'ms',v=>v*.17],['Touch variation',0,30,1,'%',v=>v*.2]]}
]
const factory=[
  ['Glass Harbour',[50,50,75,0],10,0],
  ['Warm fingerstyle',[25,19,82,38],6,1],
  ['Tight rhythm',[62,70,24,12],4,0],
  ['Open chords',[45,41,87,52],21,1],
  ['Silver shimmer',[67,54,82,24],100,0]
]
const bound=(x,min,max)=>Math.min(max,Math.max(min,x))
const copy=x=>JSON.parse(JSON.stringify(x))
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const playerDefaults={style:0,expression:75,freedom:75}
const stringDefaults={motion:0,intonation:0,pressure:0,down:100,up:100,legato:false}
function performanceNotes(p,name,harbour){
  const {events=harbour,sentences,bpm}=catalog.get(name)
  if(events){
    // Keep chord voicings fixed. Shape accents and note gates only.
    return events.map(n=>{
      const accent=p.style===1?(n.start%4>=2?.18:-.06):p.style===2?(n.start%4?-.15:.07):0
      const gate=p.style===3?1-.45*p.expression/100:1
      return {...n,v:n.v*(1+accent*p.expression/100),end:n.start+(n.end-n.start)*gate}
    })
  }
  return sentences.flatMap((notes,i)=>{
    const offset=32*i
    return interpret({notes,bpm,style:p.style,expression:p.expression,freedom:p.freedom,pick:0})
      .map(n=>({...n,start:n.start+offset,end:n.end+offset,
        index:n.pitch<55?1:n.pitch<60?2:n.pitch<64?3:n.pitch<69?4:5,
        curve:n.curve.map(([t,d])=>[t+offset,d])}))
  })
}
function patch([name,macros,depth,pickup]){
  return {name,macros:macros.slice(),depth,pickup,bypass:false,...playerDefaults,...stringDefaults,
    trims:controls.map(c=>c.fields.map(()=>0))}
}
function base(p,k,i){
  const [,,,step,,curve]=controls[k].fields[i]
  return Math.round(curve(p.macros[k])/step)*step
}
function effective(p,k,i){
  const [,min,max]=controls[k].fields[i]
  return +bound(base(p,k,i)+p.trims[k][i],min,max).toFixed(2)
}
function adjust(p,k,i,value){
  const [,min,max,step]=controls[k].fields[i]
  p.trims[k][i]=+(Math.round(bound(value,min,max)/step)*step-base(p,k,i)).toFixed(2)
}
function valid(p){
  return p && typeof p.name==='string' && p.name.length<=40 &&
    Number.isInteger(p.style) && p.style>=0 && p.style<4 &&
    [0,1,2].includes(p.motion) && typeof p.legato==='boolean' && (!p.legato||p.motion===2) &&
    [p.down,p.up].every(v=>Number.isInteger(v)&&v>=0&&v<=150) &&
    [p.expression,p.freedom,p.intonation,p.pressure].every(v=>Number.isInteger(v)&&v>=0&&v<=100) &&
    Number.isInteger(p.pickup) && p.pickup>=0 && p.pickup<=2 &&
    typeof p.bypass==='boolean' && Number.isInteger(p.depth) && p.depth>=0 && p.depth<=100 &&
    Array.isArray(p.macros) && p.macros.length===4 && p.macros.every(v=>Number.isInteger(v)&&v>=0&&v<=100) &&
    Array.isArray(p.trims) && p.trims.length===4 && controls.every((c,k)=>Array.isArray(p.trims[k]) &&
      p.trims[k].length===c.fields.length && p.trims[k].every(v=>Number.isFinite(v)&&Math.abs(v)<=200))
}

const db=v=>10**(v/20)
function stem(data,i,n){
  const b=data.bank[i]
  if(typeof b.pcm[n]==='string'){
    const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(b.pcm[n]):Uint8Array.from(atob(b.pcm[n]),c=>c.charCodeAt(0))
    b.pcm[n]=new Int16Array(bytes.buffer)
  }
  return b.pcm[n]
}

// Build an event list in loop coordinates. Variation is repeatable across A/B.
function gestures(data,p,n){
  const [timing,strum,late,scatter]=p.trims[3].map((_,i)=>effective(p,3,i))
  return data.events[n].map(([tick,order,count,velocity],i)=>{
    const seed=(tick+1)*53+n*67
    const start=Math.round(tick*data.frames/128+data.rate*.009*order)
    const delta=Math.round((order*(strum-9)+timing*Math.sin(seed*33)+(tick%4>=2?late:0))*data.rate/1000)
    // Shape the accents of the ringing chord arrangement without
    // imposing a solo pitch curve on a whole chord.
    const accent=p.style===1?(tick%4===2?.17:-.06):p.style===2?(tick%4?-.14:.06):0
    const up=data.directions?.[n][i]??(tick%4>=2)
    const level=(1+scatter*.01*Math.sin(seed*71))*(1+accent*p.expression/100)*((up?p.up:p.down)/100)
    return {start,delta,level,count,velocity}
  })
}

function render(data,p,passage=harbourName){
  if(passage!==harbourName||p.motion)return renderLead(data,p,passage)
  const {rate,frames}=data, ms=rate/1000
  const depth=p.bypass?0:p.depth, lo=Math.floor(depth/25), hi=Math.min(4,lo+1), t=depth/25-lo
  const out=new Float32Array(frames)
  const [bite,width,brush,contrast]=p.trims[1].map((_,i)=>effective(p,1,i))
  const [bass,treble,mute,lift]=p.trims[2].map((_,i)=>effective(p,2,i))
  for(let n=0;n<6;n++){
    const a=stem(data,lo,n), b=stem(data,hi,n)
    const g=db(effective(p,0,n))
    const ga=g*(1-t)*data.bank[lo].gain[p.pickup][n], gb=g*t*data.bank[hi].gain[p.pickup][n]
    const events=gestures(data,p,n)
    const decay=bass+(treble-bass)*n/5
    const attack=db(bite)-1, muteGain=.008*mute
    // Crossfade before an attack if consecutive timing offsets differ.
    // Read each string continuously across the loop seam and chord changes.
    for(let j=0;j<events.length;j++){
      const e=events[j], prev=events[(j+events.length-1)%events.length], next=events[(j+1)%events.length]
      const gap=next.start-e.start+(j+1===events.length?frames:0)
      const begin=e.start+Math.min(prev.delta,e.delta)-Math.round(3*ms)
      const end=e.start+gap+Math.min(e.delta,next.delta)-Math.round(3*ms)
      const fade=Math.round(6*ms)
      const level=e.level*db((e.count>1?brush:0)+(e.velocity-90)*contrast*.0018)
      const origin=e.start+e.delta
      // Smooth envelope on a short control grid. Never stretch a waveform.
      const env=time=>{
        const age=Math.max(0,time-origin)/ms
        const transient=1+attack*Math.max(0,1-age/width)**2
        const palm=1-muteGain*Math.min(1,age/85)
        const release=lift?bound((end-time)/(lift*ms),0,1):1
        const tight=p.style===3?p.expression*.18:0
        return level*transient*palm*release*db(-(decay+tight)*Math.min(age*.001,1.4))
      }
      for(let start=begin-fade;start<end;start+=64){
        const stop=Math.min(end,start+64)
        let v=env(start)
        const inc=(env(stop)-v)/(stop-start)
        let dest=(start+frames)%frames, src=(start-e.delta+frames)%frames
        for(let i=start;i<stop;i++){
          const f=i<begin?(i-begin+fade)/fade:i>end-fade?(end-i)/fade:1
          out[dest]+=f*v*(a[src]*ga+b[src]*gb)
          if(++dest===frames)dest=0
          if(++src===frames)src=0
          v+=inc
        }
      }
    }
  }
  return headroom(out)
}
function headroom(out){
  const frames=out.length
  let peak=0
  for(let i=0;i<frames;i++)peak=Math.max(peak,Math.abs(out[i]))
  if(peak>.95)for(let i=0;i<frames;i++)out[i]*=.95/peak
  return out
}

function dryTake(take){
  if(typeof take.pcm==='string'){
    const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(take.pcm):Uint8Array.from(atob(take.pcm),c=>c.charCodeAt(0))
    take.pcm=new Int16Array(bytes.buffer)
  }
  return take.pcm
}

function scheduleNotes(p,name,rate,step,frames,harbour){
  const {events=harbour}=catalog.get(name), ms=rate/1000
  const [timing,strum,late,scatter]=p.trims[3].map((_,i)=>effective(p,3,i))
  const notes=performanceNotes(p,name,harbour)
  const last=[]
  let previous
  for(const n of notes){
    if(!events){
      const chord=notes.filter(o=>o.start===n.start)
      n.order=chord.indexOf(n)
      n.count=chord.length
      n.up=n.start%4>=2
    }
    // Alternate fast single-note runs. A brush has one authored direction.
    if(n.count===1&&previous?.count===1&&n.start-previous.start===1)n.up=!previous.up
    const index=n.index
    const seed=(n.start+1)*53+index*67
    // Keep each brush in pick order, even with a loose timing setting.
    const clock=events?(n.start+1)*53:seed
    const offset=timing*Math.sin(clock*33)+(n.start%4>=2?late:0)+n.order*(strum-1)
    n.first=Math.max(0,Math.round(step*n.start+ms*offset))
    n.stop=Math.min(frames,Math.round(n.first+step*(n.end-n.start)))
    n.touch=1+scatter*.01*Math.sin(seed*71)
    n.strength=(n.up?p.up:p.down)/100
    const old=last[index]
    if(old){
      const interval=n.pitch-old.pitch
      const slur=p.legato&&previous===old&&old.count===1&&n.count===1&&
        !n.bend&&!old.bend&&interval!==0&&Math.abs(interval)<=5&&old.end===n.start
      const connected=(old.pitch===n.pitch||slur)&&old.end===n.start&&!old.bend
      old.stop=connected&&p.motion?n.first:Math.min(old.stop,n.first)
      if(connected&&p.motion===2){
        old.ring=true
        n.carry=true
        if(slur)n.slur=interval>0?'hammer':'pull'
      }
    }
    last[index]=n
    previous=n
  }
  return notes
}

function renderLead(data,p,name){
  const {bpm,ticks}=catalog.get(name)
  const rate=data.rate, step=rate*15/bpm, ms=rate/1000
  const out=new Float32Array(Math.round(step*ticks))
  const notes=scheduleNotes(p,name,rate,step,out.length,name===harbourName?data.harbour:undefined)
  if(p.motion)return renderStrings(out,notes,p,name,step,rate,data.leads)
  const depth=p.bypass?0:p.depth,lo=Math.floor(depth/25),hi=Math.min(4,lo+1),t=depth/25-lo
  const [bite,width,brush,contrast]=p.trims[1].map((_,i)=>effective(p,1,i))
  const [bass,treble,mute,lift]=p.trims[2].map((_,i)=>effective(p,2,i))
  for(const n of notes){
    const {index,first:start,stop:end}=n
    const {takes,balance,pitch:root}=data.leads[index].reduce((a,b)=>
      Math.abs(b.pitch-n.pitch)<Math.abs(a.pitch-n.pitch)?b:a)
    const speed=2**((n.pitch-root)/12)*setupRatio(index,n.pitch-tuning[index],p)
    const a=dryTake(takes[lo]), b=dryTake(takes[hi])
    const ga=takes[lo].peak*(1-t)/32767, gb=takes[hi].peak*t/32767
    const gain=.305*(demoTrim[name]??1)*balance[p.pickup]*db(effective(p,0,index)+(n.count>1?brush:0)+
      (n.v-90)*contrast*.0018)*(n.v/100)*n.touch*n.strength
    const decay=bass+(treble-bass)*index/5
    const attack=db(bite)-1
    // Integrate each interpreter curve into that note's read position.
    // A held neighbour keeps its independent clock throughout a bend.
    const curve=n.curve
    let pos=0,j=0
    for(let i=start;i<end;i++){
      const age=(i-start)/ms, tick=n.start+(i-start)/step
      while(j+1<curve.length && curve[j+1][0]<=tick)j++
      let pitch=0
      if(curve.length && tick>=curve[j][0]){
        const [at,st]=curve[j], next=curve[j+1]
        pitch=next?st+(next[1]-st)*(tick-at)/(next[0]-at):st
      }
      const k=Math.floor(pos), f=pos-k
      if(k+1>=a.length)throw Error('Lead render too short')
      const sample=(a[k]*(1-f)+a[k+1]*f)*ga+(b[k]*(1-f)+b[k+1]*f)*gb
      const env=(1+attack*Math.max(0,1-age/width)**2)*(1-.008*mute*Math.min(1,age/85))
      const fade=Math.min(1,(i-start)/22,(end-i-1)/((12+lift)*ms))
      out[i]+=sample*gain*env*fade*db(-decay*Math.min(age*.001,1.4))
      pos+=pitch?speed*2**(pitch/12):speed
    }
  }
  return headroom(out)
}
