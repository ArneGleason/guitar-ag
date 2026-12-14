import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const code=['engine','perform','lessons'].map(n=>readFileSync(new URL(n+'.js',import.meta.url),'utf8')).join('\n')
const {theoryLessons,renderLesson,presets}=Function(code+';return {theoryLessons,renderLesson,presets}')()
const original=JSON.stringify(presets)
for(const [chapter,scenes] of theoryLessons())test('Guide / '+chapter,()=>{
  const {left,right,views,rate,fps}=renderLesson(scenes,presets[0])
  assert.equal(left.length,rate*5*scenes.length)
  assert.equal(right.length,left.length)
  assert.equal(views.length,fps*5*scenes.length)
  assert.equal(JSON.stringify(presets),original)
  const view=(index,t)=>views[Math.floor((5*index+t)*fps)]
  const voice=(i,t)=>{const v=view(i,t);return v.strings[v.recent]}
  for(const [i,s] of scenes.entries()){
    for(const track of [left,right]){
      const section=track.subarray(i*rate*5,(i+1)*rate*5)
      const peak=section.reduce((m,x)=>Math.max(m,Math.abs(x)),0)
      assert.ok(peak>.01&&peak<=1,s.tag+' peak '+peak)
      assert.equal(Math.abs(section.at(-1)),0)
    }
    if(s.figure==='plate'){
      const size=s.patch.body==='Separate'?144:24
      assert.ok(views.slice(i*5*fps,(i+1)*5*fps).every(v=>v.plate?.amplitudes.length===size))
      assert.ok(view(i,.8).plate.amplitudes.some(x=>x>.0001))
    }
  }
  switch(chapter){
    case 'Overview':
      assert.equal(view(0,1).strings.filter(Boolean).length,6)
      assert.ok(voice(2,2).level>2*voice(2,.32).level)
      break
    case 'Fretboard':
      assert.deepEqual([.4,2,4].map(t=>voice(0,t).fret),[0,5,9])
      assert.deepEqual(view(1,1).pans,[0,0,0,0,0,0])
      assert.equal(view(2,1).pans[0],-1)
      break
    case 'Picking':
      assert.equal(view(0,.35).strings.filter(Boolean).length,6)
      assert.ok(view(1,.35).strings.filter(Boolean).length<6)
      assert.ok(voice(2,.3).force>voice(2,.8).force)
      break
    case 'Damper':
      for(const k of [1,2]){
        const a=voice(k,1.25)
        assert.ok(a.levels[k]>100*a.levels[0])
        assert.ok(a.levels[k]>.9*voice(0,1.25).levels[k])
      }
      break
    case 'Side modes':
      assert.equal(voice(0,.6).sides[0],0)
      assert.ok(voice(2,.6).sides[0]>voice(1,.6).sides[0])
      assert.deepEqual(scenes.slice(2).map(s=>s.patch.upperBeats),['Original','Smooth','Slow'])
      assert.deepEqual(scenes.slice(2).map(s=>s.patch.sideModes),[200,200,200])
      assert.ok(voice(2,.6).fastestBeat>35)
      assert.ok(voice(3,.6).fastestBeat>10&&voice(3,.6).fastestBeat<14)
      assert.ok(voice(4,.6).fastestBeat<8)
      break
    case 'Modulation':
      assert.notEqual(voice(1,.4).point,voice(1,2.4).point)
      assert.deepEqual(scenes[2].score,scenes[0].score)
      for(const [at] of scenes[2].score){
        const pluck=voice(2,at+.05)
        assert.equal(pluck.point,voice(0,at+.05).point)
        assert.equal(pluck.contact,0)
        assert.ok(voice(2,at+.13).contact>.4)
        assert.equal(voice(2,at+.25).contact,0)
      }
      // After the finger lifts, first the octave and then the third harmonic stand out.
      assert.ok(voice(2,.5).levels[1]>voice(2,.5).levels[2]*2)
      assert.ok(voice(2,1).levels[2]>voice(2,1).levels[1]*2)
  }
})
