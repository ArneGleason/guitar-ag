import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const code=['engine','perform'].map(n=>readFileSync(new URL(n+'.js',import.meta.url),'utf8')).join('\n')
const {presetStore,openingPhrase,loopSounds,scores,sequence,Instrument,ranges}=Function(code+
  ';return {presetStore,openingPhrase,loopSounds,scores,sequence,...sixStringModel()}')()
const store=presetStore(),factory=store.factory
const patch=name=>factory.find(x=>x.patch.name===name).patch
const rate=44100

function checkAudio(s,frames,name){
  const left=new Float32Array(frames),right=new Float32Array(frames)
  s.render(left,right)
  for(const track of [left,right]){
    const peak=track.reduce((a,x)=>Math.max(a,Math.abs(x)),0)
    assert.ok(peak>.005&&peak<.95,name+' peak '+peak)
  }
  assert.equal(s.dropped,0,name)
}

test('Each factory preset is complete, unique, playable and bounded',()=>{
  const names=new Set(),variants=new Set()
  for(const {bank,patch:p,about} of factory){
    assert.ok(bank&&about)
    names.add(p.name.toLowerCase())
    const settings=store.normalize(p)
    delete settings.name
    variants.add(JSON.stringify(settings))
    for(const economy of [false,true]){
      const s=new Instrument(rate,{...p,economy})
      s.message({type:'on',notes:[{id:1,pitch:52,velocity:.9}]})
      checkAudio(s,rate,p.name)
    }
  }
  assert.equal(names.size,factory.length)
  assert.equal(variants.size,factory.length)
  assert.deepEqual(Object.keys(patch('Everything Moves').mods).sort(),Object.keys(ranges).sort())
})
test('The opening chord sweeps down, Nylon Parlor brushes successive chords in both directions',()=>{
  assert.equal(openingPhrase,'Open voicings')
  const [first,second]=loopSounds[openingPhrase]
  assert.equal(first,'Across the Neck')
  assert.equal(second,'Concert Harp')
  const song=sequence(scores.findIndex(([name])=>name===openingPhrase),rate)
  for(const [name,gap,next] of [[first,38,'Down'],['Nylon Parlor',20,'Up']]){
    const s=new Instrument(rate,patch(name))
    s.message({type:'start',song})
    checkAudio(s,rate,name)
    const strings=s.snapshot().strings
    for(const [i,a] of strings.entries()){
      assert.equal(a.direction,'Down')
      assert.equal(Math.round(rate*(1-a.age)),Math.round(i*gap*rate/1000))
    }
    checkAudio(s,rate*3,name)
    assert.equal(s.snapshot().lastStroke,next)
  }
})
test('Side modes compares only beat curves, then explores spacing and sweep speeds',()=>{
  const names=loopSounds['Side modes']
  const trio=names.map(patch)
  const bank=factory.filter(s=>s.bank==='Side modes').map(s=>s.patch)
  assert.deepEqual(bank.slice(0,3),trio)
  assert.deepEqual(trio.map(p=>p.upperBeats),['Original','Smooth','Slow'])
  for(const p of trio)assert.deepEqual({...p,name:'',upperBeats:''},{...trio[0],name:'',upperBeats:''})
  assert.equal(trio[0].spacing,100)
  assert.ok(bank.some(p=>p.spacing<25)&&bank.some(p=>p.spacing>150))
  const sweeps=bank.filter(p=>p.mods.spacing?.enabled).map(p=>p.mods.spacing.speed)
  assert.ok(Math.min(...sweeps)<.25&&Math.max(...sweeps)>1)
  assert.equal(patch('Side Pairs').upperBeats,'Slow')
  assert.equal(patch('Broken Chimes').upperBeats,'Smooth')
  const song=sequence(scores.findIndex(([title])=>title==='Side modes'),rate)
  for(const p of bank){
    assert.equal(p.sideModes,200)
    for(const economy of [false,true]){
      const s=new Instrument(rate,{...p,economy})
      s.message({type:'start',song})
      checkAudio(s,rate,p.name)
      const first=s.snapshot().strings.filter(Boolean)
      assert.equal(first.length,1)
      assert.equal(first[0].pitch,64)
      checkAudio(s,song.frames-rate+128,p.name)
      assert.equal(s.frame,128)
    }
  }
})
test('Every loop offers three playable sounds, with contrasting banks outside the matched demo',()=>{
  for(const [i,[title]] of scores.entries()){
    const names=loopSounds[title]
    assert.equal(names.length,3)
    const banks=names.map(name=>factory.find(s=>s.patch.name===name).bank)
    if(title==='Side modes')assert.ok(banks.every(bank=>bank===title))
    else assert.equal(new Set(banks).size,3)
    for(const name of names){
      const song=sequence(i,rate),s=new Instrument(rate,patch(name))
      s.message({type:'start',song})
      checkAudio(s,song.frames+128,title+' / '+name)
      assert.equal(s.frame,128)
    }
  }
})
test('Personal banks round trip without transport or output and merge without overwrites',()=>{
  const source={...patch('Everything Moves'),name:'My sounds 1',volume:22,phrase:5,touching:true,lastGather:30,economy:true}
  const sound=store.normalize(source)
  assert.equal(sound.volume,undefined)
  assert.equal(sound.economy,undefined)
  assert.equal(sound.phrase,undefined)
  assert.equal(sound.touching,undefined)
  assert.deepEqual(sound.mods,source.mods)
  assert.deepEqual(store.decode(store.encode([sound])),[sound])
  assert.deepEqual(store.merge([sound],[sound]),[sound])
  const other={...sound,ring:10}
  assert.deepEqual(store.merge([sound],[other]),[sound,{...other,name:'My sounds 1 (2)'}])
  const db=new Map(),storage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)}
  store.write(storage,[],[sound])
  assert.throws(()=>store.write(storage,[],[other]))
  assert.deepEqual(store.read(storage),[sound])
  store.write(storage,[sound],[other])
  store.write(storage,[other],[])
  assert.deepEqual(store.read(storage),[])
})
test('Upper beats travels with a sound and older banks keep Original',()=>{
  const p={...patch('Bare Wire'),name:'Legacy'}
  delete p.upperBeats
  const load=p=>store.decode(JSON.stringify({format:'six-string-theory.user-bank.v1',patches:[p]}))[0]
  assert.equal(load(p).upperBeats,'Original')
  for(const upperBeats of ['Smooth','Slow']){
    const next={...p,upperBeats}
    assert.deepEqual(store.decode(store.encode([next])),[next])
  }
  assert.throws(()=>load({...p,upperBeats:'unknown'}))
})
test('Invalid files, duplicate names and unsafe settings are refused',()=>{
  const p={...patch('Bare Wire'),name:'Saved'}
  for(const invalid of [{name:' '},{name:'wire bloom'},{force:500},{source:'Unknown'},
      {mods:{pressure:{enabled:true,amount:100,speed:100}}},{mods:{bogus:{}}}]){
    assert.throws(()=>store.decode(store.encode([{...p,...invalid}])))
  }
  assert.throws(()=>store.decode(store.encode([p,p])))
  assert.throws(()=>store.decode('{}'))
})
