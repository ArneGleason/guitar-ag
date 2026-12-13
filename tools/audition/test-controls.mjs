import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const model=readFileSync(new URL('controls-model.js',import.meta.url),'utf8')
const api=runInNewContext(model+'\n;({factory,patch,valid,base,adjust,effective,render})',{atob,Uint8Array})
const cache=new URL('../../dist/gen2-stems.json',import.meta.url)
const bank=existsSync(cache)?JSON.parse(readFileSync(cache,'utf8')):null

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
