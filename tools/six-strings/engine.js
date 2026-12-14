// Standalone browser backend. The editor only sends commands and reads snapshots.
function sixStringModel(){
  const tuning=[40,45,50,55,59,64], tau=2*Math.PI
  const offsets=[-.0042,.0037,-.0032,.0028,-.0024,.0022],sharpness=[38,32,26,18,14,11]
  const limit=(x,a,b)=>Math.max(a,Math.min(b,x))
  // One independent sine per numeric destination. The stored patch remains
  // the centre, including when the editor changes a different parameter.
  const ranges={
    volume:[0,100],pan:[-100,100],width:[0,100],balance:[-100,100],gap:[3,40],
    amount:[0,100],point:[2,98],delay:[0,4000],duration:[10,2000],
    force:[0,120],position:[3,48],ring:[0,100],feed:[0,100],sideModes:[0,200],
    edge:[0,100],pressure:[0,100],stiffness:[0,100],intonation:[0,100],
    loss:[0,100],focus:[1,8],swell:[1,100],build:[.5,4],spacing:[10,200],
    substance:[0,100],size:[22,90],thickness:[1,10],spread:[0,100],coupling:[0,100],bodyMix:[0,100]
  }
  function modValue(key,base,amount,sine){
    const range=ranges[key]
    // Output stays muted at zero, even at full depth.
    const extent=key==='volume'?Math.min(base,50):(range[1]-range[0])*.5
    return limit(base+extent*amount*.01*sine,range[0],range[1])
  }
  const smooth=x=>{x=limit(x,0,1);return x*x*(3-2*x)}
  const count=32,first=3,end=16,total=count+end-first
  const ecoCount=16,ecoEnd=10
  // Extra oscillators follow partials 4–16. Store both responses at unit
  // participation so depth can move mid-note without re-exciting a string.
  const partner=j=>count+j-first
  // The same pickup shape and feedback floor apply to every voice.
  const pickup=new Float64Array(count),floor=new Float64Array(count)
  for(let k=1;k<=count;k++){
    pickup[k-1]=Math.sin(.21*Math.PI*k)
    floor[k-1]=.075/k**1.8
  }
  const smoothKeys=['ring','loss','feed','focus','stiffness','intonation','pressure','spacing','swell','build','amount','point']
  const plateKeys=['substance','size','thickness','spread','coupling','bodyMix']
  // 200% gives a 56:44 pair, near maximum beating at equal weights.
  const participation=p=>p.bypassSide?0:.22*limit(p.sideModes/100,0,2)
  // Only compress the frequency *difference* between a pair. The slope
  // at the knee is one, so moving Spacing through it stays continuous.
  function pullBack(gap,knee,room){
    const excess=Math.max(0,gap-knee)
    return excess*excess/(room+excess)
  }
  // Space physical strings evenly inside the available room around Pan.
  function stringPan(i,centre,width){
    const mid=limit(centre/100,-1,1)
    return limit(mid+(2*i/5-1)*limit(width/100,0,1)*(1-Math.abs(mid)),-1,1)
  }
  // Simply supported rectangular plate. The material anchors are creative
  // approximations [Young's modulus, density, Poisson ratio, loss, edge loss].
  const woods=[8e9,550,.29,.009,4],polymer=[2.4e9,1150,.38,.032,7],metal=[70e9,2700,.33,.00055,1.8]
  const modes=24,bridgeModes=12,aspect=.72
  const mountX=(i,spread)=>.47+(i/5-.5)*.84*spread/100
  class Plate{
    constructor(rate,mode){
      this.rate=rate
      this.mode=mode
      this.fade=mode==='Off'?0:1
      this.q=new Float64Array(modes*6)
      this.v=new Float64Array(modes*6)
      this.shape=new Float64Array(modes*6)
      this.c=new Float64Array(modes)
      this.s=new Float64Array(modes)
      this.read=new Float64Array(modes)
      this.send=new Float64Array(6)
      this.back=new Float64Array(6)
      this.reflect=new Float64Array(6)
      this.port=new Float64Array(bridgeModes)
      let norm=0
      for(let k=0;k<bridgeModes;k++)norm+=(this.port[k]=1/Math.sqrt(1+k))**2
      for(let k=0;k<bridgeModes;k++)this.port[k]/=Math.sqrt(norm)
      this.mix=null
      this.geometry={}
      this.activeBanks=0
    }
    clear(){this.q.fill(0);this.v.fill(0);this.activeBanks=0}
    sleepSilentBanks(driven){
      // No threshold on driven strings or on audible tails. Retire only
      // unforced plates below even the smallest Float32 output sample.
      const idle=this.activeBanks&~driven
      if(!idle)return
      for(let i=0;i<this.banks;i++)if(idle&(1<<i)){
        const start=i*modes
        let peak=0
        for(let j=start;j<start+modes;j++)peak=Math.max(peak,Math.abs(this.v[j]),Math.abs(this.q[j]))
        if(peak<1e-60){
          this.q.fill(0,start,start+modes);this.v.fill(0,start,start+modes)
          this.activeBanks&=~(1<<i)
        }
      }
    }
    prepare(p,mode,len){
      if(mode!==this.mode&&this.fade===0){
        this.clear()
        this.mode=mode
      }
      if(this.mode==='Off')return false
      const fadeStep=len/(.012*this.rate)
      this.fade=limit(this.fade+(mode===this.mode?fadeStep:-fadeStep),0,1)
      this.banks=this.mode==='Shared'?1:6
      this.nextMix=p.bodyMix*.01*this.fade
      if(this.mix===null)this.mix=this.nextMix
      // Body mix only changes the readout. Do not rebuild the mesh or
      // the joint rotations while all six physical inputs are unchanged.
      const state=this.geometry
      if(state.substance===p.substance&&state.size===p.size&&
          state.thickness===p.thickness&&state.spread===p.spread&&
          state.coupling===p.coupling&&state.fade===this.fade)return true
      state.substance=p.substance;state.size=p.size;state.thickness=p.thickness
      state.spread=p.spread;state.coupling=p.coupling;state.fade=this.fade
      const t=p.substance/50
      const from=t<1?woods:polymer,to=t<1?polymer:metal,u=t<1?t:t-1
      const E=from[0]*(to[0]/from[0])**u,rho=from[1]*(to[1]/from[1])**u
      const nu=from[2]+u*(to[2]-from[2]),loss=from[3]*(to[3]/from[3])**u
      const edge=from[4]+u*(to[4]-from[4])
      const h=p.thickness*.001,w=p.size*.01
      const factor=Math.PI/2*h*Math.sqrt(E/(12*rho*(1-nu*nu)))/(w*w)
      // Each mode bends m times across the width and n across the height.
      for(let j=0;j<modes;j++){
        const m=j%6+1,n=1+Math.floor(j/6)
        const hz=factor*(m*m+(n/aspect)**2)
        if(j===0)this.low=hz
        const band=1-smooth((hz/this.rate-.35)/.1)
        const angle=tau*Math.min(.45,hz/this.rate)
        const decay=Math.exp(-(edge+Math.PI*hz*loss+500*(1-band))/this.rate)
        this.c[j]=Math.cos(angle)*decay;this.s[j]=Math.sin(angle)*decay
        this.read[j]=band*Math.sin(.31*Math.PI*m)*Math.sin(.46*Math.PI*n)
        const row=band*Math.sin(.39*Math.PI*n)
        for(let i=0;i<6;i++)this.shape[i*modes+j]=row*Math.sin(Math.PI*m*mountX(i,p.spread))
      }
      const mobility=limit(Math.sqrt(.6/(rho*h*w*w*aspect)),.35,2)
      const strength=this.fade*600*(p.coupling/100)**1.5*mobility/this.rate
      for(let i=0;i<6;i++){
        const start=i*modes
        let norm=0
        for(let j=start;j<start+modes;j++)norm+=this.shape[j]**2
        const angle=strength*Math.sqrt(norm)
        this.send[i]=norm?Math.sin(angle)/Math.sqrt(norm):0
        this.reflect[i]=Math.cos(angle)-1
        this.back[i]=norm?this.reflect[i]/norm:0
      }
      return true
    }
    // Rotate two energy-normalized coordinates: string bridge deflection
    // and local plate velocity. Equal and opposite exchange prevents a
    // passive joint adding energy, including when the attachment moves.
    exchange(a){
      const i=a.i,start=i*modes,bank=this.banks===1?0:start
      const {shape,v,port}=this,q=a.q
      let x=0,y=0
      for(let j=0;j<bridgeModes;j+=2){
        x+=q[j]*port[j];x+=q[j+1]*port[j+1]
      }
      for(let j=0;j<modes;j+=2){
        y+=v[bank+j]*shape[start+j];y+=v[bank+j+1]*shape[start+j+1]
      }
      const dx=this.reflect[i]*x-this.send[i]*y
      const dy=this.send[i]*x+this.back[i]*y
      for(let j=0;j<bridgeModes;j+=2){
        q[j]+=dx*port[j];q[j+1]+=dx*port[j+1]
      }
      for(let j=0;j<modes;j+=2){
        v[bank+j]+=dy*shape[start+j];v[bank+j+1]+=dy*shape[start+j+1]
      }
    }
    step(){
      const {q,v,c,s,read}=this
      let sound=0
      for(let i=0;i<this.banks;i++){
        if(!(this.activeBanks&(1<<i)))continue
        const b=i*modes
        for(let j=0;j<modes;j+=2){
          const k=b+j,x=q[k],y=v[k],u=q[k+1],w=v[k+1]
          const cy=c[j],sy=s[j],cw=c[j+1],sw=s[j+1]
          const vy=cy*y-sy*x,vw=cw*w-sw*u
          q[k]=cy*x+sy*y;v[k]=vy
          q[k+1]=cw*u+sw*w;v[k+1]=vw
          sound+=vy*read[j];sound+=vw*read[j+1]
        }
      }
      return sound
    }
    snapshot(spread){
      if(this.mode==='Off'||!this.banks)return null
      const levels=[]
      for(let i=0;i<6;i++){
        const bank=this.banks===1?0:i*modes
        let x=0,y=0
        for(let j=0;j<modes;j++){
          const b=this.shape[i*modes+j]
          x+=b*this.q[bank+j];y+=b*this.v[bank+j]
        }
        levels.push(Math.hypot(x,y))
      }
      return {low:this.low,spread,levels}
    }
  }
  // Mirror FretboardMapper's position memory, register preference and
  // open bass bias. Search joint voicings for simultaneous attacks.
  class Mapper{
    constructor(){this.open=tuning.slice();this.position=2}
    assign(notes,held,frettedOnly=false,reserved=-1){
      if(!frettedOnly&&reserved!==0)for(const n of notes)if(n.pitch<this.open[0])this.open[0]=n.pitch
      const choices=notes.map(n=>{
        const candidates=[]
        for(let i=0;i<6;i++){
          const fret=n.pitch-this.open[i]
          if(i===reserved||fret<(frettedOnly?1:0)||fret>24||n.pin!=null&&n.pin!==i)continue
          const register=(n.pitch-this.open[0])/(88-this.open[0])-i/5
          let cost=(fret-this.position)**2+.03*fret+2.5*register**2
          if(fret<=5)cost-=fret?.18:.12
          if(n.pitch<=52&&fret>=5&&this.open.some(o=>n.pitch>=o&&n.pitch-o<=3))cost+=160
          if(held[i])cost+=1000
          candidates.push({i,fret,cost})
        }
        return candidates.sort((a,b)=>a.cost-b.cost)
      })
      // A bit mask enforces six distinct strings. Missing notes can be
      // skipped when no complete voicing exists.
      let paths=new Map([[0,{cost:0,frets:[]}]])
      for(const row of choices){
        const next=new Map()
        for(const [mask,path] of paths){
          const save=(key,cost,f)=>{
            if(!next.has(key)||cost<next.get(key).cost)next.set(key,{cost,frets:[...path.frets,f]})
          }
          for(const f of row)if(!(mask&(1<<f.i)))save(mask|(1<<f.i),path.cost+f.cost,f)
          save(mask,path.cost+20000,null)
        }
        paths=next
      }
      const best=[...paths.values()].sort((a,b)=>a.cost-b.cost)[0].frets
      for(const f of best)if(f){
        this.position=limit(this.position+(f.fret-this.position)*(f.fret>this.position?.32:.06),1,17)
      }
      return best
    }
  }

  function string(i){
    return {i,id:null,pitch:0,fret:0,age:0,release:0,reference:0,live:false,
      q:new Float64Array(total),v:new Float64Array(total),s:new Float64Array(total),
      c:new Float64Array(total),sensor:new Float64Array(total),residue:0,last:0,
      cos:new Float64Array(total),sin:new Float64Array(total),
      base:0,stiff:0,spacing:0,smoothBeats:0,slowBeats:0,primaries:count,paired:end,
      control:0,focus:1,drive:0}
  }

  // Keep the sample loop small enough for the JS engine to specialize.
  // Use the two new velocities directly before storing them back.
  function tick(a,share){
    const {q,v,c,s,sensor,primaries,paired}=a
    let voltage=0
    for(let j=0;j<primaries;j+=2){
      const x=q[j],y=v[j],u=q[j+1],w=v[j+1]
      const cy=c[j],sy=s[j],cw=c[j+1],sw=s[j+1]
      const vy=cy*y-sy*x,vw=cw*w-sw*u
      q[j]=cy*x+sy*y;v[j]=vy
      q[j+1]=cw*u+sw*w;v[j+1]=vw
      voltage+=vy*sensor[j]
      voltage+=vw*sensor[j+1]
    }
    let difference=0
    for(let j=first;j<paired;j++){
      const b=partner(j),x=q[b],y=v[b],cb=c[b],sb=s[b]
      const velocity=cb*y-sb*x
      q[b]=cb*x+sb*y;v[b]=velocity
      difference+=velocity*sensor[b]-v[j]*sensor[j]
    }
    return voltage+share*difference
  }
  class Instrument{
    constructor(rate,patch){
      this.rate=rate
      this.strings=tuning.map((_,i)=>string(i))
      this.voices=Array(6).fill(null)
      this.losses=new Float64Array(count)
      this.weights=new Float64Array(count)
      this.lastRing=-1;this.lastLoss=-1;this.lastFocus=-1
      this.mapper=new Mapper()
      this.p={body:'Off',substance:0,size:45,thickness:4,spread:60,coupling:55,bodyMix:55,
        gather:0,timing:'First key',stroke:'Alternate',balance:0,gap:14,pan:0,width:0,sideModes:0,spacing:100,swell:80,build:1,damping:'Normal',
        damper:'Manual',amount:60,point:50,delay:0,duration:120,touching:false,volume:100,mods:{},upperBeats:'Original',...patch}
      this.smoothBeats=Number(this.p.upperBeats==='Smooth')
      this.slowBeats=Number(this.p.upperBeats==='Slow')
      this.base={...this.p}
      this.plate=new Plate(rate,this.p.body)
      this.target={...this.p}
      this.phases=Object.create(null)
      this.oscillators=[]
      this.configureMods()
      this.share=participation(this.p)
      this.frame=0
      this.song=null
      this.dropped=0
      this.recent=-1
      this.serial=0
      this.clock=0
      this.pending=Array(6).fill(null)
      this.group=null
      this.lastGroup=null
      this.lastStroke=null
      this.cue=null
    }
    configureMods(){
      this.oscillators.length=0
      for(const [key,m] of Object.entries(this.base.mods)){
        if(!Object.hasOwn(ranges,key)||!m?.enabled||!(m.amount>0)||!(m.speed>0))continue
        this.phases[key]??=0
        this.oscillators.push({key,amount:limit(m.amount,0,100),step:limit(m.speed,.02,10)/this.rate})
      }
      this.advanceMods(0)
    }
    advanceMods(frames){
      for(let i=0;i<this.oscillators.length;i++){
        const {key,amount,step}=this.oscillators[i]
        const phase=this.phases[key]=(this.phases[key]+step*frames)%1
        this.target[key]=modValue(key,this.base[key],amount,Math.sin(tau*phase))
      }
    }
    nextStroke(){
      if(this.cue)return this.cue
      if(this.target.stroke==='Alternate')return this.lastStroke==='Down'?'Up':'Down'
      return this.target.stroke
    }
    // Commit once per playable gesture, never once per string. Keep the
    // accent with queued contacts even if a new cue arrives mid-sweep.
    beginStroke(){
      const direction=this.nextStroke()
      this.cue=null
      this.lastStroke=direction
      const bias=limit(this.target.balance,-100,100)/200
      return {direction,scale:1+(direction==='Down'?-bias:bias)}
    }
    strike(n,f,pick){
      const a=this.strings[f.i],p=this.target
      const carry=a.live&&a.pitch===n.pitch&&a.fret===f.fret
      // Reconfigure at a new attack so changing quality never cuts
      // partials out of an already sounding note. Keep all bridge modes.
      const primaries=p.economy?ecoCount:count
      if(primaries!==a.primaries){
        a.base=0
        a.primaries=primaries;a.paired=p.economy?ecoEnd:end
        if(carry&&p.economy){
          a.q.fill(0,primaries,count);a.v.fill(0,primaries,count)
          a.q.fill(0,partner(a.paired));a.v.fill(0,partner(a.paired))
        }
      }
      if(!carry){
        a.q.fill(0);a.v.fill(0)
        a.residue=a.last
      }
      a.pitch=n.pitch;a.fret=f.fret;a.id=n.id;a.live=true;a.age=0;a.release=0
      a.stopped=false;a.contact=0;a.stopAge=0
      a.attack=p.source;a.point=p.position/100;a.force=n.velocity*p.force/80*pick.scale
      a.direction=pick.direction
      // A modulated timer is sampled at contact. A moving deadline must
      // never retrigger a timed touch on an already sounding note.
      a.delay=p.mods.delay?.enabled&&p.mods.delay.amount?p.delay:null
      a.duration=p.mods.duration?.enabled&&p.mods.duration.amount?p.duration:null
      a.control=0;a.serial=++this.serial
      this.recent=f.i
      const hammer=p.source==='Strike'
      const width=(hammer?.032:.012)+(100-p.edge)*.0006
      let energy=0,sideEnergy=0
      for(let j=0;j<a.primaries;j++){
        const k=j+1
        const contact=Math.sin(Math.PI*k*a.point)*Math.exp(-.5*(width*k)**2)
        // A pluck begins displaced. A hammer delivers a velocity impulse
        // across a finite part of the string. q is frequency-scaled.
        const impulse=hammer?.37*contact*a.force/Math.sqrt(k):.56*contact*a.force/k
        const state=hammer?a.v:a.q
        state[j]+=impulse
        if(j>=first&&j<a.paired){
          const b=partner(j)
          state[b]+=impulse
          sideEnergy+=a.q[b]**2+a.v[b]**2
        }
        energy+=a.q[j]**2+a.v[j]**2
      }
      const scale=Math.min(1,Math.sqrt(.65/Math.max(energy,1e-15)))
      for(let j=0;j<count;j++){a.q[j]*=scale;a.v[j]*=scale}
      // A re-pick can cancel the main vibration while reinforcing its partner.
      const sideScale=Math.min(scale,Math.sqrt(.65/Math.max(sideEnergy,1e-15)))
      for(let b=count;b<total;b++){a.q[b]*=sideScale;a.v[b]*=sideScale}
      a.reference=Math.max(.00001,energy*scale*scale)
    }
    // One scheduled attack per physical string. A newer fingering supersedes
    // an unplayed one, and each note retains its original release ID.
    playNotes(notes,gap=0,group=null,start=this.clock){
      const busy=this.strings.map(a=>a.id!==null||!!this.pending[a.i])
      const frets=this.mapper.assign(notes,busy,this.target.damping==='Fretted only',group?.lead??-1)
      const order=[]
      for(let j=0;j<notes.length;j++){
        if(frets[j])order.push(j)
        else this.dropped++
      }
      if(!order.length)return -1
      const pick=group?.pick??this.beginStroke()
      if(group)group.pick=pick
      if(gap)order.sort((a,b)=>(frets[a].i-frets[b].i)*(pick.direction==='Up'?-1:1))
      for(let k=0;k<order.length;k++){
        const j=order[k],n=notes[j],f=frets[j],at=start+Math.round(k*gap*this.rate/1000)
        if(at>this.clock)this.pending[f.i]={n,f,at,pick}
        else{this.pending[f.i]=null;this.strike(n,f,pick)}
      }
      return frets[0]?.i??-1
    }
    collect(n,stamp){
      const {gather,timing,gap}=this.target
      // MIDI timestamps distinguish events delivered in a single browser
      // batch. The audio clock closes a fixed window even without more input.
      const ms=stamp??this.clock*1000/this.rate
      if(this.group&&(ms-this.group.first>gather||ms<this.group.first||
        this.clock>this.group.due||this.group.ids.includes(n.id)))this.finishGroup()
      if(!this.group){
        this.group={first:ms,span:0,ids:[n.id],notes:[],lead:-1,pick:null,
          gap,start:this.clock,due:this.clock+Math.round(gather*this.rate/1000)}
        if(timing==='First key')this.group.lead=this.playNotes([n],0,this.group)
        else this.group.notes.push(n)
      }else{
        const group=this.group
        if(group.ids.length>=6){this.dropped++;return}
        group.ids.push(n.id)
        group.notes.push(n)
        group.span=Math.max(group.span,ms-group.first)
      }
    }
    finishGroup(){
      const g=this.group
      this.group=null
      this.lastGroup={count:g.ids.length,span:g.span}
      if(!g.notes.length)return
      const start=g.lead<0?this.clock:Math.max(this.clock,g.start+Math.round(g.gap*this.rate/1000))
      this.playNotes(g.notes,g.gap,g,start)
    }
    cancelStrum(){
      this.group=null;this.pending.fill(null);this.lastGroup=null
    }
    message(m){
      if(m.type==='cue'){
        this.cue=m.direction==='Down'||m.direction==='Up'?m.direction:null
        return
      }
      if(m.type==='patch'){
        if(m.value.gather!==undefined&&m.value.gather!==this.target.gather)this.cancelStrum()
        Object.assign(this.base,m.value)
        Object.assign(this.target,this.base)
        if(m.value.mods!==undefined)this.configureMods()
        else this.advanceMods(0)
        if(this.target.damping==='Fretted only'){
          for(let i=0;i<6;i++)if(this.pending[i]?.f.fret===0)this.pending[i]=null
          for(const a of this.strings)if(a.id!==null&&a.fret===0){
            a.id=null;a.release=0;a.releaseRate=155
          }
        }
        return
      }
      if(m.type==='off'){
        if(this.group)this.group.notes=this.group.notes.filter(n=>n.id!==m.id)
        for(let i=0;i<6;i++)if(this.pending[i]?.n.id===m.id)this.pending[i]=null
        for(const a of this.strings)if(a.id===m.id){a.id=null;a.release=0}
        return
      }
      if(m.type==='on'){
        this.muting=false
        const {gather,gap}=this.target
        // A complete score chord is already known. Start on the written
        // beat. Fretboard clicks and scored single notes are always direct.
        if(gather&&m.at==null&&m.notes.length===1&&m.notes[0].pin==null)
          this.collect(m.notes[0],m.stamp)
        else{
          const chord=gather&&m.notes.length>1
          this.playNotes(m.notes,chord?gap:0)
          if(chord)this.lastGroup={count:m.notes.length,span:0}
        }
        return
      }
      if(m.type==='start'||m.type==='stop'){
        this.muting=m.type==='stop'
        this.cancelStrum()
        this.lastStroke=null
        if(m.type==='stop')this.cue=null
        this.song=null;this.frame=0;this.cursor=0;this.mapper=new Mapper()
        this.dropped=0;this.recent=-1
        for(const a of this.strings){
          a.id=null;a.control=0;a.release=0
          if(a.live)a.releaseRate=155
        }
        if(m.type==='start')this.song=m.song
      }
    }
    update(a,len){
      const p=this.p,dt=1/this.rate,t=a.age*dt
      // Each stroke has its own clock, including staggered notes in a chord.
      const mode=this.target.damper
      if(mode==='Full stop'&&a.age>=a.touchStart)a.stopped=true
      const engaged=this.target.touching||a.age>=a.touchStart&&
        (mode==='Hold'||mode==='Timed touch'&&a.age<a.touchEnd)
      const pressure=engaged?limit(p.amount/100,0,1):0
      a.contact+=(pressure-a.contact)*(1-Math.exp(-len*dt/.004))
      if(a.contact<1e-6)a.contact=0
      const drag=160*a.contact**2
      const fret=a.fret
      const offset=offsets[a.i]*(p.intonation/100)**1.15
      const length=2**(-fret/12)
      const sharp=sharpness[a.i]*(p.pressure/100)**1.05*(fret/24)**.72
      const base=440*2**((a.pitch-69+sharp/100)/12)*length*(1+offset)/(length+offset)
      const stiff=.000003*600**(p.stiffness/100)/length**2
      const centre=p.path==='Climb'?1+(p.focus-1)*smooth((t-.32)/3.6):p.focus
      const independent=p.path==='Feedback'
      const reference=independent?.65*(limit(p.swell,0,100)/100)**2:a.reference
      const speed=independent?limit(p.build,.5,4):1
      const drive=a.id===null||a.stopped||p.path==='Off'?0:p.feed/100*smooth((t*speed-.04)/.32)
      a.focus=centre;a.drive=drive
      // These loss rates are shared by all strings, including partners.
      if(this.lastRing!==p.ring||this.lastLoss!==p.loss){
        this.lastRing=p.ring;this.lastLoss=p.loss
        const ring=.12*200**(p.ring/100)
        for(let k=1;k<=count;k++)this.losses[k-1]=6.91/ring+.0003*(1+p.loss*.18)*k*k+.002*p.loss*(k-1)
      }
      if(drive&&centre!==this.lastFocus){
        this.lastFocus=centre
        for(let k=1;k<=count;k++)this.weights[k-1]=Math.exp(-((k-centre)**2)/.42)+floor[k-1]
      }
      const retune=base!==a.base||stiff!==a.stiff||a.spacing!==p.spacing
      const reshape=a.smoothBeats!==this.smoothBeats||a.slowBeats!==this.slowBeats
      a.smoothBeats=this.smoothBeats;a.slowBeats=this.slowBeats
      a.base=base;a.stiff=stiff;a.spacing=p.spacing
      const stop=a.id===null?(a.releaseRate||36)*smooth((a.release*dt+.003)/.024):0
      const footprint=drag ? .08*a.contact**6 : 0
      for(let j=0;j<partner(a.paired);j++){
        if(j===a.primaries)j=count
        const k=(j<count?j:j-count+first)+1
        if(retune||(reshape&&j>=count)){
          const ratio=j<count?1:1+(.0035+.00025*k)*p.spacing/100
          const main=base*k*Math.sqrt((1+stiff*k*k)/(1+stiff))
          let hz=main*ratio
          if(j>=count&&(a.smoothBeats||a.slowBeats)){
            const gap=hz-main
            hz-=a.smoothBeats*pullBack(gap,6,8)+a.slowBeats*pullBack(gap,3,5)
          }
          const angle=tau*hz*dt
          a.cos[j]=Math.cos(angle);a.sin[j]=Math.sin(angle)
          a.sensor[j]=pickup[k-1]*(1-smooth((hz*dt-.37)/.09))
        }
        const loss=this.losses[k-1]
        let feedback=0
        if(drive){
          const goal=reference*.30*this.weights[k-1]
          const e=a.q[j]**2+a.v[j]**2
          feedback=drive*(Math.min(loss,9)+(independent?9*speed:4.5)*(goal-e)/(goal+e+1e-20))
        }
        // Cycle-averaged loss from a local viscous contact. Its projection
        // into the string and back into each mode gives sin²(kπx). A firm
        // fingertip has a wider footprint, so even nodes lose some energy.
        const finger=drag?drag*(Math.sin(Math.PI*k*p.point/100)**2+footprint):0
        const decay=Math.exp((-loss-stop-finger-(a.stopped?155:0)+feedback)*dt)
        a.c[j]=a.cos[j]*decay;a.s[j]=a.sin[j]*decay
      }
    }
    // A single buffer still provides the original mono reference for studies.
    render(out,right){
      let offset=0
      while(offset<out.length){
        const song=this.song
        if(song){
          if(this.frame>=song.frames){this.frame=0;this.cursor=0;this.lastStroke=null}
          while(this.cursor<song.events.length&&song.events[this.cursor].at<=this.frame)
            this.message(song.events[this.cursor++])
        }
        let len=Math.min(128,out.length-offset)
        if(song)len=Math.min(len,song.frames-this.frame,(song.events[this.cursor]?.at??song.frames)-this.frame)
        if(this.group){
          if(this.group.due<=this.clock)this.finishGroup()
          else len=Math.min(len,this.group.due-this.clock)
        }
        if(this.target.gather)for(let i=0;i<6;i++){
          const event=this.pending[i]
          if(!event)continue
          if(event.at<=this.clock){this.pending[i]=null;this.strike(event.n,event.f,event.pick)}
          else len=Math.min(len,event.at-this.clock)
        }
        // Split at fingertip events so a 1 ms edit is audible even inside
        // a 128-sample block. Each strummed string has its own attack time.
        if(this.target.damper!=='Manual')for(const a of this.strings){
          if(!a.live)continue
          const delay=a.delay??this.target.delay
          a.touchStart=Math.round(delay*this.rate/1000)
          if(a.age<a.touchStart)len=Math.min(len,a.touchStart-a.age)
          if(this.target.damper==='Timed touch'){
            a.touchEnd=Math.round((delay+(a.duration??this.target.duration))*this.rate/1000)
            if(a.age<a.touchEnd)len=Math.min(len,a.touchEnd-a.age)
          }
        }
        const slide=1-Math.exp(-len/(.023*this.rate))
        // Glide the two curve weights independently. Preserve oscillator
        // phase even when changing direction midway through a transition.
        const ds=Number(this.target.upperBeats==='Smooth')-this.smoothBeats
        const dl=Number(this.target.upperBeats==='Slow')-this.slowBeats
        this.smoothBeats+=Math.abs(ds)<1e-7?ds:ds*slide
        this.slowBeats+=Math.abs(dl)<1e-7?dl:dl*slide
        const gain=this.p.volume
        const deltaGain=this.target.volume-gain
        this.p.volume=Math.abs(deltaGain)<1e-6?this.target.volume:gain+deltaGain*(1-Math.exp(-len/(.01*this.rate)))
        const gainStep=(this.p.volume-gain)/len
        const prevPan=this.p.pan,prevWidth=this.p.width
        for(const key of ['pan','width']){
          const delta=this.target[key]-this.p[key]
          this.p[key]=Math.abs(delta)<1e-6?this.target[key]:this.p[key]+delta*slide
        }
        for(const key of smoothKeys)
          this.p[key]+=(this.target[key]-this.p[key])*slide
        const target=participation(this.target)
        const next=Math.abs(target-this.share)<1e-8?target:this.share+(target-this.share)*slide
        const step=(next-this.share)/len
        this.p.path=this.target.path
        const plate=this.plate
        if(this.target.body!=='Off'||plate.mode!=='Off'){
          for(const key of plateKeys)
            this.p[key]+=(this.target[key]-this.p[key])*slide
        }
        const attached=plate.prepare(this.p,this.muting?'Off':this.target.body,len)
        out.fill(0,offset,offset+len)
        if(right)right.fill(0,offset,offset+len)
        let live=0,driven=0
        for(const a of this.strings){
          if(!a.live)continue
          this.voices[live++]=a
          // A declick tail is never fed back. Avoid multiplying a
          // subnormal on every sample of a long note after a fret change.
          if(Math.abs(a.residue)<1e-60)a.residue=0
          if(a.id!==null)a.releaseRate=0
          else if(this.target.damping!=='Normal')a.releaseRate=155
          this.update(a,len)
          if(attached&&!a.stopped)driven|=plate.banks===1?1:1<<a.i
          // Equal power with unity per channel at centre. Interpolate gains
          // through the block so moving either control never steps a held note.
          const from=stringPan(a.i,prevPan,prevWidth)
          const to=stringPan(a.i,this.p.pan,this.p.width)
          a.l=Math.sqrt(1-from);a.r=Math.sqrt(1+from)
          a.dl=(Math.sqrt(1-to)-a.l)/len;a.dr=(Math.sqrt(1+to)-a.r)/len
        }
        if(attached){
          plate.activeBanks|=driven
          plate.sleepSilentBanks(driven)
        }
        if(!live&&(!attached||!plate.activeBanks)){
          if(attached)plate.mix=plate.nextMix
          this.share=next
          this.advanceMods(len)
          offset+=len;this.clock+=len
          if(song)this.frame+=len
          continue
        }
        const bodyPan=this.p.pan*.01
        const bodyL=right?Math.sqrt(1-bodyPan):1,bodyR=Math.sqrt(1+bodyPan)
        for(let i=offset;i<offset+len;i++){
          const share=this.share+step*(i-offset+1)
          for(let index=0;index<live;index++){
            const a=this.voices[index]
            const voltage=tick(a,share)
            if(attached&&!a.stopped)plate.exchange(a)
            a.last=voltage*.42*Math.min(1,(a.age+i-offset+1)/32)+a.residue
            a.residue*=.965
            if(right){
              a.l+=a.dl;a.r+=a.dr
              out[i]+=a.last*a.l
              right[i]+=a.last*a.r
            }else out[i]+=a.last
          }
          if(attached){
            const wet=plate.mix+(plate.nextMix-plate.mix)*(i-offset+1)/len
            const body=plate.step()*Math.sqrt(wet),dry=Math.sqrt(1-wet)
            out[i]=out[i]*dry+body*bodyL
            if(right)right[i]=right[i]*dry+body*bodyR
          }
        }
        if(attached)plate.mix=plate.nextMix
        for(const a of this.strings){
          if(!a.live)continue
          a.age+=len
          if(a.stopped){
            a.stopAge+=len
            if(a.stopAge>=this.rate*.12){a.live=false;a.id=null;a.last=0}
          }
          if(a.id===null){
            a.release+=len
            if(a.release>this.rate*(a.releaseRate===155?.12:.32)){a.live=false;a.last=0}
          }
        }
        this.share=next
        for(let i=offset;i<offset+len;i++){
          const level=(gain+gainStep*(i-offset+1))*.01
          out[i]=.94*Math.tanh(out[i]*1.2)*level
          if(right)right[i]=.94*Math.tanh(right[i]*1.2)*level
        }
        this.advanceMods(len)
        offset+=len
        this.clock+=len
        if(song)this.frame+=len
      }
    }
    snapshot(){
      const modulation={}
      for(const {key} of this.oscillators)modulation[key]=key==='point'?this.p.point:this.target[key]
      return {running:!!this.song,progress:this.song?this.frame/this.song.frames:0,
        modulation,plate:this.plate.snapshot(this.p.spread),
        nextStroke:this.nextStroke(),cue:this.cue,lastStroke:this.lastStroke,
        recent:this.recent,dropped:this.dropped,position:this.mapper.position,strum:this.lastGroup,
        pans:this.strings.map(a=>stringPan(a.i,this.p.pan,this.p.width)),
        open:this.mapper.open.slice(),strings:this.strings.map(a=>{
          if(!a.live)return null
          const levels=Array.from(a.q.subarray(0,count),(q,j)=>Math.hypot(q,a.v[j]))
          const sides=[],beatHz=[]
          let fastestBeat=0
          for(let j=first;j<end;j++){
            if(j>=a.paired){sides.push(0);beatHz.push(0);continue}
            const b=partner(j),mix=this.share
            sides.push(mix*Math.hypot(a.q[b],a.v[b]))
            // Angle between the two rotations gives their current frequency
            // gap, including live changes in spacing, stiffness and pitch.
            beatHz.push(Math.atan2(a.s[b]*a.c[j]-a.c[b]*a.s[j],
              a.c[b]*a.c[j]+a.s[b]*a.s[j])*this.rate/tau)
            if(a.sensor[b]&&sides[j-first]>1e-6)fastestBeat=Math.max(fastestBeat,beatHz[j-first])
            levels[j]=Math.hypot((1-mix)*a.q[j]+mix*a.q[b],(1-mix)*a.v[j]+mix*a.v[b])
          }
          return {pitch:a.pitch,fret:a.fret,age:a.age/this.rate,held:a.id!==null,
            point:a.point,force:a.force,direction:a.direction,attack:a.attack,focus:a.focus,feed:a.drive,serial:a.serial,
            contact:a.contact,stopped:a.stopped,levels,sides,beatHz,fastestBeat,level:Math.hypot(...levels)}
        })}
    }
  }
  return {Instrument,Mapper,tuning,ranges,modValue,mountX}
}
