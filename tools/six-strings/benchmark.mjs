import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {cpus} from 'node:os'
import {performance} from 'node:perf_hooks'
import assert from 'node:assert/strict'

const ref='51e003897dcd097a6396e5ee2cac417f7ab73564'
const read=n=>readFileSync(new URL(n+'.js',import.meta.url),'utf8')
const engine=read('engine'),perform=read('perform')
const load=src=>Function(src+'\n'+perform+'\nreturn {Instrument:sixStringModel().Instrument,factory:factorySounds(),sequence,scores}')()
const next=load(engine)
const file=process.env.SIX_REFERENCE
const base=load(file?readFileSync(file,'utf8'):execFileSync('git',['show',ref+':tools/six-strings/engine.js'],{encoding:'utf8'}))
const patch=name=>next.factory.find(x=>x.patch.name===name).patch
const testCases=[
  ['Idle','Bare Wire',-1],['Single','Wire Bloom',3],['Six dry','Bare Wire',0],
  ['Picking','Touch Carousel',1],['Shared','Silver Sheet',0],['Separate','Tin Roof',0],
  ['All mods','Everything Moves',0]
]
function performanceTest(){
  const rate=48000,size=128,rounds=9
  console.log(process.version,cpus()[0].model,'48 kHz stereo, 128 frames. Median ms per second of audio.')
  const cases=[['0143',base,false],['Full',next,false],['Economy',next,true]]
  console.log('Workload     0143     Full     Econ    Full saving   Extra saving')
  for(const [label,name,index] of testCases){
    const options=cases.map(([,model,economy])=>{
      const song=index<0?null:model.sequence(index,rate)
      const l=new Float32Array(size),r=new Float32Array(size)
      return ()=>{
        const s=new model.Instrument(rate,{...patch(name),economy})
        if(song)s.message({type:'start',song})
        const start=performance.now()
        for(let i=0;i<rate;i+=size)s.render(l,r)
        return performance.now()-start
      }
    })
    const samples=options.map(()=>[])
    for(let rep=-3;rep<rounds;rep++)for(let i=0;i<options.length;i++){
      const k=(i+rep+options.length)%options.length
      const ms=options[k]()
      if(rep>=0)samples[k].push(ms)
    }
    const result=samples.map(a=>a.sort((x,y)=>x-y)[Math.floor(rounds/2)])
    const [old,full,eco]=result
    console.log(label.padEnd(10),...result.map(n=>n.toFixed(2).padStart(7)),Math.round(100*(1-full/old))+'%',Math.round(100*(1-eco/full))+'%')
  }
}
function verify(){
  let frames=0
  for(const rate of [44100,48000,96000]){
    const size=128
    for(const {patch:p} of next.factory){
      // The reference predates upper beat curves. Compare like for like.
      const models=[base,next].map(m=>new m.Instrument(rate,{...p,upperBeats:'Original'}))
      const outputs=models.map(()=>[new Float32Array(size),new Float32Array(size)])
      const both=message=>models.forEach(s=>s.message(structuredClone(message)))
      both({type:'start',song:next.sequence(0,rate)})
      for(let i=0;i<Math.ceil(rate*1.3/size);i++){
        if(i===79)both({type:'patch',value:{pan:30,spacing:177,position:23,stiffness:75,loss:17,pressure:28,body:'Shared',coupling:67}})
        if(i===150)both({type:'patch',value:{touching:true,point:50,sideModes:150,body:'Separate'}})
        if(i===178)both({type:'patch',value:{touching:false,body:'Off'}})
        if(i===217)both({type:'on',notes:[{pitch:64,id:300,velocity:.9}]})
        if(i===236)both({type:'off',id:300})
        if(i===264)both({type:'stop'})
        models.forEach((s,j)=>s.render(...outputs[j]))
        for(let ch=0;ch<2;ch++){
          const a=outputs[0][ch],b=outputs[1][ch]
          if(!Buffer.from(a.buffer).equals(Buffer.from(b.buffer))){
            const j=a.findIndex((x,k)=>!Object.is(x,b[k]))
            assert.fail([p.name,rate,i,ch,j,a[j],b[j]].join(' '))
          }
        }
        frames+=size
      }
    }
  }
  console.log('Full with Original upper beats matches 0143 on both channels for '+frames+' stereo frames across '+next.factory.length+' sounds at 44.1, 48 and 96 kHz.')
}
if(process.argv.includes('--verify'))verify()
else performanceTest()
