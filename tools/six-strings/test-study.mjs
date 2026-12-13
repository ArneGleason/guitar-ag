import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
const code=['../audition/contact.js','study.js']
  .map(file=>readFileSync(new URL(file,import.meta.url),'utf8')).join('\n')
const {study,rate,bins,block,duration}=runInNewContext(
  code+'\n;({study,rate,bins,block,duration})',{Math})
function strongest(trace,t){
  const start=Math.floor(t*rate/block)*bins
  const row=trace.slice(start,start+bins)
  return row.indexOf(Math.max(...row))+1
}
function rms(pcm,t){
  const part=pcm.slice(t*rate,(t+.15)*rate)
  return Math.sqrt(part.reduce((s,x)=>s+x*x,0)/part.length)
}
for(const material of ['Fibre','Wire','Glass']){
  test(material+' starts identically, sustains, changes partial and releases',()=>{
    const a=study(material,'Pluck'),b=study(material,'Hold'),c=study(material,'Climb')
    for(const {trace,pcm} of [a,b,c]){
      assert.equal(pcm.length,rate*duration)
      assert.deepEqual(pcm.slice(0,.4*rate),a.pcm.slice(0,.4*rate))
      assert.ok(pcm.every(x=>Math.abs(x)<.8))
      assert.ok(trace.every(x=>x>=0&&x<=1))
      assert.ok(rms(pcm,7.8)<.0001)
    }
    assert.ok(rms(b.pcm,5)>1.5*rms(a.pcm,5))
    assert.deepEqual([1,3,5.5].map(t=>strongest(c.trace,t)),[1,2,3])
  })
}
