import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { defaults, phrases, interpret, midi, validate } from './performance.mjs'
import { available, server } from './server.mjs'

const base={notes:phrases['Hold the bend'],bpm:80, ...defaults[1]}
test('one bend, one optional weak cue and a protected accent',()=>{
  assert.equal(interpret({...base,...defaults[0]}).length,9)
  assert.equal(interpret({...base,freedom:0}).length,8)
  const played=interpret(base)
  assert.equal(played.length,7)
  assert.equal(played[2].auto,6)
  assert.equal(played[2].skipped,10)
  const accented=structuredClone(base)
  accented.notes[4][3]=105
  assert.equal(interpret(accented).length,8)
  assert.equal(interpret(base)[2].end,12)
  assert.deepEqual(midi(base),midi(base))
})
test('explicit curves and chords remain intact across styles',()=>{
  for(const name of ['Block chords','One bent string']){
    const s={...base,notes:phrases[name]}
    for(const style of [1,2,3]) assert.deepEqual(midi({...s,style}),midi({...s,style:0}))
  }
  const s={...base,notes:[[0,62,2,100,1],[2,64,5,94]]}
  assert.equal(interpret(s).length,2)
  assert.equal(interpret(s)[0].bend,1)
  assert.equal(interpret({...s,notes:[[0,62,2,100],[3,64,5,94]]}).length,2)
})
test('reject overlaps, excessive polyphony, unsafe values and invalid durations',()=>{
  for(const notes of [[],[[0,58,2,99],[1,58,1,70]],[[31,59,2,95]],[[2,61,1,0]],
    [[0,64,3,96,8]],Array.from({length:7},(_,i)=>[0,52+i,3,85])])
    assert.throws(()=>validate({...base,notes}))
  assert.throws(()=>validate({...base,bpm:0}))
})

// Exercise the HTTP handler without a listener. Integration tests run when
// native Release targets are present. Analyse the left 24-bit PCM channel.
function request(score) {
  const req=Object.assign(Readable.from([JSON.stringify(score)]),{method:'POST',url:'/render',
    headers:{host:'127.0.0.1:3187','content-type':'application/json'}})
  return new Promise((resolve,reject)=>server.emit('request',req,{
    setHeader(){}, writeHead(status){this.status=status;return this},
    end(data){if(this.status===200)resolve(data);else reject(Error(String(data)))}
  }))
}
function band(wav,start,hz){
  const offset=wav.indexOf('data')+8+Math.round(44100*start)*6
  let x=0,y=0
  for(let i=0;i<8820;i++){
    const a=2*Math.PI*i*hz/44100
    const sample=wav.readIntLE(offset+i*6,3)
    x+=sample*Math.sin(a)
    y+=sample*Math.cos(a)
  }
  return Math.hypot(x,y)
}
for(const [source,present] of Object.entries(available())){
  test(source+' renders the intended bend, stable neighbour, rests and pick variations',{skip:!present},async()=>{
    const s={...base,source}
    const written=await request({...s,...defaults[0]})
    const blues=await request(s)
    assert.ok(band(written,1.95,294)>band(written,1.95,330)*3)
    assert.ok(band(blues,1.95,330)>band(blues,1.95,294)*3)
    const dyad=await request({...s,notes:phrases['One bent string']})
    assert.ok(band(dyad,1,220)>band(dyad,1,247)*3,'A3 should stay put')
    assert.ok(band(dyad,1,370)>band(dyad,1,330)*3,'E4 should bend to F#4')
    const short=await request({...s,notes:[[0,57,1,88]]})
    assert.ok(short.length>6.64*44100*6)
    const variants=[written]
    for(const pick of (source==='vst'?[1]:[1,2,3,4])){
      const wav=await request({...s,...defaults[0],pick})
      assert.ok(variants.every(other=>!other.equals(wav)))
      variants.push(wav)
    }
  })
}
