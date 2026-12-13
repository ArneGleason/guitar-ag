// Standalone browser backend. The editor only sends commands and reads snapshots.
function sixStringModel(){
  const tuning=[40,45,50,55,59,64], tau=2*Math.PI
  const limit=(x,a,b)=>Math.max(a,Math.min(b,x))
  const smooth=x=>{x=limit(x,0,1);return x*x*(3-2*x)}
  const count=32
  // Mirror FretboardMapper's position memory, register preference and
  // open bass bias. Search joint voicings for simultaneous attacks.
  class Mapper{
    constructor(){this.open=tuning.slice();this.position=2}
    assign(notes,held){
      for(const n of notes)if(n.pitch<this.open[0])this.open[0]=n.pitch
      const choices=notes.map(n=>{
        const candidates=[]
        for(let i=0;i<6;i++){
          const fret=n.pitch-this.open[i]
          if(fret<0||fret>24||n.pin!=null&&n.pin!==i)continue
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
      q:new Float64Array(count),v:new Float64Array(count),s:new Float64Array(count),
      c:new Float64Array(count),sensor:new Float64Array(count),residue:0,last:0,
      control:0,focus:1,drive:0}
  }

  class Instrument{
    constructor(rate,patch){
      this.rate=rate
      this.strings=tuning.map((_,i)=>string(i))
      this.mapper=new Mapper()
      this.p={...patch}
      this.target={...patch}
      this.frame=0
      this.song=null
      this.dropped=0
      this.recent=-1
      this.serial=0
    }
    strike(n,f){
      const a=this.strings[f.i],p=this.target
      const carry=a.live&&a.pitch===n.pitch&&a.fret===f.fret
      if(!carry){
        a.q.fill(0);a.v.fill(0)
        a.residue=a.last
      }
      a.pitch=n.pitch;a.fret=f.fret;a.id=n.id;a.live=true;a.age=0;a.release=0
      a.attack=p.source;a.point=p.position/100;a.force=n.velocity*p.force/80
      a.control=0;a.serial=++this.serial
      this.recent=f.i
      const hammer=p.source==='Strike'
      const width=(hammer?.032:.012)+(100-p.edge)*.0006
      let energy=0
      for(let j=0;j<count;j++){
        const k=j+1
        const contact=Math.sin(Math.PI*k*a.point)*Math.exp(-.5*(width*k)**2)
        // A pluck begins displaced. A hammer delivers a velocity impulse
        // across a finite part of the string. q is frequency-scaled.
        if(hammer)a.v[j]+=.37*contact*a.force/Math.sqrt(k)
        else a.q[j]+=.56*contact*a.force/k
        energy+=a.q[j]**2+a.v[j]**2
      }
      const scale=Math.min(1,Math.sqrt(.65/Math.max(energy,1e-15)))
      for(let j=0;j<count;j++){a.q[j]*=scale;a.v[j]*=scale}
      a.reference=Math.max(.00001,energy*scale*scale)
    }
    message(m){
      if(m.type==='patch'){Object.assign(this.target,m.value);return}
      if(m.type==='off'){
        for(const a of this.strings)if(a.id===m.id){a.id=null;a.release=0}
        return
      }
      if(m.type==='on'){
        const frets=this.mapper.assign(m.notes,this.strings.map(a=>a.id!=null))
        frets.forEach((f,j)=>{if(f)this.strike(m.notes[j],f);else this.dropped++})
        return
      }
      if(m.type==='start'||m.type==='stop'){
        this.song=null;this.frame=0;this.cursor=0;this.mapper=new Mapper()
        this.dropped=0;this.recent=-1
        for(const a of this.strings){
          a.id=null;a.control=0;a.release=0
          if(a.live)a.releaseRate=155
        }
        if(m.type==='start')this.song=m.song
      }
    }
    update(a){
      const p=this.p,dt=1/this.rate,t=a.age*dt
      const fret=a.fret
      const offset=[-.0042,.0037,-.0032,.0028,-.0024,.0022][a.i]*(p.intonation/100)**1.15
      const length=2**(-fret/12)
      const sharp=[38,32,26,18,14,11][a.i]*(p.pressure/100)**1.05*(fret/24)**.72
      const base=440*2**((a.pitch-69+sharp/100)/12)*length*(1+offset)/(length+offset)
      const stiff=.000003*600**(p.stiffness/100)/length**2
      const centre=p.path==='Climb'?1+(p.focus-1)*smooth((t-.32)/3.6):p.focus
      const drive=a.id===null||p.path==='Off'?0:p.feed/100*smooth((t-.04)/.32)
      a.focus=centre;a.drive=drive
      const ring=.12*200**(p.ring/100)
      const stop=a.id===null?(a.releaseRate||36)*smooth((a.release*dt+.003)/.024):0
      for(let j=0;j<count;j++){
        const k=j+1
        const hz=base*k*Math.sqrt((1+stiff*k*k)/(1+stiff))
        const loss=6.91/ring+.0003*(1+p.loss*.18)*k*k+.002*p.loss*j
        const weight=Math.exp(-((k-centre)**2)/.42)+.075/k**1.8
        const goal=a.reference*.30*weight
        const e=a.q[j]**2+a.v[j]**2
        // The string's own energy throttles drive. Never inject a new
        // oscillator to make a harmonic emerge from silence.
        const feedback=drive*(Math.min(loss,9)+4.5*(goal-e)/(goal+e+1e-20))
        const decay=Math.exp((-loss-stop+feedback)*dt)
        const angle=tau*hz*dt
        a.c[j]=Math.cos(angle)*decay;a.s[j]=Math.sin(angle)*decay
        a.sensor[j]=Math.sin(.21*Math.PI*k)*(1-smooth((hz*dt-.37)/.09))
      }
    }
    render(out){
      let offset=0
      while(offset<out.length){
        const song=this.song
        if(song){
          if(this.frame>=song.frames){this.frame=0;this.cursor=0}
          while(this.cursor<song.events.length&&song.events[this.cursor].at<=this.frame)
            this.message(song.events[this.cursor++])
        }
        let len=Math.min(128,out.length-offset)
        if(song)len=Math.min(len,song.frames-this.frame,(song.events[this.cursor]?.at??song.frames)-this.frame)
        const slide=1-Math.exp(-len/(.023*this.rate))
        for(const key of ['ring','loss','feed','focus','stiffness','intonation','pressure'])
          this.p[key]+=(this.target[key]-this.p[key])*slide
        this.p.path=this.target.path
        out.fill(0,offset,offset+len)
        for(const a of this.strings){
          if(!a.live)continue
          if(a.id!==null)a.releaseRate=0
          this.update(a)
          const {q,v,c,s,sensor}=a
          for(let i=offset;i<offset+len;i++){
            let voltage=0
            for(let j=0;j<count;j++){
              const x=q[j],y=v[j]
              q[j]=c[j]*x+s[j]*y
              v[j]=c[j]*y-s[j]*x
              voltage+=v[j]*sensor[j]
            }
            a.last=voltage*.42*Math.min(1,(a.age+i-offset+1)/32)+a.residue
            a.residue*=.965
            out[i]+=a.last
          }
          a.age+=len
          if(a.id===null){
            a.release+=len
            if(a.release>this.rate*.32){a.live=false;a.last=0}
          }
        }
        for(let i=offset;i<offset+len;i++)out[i]=.94*Math.tanh(out[i]*1.2)
        offset+=len
        if(song)this.frame+=len
      }
    }
    snapshot(){
      return {running:!!this.song,progress:this.song?this.frame/this.song.frames:0,
        recent:this.recent,dropped:this.dropped,position:this.mapper.position,
        open:this.mapper.open.slice(),strings:this.strings.map(a=>{
          if(!a.live)return null
          const levels=Array.from(a.q,(q,j)=>Math.hypot(q,a.v[j]))
          return {pitch:a.pitch,fret:a.fret,age:a.age/this.rate,held:a.id!==null,
            point:a.point,force:a.force,attack:a.attack,focus:a.focus,feed:a.drive,serial:a.serial,
            levels,level:Math.hypot(...levels)}
        })}
    }
  }
  return {Instrument,Mapper,tuning}
}
