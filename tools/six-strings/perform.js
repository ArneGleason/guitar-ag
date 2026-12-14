const materials={
  Fibre:{stiffness:12,loss:76},Wire:{stiffness:48,loss:34},Glass:{stiffness:80,loss:14}
}
const presets=[
  ['Wire Bloom','Wire','Pluck','Climb',77,18,74,91,3,64],
  ['Rubber Core','Fibre','Pluck','Off',98,37,36,0,1,32],
  ['Porcelain','Glass','Strike','Off',85,12,55,0,2,83],
  ['Long Grain','Fibre','Strike','Hold',66,28,92,94,1,14],
  ['Silver Arc','Glass','Pluck','Climb',64,11,72,98,5,60],
  ['Copper Key','Wire','Strike','Hold',85,21,62,71,2,84],
  ['Feather Tap','Wire','Strike','Feedback',2,26,78,100,1,22],
  ['Harmonic Touch','Wire','Pluck','Off',79,18,87,0,1,70,{damper:'Timed touch',delay:320}],
  ['Quick Swell','Wire','Strike','Feedback',2,21,80,100,1,42,{build:3}],
  ['Moving Touch','Wire','Pluck','Hold',70,23,88,74,2,58,{
    damper:'Hold',amount:9,point:50,mods:{
      position:{enabled:true,amount:58,speed:.37},point:{enabled:true,amount:35,speed:.19}
    }
  }],
  ['Cedar Table','Fibre','Pluck','Off',76,26,67,0,1,48,
    {body:'Shared',size:47,thickness:4.4,substance:0,coupling:59,spread:32,bodyMix:65}],
  ['Poly Keys','Wire','Strike','Off',83,31,49,0,1,70,
    {body:'Shared',size:34,thickness:6.2,substance:50,coupling:72,spread:86,bodyMix:75}],
  ['Silver Sheet','Wire','Strike','Off',65,19,74,0,1,64,
    {body:'Shared',size:58,thickness:3.1,substance:100,coupling:60,spread:72,bodyMix:68}]
].map(([name,material,source,path,force,position,ring,feed,focus,edge,extra])=>({
  name,material,source,path,force,position,ring,feed,focus,edge,...materials[material],pressure:0,intonation:0,
  sideModes:10,spacing:100,upperBeats:'Original',bypassSide:false,swell:80,build:1,damping:path==='Feedback'?'Held only':'Normal',
  damper:'Manual',amount:60,point:50,delay:0,duration:120,pan:0,width:50,
  body:'Off',substance:0,size:45,thickness:4,spread:60,coupling:55,bodyMix:55,
  gather:0,timing:'First key',stroke:'Alternate',balance:0,gap:14,mods:{},...extra
}))
// A logarithmic taper gives the lower half of damper pressure 77% of
// the travel. Presets and the audio engine keep physical percentages.
const pressureFromSlider=x=>Math.round(1000*Math.expm1(Math.log(16)*x/100)/15)/10
const sliderFromPressure=p=>100*Math.log1p(.15*p)/Math.log(16)
// Translate travel to milliseconds only at the UI boundary. Offset the
// delay scale by 10 ms so zero remains reachable on a log taper.
const timeScale={delay:{offset:10,ratio:401},duration:{offset:0,ratio:200}}
function timeFromSlider(key,x){
  const {offset,ratio}=timeScale[key]
  return Math.round(10*ratio**(x/100)-offset)
}
function sliderFromTime(key,ms){
  const {offset,ratio}=timeScale[key]
  return 100*Math.log((ms+offset)/10)/Math.log(ratio)
}
// A stepped CC pulse sets one stroke. Its trailing zero is safe even
// when it arrives before the note or during the chord gathering window.
function midiStroke(status,cc,value){
  if((status>>4)!==11||cc!==20||!value)return null
  return value<64?'Down':'Up'
}
const sideDemo='Side modes'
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
  ['Seven against four',126,4, [40,55,64,51,59,66,47,40,56,63,52,59,65,48,40,57,62,53,59,64,49,40,56,63,52,59,65,48,40,47,52,59].map((n,i)=>[i,1.8,[n]])],
  // Leave room for the beat to develop before adding lower strings.
  [sideDemo,84,4,[
    [0,7.75,[64]],[8,3.75,[52]],[12,3.75,[59,66]],
    [16,7.75,[45]],[17,6.75,[52]],[18,5.75,[59]],[19,4.75,[64]],
    [24,7.75,[40,47,54,55,59,64]]
  ]]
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
      this.engine.render(out,outputs[0][1])
      this.until-=out.length
      if(this.until<=0){
        this.port.postMessage(this.engine.snapshot())
        this.until+=sampleRate/(this.engine.target.economy?15:30)
      }
      return true
    }
  }
  registerProcessor('six-strings',Strings)
}
// Browser adapter. Only this part of the editor needs Web Audio.
function browserBackend(observer){
  let ctx,node,ready,monitor,listening=false
  async function init(patch){
    ctx=new AudioContext({latencyHint:'interactive'})
    const resume=ctx.resume()
    const code=sixStringModel.toString()+'\n('+workletEntry.toString()+')()'
    // A standalone file has an opaque origin in Chrome. A self-contained
    // data module also works when there is no local HTTP server.
    await ctx.audioWorklet.addModule('data:text/javascript;charset=utf-8,'+encodeURIComponent(code))
    node=new AudioWorkletNode(ctx,'six-strings',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:patch})
    monitor=ctx.createGain()
    monitor.gain.value=listening?0:1
    node.connect(monitor).connect(ctx.destination)
    node.port.onmessage=e=>observer(e.data)
    node.onprocessorerror=()=>observer({error:'Audio stopped. Reload the page.'})
    await resume
  }
  return {
    guide(active){
      listening=active
      if(monitor)monitor.gain.setTargetAtTime(active?0:1,ctx.currentTime,.009)
    },
    async send(message,patch){
      if(!ready&&['stop','off','patch'].includes(message.type))return
      ready??=init(patch)
      await ready
      if(ctx.state==='suspended')await ctx.resume()
      if(message.type==='start')message.song=sequence(message.index,ctx.sampleRate)
      node.port.postMessage(message)
    }
  }
}

// Factory voicings reuse the original 13 patches as starting points. Keep
// descriptions and bank labels out of the worklet's parameter messages.
function factorySounds(){
  const sounds=[]
  const sine=(amount,speed)=>({enabled:true,amount,speed})
  const descriptions=[
    'A bright pluck that gradually sings a third harmonic.',
    'Short, round bass with the pick near the middle.',
    'A small hard hammer on a stiff string.',
    'Soft strikes with a steady fundamental.',
    'Hold a note as its fifth partial comes forward.',
    'A ringing strike with a sustained octave.',
    'A tiny tap that grows into feedback.',
    'A delayed finger leaves the even harmonics ringing.',
    'Fast feedback from a nearly silent strike.',
    'A drifting pick and fingertip on a sustained string.',
    'Fibre strings share a wooden soundboard.',
    'A hard strike against a small plastic body.',
    'Six wires driving a thin metal plate.'
  ]
  presets.forEach((patch,i)=>sounds.push({bank:'Originals',patch,about:descriptions[i]}))
  const shared=(substance,size,thickness,coupling,bodyMix,spread=60)=>
    ({body:'Shared',substance,size,thickness,coupling,bodyMix,spread})
  const brush=(gap,balance)=>({gather:30,timing:'Whole chord',gap,balance})
  const touch=(delay,duration,point,amount)=>({damper:'Timed touch',delay,duration,point,amount})
  let bank='Traditional'
  function sound(name,parent,about,settings){
    const base=presets.find(p=>p.name===parent)
    if(!base)throw Error('Unknown base sound '+parent)
    const patch={...base,...settings,name}
    if(settings.stiffness!=null||settings.loss!=null)patch.material='Custom'
    sounds.push({bank,patch,about})
  }
  sound('Nylon Parlor','Cedar Table','Soft fingertips brush a small cedar body. Try alternating chords.',
    {...brush(20,0),position:31,edge:19,loss:58,ring:62,force:84,sideModes:3,width:34,pressure:11,intonation:13,bodyMix:33,coupling:34})
  sound('Steel String','Wire Bloom','A crisp downstroke and a lighter return over warm wood.',
    {...shared(0,51,3.8,32,22),...brush(17,-26),path:'Off',feed:0,edge:74,position:16,ring:69,sideModes:13,intonation:18,pressure:19})
  sound('Concert Harp','Cedar Table','Wide, rolling chords with long, clear tails.',
    {...brush(36,0),stroke:'Down',edge:36,loss:38,ring:92,position:28,width:94,sideModes:5,coupling:29,bodyMix:26})
  sound('Hammered Dulcimer','Copper Key','Closely beating metal strings under a hard mallet.',
    {...shared(0,44,3.2,35,23),path:'Off',feed:0,sideModes:75,spacing:42,ring:78,edge:95,position:12,loss:18,width:76})
  sound('Thumb Piano','Poly Keys','A bright tine over a compact wooden box.',
    {...shared(0,27,4.8,62,52),source:'Pluck',force:97,position:13,edge:82,stiffness:69,ring:55,sideModes:24})
  sound('Pizzicato','Rubber Core','A deep pull stopped just after the attack.',
    {...shared(0,53,3.6,36,29),position:26,force:101,ring:62,damper:'Hold',delay:95,point:39,amount:24,width:58})

  bank='Bass & rhythm'
  sound('Flatwound','Rubber Core','A round, centred bass with a long low end.',
    {ring:71,position:40,loss:94,edge:12,width:0,force:92,sideModes:0})
  sound('Pick Bass','Wire Bloom','A firm pick near the bridge with alternating accents.',
    {path:'Off',feed:0,position:11,edge:93,ring:58,balance:-38,force:103,loss:47,width:9,sideModes:6})
  sound('Palm Heel','Wire Bloom','A palm near the bridge takes the edge off each stroke.',
    {path:'Off',feed:0,damper:'Hold',amount:44,point:9,delay:32,position:22,force:90,balance:-24,ring:59,width:22})
  sound('Clipped Funk','Poly Keys','Fast alternating sweeps cut off dead after 112 ms.',
    {...brush(8,-48),force:91,position:8,damper:'Full stop',delay:112,width:71,bodyMix:30})
  sound('Woodblock','Rubber Core','A short knock with a boxy wooden answer.',
    {...shared(0,24,7.8,78,72),source:'Strike',edge:92,position:17,ring:22,force:103,width:62})
  sound('Octave Engine','Copper Key','The low note blooms into a pulsing octave.',
    {focus:2,position:24,ring:78,edge:60,width:14,feed:98,mods:{feed:sine(39,2.6),edge:sine(60,.47)}})

  bank='Long tones'
  sound('Slow Bow','Feather Tap','A quiet start, gradual swell and very slow pitch movement.',
    {force:3,build:.7,swell:77,focus:1,edge:8,ring:90,width:64,pressure:18,mods:{pressure:sine(20,4.7),width:sine(44,.12)}})
  sound('String Choir','Long Grain','Soft attacks with slightly detuned strings spread wide.',
    {force:77,ring:96,feed:96,sideModes:42,spacing:19,loss:40,intonation:36,width:93,mods:{focus:sine(23,.18),spacing:sine(8,.29)}})
  sound('Glass Organ','Silver Arc','Sustained glass with a slowly shifting harmonic centre.',
    {path:'Hold',focus:2,ring:98,feed:100,edge:36,position:23,sideModes:8,mods:{focus:sine(32,.13)}})
  sound('Singing Rail','Quick Swell','A nearly silent tap turns into a bright fourth harmonic.',
    {focus:4,swell:87,force:4,build:1.7,ring:95,position:13,sideModes:64,spacing:31})
  sound('Evening Bells','Silver Sheet','A large hanging plate rings between sparse notes.',
    {size:75,thickness:4.8,coupling:54,bodyMix:79,spread:90,ring:91,force:82,edge:90,sideModes:43})

  bank='In motion'
  sound('Touch Carousel','Harmonic Touch','The guide’s moving fingertip lands 100 ms after each pluck.',
    {...touch(100,90,38,52),position:25,ring:90,force:77,edge:64,sideModes:0,mods:{point:sine(61,.26)}})
  sound('Pendulum','Wire Bloom','Each note starts at a different pick position and stereo angle.',
    {path:'Off',feed:0,position:25,width:33,ring:73,mods:{position:sine(93,.37),pan:sine(61,.21),edge:sine(49,.53)}})
  sound('Tide Pool','Cedar Table','A wooden body slowly changes size as the mounts drift apart.',
    {size:55,coupling:62,bodyMix:73,spread:50,mods:{size:sine(58,.09),spread:sine(96,.16),thickness:sine(21,.13),bodyMix:sine(45,.24)}})
  sound('Harmonic Ladder','Quick Swell','Hold a chord as feedback wanders through the partials.',
    {focus:4,build:2,force:13,swell:75,ring:91,position:14,mods:{focus:sine(85,.15),swell:sine(34,.33),feed:sine(15,.23)}})
  sound('Loose Clock','Wire Bloom','The strum stretches and the accent changes hands.',
    {...brush(20,0),ring:54,path:'Off',feed:0,mods:{gap:sine(87,.17),balance:sine(74,.31),position:sine(53,.41),width:sine(78,.12)}})
  sound('Everything Moves','Wire Bloom','All 29 modulation lanes in motion. Try long chords, then a fast loop.',
    {...shared(50,52,4,48,39,50),...brush(16,0),...touch(175,82,45,22),path:'Feedback',feed:89,swell:66,build:1.4,
      focus:3,pressure:15,intonation:16,position:25,sideModes:78,ring:76,force:54,
      mods:{volume:sine(12,.4),pan:sine(33,.11),width:sine(65,.17),balance:sine(42,.39),gap:sine(56,.23),
        amount:sine(33,.21),point:sine(81,.31),delay:sine(6,.18),duration:sine(6,.27),
        force:sine(36,.47),position:sine(80,.37),ring:sine(30,.09),feed:sine(20,.32),sideModes:sine(70,.22),
        edge:sine(59,.7),pressure:sine(25,3.7),stiffness:sine(38,.19),intonation:sine(24,.12),
        loss:sine(56,.08),focus:sine(55,.14),swell:sine(35,.34),build:sine(40,.26),spacing:sine(77,.16),
        substance:sine(92,.06),size:sine(35,.13),thickness:sine(27,.1),spread:sine(92,.29),coupling:sine(57,.24),bodyMix:sine(60,.2)}})

  bank='Strange objects'
  sound('Tin Roof','Silver Sheet','Six tiny metal sheets answer short strikes independently.',
    {body:'Separate',size:24,thickness:1.8,spread:94,bodyMix:84,coupling:83,ring:46,force:94})
  sound('Rubber Cathedral','Long Grain','A deep elastic attack inside a huge, shifting plastic body.',
    {...shared(50,86,2.1,65,54),ring:94,force:88,feed:98,mods:{thickness:sine(21,.34),point:sine(48,.2)},damper:'Hold',amount:8,point:47})
  sound('Broken Chimes','Porcelain','A stiff strike with Smooth upper beats, cut into irregular lengths.',
    {damper:'Full stop',delay:260,position:8,ring:91,sideModes:194,spacing:175,upperBeats:'Smooth',mods:{delay:sine(10,.61),pan:sine(43,.52)}})
  sound('Glass Insects','Silver Arc','Short glass chirps that jump across the stereo field.',
    {...touch(42,68,31,60),position:9,edge:97,sideModes:148,spacing:189,ring:46,feed:0,path:'Off',mods:{point:sine(43,.63),pan:sine(75,.73)}})
  sound('Bent Antenna','Feather Tap','A growing whistle pulled sideways by a flexing metal plate.',
    {...shared(97,40,3,38,39),focus:5,force:12,build:2.3,position:11,ring:88,sideModes:130,mods:{thickness:sine(34,.28),focus:sine(37,.32)}})

  bank='Workshop'
  const dry={path:'Off',feed:0,sideModes:0,width:0,ring:84,position:18}
  sound('Bare Wire','Wire Bloom','Reference pluck. No body, side modes, sustain drive or stereo spread.',dry)
  sound('Side Pairs','Wire Bloom','Compare Bare Wire. Slow keeps the high pairs gently pulsing.',
    {...dry,sideModes:152,spacing:52,upperBeats:'Slow'})
  sound('Third Node','Wire Bloom','The fingertip leaves the third harmonic above a clean attack.',
    {...dry,...touch(156,182,100/3,51)})
  sound('One Bridge','Wire Bloom','All strings drive one spot on the same metal body.',
    {...dry,...shared(100,48,4,74,66,0)})
  sound('Six Bridges','Wire Bloom','Compare One Bridge. Each string now has its own identical plate.',
    {...dry,...shared(100,48,4,74,66,0),body:'Separate'})
  sound('Across the Neck','Wire Bloom','A wide downstroke crosses the stereo field from bass to treble.',
    {...dry,...brush(38,0),stroke:'Down',width:100})

  bank=sideDemo
  const pairs={...dry,sideModes:200,spacing:100,edge:87,loss:20}
  // The first three share every setting except the upper beat curve.
  sound('Wire · Original','Wire Bloom','Listen to the quick shimmer above the first high E.',pairs)
  sound('Wire · Smooth','Wire Bloom','The same pluck. The fastest pairs ease back while the low beats stay put.',
    {...pairs,upperBeats:'Smooth'})
  sound('Wire · Slow','Wire Bloom','The same pluck with a slower pulse at the top of the chord.',
    {...pairs,upperBeats:'Slow'})
  sound('Close Unison','Copper Key','Tightly spaced partners drift apart after a bright hammer strike.',
    {...pairs,position:13,spacing:14,ring:94,upperBeats:'Slow'})
  sound('Wide Brush','Wire Bloom','A broad downstroke with wide pairs below and a softer shimmer above.',
    {...pairs,...brush(33,0),stroke:'Down',width:96,position:12,spacing:185,upperBeats:'Smooth'})
  sound('Glass Tide','Porcelain','A glass strike swells into a slow sweep of the spacing. Let it ring.',
    {...pairs,ring:96,spacing:105,upperBeats:'Slow',width:68,mods:{spacing:sine(96,.16)}})
  sound('Spinning Wire','Wire Bloom','A quicker sweep rocks the upper pairs back and forth on sustained notes.',
    {...pairs,spacing:105,upperBeats:'Smooth',width:58,mods:{spacing:sine(96,1.4)}})
  return sounds
}

// The first suggestion for the opening phrase seeds a fresh editor.
// Subsequent phrase changes only update the suggestions.
const openingPhrase='Open voicings'
const loopSounds={
  [openingPhrase]:['Across the Neck','Concert Harp','String Choir'],
  'String crossing':['Nylon Parlor','Touch Carousel','Tin Roof'],
  'Bass steps':['Flatwound','Thumb Piano','Glass Insects'],
  'Held single':['Bare Wire','Harmonic Ladder','Bent Antenna'],
  'Same pitch':['Nylon Parlor','Side Pairs','Tide Pool'],
  'Seven against four':['Hammered Dulcimer','Palm Heel','Broken Chimes'],
  [sideDemo]:['Wire · Original','Wire · Smooth','Wire · Slow']
}

// Store only playable settings. Output level, loop and keyboard belong to
// the player. A bank file is data, so validate it before loading any patch.
function presetStore(){
  const factory=factorySounds()
  const {ranges}=sixStringModel()
  const choices={source:['Strike','Pluck'],material:[...Object.keys(materials),'Custom'],
    path:['Off','Hold','Climb','Feedback'],damping:['Normal','Held only','Fretted only'],
    damper:['Manual','Hold','Timed touch','Full stop'],body:['Off','Shared','Separate'],
    gather:[0,5,30],timing:['First key','Whole chord'],stroke:['Alternate','Down','Up'],bypassSide:[true,false],
    upperBeats:['Original','Smooth','Slow']}
  const key='six-string-theory.user-bank.v1'
  const valid=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max
  function normalize(raw){
    const patch={}
    for(const field of Object.keys(presets[0])){
      const value=raw[field]
      if(field==='upperBeats'&&value===undefined)patch.upperBeats='Original'
      else if(field==='name'){
        if(typeof value!=='string'||!value.trim()||value.length>48||/[\x00-\x1f]/.test(value))throw Error('Enter a name of 1 to 48 characters.')
        patch.name=value.trim()
      }else if(field==='mods'){
        if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid modulation settings.')
        patch.mods={}
        for(const [k,m] of Object.entries(value)){
          if(!Object.hasOwn(ranges,k)||typeof m?.enabled!=='boolean'||!valid(m.amount,0,100)||!valid(m.speed,.02,10))
            throw Error('Invalid modulation settings.')
          patch.mods[k]={enabled:m.enabled,amount:m.amount,speed:m.speed}
        }
      }else if(choices[field]?choices[field].includes(value):valid(value,...ranges[field]))patch[field]=value
      else throw Error('Invalid setting for '+field+'.')
    }
    if([5,30].includes(raw.lastGather))patch.lastGather=raw.lastGather
    return patch
  }
  const sameName=(a,b)=>a.toLowerCase()===b.toLowerCase()
  function encode(patches){return JSON.stringify({format:key,patches},null,2)}
  function decode(text){
    const data=JSON.parse(text)
    if(data?.format!==key||!Array.isArray(data.patches))throw Error('Choose a Six String Theory bank file.')
    const patches=data.patches.map(normalize)
    const names=new Set(factory.map(x=>x.patch.name.toLowerCase()))
    for(const p of patches){
      if(names.has(p.name.toLowerCase()))throw Error('Duplicate preset name in bank.')
      names.add(p.name.toLowerCase())
    }
    return patches
  }
  function read(storage){
    const raw=storage.getItem(key)
    return raw===null?[]:decode(raw)
  }
  function write(storage,previous,next){
    if(encode(read(storage))!==encode(previous))throw Error('My sounds changed in another tab. Refresh before saving.')
    const clean=decode(encode(next))
    storage.setItem(key,encode(clean))
    return clean
  }
  function merge(existing,incoming){
    const result=existing.slice()
    for(const patch of incoming){
      const match=result.find(p=>sameName(p.name,patch.name))
      if(!match)result.push(patch)
      else if(JSON.stringify(match)!==JSON.stringify(patch)){
        let n=2,name
        do{
          const suffix=' ('+(n++)+')'
          name=patch.name.slice(0,48-suffix.length)+suffix
        }while(result.some(p=>sameName(p.name,name))||factory.some(x=>sameName(x.patch.name,name)))
        result.push({...patch,name})
      }
    }
    return result
  }
  return {factory,normalize,sameName,encode,decode,read,write,merge}
}
