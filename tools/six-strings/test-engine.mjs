import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
const code=['engine.js','perform.js'].map(f=>readFileSync(new URL(f,import.meta.url),'utf8')).join('\n')
const {Instrument,Mapper,presets,sequence,scores}=runInNewContext(code+
  '\n;({...sixStringModel(),presets,sequence,scores})',{Math,Float64Array})
const on=(s,pitch,id=1,pin=null)=>s.message({type:'on',notes:[{id,pitch,pin,velocity:1}]})
const off=(s,id)=>s.message({type:'off',id})
const chord=[40,47,52,55,59,66].map((pitch,id)=>({pitch,id,velocity:.9}))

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
