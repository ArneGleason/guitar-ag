// Single-string proof. Reuse the Gen 2 contact solve, then act on the
// resulting displacement and velocity. No PCM source or second note-on.
const tuning=[40,45,50,55,59,64]
const bound=(v,min,max)=>Math.max(min,Math.min(max,v))
const db=v=>10**(v/20)
const materials={
  Fibre:{loss:2.4,high:.09,stiffness:.16},
  Wire:{loss:1,high:.008,stiffness:1},
  Glass:{loss:.62,high:0,stiffness:15}
}
const rate=44100, duration=8, block=147, bins=12
const smooth=x=>{x=bound(x,0,1);return x*x*(3-2*x)}

function study(material,mode){
  const recipe=materials[material]
  const n={index:2,pitch:57,first:0,stop:15*block,start:0,ring:true,
    v:94,touch:1,strength:1,count:1,curve:[]}
  const p={depth:10,intonation:0,pressure:0}
  const state=makeString(n,p,rate,0)
  const {poles,q,v,sense,c,s,size}=state
  // Scale the stiffness term around a fixed A3. The names describe
  // invented materials rather than measured properties of actual strings.
  const stiffness=.00006*2**(7/6)
  for(const m of poles){
    const b=stiffness*recipe.stiffness
    m.omega*=Math.sqrt((1+b*m.k**2)*(1+stiffness)/((1+b)*(1+stiffness*m.k**2)))
    m.drag=m.drag*recipe.loss+recipe.high*m.k**1.5
    if(m.omega>2*Math.PI*15500)m.sense=0
  }
  const pcm=new Float32Array(rate*duration)
  const trace=new Float32Array(pcm.length/block*bins)
  const gain=.32
  soundStroke(state,n,p,pcm,rate/8,{gain,bite:0,width:40,lift:0,decay:0})
  const energy=()=>q.reduce((total,x,j)=>total+x*x+v[j]*v[j],0)
  const initial=energy()
  const target=new Float64Array(size)
  // Compare at the same pickup gain. Reserve energy for both axes.
  // A mode can be sustained only if it is already moving. The feedback
  // changes its damping, with a soft ceiling on each mode's energy.
  for(let frame=n.stop;frame<pcm.length;frame+=block){
    const t=frame/rate, pos=frame/block*bins
    const focus=1+smooth((t-1.35)/1.55)+smooth((t-3.35)/1.55)
    const drive=mode==='Pluck'?0:smooth((t-.4)/.6)*(1-smooth((t-6)/.55))
    const lift=smooth((t-6.55)/.8)
    let total=0
    for(let j=0;j<size;j++){
      const m=poles[j]
      const weight=mode==='Climb'?
        Math.exp(-((m.k-focus)**2)/.32)+.035/m.k**2:
        1/m.k**1.8
      target[j]=weight*m.weight*m.weight*(m.axis?.45:.55)
      total+=target[j]
    }
    for(let j=0;j<size;j++){
      const m=poles[j],e=q[j]**2+v[j]**2
      const goal=initial*.48*target[j]/total
      const response=(goal-e)/(goal+e+1e-24)
      const feed=drive*(Math.min(m.drag,4)+3.5*response)
      const drag=m.drag-feed+lift*13
      const angle=m.omega/rate, decay=Math.exp(-drag/rate)
      c[j]=Math.cos(angle)*decay
      s[j]=Math.sin(angle)*decay
      if(m.k<=bins)trace[pos+m.k-1]+=e/initial
    }
    for(let i=frame;i<frame+block;i++){
      let voltage=0
      for(let j=0;j<size;j++){
        const a=q[j],b=v[j]
        q[j]=c[j]*a+s[j]*b
        v[j]=c[j]*b-s[j]*a
        voltage+=v[j]*sense[j]
      }
      pcm[i]=gain*voltage
    }
  }
  return {pcm,trace}
}
