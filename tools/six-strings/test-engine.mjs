import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
const code=['engine.js','perform.js'].map(f=>readFileSync(new URL(f,import.meta.url),'utf8')).join('\n')
const {Instrument,Mapper,presets,sequence,scores,midiStroke,ranges,pressureFromSlider,sliderFromPressure,timeFromSlider,sliderFromTime}=runInNewContext(code+
  '\n;({...sixStringModel(),presets,sequence,scores,midiStroke,pressureFromSlider,sliderFromPressure,timeFromSlider,sliderFromTime})',{Math,Float64Array})
const on=(s,pitch,id=1,pin=null)=>s.message({type:'on',notes:[{id,pitch,pin,velocity:1}]})
const off=(s,id)=>s.message({type:'off',id})
const chord=[40,47,52,55,59,66].map((pitch,id)=>({pitch,id,velocity:.9}))
const feather=presets.find(p=>p.name==='Feather Tap')
const rms=out=>Math.sqrt(out.reduce((n,x)=>n+x*x,0)/out.length)
function renderSeconds(s,t){
  const out=new Float32Array(Math.round(t*s.rate))
  s.render(out)
  return out
}

function stereo(s,frames=4096){
  const l=new Float32Array(frames),r=new Float32Array(frames)
  s.render(l,r)
  return [l,r]
}

const sine=(amount,speed)=>({enabled:true,amount,speed})
const withPlate=extra=>new Instrument(48000,{...presets[0],path:'Off',body:'Shared',...extra})
test('quality changes at attack only and a re-pick restores the full bank',()=>{
  const a=withPlate({sideModes:120}),b=withPlate({sideModes:120})
  for(const s of [a,b]){
    on(s,52,1,2)
    stereo(s)
  }
  a.message({type:'patch',value:{economy:true}})
  assert.deepEqual(stereo(a),stereo(b))
  on(a,52,2,2)
  stereo(a)
  const reduced=a.snapshot().strings[2]
  assert.ok(reduced.levels.slice(16).every(n=>n===0))
  assert.ok(reduced.sides.slice(7).every(n=>n===0))
  assert.ok(reduced.sides[6]>0)
  a.message({type:'patch',value:{economy:false}})
  stereo(a)
  assert.ok(a.snapshot().strings[2].levels.slice(16).every(n=>n===0))
  on(a,52,3,2)
  stereo(a)
  const restored=a.snapshot().strings[2]
  assert.ok(restored.levels[16]>0&&restored.sides[12]>0)
})
test('Economy keeps six voices, the resonator and full modulation timing',()=>{
  const mods={point:sine(65,.27),size:sine(30,.32),force:sine(23,1)}
  const states=[false,true].map(economy=>{
    const s=withPlate({economy,mods,body:'Separate',gather:30,gap:14})
    stereo(s,3000)
    assert.equal(s.plate.activeBanks,0)
    s.message({type:'on',notes:chord})
    stereo(s,12000)
    const v=s.snapshot()
    assert.equal(s.plate.activeBanks,63)
    assert.ok(v.plate.levels.every(x=>x>0))
    assert.ok(v.strings.every(x=>x?.held))
    return [v.modulation,v.strings.map(a=>[a.pitch,a.fret,a.age,a.force])]
  })
  assert.deepEqual(states[0],states[1])
})
test('plate pitch scales with thickness and inverse area, with distinct material anchors',()=>{
  function low(extra){
    const s=withPlate(extra)
    renderSeconds(s,.01)
    return s.snapshot().plate.low
  }
  const wood=low({})
  assert.equal(low({size:90}),wood/4)
  assert.equal(low({thickness:8}),wood*2)
  assert.ok(low({substance:50})<wood&&low({substance:100})>wood)
})

test('only a shared plate transfers motion from a pluck to another initially quiet string',()=>{
  for(const body of ['Off','Shared','Separate']){
    const s=withPlate({body,spread:0})
    s.message({type:'on',notes:[{id:1,pitch:52,pin:2,velocity:.9},{id:2,pitch:64,pin:5,velocity:0}]})
    renderSeconds(s,.08)
    const level=s.snapshot().strings[5].level
    if(body==='Shared')assert.ok(level>.001)
    else assert.equal(level,0)
  }
})

test('the same pitch and same mount excite the same plate, spread changes the sound independently of stereo',()=>{
  function plateOnly(pin,spread){
    const s=withPlate({spread,bodyMix:100,stiffness:0,substance:100})
    // Compare identical vibrating lengths using a common tuning.
    s.mapper.open[2]=s.mapper.open[5]
    on(s,64,1,pin)
    const [l,r]=stereo(s,8000)
    assert.deepEqual(l,r)
    return l
  }
  assert.deepEqual(plateOnly(2,0),plateOnly(5,0))
  const a=plateOnly(2,100),b=plateOnly(5,100)
  assert.ok(rms(a.map((x,i)=>x-b[i]))>.005)
})

test('passive bridge conserves energy at contact, releases leave a tail and mute silences it',()=>{
  const s=withPlate({bodyMix:100,coupling:100,substance:100})
  on(s,52,1,2)
  const a=s.strings[2],plate=s.plate
  plate.prepare(s.p,'Shared',128)
  const energy=()=>[a.q,a.v,plate.q,plate.v].reduce((sum,x)=>sum+x.reduce((v,k)=>v+k*k,0),0)
  const before=energy()
  for(let i=0;i<1000;i++)plate.exchange(a)
  assert.ok(Math.abs(energy()-before)<1e-12)
  renderSeconds(s,.05)
  off(s,1)
  renderSeconds(s,.34)
  assert.equal(s.snapshot().strings[2],null)
  assert.ok(rms(renderSeconds(s,.06))>1e-5)
  s.message({type:'stop'})
  assert.equal(rms(renderSeconds(s,.2).slice(-1024)),0)
})

test('plate bypass is dry and moving geometry remains bounded through mode changes',()=>{
  const dry=withPlate({body:'Off'}),disconnected=withPlate({coupling:0,bodyMix:0})
  for(const s of [dry,disconnected])s.message({type:'on',notes:chord})
  assert.deepEqual(stereo(dry),stereo(disconnected))
  const mods=Object.fromEntries(['substance','spread','coupling','bodyMix','size','thickness'].map(k=>[k,sine(100,9)]))
  for(const body of ['Shared','Separate','Off','Shared']){
    disconnected.message({type:'patch',value:{mods,body,size:22,thickness:10,coupling:100,bodyMix:80,substance:100}})
    for(const channel of stereo(disconnected,6000))assert.ok(channel.every(x=>Math.abs(x)<.95))
    if(body==='Off')assert.equal(disconnected.snapshot().plate,null)
  }
})

test('pressure taper keeps old values and gives soft touches extra resolution',()=>{
  assert.equal(pressureFromSlider(50),20)
  assert.ok(sliderFromPressure(50)>77)
  for(let i=0;i<=100;i++)assert.equal(pressureFromSlider(sliderFromPressure(i)),i)
})

test('position samples the sine per pick, point moves on held notes and edits preserve phase',()=>{
  for(const rate of [44100,48000]){
    const mods={position:sine(40,1),point:sine(50,.5)}
    const s=new Instrument(rate,{...presets[0],position:24,point:50,mods})
    on(s,57,1,2)
    renderSeconds(s,.25)
    assert.equal(s.strings[2].point,.24)
    assert.ok(Math.abs(s.target.position-33)<1e-6)
    assert.ok(Math.abs(s.target.point-50-24*Math.SQRT1_2)<1e-6)
    on(s,64,2,5)
    assert.ok(Math.abs(s.strings[5].point-.33)<1e-6)
    s.message({type:'patch',value:{position:26,mods:{...mods,position:sine(20,2)}}})
    assert.ok(Math.abs(s.target.position-30.5)<1e-6)
    renderSeconds(s,.25)
    assert.ok(Math.abs(s.target.position-21.5)<1e-6)
    assert.ok(s.snapshot().modulation.point>73)
    assert.equal(s.strings[2].serial,1)
    s.message({type:'patch',value:{mods:{}}})
    assert.equal(s.target.position,26)
    assert.equal(s.target.point,50)
  }
})

test('moving the damper takes energy from a previously protected node only while engaged',()=>{
  function play(damper,mods){
    const s=new Instrument(48000,{...presets[0],path:'Off',damper,amount:25,point:50,mods})
    on(s,57,1,2)
    renderSeconds(s,.6)
    return s.snapshot().strings[2].levels[1]
  }
  const moving={point:sine(55,.75)}
  assert.equal(play('Manual',moving),play('Manual',{}))
  assert.ok(play('Hold',moving)<.1*play('Hold',{}))
})

test('simultaneous modulation stays bounded, protects mute, and leaves the preset untouched',()=>{
  const mods=Object.fromEntries(Object.keys(ranges).map(key=>[key,sine(100,10)]))
  const patch={...presets.at(-1),mods,volume:0,gather:5,damper:'Timed touch'}
  const before=JSON.stringify(patch)
  const s=new Instrument(48000,patch)
  s.message({type:'on',notes:chord})
  for(let i=0;i<20;i++){
    const [left,right]=stereo(s,512)
    if(i<10)assert.ok(left.every(x=>x===0)&&right.every(x=>x===0))
    if(i===9)s.message({type:'patch',value:{volume:55}})
    for(const [key,[min,max]] of Object.entries(ranges)){
      assert.ok(s.target[key]>=min&&s.target[key]<=max,key)
    }
    assert.ok(left.every(x=>Math.abs(x)<=.941)&&right.every(x=>Math.abs(x)<=.941))
  }
  assert.equal(JSON.stringify(patch),before)
})

function strummer(options={},rate=48000){
  const s=new Instrument(rate,{...presets[0],gather:5,gap:14,...options})
  const attacks=[]
  const strike=s.strike.bind(s)
  s.strike=(n,f,pick)=>{attacks.push([s.clock,n.id,f.i]);strike(n,f,pick)}
  return {s,attacks}
}

test('first key is immediate and reserved, later notes are jointly voiced in string order',()=>{
  const {s,attacks}=strummer()
  on(s,55,'lead')
  assert.equal(attacks.length,1)
  renderSeconds(s,.002)
  on(s,64,'high')
  renderSeconds(s,.002)
  on(s,47,'low')
  renderSeconds(s,.05)
  assert.deepEqual(attacks.map(a=>a.slice(0,2)),[[0,'lead'],[672,'low'],[1344,'high']])
  assert.equal(new Set(attacks.map(a=>a[2])).size,3)
  assert.equal(s.snapshot().strum.span,4)
  assert.equal(s.snapshot().strum.count,3)
  off(s,'lead')
  assert.equal(s.strings[attacks[0][2]].id,null)
})

test('directional strokes gather a full keyboard chord then use the mapped strings at both rates',()=>{
  for(const rate of [44100,48000])for(const stroke of ['Down','Up']){
    const {s,attacks}=strummer({gather:30,timing:'Whole chord',stroke},rate)
    for(const id of [4,2,0,5,3,1]){
      on(s,chord[id].pitch,id)
      renderSeconds(s,.004)
    }
    assert.equal(attacks.length,0)
    renderSeconds(s,.11)
    assert.equal(attacks.length,6)
    for(let i=0;i<6;i++){
      const id=stroke==='Down'?i:5-i
      assert.deepEqual(attacks[i],[Math.round(rate*.03)+Math.round(i*rate*.014),id,id])
    }
  }
})

test('the first key anchors the window, including timestamped MIDI arriving together',()=>{
  const {s,attacks}=strummer({timing:'Whole chord',stroke:'Down'})
  for(const [id,stamp] of [[0,100],[1,105],[2,108]]){
    s.message({type:'on',notes:[chord[id]],stamp})
  }
  renderSeconds(s,.04)
  assert.equal(attacks.length,3)
  assert.equal(s.snapshot().strum.count,1)
  const live=strummer({gather:30})
  on(live.s,40,0)
  renderSeconds(live.s,.02)
  on(live.s,47,1)
  renderSeconds(live.s,.02)
  on(live.s,52,2)
  assert.deepEqual(live.attacks.map(a=>a[0]),[0,1440,1920])
})

test('release, mute and disabling a strum prevent delayed ghost attacks',()=>{
  for(const action of ['release','mute','disable']){
    const {s,attacks}=strummer({timing:'Whole chord',stroke:'Up'})
    on(s,40,0)
    on(s,55,1)
    on(s,64,2)
    off(s,2)
    renderSeconds(s,.008)
    assert.equal(attacks.length,1)
    assert.equal(attacks[0][1],1)
    if(action==='release')off(s,0)
    if(action==='mute')s.message({type:'stop'})
    if(action==='disable')s.message({type:'patch',value:{gather:0}})
    renderSeconds(s,.15)
    assert.equal(attacks.length,1)
  }
})

test('scored chords sweep on the beat while Off, fret clicks and written single notes stay direct',()=>{
  for(const gather of [0,5,30]){
    const {s,attacks}=strummer({gather,stroke:'Up'})
    s.message({type:'start',song:sequence(0,s.rate)})
    renderSeconds(s,.1)
    assert.equal(attacks.length,6)
    assert.deepEqual(attacks.map(a=>a[0]),[0,1,2,3,4,5].map(i=>gather?672*i:0))
    if(gather)assert.deepEqual(attacks.map(a=>a[2]),[5,4,3,2,1,0])
    on(s,57,'click',2)
    s.message({type:'on',at:0,notes:[chord[1]]})
    assert.equal(attacks.length,8)
  }
})

test('direct single notes alternate force at contact only, with mirrored balance for pluck and strike',()=>{
  for(const source of ['Pluck','Strike'])for(const balance of [-100,0,100]){
    const {s}=strummer({gather:0,force:40,source,balance})
    on(s,52,1,2)
    const down=s.snapshot().strings[2]
    assert.equal(down.direction,'Down')
    assert.equal(down.force,.5*(1-balance/200))
    on(s,64,2,5)
    const up=s.snapshot().strings[5]
    assert.equal(up.direction,'Up')
    assert.equal(up.force,.5*(1+balance/200))
    s.message({type:'patch',value:{balance:-balance}})
    assert.equal(s.snapshot().strings[2].force,down.force)
    assert.equal(s.snapshot().strings[5].force,up.force)
    assert.equal(s.nextStroke(),'Down')
  }
})

test('balanced alternating and fixed picking produce identical audio without strumming',()=>{
  const play=stroke=>{
    const {s}=strummer({gather:0,stroke})
    on(s,57,1,2)
    renderSeconds(s,.05)
    on(s,57,2,2)
    return renderSeconds(s,.1)
  }
  assert.deepEqual(play('Alternate'),play('Down'))
  assert.deepEqual(play('Up'),play('Down'))
})

test('one direction and accent per strum, even with an immediate lead and mid-sweep changes',()=>{
  for(const timing of ['First key','Whole chord']){
    const {s,attacks}=strummer({timing,force:40,balance:-100})
    for(const id of [2,4,0,1,5,3])on(s,chord[id].pitch,id)
    renderSeconds(s,.007)
    s.message({type:'patch',value:{balance:100}})
    s.message({type:'cue',direction:'Down'})
    renderSeconds(s,.09)
    assert.deepEqual(attacks.map(a=>a[2]),timing==='First key'?[2,0,1,3,4,5]:[0,1,2,3,4,5])
    assert.ok(s.snapshot().strings.every(a=>a.direction==='Down'&&a.force===.75))
    assert.equal(s.snapshot().cue,'Down')
    for(const note of chord)off(s,note.id)
    s.message({type:'on',notes:chord})
    renderSeconds(s,.1)
    assert.ok(s.snapshot().strings.every(a=>a.direction==='Down'&&a.force===.225))
    assert.equal(s.nextStroke(),'Up')
    for(const note of chord)off(s,note.id)
    s.message({type:'on',notes:chord})
    renderSeconds(s,.1)
    assert.deepEqual(attacks.slice(-6).map(a=>a[2]),[5,4,3,2,1,0])
    assert.ok(s.snapshot().strings.every(a=>a.direction==='Up'&&a.force===.675))
    assert.equal(s.nextStroke(),'Down')
  }
})

test('CC 20 pulses cue once on any channel, ignore zero, and resync alternate or return to fixed',()=>{
  for(const stroke of ['Alternate','Down','Up']){
    const {s}=strummer({gather:0,stroke})
    for(const [value,expected] of [[1,'Down'],[32,'Down'],[63,'Down'],[64,'Up'],[96,'Up'],[127,'Up']]){
      for(const v of [value,0]){
        const direction=midiStroke(0xbf,20,v)
        if(direction)s.message({type:'cue',direction})
      }
      assert.equal(s.snapshot().cue,expected)
      on(s,64,1,5)
      assert.equal(s.strings[5].direction,expected)
      assert.equal(s.snapshot().cue,null)
      assert.equal(s.nextStroke(),stroke==='Alternate'?(expected==='Down'?'Up':'Down'):stroke)
    }
  }
  assert.equal(midiStroke(0xb0,74,127),null)
  assert.equal(midiStroke(0x90,20,96),null)
})

test('cancelled or unmappable notes spare the cue, mute resets and odd loops restart down',()=>{
  const {s}=strummer({timing:'Whole chord'})
  s.message({type:'cue',direction:'Up'})
  on(s,60,0);off(s,0);renderSeconds(s,.01)
  on(s,40,1,5)
  assert.equal(s.snapshot().cue,'Up')
  s.message({type:'stop'})
  assert.equal(s.nextStroke(),'Down')
  const song={frames:1000,events:[{type:'on',at:0,notes:[chord[0]]}]}
  s.message({type:'start',song})
  renderSeconds(s,.025)
  assert.equal(s.snapshot().lastStroke,'Down')
  s.message({type:'cue',direction:'Up'})
  renderSeconds(s,.025)
  assert.equal(s.snapshot().lastStroke,'Up')
})

test('centred zero width matches the original mono chord on both channels',()=>{
  const mono=new Instrument(48000,presets[0])
  const pair=new Instrument(48000,{...presets[0],pan:0,width:0})
  for(const s of [mono,pair])s.message({type:'on',notes:chord})
  const expected=renderSeconds(mono,.2)
  const [l,r]=stereo(pair,expected.length)
  assert.deepEqual(l,expected)
  assert.deepEqual(r,expected)
})

test('width pans by string even at identical pitch, with equal power before saturation',()=>{
  for(let i=0;i<6;i++){
    const s=new Instrument(44100,{...presets[2],pan:0,width:100})
    on(s,64,1,i)
    const [l,r]=stereo(s)
    const energy=channel=>channel.reduce((sum,x)=>sum+Math.atanh(x/.94)**2,0)
    const left=energy(l),right=energy(r)
    assert.ok(Math.abs(right/(left+right)-i/5)<1e-6)
    if(i===0)assert.ok(r.every(x=>x===0))
    if(i===5)assert.ok(l.every(x=>x===0))
  }
})

test('moving Pan narrows the spread evenly, smoothly follows held notes and reaches both edges',()=>{
  const s=new Instrument(48000,{...feather,width:100,pan:50})
  const positions=()=>Array.from(s.snapshot().pans,x=>Math.round(x*100))
  assert.deepEqual(positions(),[0,20,40,60,80,100])
  s.message({type:'on',notes:chord})
  stereo(s,48000)
  const serial=s.snapshot().strings[0].serial
  for(const pan of [-100,100]){
    const centre=()=>s.snapshot().pans.reduce((sum,x)=>sum+x,0)/6
    const before=centre()
    s.message({type:'patch',value:{pan}})
    stereo(s,128)
    // At full width the outer string on the near side stays pinned.
    assert.ok((centre()-before)/(pan/100-before)>.05)
    assert.ok((centre()-before)/(pan/100-before)<.2)
    const [l,r]=stereo(s,36000)
    assert.deepEqual(positions(),Array(6).fill(pan))
    const [near,far]=pan<0?[l,r]:[r,l]
    assert.ok(rms(near.slice(-5000))>.01)
    assert.ok(far.slice(-5000).every(x=>x===0))
    assert.equal(s.snapshot().strings[0].serial,serial)
  }
})

test('Feather Tap keeps the touch in the attack while independent feedback sets the sustain',()=>{
  function tap(force,velocity,extra={}){
    const s=new Instrument(48000,{...feather,force,...extra})
    s.message({type:'on',notes:[{pitch:57,pin:2,id:1,velocity}]})
    const out=renderSeconds(s,2.5)
    return {attack:rms(out.subarray(0,4800)),held:rms(out.subarray(-4800))}
  }
  const soft=tap(2,.1),firm=tap(80,1),tiny=tap(1,1/127)
  assert.ok(soft.attack<firm.attack/300)
  assert.ok(tiny.held>.05&&Math.abs(tiny.held/firm.held-1)<.01)
  assert.ok(Math.abs(soft.held/firm.held-1)<.01)
  assert.ok(Math.abs(tap(2,.1,{swell:40}).held/soft.held-.5)<.01)
  assert.ok(tap(2,.1,{path:'Hold'}).held<soft.held/100)
  assert.ok(tap(2,.1,{feed:0}).held<soft.attack)
  assert.equal(tap(0,1).held,0)
})

test('Held only drives held open notes, damps released strings and leaves the chord playing',()=>{
  const s=new Instrument(44100,{...feather,sideModes:200,swell:100})
  s.message({type:'on',notes:chord})
  const out=renderSeconds(s,2)
  assert.ok(out.every(x=>Math.abs(x)<.95))
  assert.ok(s.snapshot().strings.every(a=>a.held&&a.feed===1&&a.level>.3))
  off(s,2)
  renderSeconds(s,.14)
  const strings=s.snapshot().strings
  assert.equal(strings[2],null)
  assert.equal(strings[0].fret,0)
  assert.equal(strings[0].feed,1)
  s.message({type:'stop'})
  assert.ok(renderSeconds(s,.25).slice(-4096).every(x=>x===0))
})

test('manual pressure removes antinodes while leaving the harmonic at each node',()=>{
  const patch=presets.find(p=>p.name==='Harmonic Touch')
  for(const harmonic of [2,3,4]){
    const trial=amount=>{
      const s=new Instrument(48000,{...patch,damper:'Manual',point:100/harmonic,amount})
      on(s,57,1,2)
      renderSeconds(s,.1)
      s.message({type:'patch',value:{touching:true}})
      renderSeconds(s,.16)
      s.message({type:'patch',value:{touching:false}})
      renderSeconds(s,.1)
      return s.snapshot().strings[2]
    }
    const dry=trial(0),light=trial(20),touch=trial(60)
    assert.equal(touch.contact,0)
    assert.ok(touch.levels[0]<dry.levels[0]*.02&&light.levels[0]>touch.levels[0])
    assert.ok(touch.levels[harmonic-1]>.94*dry.levels[harmonic-1])
    assert.equal(touch.serial,1)
  }
})

test('damper timing tapers preserve every millisecond with extra travel near the start',()=>{
  for(const key of ['delay','duration']){
    const [min,max]=ranges[key]
    assert.equal(timeFromSlider(key,0),min)
    assert.equal(timeFromSlider(key,100),max)
    assert.equal(timeFromSlider(key,50),key==='delay'?190:141)
    for(let ms=min;ms<=max;ms++)assert.equal(timeFromSlider(key,sliderFromTime(key,ms)),ms)
  }
})

test('short contacts begin and lift at individual samples within render blocks',()=>{
  for(const rate of [44100,48000])for(const delay of [1,2]){
    const s=new Instrument(rate,{...feather,damper:'Timed touch',delay,duration:11,amount:100})
    on(s,57,1,2)
    const start=Math.round(rate*delay/1000),end=Math.round(rate*(delay+11)/1000)
    const frames=end+35
    s.render(new Float32Array(frames))
    const expected=(1-Math.exp(-(end-start)/(.004*rate)))*Math.exp(-35/(.004*rate))
    assert.ok(Math.abs(s.strings[2].contact-expected)<1e-10)
    const stop=new Instrument(rate,{...feather,damper:'Full stop',delay})
    on(stop,57,1,2)
    stop.render(new Float32Array(128))
    assert.equal(stop.strings[2].stopAge,128-start)
  }
})

test('timed touches follow each string age, lift independently and reset on repeated notes',()=>{
  for(const rate of [44100,48000]){
    const s=new Instrument(rate,{...feather,damper:'Timed touch',delay:200,duration:100})
    on(s,57,1,2)
    renderSeconds(s,.15)
    assert.equal(s.snapshot().strings[2].contact,0)
    on(s,64,2,5)
    renderSeconds(s,.1)
    assert.ok(s.snapshot().strings[2].contact>.59)
    assert.equal(s.snapshot().strings[5].contact,0)
    renderSeconds(s,.15)
    assert.equal(s.snapshot().strings[2].contact,0)
    assert.ok(s.snapshot().strings[5].contact>.59)
    on(s,64,3,5)
    renderSeconds(s,.05)
    assert.equal(s.snapshot().strings[5].contact,0)
    s.message({type:'patch',value:{damper:'Hold'}})
    renderSeconds(s,.5)
    assert.ok(s.snapshot().strings[5].contact>.59)
  }
})

test('delayed full stop silences even fast feedback and a new strike can restart',()=>{
  const s=new Instrument(48000,{...feather,build:4,damper:'Full stop',delay:500,amount:0})
  on(s,57,1,2)
  assert.ok(rms(renderSeconds(s,.5).slice(-4800))>.05)
  const tail=renderSeconds(s,.7)
  assert.ok(tail.slice(6000).every(x=>x===0))
  assert.equal(s.snapshot().strings[2],null)
  on(s,57,2,2)
  assert.ok(rms(renderSeconds(s,.45))>.01)
})

test('Quick Swell lets very light and firm notes converge in under half a second',()=>{
  const sustained=force=>{
    const s=new Instrument(48000,{...presets.find(p=>p.name==='Quick Swell'),force})
    s.message({type:'on',notes:[{pitch:57,id:1,velocity:.1,pin:2}]})
    return rms(renderSeconds(s,.49).slice(-3840))
  }
  assert.ok(Math.abs(sustained(2)/sustained(80)-1)<.03)
})

test('Fretted only damps open strings in flight, seeks a fretted alternative and respects pins',()=>{
  const s=new Instrument(48000,feather)
  on(s,64,1,5)
  on(s,57,2,2)
  renderSeconds(s,1)
  s.message({type:'patch',value:{damping:'Fretted only'}})
  renderSeconds(s,.14)
  assert.equal(s.snapshot().strings[5],null)
  assert.equal(s.snapshot().strings[2].feed,1)
  on(s,64,3,5)
  on(s,40,4)
  assert.equal(s.dropped,2)
  on(s,64,5)
  const mapped=s.snapshot().strings.find(a=>a?.pitch===64)
  assert.ok(mapped.fret>0)
  s.message({type:'patch',value:{damping:'Normal'}})
  on(s,64,6,5)
  assert.equal(s.snapshot().strings[5].fret,0)
})

test('mapper chooses legal distinct strings, preserves open bass and honours pinning',()=>{
  const m=new Mapper()
  assert.deepEqual(Array.from(m.assign(chord,[]),f=>f.i),[0,1,2,3,4,5])
  assert.equal(m.assign([{pitch:36}],[])[0].fret,0)
  assert.equal(m.open[0],36)
  assert.equal(m.assign([{pin:2,pitch:57}],[])[0].fret,7)
  assert.equal(m.assign([...chord,{pitch:69}],[]).filter(Boolean).length,6)
})

test('reassigned string ignores late release and obeys mute',()=>{
  const s=new Instrument(48000,presets[0])
  s.message({type:'on',notes:chord})
  on(s,64,22,5)
  off(s,5)
  assert.equal(s.strings[5].id,22)
  s.render(new Float32Array(24000))
  const v=s.snapshot().strings[5]
  assert.equal(v.pitch,64)
  assert.equal(v.fret,0)
  assert.ok(v.feed>.7&&v.level>0)
  s.message({type:'stop'})
  const out=new Float32Array(30000)
  s.render(out)
  assert.ok(out.slice(-10000).every(x=>x===0))
  assert.ok(s.snapshot().strings.every(x=>!x))
})

test('live edits change a held string without a new attack',()=>{
  const s=new Instrument(44100,presets[0])
  on(s,57,12,2)
  s.render(new Float32Array(44100))
  const a=s.snapshot().strings[2]
  s.message({type:'patch',value:{path:'Hold',focus:4,feed:100,stiffness:85,ring:95}})
  s.render(new Float32Array(44100*3))
  const b=s.snapshot().strings[2]
  assert.equal(a.serial,b.serial)
  assert.ok(b.focus>3.9&&b.levels[3]>b.levels[0])
  off(s,12)
  s.render(new Float32Array(22050))
  assert.equal(s.snapshot().strings[2],null)
})

test('all six phrases cross a loop boundary at two rates with finite output',()=>{
  for(const rate of [44100,48000])for(let i=0;i<scores.length;i++){
    const song=sequence(i,rate),s=new Instrument(rate,presets[i])
    s.message({type:'start',song})
    const out=new Float32Array(song.frames+731)
    s.render(out)
    assert.ok(out.every(v=>Math.abs(v)<.95))
    assert.ok(out.some(v=>Math.abs(v)>.01))
    assert.equal(s.frame,731)
    assert.equal(s.dropped,0)
  }
})

test('zero, bypass and coincident partners preserve the dry pluck and strike',()=>{
  for(const preset of [presets[0],presets[2]]){
    const render=extra=>{
      const s=new Instrument(48000,{...preset,...extra})
      s.message({type:'on',notes:chord})
      const out=new Float32Array(24000)
      s.render(out)
      return out
    }
    const dry=render({sideModes:0})
    assert.deepEqual(render({sideModes:100,bypassSide:true}),dry)
    assert.deepEqual(render({sideModes:100,spacing:0}),dry)
    const light=render({sideModes:10}),full=render({sideModes:100})
    const rms=out=>Math.sqrt(out.reduce((e,x,i)=>e+(x-dry[i])**2,0)/out.length)
    assert.ok(rms(light)>.0001&&rms(full)>8*rms(light))
  }
})

test('extended depth deepens the beat without changing its speed or exceeding 44% participation',()=>{
  const at=sideModes=>{
    const s=new Instrument(48000,{...presets[0],path:'Off',sideModes,stiffness:0})
    on(s,57,1,2)
    const out=new Float32Array(Math.round(48000/(2*220*4*.0045)))
    s.render(out)
    assert.ok(out.every(x=>Math.abs(x)<.95))
    return s.snapshot().strings[2]
  }
  const dry=at(0)
  for(const [depth,trough] of [[100,.56],[150,.34],[200,.12],[250,.12]]){
    const wet=at(depth)
    assert.deepEqual(wet.beatHz,dry.beatHz)
    assert.ok(Math.abs(wet.levels[3]/dry.levels[3]-trough)<.001)
  }
})

test('spacing controls the beat period of partial 4 without detuning the first three',()=>{
  const rate=48000
  for(const spacing of [50,100,200]){
    const make=sideModes=>{
      const s=new Instrument(rate,{...presets[0],path:'Off',sideModes,spacing,stiffness:0})
      on(s,57,1,2)
      return s
    }
    const dry=make(0),wet=make(100)
    const half=Math.round(rate/(2*220*4*.0045*spacing/100))
    for(const expected of [.56,1]){
      for(const s of [dry,wet])s.render(new Float32Array(half))
      const a=dry.snapshot().strings[2],b=wet.snapshot().strings[2]
      assert.equal(b.sides.length,13)
      assert.equal(b.beatHz.length,13)
      for(const [i,hz] of b.beatHz.entries()){
        const k=i+4
        const expectedHz=220*k*Math.sqrt((1+.000003*2**(14/12)*k*k)/(1+.000003*2**(14/12)))*(.0035+.00025*k)*spacing/100
        assert.ok(Math.abs(hz-expectedHz)<1e-8)
      }
      assert.deepEqual(a.levels.slice(0,3),b.levels.slice(0,3))
      assert.deepEqual(a.levels.slice(16),b.levels.slice(16))
      assert.ok(Math.abs(b.levels[3]/a.levels[3]-expected)<.001)
    }
  }
})

test('Upper beats slows only fast partners and preserves primary motion and partner strength',()=>{
  for(const rate of [44100,48000,96000])for(const economy of [false,true]){
    const voices=['Original','Smooth','Slow'].map(upperBeats=>{
      const s=new Instrument(rate,{...presets[0],path:'Off',sideModes:200,economy,upperBeats})
      on(s,64,1,5)
      stereo(s)
      return s
    })
    const [original,smooth,slow]=voices.map(s=>s.snapshot().strings[5])
    assert.equal(original.beatHz[0],smooth.beatHz[0])
    assert.ok(original.fastestBeat>16&&smooth.fastestBeat<14&&slow.fastestBeat<8)
    assert.ok(smooth.fastestBeat>slow.fastestBeat)
    if(!economy)assert.ok(Math.abs(smooth.fastestBeat-12.47)<.05)
    for(const s of voices.slice(1)){
      const a=s.strings[5],b=voices[0].strings[5]
      assert.deepEqual(a.q.slice(0,32),b.q.slice(0,32))
      assert.deepEqual(a.v.slice(0,32),b.v.slice(0,32))
      for(const [i,value] of s.snapshot().strings[5].sides.entries())
        assert.ok(Math.abs(value-original.sides[i])<1e-11)
    }
  }
})

test('Upper beats glides on held notes, retains phase and restores original gaps',()=>{
  const s=new Instrument(48000,{...presets[0],sideModes:200,spacing:200})
  on(s,69,1,5)
  const read=frames=>{stereo(s,frames);return s.snapshot().strings[5]}
  const first=read(128),a=s.strings[5]
  const q=a.q[44],v=a.v[44]
  s.message({type:'patch',value:{upperBeats:'Smooth'}})
  read(1)
  assert.equal(a.q[44],a.c[44]*q+a.s[44]*v)
  assert.equal(a.v[44],a.c[44]*v-a.s[44]*q)
  const mid=read(128)
  assert.ok(mid.fastestBeat<first.fastestBeat&&mid.fastestBeat>14)
  s.message({type:'patch',value:{upperBeats:'Slow'}})
  assert.ok(read(24000).fastestBeat<8)
  s.message({type:'patch',value:{upperBeats:'Original'}})
  const last=read(24000)
  assert.equal(last.serial,first.serial)
  for(const [i,hz] of first.beatHz.entries())assert.ok(Math.abs(hz-last.beatHz[i])<1e-8)
})

test('a held note fades into phase with the full-depth version and bypass restores dry',()=>{
  const make=sideModes=>{
    const s=new Instrument(44100,{...presets[4],sideModes})
    on(s,57,1,2)
    return s
  }
  const live=make(0),dry=make(0),wet=make(200)
  const play=frames=>[live,dry,wet].map(s=>{
    const out=new Float32Array(frames)
    s.render(out)
    return out
  })
  play(20000)
  live.message({type:'patch',value:{sideModes:200}})
  const [a,b,c]=play(24000)
  assert.ok(Math.abs(a[0]-b[0])<.01*Math.abs(c[0]-b[0]))
  assert.deepEqual(a.slice(-500),c.slice(-500))
  live.message({type:'patch',value:{bypassSide:true}})
  const [original,reference]=play(24000)
  assert.deepEqual(original.slice(-500),reference.slice(-500))
  assert.equal(live.snapshot().strings[2].serial,1)
  assert.equal(live.target.sideModes,200)
})
