// Draw measured amplitudes at illustrative speeds. Audio runs at full speed.
;(()=>{
  const dialog=$('theory'),timeline=$('lessonTime'),chapters=theoryLessons()
  const g=$('illustration').getContext('2d')
  const mint='#88efd3',gold='#ffb46c',pink='#ff92a7',lilac='#cdabff',fog='#99b5b8',ink='#10191b'
  const pi=Math.PI
  g.setTransform(2,0,0,2,0,0)
  const background=g.createRadialGradient(320,80,10,320,80,370)
  background.addColorStop(0,'#193033');background.addColorStop(1,'#10171b')
  function label(s,x,y,color=fog,align='left',size=12){
    g.font='600 '+size+'px Consolas,monospace';g.textAlign=align
    g.fillStyle=color;g.fillText(s,x,y)
  }
  function dot(x,y,r,color){
    g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,pi*2);g.fill()
  }
  function trace(color,width,points,xy){
    g.beginPath()
    for(let i=0;i<=points;i++)g.lineTo(...xy(i/points))
    g.lineWidth=width;g.strokeStyle=color;g.stroke()
  }
  function line(x,y,x2,y2,color,w=1){
    trace(color,w,1,t=>t?[x2,y2]:[x,y])
  }
  function vibration(a,start,end,y,height){
    if(!a)return
    const modes=a.levels.slice(0,12).map((amp,i)=>amp*Math.cos(6*a.age*(i+1)))
    for(const lag of [1,.5,0]){
      trace(lag?mint+'35':mint,lag?1:2,160,x=>{
        let v=0
        for(let i=0;i<modes.length;i++)v+=modes[i]*Math.sin(pi*(i+1)*x)
        return [start+x*(end-start),y+height*Math.tanh(3*v)*(1-.5*lag)]
      })
    }
  }
  function fretboard(v,t,stereo){
    const fret=i=>76+1110*(1-2**(-i/12))
    for(let j=0;j<=10;j++){
      line(fret(j),33,fret(j),204,j?'#506467':fog,j?1.5:4)
      if([3,5,7,9].includes(j))dot((fret(j)+fret(j-1))/2,118,5,'#41585a')
      if(j)label(j,(fret(j)+fret(j-1))/2,22,fog,'center')
    }
    for(let i=0;i<6;i++){
      const y=196-i*31,a=v.strings[i],x=a?.fret?(fret(a.fret)+fret(a.fret-1))/2:55
      label(note(v.open[i]),13,y+4)
      line(37,y,617,y,'#637879',2.5-.3*i)
      if(!a)continue
      vibration(a,x,617,y,9)
      dot(x,y,13+10*Math.exp(-a.age*6),gold+'44')
      dot(x,y,12,a.held?gold:fog)
      label(note(a.pitch),x,y+4,ink,'center',11)
      if(a.age<.24)dot(560,y,7*(1-a.age/.24),gold)
    }
    if(stereo){
      label('L',20,228);label('R',620,228,fog,'right')
      line(54,224,586,224,'#728789')
      v.pans.forEach((pan,i)=>dot(320+266*pan,224,v.strings[i]?7:3,v.strings[i]?mint:fog))
    }else{
      label('OPEN',38,228)
      label(v.lastStroke?v.lastStroke.toUpperCase()+'STROKE':'',613,228,gold,'right')
    }
  }
  function touch(a,p){
    const x=114+490*p.point/100,active=a?.contact>0
    for(let k=1;k<=3;k++){
      const y=58+(k-1)*70,amp=27*Math.tanh(12*(a?.levels[k-1]||0))
      label(['1×  ROOT','2×  OCTAVE','3×  + FIFTH'][k-1],14,y+4,amp>1?mint:fog)
      line(114,y,604,y,'#536568')
      for(const sign of [-1,1])
        trace('#456866',1,120,u=>[114+490*u,y+sign*amp*Math.sin(k*pi*u)])
      trace(mint,2.3,140,u=>[114+490*u,y+amp*Math.cos(k*4*(a?.age||0))*Math.sin(k*pi*u)])
      for(let i=0;i<=k;i++)dot(114+490*i/k,y,3.5,mint)
    }
    if(p.point){
      line(x,26,x,227,active?pink:pink+'77',2)
      dot(x,26,active?9:5,pink)
      label(active?'TOUCH':'LIFTED',x+14,28,pink)
    }
  }
  function stringView(a,v,s,t){
    const p=s.patch,paired=s.figure==='sides',drive=s.figure==='drive'
    const pick=v.modulation.position??p.position??presets[0].position
    const x=34+5.72*pick,focus=Math.round(a?.focus||1)
    line(34,79,606,79,'#688788')
    vibration(a,34,606,79,46)
    for(const end of [34,606])dot(end,79,4,fog)
    if(s.figure==='pick'){
      const y=51+26*Math.exp(-18*(a?.age??1))
      line(x,33,x,y,gold,2);dot(x,y,p.source==='Strike'?9:5,gold)
      label((a?.attack||p.source||'Pluck').toUpperCase()+'  '+Math.round(pick)+'%',x,22,gold,'center')
      if(a)dot(34+a.point*572,79,4,gold)
      if(v.modulation.point!=null){
        const finger=34+5.72*v.modulation.point
        const pressed=a?.contact>.01
        const tip=pressed?79:108
        if(pressed)dot(finger,tip,16,pink+'44')
        line(finger,tip,finger,120,pink,2)
        dot(finger,tip,pressed?8:5,pink)
        label(pressed?'TOUCH':'LIFTED',finger,134,pink,'center')
        label('DELAY  '+p.delay+' ms',605,22,pink,'right')
      }else if(a)label(a.direction.toUpperCase()+'  ×'+a.force.toFixed(2),605,22,gold,'right')
    }else if(drive){
      label((p.path||'Decay').toUpperCase(),30,24,mint)
      if(p.path){
        const arc=u=>[541-442*u,79-51*Math.sin(pi*u)]
        trace(gold+'88',2,70,arc)
        if(a?.feed)for(let i=0;i<4;i++)dot(...arc((t*.6+i/4)%1),4*a.feed,gold)
        label('FOCUS  '+focus+'×',607,24,gold,'right')
      }
    }else{
      label(paired?'COMBINED MOTION':p.material.toUpperCase(),30,24,mint)
      if(paired){
        if(a?.fastestBeat)label('FASTEST  '+a.fastestBeat.toFixed(1)+' Hz',320,24,lilac,'center')
        label('SIDE MODES  '+p.sideModes+'%',609,24,lilac,'right')
      }
      else label('UPPER LOSS  '+p.loss+'%',609,24,gold,'right')
    }
    label('PARTIALS',29,134)
    for(let j=0;j<16;j++){
      const bx=47+36.4*j
      const bar=(dx,level,c)=>{
        const height=66*Math.tanh(6*Math.max(0,level)**.8)
        g.fillStyle=c;g.fillRect(bx+dx,209-height,paired?10:18,height+1)
      }
      const color=drive&&p.path&&focus===j+1?gold:mint
      bar(paired?-11:-9,a?.levels[j]||0,color)
      if(paired&&j>=3)bar(2,a?.sides[j-3]||0,lilac)
      label(j+1,bx,228,fog,'center')
    }
  }
  function body(v,p,t){
    const plate=v.plate,separate=p.body==='Separate'
    const color=p.substance===0?gold:p.substance===50?lilac:mint
    label(separate?'6 PLATES':'1 PLATE',20,23,color)
    label('LOWEST MODE  '+Math.round(plate.low)+' Hz',619,23,fog,'right')
    // Project the plate's six by four bending modes onto a wire mesh.
    for(let i=0;i<(separate?6:1);i++){
      const cx=separate?113+(i%3)*207:320,cy=separate?80+Math.floor(i/3)*99:129
      const width=separate?140:442,height=separate?54:135
      const modes=plate.amplitudes.slice(i*24,i*24+24).map((a,j)=>a*Math.cos((3+j*.74)*t))
      function project(x,y){
        let z=0
        for(let n=0;n<4;n++){
          let row=0
          for(let m=0;m<6;m++)row+=modes[n*6+m]*Math.sin(pi*(m+1)*x)
          z+=row*Math.sin(pi*(n+1)*y)
        }
        return [cx+width*(x-.5)+height*.72*(.5-y),cy+height*(y-.5)-height*.31*Math.tanh(7*z)]
      }
      const rows=separate?10:20
      for(let j=0;j<=rows;j++)trace(color+'ac',1,40,x=>project(x,j/rows))
      for(let j=0;j<=rows*2;j++)trace(color+'65',1,20,y=>project(j/(rows*2),y))
      for(let k=0;k<6;k++)if(!separate||k===i){
        const [x,y]=project(mountX(k,plate.spread),.39)
        const radius=5+7*Math.tanh(plate.levels[k]*6)
        line(x,y,x,y-height*.47,'#ffe1aa88',1.5)
        dot(x,y,radius,ink);dot(x,y,radius-1,'#ffe1aa')
      }
    }
    if(!separate)label('MOUNT SPREAD  '+p.spread+'%',320,226,color,'center')
  }
  function illustrate(v,s,t){
    g.fillStyle=background;g.fillRect(0,0,640,240)
    for(let x=0;x<640;x+=20)line(x,0,x,240,'#90cfcc0b')
    for(let y=0;y<240;y+=20)line(0,y,640,y,'#90cfcc0b')
    if(!v)return
    const a=v.strings[v.recent]
    if(s.figure==='neck'||s.figure==='stereo')fretboard(v,t,s.figure==='stereo')
    else if(s.figure==='touch')touch(a,s.patch)
    else if(s.figure==='plate')body(v,s.patch,t)
    else stringView(a,v,s,t)
  }

  // Render away from the live worklet. Each chapter owns a separate score,
  // patch and clock. The guide never sends events to the player's instrument.
  const workerCode=[sixStringModel,renderLesson].map(fn=>fn.toString()).join('\n')+
    '\nself.onmessage=({data})=>{const r=renderLesson(data.scenes,data.patch);self.postMessage(r,[r.left.buffer,r.right.buffer])}'
  let ctx,track,source,gain,worker,frame,chapter,scenes,scene,seconds,duration,started
  let playing=false,sound=true,buffer
  const now=()=>ctx?ctx.currentTime:performance.now()/1000
  const volume=()=>sound?Number($('volume').value)*.007:0
  const clock=n=>'0:'+String(Math.floor(n)).padStart(2,'0')
  function button(parent,text,click){
    const b=document.createElement('button')
    b.textContent=text;b.onclick=click;$(parent).append(b)
    return b
  }
  function highlight(parent,index){
    Array.from($(parent).children).forEach((el,i)=>el.setAttribute('aria-current',i===index))
  }
  function update(){
    const i=Math.min(scenes.length-1,Math.floor(seconds/5))
    if(i!==scene){
      scene=i
      const s=scenes[i]
      $('lessonTitle').textContent=s.title
      $('lessonText').textContent=s.caption
      $('illustration').setAttribute('aria-label',s.title)
      highlight('scenes',i)
    }
    const n=track&&Math.min(track.views.length-1,Math.floor(seconds*track.fps))
    illustrate(track?.views[n],scenes[i],seconds-i*5)
    timeline.value=seconds
    $('lessonClock').textContent=clock(seconds)+' / '+clock(duration)
    if(!track)label('Rendering the strings…',320,126,mint,'center',16)
  }
  function controls(){
    const done=seconds>=duration
    $('lessonPlay').textContent=playing?'Ⅱ':done?'↻':'▶'
    $('lessonPlay').setAttribute('aria-label',(playing?'Pause':done?'Replay':'Play')+' guide')
    $('lessonSound').textContent=!ctx?'Visual only':!sound?'Sound off':+$('volume').value?'Sound on':'Output 0'
    $('lessonSound').disabled=!ctx||!+$('volume').value
    $('lessonSound').setAttribute('aria-pressed',!!ctx&&volume()>0)
  }
  function stop(){
    cancelAnimationFrame(frame)
    if(source){
      const t=ctx.currentTime
      gain.gain.cancelScheduledValues(t)
      gain.gain.setTargetAtTime(0,t,.004)
      source.stop(t+.025);source=null
    }
    playing=false
  }
  function tick(){
    seconds=Math.min(duration,Math.max(0,now()-started))
    update()
    if(seconds>=duration){stop();controls()}
    else frame=requestAnimationFrame(tick)
  }
  function seek(time,play){
    stop()
    seconds=time
    playing=play&&seconds<duration
    controls()
    if(!playing||!track){update();return}
    if(ctx){
      if(ctx.state==='suspended')ctx.resume()
      source=ctx.createBufferSource();source.buffer=buffer
      gain=ctx.createGain()
      gain.gain.value=0
      gain.gain.setTargetAtTime(volume(),now(),.004)
      source.connect(gain).connect(ctx.destination)
      source.start(0,seconds)
    }
    started=now()-seconds
    tick()
  }
  function load(index){
    stop();worker?.terminate()
    chapter=index;scenes=chapters[index][1];duration=scenes.length*5
    scene=-1;track=null;buffer=null
    timeline.max=duration
    $('figIndex').textContent=String(index).padStart(2,'0')+'  /  '+chapters[index][0].toUpperCase()
    $('lessonNext').textContent=index===chapters.length-1?'Overview':'Next →'
    highlight('lessons',index)
    const active=$('lessons').children[index]
    if($('lessons').scrollWidth>$('lessons').clientWidth)
      $('lessons').scrollLeft=active.offsetLeft-$('lessons').clientWidth/2+active.offsetWidth/2
    $('scenes').replaceChildren()
    scenes.forEach((s,i)=>button('scenes',s.tag,()=>seek(i*5,true)))
    seek(0,true)
    const url=URL.createObjectURL(new Blob([workerCode],{type:'text/javascript'}))
    const job=worker=new Worker(url)
    URL.revokeObjectURL(url)
    job.onmessage=({data})=>{
      if(job!==worker||!dialog.open)return
      job.terminate();worker=null
      track=data
      if(ctx){
        buffer=ctx.createBuffer(2,data.left.length,data.rate)
        buffer.copyToChannel(data.left,0);buffer.copyToChannel(data.right,1)
      }
      seek(seconds,playing)
    }
    job.onerror=()=>{
      if(job!==worker)return
      job.terminate();worker=null;stop();controls()
      $('lessonText').textContent='Could not render this chapter. Select its name to try again.'
    }
    job.postMessage({scenes,patch:presets[0]})
  }
  chapters.forEach(([name],i)=>{
    const b=button('lessons',name,()=>load(i))
    const n=document.createElement('span')
    n.textContent=String(i).padStart(2,'0')
    b.prepend(n)
  })
  $('help').onclick=()=>{
    if(window.AudioContext){
      ctx??=new AudioContext({latencyHint:'interactive'})
      ctx.resume()
    }
    backend.guide(true)
    dialog.showModal()
    load(0)
  }
  $('exitTheory').onclick=()=>dialog.close()
  dialog.onclose=()=>{
    stop();worker?.terminate();worker=null
    track=null;buffer=null
    backend.guide(false)
  }
  $('reference').addEventListener('click',()=>seek(seconds,false))
  $('lessonPlay').onclick=()=>seek(seconds>=duration?0:seconds,!playing)
  $('lessonNext').onclick=()=>load((chapter+1)%chapters.length)
  timeline.oninput=()=>seek(+timeline.value,playing)
  $('lessonSound').onclick=()=>{
    sound=!sound
    if(source)gain.gain.setTargetAtTime(volume(),now(),.008)
    controls()
  }
})()
