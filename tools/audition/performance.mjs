// Positions and durations are sixteenths in a two-bar 4/4 score.
// [start, pitch, length, velocity, optional explicit bend in semitones]
export const phrases = {
  'Hold the bend': [[0,57,2,96],[2,60,2,76],[4,62,2,102],[6,64,4,94],[10,62,2,54],
    [12,60,3,99],[15,57,1,76],[16,55,2,85],[18,57,12,103]],
  'Pick attack': [0,4,8,12,16,20,24,28].map((t,i)=>[t, i<4?52:64, 3, [52,76,100,118][i%4]]),
  'Rising line': [52,55,57,59,60,62,64,67,69,67,64,62,60,59,57].map((p,i)=>
    [i*2,p,i===14?4:2,i%4===0?101:80]),
  'Block chords': [[52,55,59],[48,52,55],[50,54,57],[52,55,59]].flatMap((chord,i)=>
    chord.map(p=>[i*8,p,6,92])),
  'One bent string': [[0,57,14,88],[0,64,14,96,2],[16,57,14,88],[16,64,14,96,0]],
  'Room to breathe': [[0,60,1,88],[1,62,1,97],[2,64,8,100],[12,62,2,82],[16,57,2,92],
    [18,60,2,72],[20,62,2,99],[22,64,7,97]]
}
export const styles = ['Written','Soulful blues','Singing lead','Tight rhythm']
export const picks = ['Standard','Soft pick','No transient','No contact','Attack only']
export const pitchName = p => ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][p%12]+(Math.floor(p/12)-1)
export const defaults = [
  { style:0, expression:0, freedom:0, pick:0 },
  { style:1, expression:75, freedom:75, pick:0 }
]

const within = (x,min,max) => Number.isInteger(x) && x>=min && x<=max
export function validate({notes,bpm,style,expression,freedom,pick}) {
  if (!within(bpm,50,180) || !within(style,0,styles.length-1) || !within(expression,0,100)
    || !within(freedom,0,100) || !within(pick,0,picks.length-1) || !Array.isArray(notes)
    || notes.length<1 || notes.length>96) throw Error('Invalid score or settings')
  const occupied = Array.from({length:32},()=>new Set())
  for(const n of notes) {
    if (!Array.isArray(n) || n.length<4 || n.length>5) throw Error('Invalid note')
    const [start,pitch,length,velocity,bend=0] = n
    if (!within(start,0,31) || !within(pitch,40,84) || !within(length,1,32-start)
      || !within(velocity,1,127) || !within(bend,-5,5)) throw Error('Note outside the score')
    for(let i=start;i<start+length;i++){
      if(occupied[i].size>=6 || occupied[i].has(pitch)) throw Error('Overlapping notes or more than six strings')
      occupied[i].add(pitch)
    }
  }
}

// All transformations happen on a copy. No automatic pitch gestures on
// polyphonic passages or on notes with an authored pitch curve.
export function interpret(score) {
  validate(score)
  const {notes,style,freedom,expression,bpm} = score
  const amount = style ? expression/100 : 0
  const ordered = notes.map(([start,pitch,len,v,bend=0])=>
    ({start,pitch,end:start+len,v,bend})).sort((a,b)=>a.start-b.start || a.pitch-b.pitch)
  const result = []
  for(const n of ordered) {
    const prev = result.at(-1)
    const overlap = ordered.some(o=>o!==n && o.start<n.end && o.end>n.start)
    const free = !n.bend && !overlap
    const linked = amount>0 && free && prev?.free && prev.end===n.start
    if(linked && style===1 && prev.auto && !prev.skipped && freedom>=60 &&
      n.pitch===prev.pitch && n.v<prev.v*0.65 && n.start%4!==0 && n.end-n.start<=2 &&
      (n.end-prev.auto)*15000/bpm<=1400) {
      prev.skipped=n.start
      prev.end=n.end
      continue
    }
    const rise = n.pitch-(prev?.pitch??0)
    if(linked && (style===1 || style===2) && !prev.auto && rise>=1 && rise<=2 &&
       prev.pitch>=52 && prev.v>=90 && n.v>=80 && prev.end-prev.start<=3 && n.end-n.start>=3) {
      prev.auto=n.start
      prev.bend=rise
      prev.end=n.end
      continue
    }
    const played={...n,free}
    if (free && amount && style===3)
      played.end=n.start+(n.end-n.start)*(1-0.42*amount)
    if (free && amount && style===2 && n.start%4!==0)
      played.v=Math.max(1,Math.round(n.v*(1-0.14*amount)))
    result.push(played)
  }
  const stepMs=15000/bpm
  for (const n of result) {
    const origin=n.auto??n.start
    const dur=(n.end-origin)*stepMs
    n.curve=[]
    const vibrato=n.free && (style===1 || style===2) && amount>0 && dur>460
    if(!n.bend && !vibrato) continue
    const ramp=n.auto?Math.min(dur*.65,style===1?100+120*amount:90):Math.min(270,dur*.55)
    for(let ms=0;ms<dur;ms+=5) {
      const age=Math.max(0,ms-(n.auto?0:Math.min(120,dur*.2)))
      const reach=(1-Math.cos(Math.PI*Math.min(1,age/ramp)))/2
      const vibAge=Math.max(0,ms-(style===1?320:240))
      const vib=vibrato?amount*(style===1?.24:.14)*Math.min(1,vibAge/250)
        * Math.sin(2*Math.PI*vibAge*(style===1?4.9:5.8)/1000):0
      n.curve.push([origin+ms/stepMs,n.bend*reach+vib])
    }
  }
  return result
}

function vlq(value) {
  const bytes=[value&127]
  while(value>>=7) bytes.unshift((value&127)|128)
  return bytes
}

// One member channel per simultaneous string. Release before reuse and
// centre the wheel after each bent note, including across loop boundaries.
export function midi(score) {
  const ppq=960, tempo=Math.round(60000000/score.bpm)
  const events=[[0,0,0xff,81,3,tempo>>16,(tempo>>8)&255,tempo&255]]
  const until=Array(15).fill(-1)
  let cursor=0
  for(const n of interpret(score)) {
    while(until[cursor]>n.start) cursor=(cursor+1)%15
    const c=cursor+1
    until[cursor]=n.end
    cursor=(cursor+1)%15
    const tick=t=>Math.round(t*ppq/4)
    const off=tick(n.end)
    events.push([tick(n.start),2,0x90+c,n.pitch,n.v],[off,0,0x80+c,n.pitch,0])
    for(const [pos,st] of n.curve) {
      const w=Math.round(8192+8192*st/48)
      if(tick(pos)<off) events.push([tick(pos),3,0xe0+c,w&127,w>>7])
    }
    if(n.curve.length) events.push([off,1,0xe0+c,0,64])
  }
  const bytes=[]
  let prev=0
  for (const [t,,...data] of events.sort((a,b)=>a[0]-b[0]||a[1]-b[1])) {
    bytes.push(...vlq(t-prev),...data)
    prev=t
  }
  bytes.push(...vlq(8*ppq-prev),255,47,0)
  const len=bytes.length
  return Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,ppq>>8,ppq&255,
    77,84,114,107,0,len>>16,(len>>8)&255,len&255,...bytes])
}
