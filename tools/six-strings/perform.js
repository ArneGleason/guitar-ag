const materials={
  Fibre:{stiffness:12,loss:76},Wire:{stiffness:48,loss:34},Glass:{stiffness:80,loss:14}
}
const presets=[
  ['Wire Bloom','Wire','Pluck','Climb',77,18,74,91,3,64],
  ['Rubber Core','Fibre','Pluck','Off',98,37,36,0,1,32],
  ['Porcelain','Glass','Strike','Off',85,12,55,0,2,83],
  ['Long Grain','Fibre','Strike','Hold',66,28,92,94,1,14],
  ['Silver Arc','Glass','Pluck','Climb',64,11,72,98,5,60],
  ['Copper Key','Wire','Strike','Hold',85,21,62,71,2,84]
].map(([name,material,source,path,force,position,ring,feed,focus,edge])=>({
  name,material,source,path,force,position,ring,feed,focus,edge,...materials[material],pressure:0,intonation:0
}))
const scores=[
  ['Open voicings',88,4,[
    [0,7.8,[40,47,52,55,59,66]],[8,7.8,[48,52,55,59,64]],
    [16,7.8,[43,47,50,57,62,66]],[24,3.9,[45,52,55,62,64]],[28,3.9,[45,52,55,61,64]]
  ]],
  ['String crossing',112,4,[40,47,55,66,59,55,52,59,48,52,55,64,59,55,52,59,
    43,50,55,62,57,55,50,57,45,52,57,64,62,57,61,52].map((n,i)=>[i,Math.min(2.9,8-i%8),[n]])],
  ['Bass steps',104,4, [36,36,43,46,48,43,39,41,36,43,46,48,51,48,46,43].map((n,i)=>[2*i+(i%4===1?.5:0),i%4===0?1.9:1.2,[n]])],
  ['Held single',60,2,[[0,7,[57]]]],
  ['Same pitch',96,4,[[0,6,[64]],[8,6,[59,64]],[16,6,[55,59,64]],[24,7,[50,55,59,64]]]],
  ['Seven against four',126,4, [40,55,64,51,59,66,47,40,56,63,52,59,65,48,40,57,62,53,59,64,49,40,56,63,52,59,65,48,40,47,52,59].map((n,i)=>[i,1.8,[n]])]
]
// Scores use eighth notes. Events at one timestamp release first and
// assign the new chord jointly. The mapper runs at playback time.
function sequence(index,rate){
  const [name,bpm,bars,notes]=scores[index]
  const at=beat=>Math.round(beat*30*rate/bpm)
  const events=[],frames=at(bars*8)
  for(const [id,[start,len,pitches]] of notes.entries()){
    const group=pitches.map((pitch,i)=>({pitch,id:'score'+id+'-'+i,velocity:start%4===0?.99:.81}))
    events.push({at:at(start),type:'on',notes:group})
    for(const note of group)events.push({at:Math.min(frames-1,at(start+len)),type:'off',id:note.id})
  }
  return {name,bpm,bars,frames,events:events.sort((a,b)=>a.at-b.at||Number(a.type==='on')-Number(b.type==='on'))}
}
function workletEntry(){
  const {Instrument}=sixStringModel()
  class Strings extends AudioWorkletProcessor{
    constructor(options){
      super()
      this.engine=new Instrument(sampleRate,options.processorOptions)
      this.until=0
      this.port.onmessage=({data})=>this.engine.message(data)
    }
    process(inputs,outputs){
      const out=outputs[0][0]
      this.engine.render(out)
      this.until-=out.length
      if(this.until<=0){
        this.port.postMessage(this.engine.snapshot())
        this.until+=sampleRate/30
      }
      return true
    }
  }
  registerProcessor('six-strings',Strings)
}
// Browser adapter. Only this part of the editor needs Web Audio.
function browserBackend(observer){
  let ctx,node,master,ready,volume=.55
  async function init(patch){
    ctx=new AudioContext({latencyHint:'interactive'})
    const resume=ctx.resume()
    const code=sixStringModel.toString()+'\n('+workletEntry.toString()+')()'
    // A standalone file has an opaque origin in Chrome. A self-contained
    // data module also works when there is no local HTTP server.
    await ctx.audioWorklet.addModule('data:text/javascript;charset=utf-8,'+encodeURIComponent(code))
    node=new AudioWorkletNode(ctx,'six-strings',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[1],processorOptions:patch})
    master=ctx.createGain()
    master.gain.value=volume
    node.connect(master).connect(ctx.destination)
    node.port.onmessage=e=>observer(e.data)
    node.onprocessorerror=()=>observer({error:'Audio stopped. Reload the page.'})
    await resume
  }
  return {
    async send(message,patch){
      if(!ready&&['stop','off','patch'].includes(message.type))return
      ready??=init(patch)
      await ready
      if(ctx.state==='suspended')await ctx.resume()
      if(message.type==='start')message.song=sequence(message.index,ctx.sampleRate)
      node.port.postMessage(message)
    },
    volume(value){volume=value;if(master)master.gain.setTargetAtTime(value,ctx.currentTime,.01)}
  }
}
