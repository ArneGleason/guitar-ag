// Browser-only contact study. Render the written fret directly, without PCM.
// Same saddle error and pressure scales as StringVoice.cpp, low E first.
function setupRatio(index,fret,p){
  if(fret<=0)return 1
  const offset=[-.0042,.0037,-.0032,.0028,-.0024,.0022][index]*(p.intonation/100)**1.15
  const length=2**(-fret/12)
  const sharp=[38,32,26,18,14,11][index]*(p.pressure/100)**1.05*(fret/24)**.72
  return length*(1+offset)/(length+offset)*2**(sharp/1200)
}

// Approximate bridge compliance on the diagonal of each axis. Use the
// fretted length, mass, stiffness, pickup geometry and losses of physics.py.
// q = modal displacement times nominal angular frequency, v = velocity.
// Rotating this pair preserves the undamped energy and the incoming phase.
function makeString(n,p,rate,mute){
  const i=n.index,fret=n.pitch-tuning[i],scale=2**(fret/12),length=.648/scale
  const tension=[73,76,72,67,62,59][i]
  const stiffness=[.000105,.000080,.000060,.000045,.000030,.000020][i]*scale*scale
  const loss=[.21,.28,.38,.52,.68,.95][i]
  const hz=440*2**((n.pitch-69)/12)
  const mass=tension/(2*length*hz)**2*length/2
  const split=p.bypass?0:.22*p.depth/100
  const poles=[]
  for(let k=1;k<=Math.min(60,11500/hz);k++){
    const side=k>=4&&k<=16?split:0
    const angle=Math.PI*k*scale
    const sensor=Math.sin(.06*angle)*Math.cos(.023*angle)*Math.sin(.018*angle)/(.018*angle)
    const reaction=tension*Math.PI*k/length/Math.sqrt(mass)
    const omega2=(2*Math.PI*hz*k)**2*(1+stiffness*k*k)/(1+stiffness)
    // A finite palm patch near the bridge. Average sin² over its
    // footprint so touching a node cannot leave a bright partial forever.
    const patch=.040*angle
    const palm=.5*(1-Math.cos(.074*angle)*Math.sin(patch)/patch)
    for(const axis of [0,1]){
      const drag=loss*(axis?.54:1)+.022*k+.0018*k*k+mute*.01*(6+85*palm)
      const support=reaction**2/(axis?680000:180000)
      function add(share,ratio){
        const omega=Math.sqrt(omega2*ratio**2-support*share)
        const projection=Math.sqrt(share/mass)
        poles.push({omega,drag,axis,projection,angle,k,weight:Math.sqrt(share),
          sense:projection*sensor*(axis?.32:1),
          // Modal loss at a soft finger touching inside the speaking length.
          stop:55+125*Math.sin(.093*Math.PI*k)**2+Math.min(160,4*k)})
      }
      add(1-side,1)
      if(side)add(side,1.0035+.00025*k)
    }
  }
  const size=poles.length,vector=()=>new Float64Array(size)
  return {length,poles,size,q:vector(),v:vector(),drive:vector(),read:vector(),sense:vector(),
    c:vector(),s:vector(),ratio:setupRatio(i,fret,p),rate}
}

// Change the speaking length without picking again. Project the surviving
// part of the old string onto the new sine basis using the integral of
// sin(a*x)*sin(b*x) over the shared length. A freed segment starts at rest.
function changeFret(old,next,n){
  const overlap=Math.min(old.length,next.length)
  const norm=overlap/Math.sqrt(old.length*next.length)
  const sinc=x=>Math.abs(x)<1e-8?1:Math.sin(x)/x
  let before=0,after=0
  for(let j=0;j<old.size;j++)before+=old.q[j]**2+old.v[j]**2
  for(let i=0;i<next.size;i++){
    const m=next.poles[i],a=Math.PI*m.k*overlap/next.length
    for(let j=0;j<old.size;j++){
      const h=old.poles[j]
      if(h.axis!==m.axis)continue
      const b=Math.PI*h.k*overlap/old.length
      const share=norm*m.weight*h.weight*(sinc(a-b)-sinc(a+b))
      next.q[i]+=share*old.q[j]*m.omega/h.omega
      next.v[i]+=share*old.v[j]
    }
    // Finite fingertip width suppresses the sharp corner at the new fret.
    const soft=1/(1+(m.omega/17500)**2)
    next.q[i]*=soft
    next.v[i]*=soft
    after+=next.q[i]**2+next.v[i]**2
  }
  const retained=.91*Math.min(1,Math.sqrt(before/Math.max(1e-30,after)))
  const hammer=n.slur==='hammer'
  for(let i=0;i<next.size;i++){
    const m=next.poles[i]
    next.q[i]*=retained
    next.v[i]*=retained
    // Hammer impact adds velocity. A small sideways pull adds displacement.
    const axis=hammer?(m.axis?.27:1):(m.axis?-.86:.52)
    const finger=m.projection*axis*Math.sin(Math.PI*m.k*(hammer?.94:.86))*n.touch*n.v/100
    if(hammer)next.v[i]+=.000145*finger*Math.sqrt(next.length/.648)/(1+(m.omega/11000)**2)**1.65
    else next.q[i]+=.51*finger/m.omega
  }
  next.level=old.level
  next.last=old.last
}

function rotation(state,speed,steps,stop){
  const {poles,c,s,rate}=state,dt=1/(rate*steps)
  for(let k=0;k<poles.length;k++){
    const m=poles[k], angle=dt*m.omega*speed
    const decay=Math.exp(-dt*(m.drag+stop*m.stop))
    c[k]=Math.cos(angle)*decay
    s[k]=Math.sin(angle)*decay
  }
}

function soundStroke(state,n,p,out,step,settings){
  const {poles,size,q,v,c,s,drive,read,sense,ratio,rate}=state
  const {gain,bite,width,lift,decay}=settings
  const {first,stop,curve}=n
  const ms=rate/1000, angle=(n.up?-38:53)*Math.PI/180
  const strength=bound(n.v*.01*n.touch*n.strength*(n.count>1?.89:1),0,2)
  const speed=(n.up?.89:1.02)*(.53+.47*strength)
  const slip=.00060*strength,edge=.00016*2**(-bite/12)
  const position=.14+(n.up?.002:-.002)
  let surface=0
  for(let k=0;k<size;k++){
    const m=poles[k]
    drive[k]=Math.sin(position*m.angle)*m.projection*(m.axis?Math.sin(angle):Math.cos(angle))
    read[k]=drive[k]/m.omega
    sense[k]=m.sense
    surface+=read[k]*q[k]
  }
  // Follow a finite, yielding pick until the string slips free. Start
  // slightly clear of the actual string. A retreating string can escape.
  let hand=surface-.00018,slipping=false,edgeAt=0,contact=!n.slur&&strength>0
  let segment=0,oldSteps=0,oldStop=-1,oldSpeed=-1
  const release=Math.min((stop-first)*.46,(n.pitch===tuning[n.index]?51:37)*ms+lift*ms)
  const smooth=Math.min(7*ms,release*.3)
  for(let i=first;i<stop;){
    const age=i-first,remaining=stop-i
    const time=n.start+age/step
    while(segment+1<curve.length && curve[segment+1][0]<=time)segment++
    let semitones=0
    if(curve.length && time>=curve[segment][0]){
      const [at,st]=curve[segment],next=curve[segment+1]
      semitones=next?st+(next[1]-st)*(time-at)/(next[0]-at):st
    }
    const pitch=ratio*2**(semitones/12)
    const damp=n.ring?0:bound(1-remaining/release,0,1)
    const steps=contact?4:1
    if(steps!==oldSteps||damp!==oldStop||pitch!==oldSpeed){
      rotation(state,pitch,steps,damp*damp)
      oldSteps=steps;oldStop=damp;oldSpeed=pitch
    }
    const limit=Math.min(stop,i+(contact?1:48))
    for(;i<limit;i++){
      let voltage=0
      for(let sub=0;sub<steps;sub++){
        let impulse=0
        if(contact){
          let x=0
          for(let k=0;k<size;k++)x+=q[k]*read[k]
          hand+=speed/(4*rate)
          let flex=hand-x
          if(!slipping&&flex>=slip){edgeAt=hand;slipping=true}
          if(slipping)flex-=slip*((hand-edgeAt)/edge)**2
          if((slipping&&flex<=0)||i-first>12*ms)contact=false
          else impulse=900*Math.max(0,flex)/(4*rate)
        }
        for(let k=0;k<size;k++){
          const a=q[k],b=v[k]+drive[k]*impulse
          q[k]=c[k]*a+s[k]*b
          v[k]=c[k]*b-s[k]*a
          voltage+=v[k]*sense[k]
        }
      }
      const t=(i-first)/ms
      const end=n.ring?1:Math.min(1,(stop-i-1)/smooth)
      const attack=n.slur?1:1+(db(bite*.65)-1)*Math.max(0,1-t/width)**2
      const level=gain*attack*db(-decay*Math.min(t*.001,1.4))
      // Never gate a ringing string when the next pick touches it.
      const mix=n.carry?Math.min(1,(i-first)/(ms*6)):1
      const applied=mix*level+(1-mix)*(state.level??level)
      const join=n.slur?Math.min(1,t/1.5):1
      const value=(state.last??0)*(1-join)+voltage/steps*end*applied*join
      out[i]+=value
      if(i===stop-1){state.level=applied;state.last=value}
    }
  }
}

function renderStrings(out,notes,p,name,step,rate,bank){
  const [bite,width,brush,contrast]=p.trims[1].map((_,i)=>effective(p,1,i))
  const [bass,treble,mute,lift]=p.trims[2].map((_,i)=>effective(p,2,i))
  const strings=[]
  // Fixed neutral-patch level trims, independent of hand and tone edits.
  const trim=name==='Second Touch'?(p.motion===1?1.38:1.10):name==='Half a Beat'?1.72:1.26
  for(const n of notes){
    const i=n.index
    if(n.slur){
      const next=makeString(n,p,rate,mute)
      changeFret(strings[i],next,n)
      strings[i]=next
    }else if(!n.carry)strings[i]=makeString(n,p,rate,mute)
    const gain=.305*trim*(demoTrim[name]??1)*bank[i][0].balance[p.pickup]*
      db(effective(p,0,i)+(n.count>1?brush:0)+(n.v-90)*contrast*.0018)
    soundStroke(strings[i],n,p,out,step,{gain,bite,width,lift,decay:bass+(treble-bass)*i/5})
  }
  return headroom(out)
}
