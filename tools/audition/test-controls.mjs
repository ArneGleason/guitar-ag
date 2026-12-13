import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const model=readFileSync(new URL('controls-model.js',import.meta.url),'utf8')
const interpreter=readFileSync(new URL('performance.mjs',import.meta.url),'utf8').replaceAll('export ','')
const catalog=readFileSync(new URL('catalog.js',import.meta.url),'utf8')
const contact=readFileSync(new URL('contact.js',import.meta.url),'utf8')
const api=runInNewContext([interpreter,catalog,contact,model,
  ';({catalog,factory,patch,valid,base,adjust,effective,render,performanceNotes,scheduleNotes,setupRatio})'
].join('\n'),{atob,Uint8Array,Math})
const cache=new URL('../../dist/gen2-stems.json',import.meta.url)
const bank=existsSync(cache)?JSON.parse(readFileSync(cache,'utf8')):null
const leadFile=new URL('../../dist/gen2-strings.json',import.meta.url)
const lead=existsSync(leadFile)?{rate:44100,leads:JSON.parse(readFileSync(leadFile,'utf8'))}:null

test('bridge and pressure only affect fretted notes',()=>{
  const p=api.patch(api.factory[0])
  for(let i=0;i<6;i++){
    assert.equal(api.setupRatio(i,0,{intonation:100,pressure:100}),1)
    assert.equal(api.setupRatio(i,7,p),1)
    assert.ok(api.setupRatio(i,7,{...p,pressure:50})>1)
  }
  assert.ok(api.setupRatio(0,12,{...p,intonation:100})>1)
  assert.ok(api.setupRatio(1,12,{...p,intonation:100})<1)
})

test('forced legato keeps repeated picks, gaps, string crossings and bends',()=>{
  const p={...api.patch(api.factory[0]),motion:2,legato:true}
  const schedule=name=>api.scheduleNotes(p,name,44100,44100*15/api.catalog.get(name).bpm,1e7)
  const run=schedule('Hammer & Pull')
  assert.equal(run.filter(n=>n.slur==='hammer').length,6)
  assert.equal(run.filter(n=>n.slur==='pull').length,10)
  assert.deepEqual(Array.from(run.filter(n=>!n.slur),n=>n.start),[0,16,32,40,48])
  assert.ok(schedule('One bent string').every(n=>!n.slur))
  const repeated=schedule('Second Touch')
  assert.ok(repeated.every(n=>!n.slur))
  assert.equal(repeated[1].carry,true)
  assert.ok(!repeated[9].carry)
  assert.deepEqual(Array.from(repeated.slice(0,4),n=>n.up),[false,true,false,true])
  assert.ok(api.valid(p))
  assert.ok(!api.valid({...p,up:151}))
  assert.ok(!api.valid({...p,motion:0}))
})

test('contact modes, stroke strength, slurs and independent bends',{skip:!lead},()=>{
  const p={...api.patch(api.factory[0]),motion:2}
  const play=(values,name='Second Touch')=>api.render(lead,{...p,...values},name)
  const continuous=play({}),fresh=play({motion:1}),noUp=play({up:0}),noDown=play({down:0})
  assert.ok(Math.abs(rms(continuous)-rms(fresh))<.005)
  assert.ok(rms(continuous,fresh)>.03)
  assert.equal(rms(continuous.slice(0,12000),noUp.slice(0,12000)),0)
  assert.equal(rms(noDown.slice(0,12000)),0)
  assert.ok(rms(noDown.slice(15000,22500))>.02)
  assert.ok(rms(continuous,noUp)>.02)
  const slur=play({legato:true},'Hammer & Pull')
  assert.ok(rms(slur,play({},'Hammer & Pull'))>.03)
  assert.ok(peakLevel(slur)<.93)
  const pair=play({legato:true},'One bent string')
  assert.ok(strength(pair,1,220)>3*strength(pair,1,247))
  assert.ok(strength(pair,1,370)>3*strength(pair,1,330))
})

function peakLevel(samples){
  return samples.reduce((peak,x)=>Math.max(peak,Math.abs(x)),0)
}

test('catalog covers six groups with legal string assignments and independent scores',()=>{
  const groups=new Map(),scores=new Set()
  const p=api.patch(api.factory[0])
  for(const [name,d] of api.catalog){
    groups.set(d.group,(groups.get(d.group)??0)+1)
    if(!d.events&&!d.sentences)continue
    const notes=api.performanceNotes(p,name)
    const ends=Array(6).fill(0)
    const key=JSON.stringify(notes.map(n=>[n.start,n.pitch,n.end]))
    assert.ok(!scores.has(key),name)
    scores.add(key)
    for(const n of notes){
      assert.ok(n.start>=ends[n.index]&&n.end>n.start&&n.end<=d.ticks,name)
      ends[n.index]=n.end
    }
    if(d.events){
      const funky=api.performanceNotes({...p,style:1},name)
      assert.deepEqual(funky.map(n=>n.pitch),notes.map(n=>n.pitch))
      assert.ok(funky.some((n,i)=>n.v!==notes[i].v),name)
    }
  }
  assert.equal(groups.size,6)
  assert.ok([...groups.values()].every(n=>n>=5))
})

test('catalog loops use their own meters and stay near the reference level',{skip:!lead},()=>{
  const p=api.patch(api.factory[0])
  for(const [name,d] of api.catalog){
    if(!d.events&&!d.sentences)continue
    const x=api.render(lead,p,name)
    assert.equal(x.length,Math.round(44100*15*d.ticks/d.bpm),name)
    assert.ok(rms(x)>.075&&rms(x)<.115,name)
    assert.equal(x[0],0,name)
    assert.equal(x.at(-1),0,name)
  }
})

test('player style is independent of timing and protects authored notes',()=>{
  const p=api.patch(api.factory[0])
  const name='Hold the bend'
  assert.equal(api.performanceNotes(p,name).length,9)
  p.style=1
  const notes=api.performanceNotes(p,name)
  assert.equal(notes.length,7)
  assert.equal(notes[2].skipped,10)
  assert.equal(notes[2].bend,2)
  p.macros[3]=100
  assert.deepEqual(api.performanceNotes(p,name),notes)
  p.freedom=59
  assert.equal(api.performanceNotes(p,name).length,8)
  p.expression=0
  assert.equal(api.performanceNotes(p,name).length,9)
  assert.equal(api.valid({...p,style:4}),false)
})

function strength(samples,time,hz){
  let x=0,y=0
  for(let i=0;i<8820;i++){
    const phase=i*2*Math.PI*hz/44100
    const v=samples[Math.round(time*44100)+i]
    x+=v*Math.cos(phase)
    y+=v*Math.sin(phase)
  }
  return Math.hypot(x,y)
}
test('Gen 2 lead bends, vibrato, independent dyad and release',{skip:!lead},()=>{
  const p=api.patch(api.factory[0])
  const play=(style,name='Hold the bend',options={})=>api.render(lead,{...p,style,...options},name)
  const plain=play(0), blues=play(1)
  assert.equal(blues.length,6*44100)
  assert.ok(strength(plain,1.95,294)>3*strength(plain,1.95,330))
  assert.ok(strength(blues,1.95,330)>3*strength(blues,1.95,294))
  assert.equal(rms(plain,play(1,'Hold the bend',{expression:0})),0)
  assert.ok(rms(blues,play(1,'Hold the bend',{freedom:0}))>.005)
  assert.ok(rms(blues.slice(-44100),plain.slice(-44100))>.005)
  const dyad=play(0,'One bent string')
  assert.ok(strength(dyad,1,220)>3*strength(dyad,1,247))
  assert.ok(strength(dyad,1,370)>3*strength(dyad,1,330))
  for(const style of [1,2,3]){
    assert.equal(rms(dyad,play(style,'One bent string')),0)
    const other=play(style,'Room to breathe')
    assert.ok(rms(other)>.01&&other.every(v=>Math.abs(v)<=.951))
  }
  assert.ok(rms(play(3).slice(12500,15000))<.001)
})

test('fine offsets follow macros, including round trips through a limit',()=>{
  const p=api.patch(api.factory[0])
  assert.ok(api.valid(p))
  api.adjust(p,0,0,11)
  p.macros[0]=0
  assert.equal(api.effective(p,0,0),12)
  p.macros[0]=50
  assert.equal(api.effective(p,0,0),11)
  api.adjust(p,0,0,api.base(p,0,0))
  assert.equal(p.trims[0][0],0)
  p.macros[0]=101
  assert.equal(api.valid(p),false)
})

function rms(x,y){
  let sum=0
  for(let i=0;i<x.length;i++)sum+=(x[i]-(y?y[i]:0))**2
  return Math.sqrt(sum/x.length)
}

test('neutral preview agrees with the 0123 loop and all four macros change it',{skip:!bank},()=>{
  const p=api.patch(api.factory[0])
  const y=api.render(bank,p)
  assert.equal(y.length,bank.frames)
  assert.ok(Math.abs(rms(y)-.085)<.001)
  const wav=new URL('../../dist/Glass-Harbour.wav',import.meta.url)
  if(existsSync(wav)){
    const bytes=readFileSync(wav)
    const reference=Float32Array.from(new Int16Array(bytes.buffer,bytes.byteOffset+44,bank.frames),x=>x/32767)
    const matched=api.render(bank,{...p,depth:50})
    assert.ok(rms(matched,reference)<.00003)
  }
  for(let k=0;k<4;k++){
    const q=api.patch(api.factory[0])
    q.macros[k]=k===2?0:100
    assert.ok(rms(y,api.render(bank,q))>.001)
  }
  assert.equal(rms(api.render(bank,{...p,depth:100,bypass:true}),api.render(bank,{...p,depth:0})),0)
})

test('all starting sounds and pickup mixes remain finite with headroom',{skip:!bank},()=>{
  for(const preset of api.factory){
    const p=api.patch(preset)
    assert.ok(api.valid(p))
    for(let pickup=0;pickup<3;pickup++){
      const samples=api.render(bank,{...p,pickup})
      assert.ok(rms(samples)>.01)
      assert.ok(samples.every(v=>Math.abs(v)<=.951))
    }
  }
})
