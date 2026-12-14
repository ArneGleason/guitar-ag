// Scores in seconds. Each comparison starts with a fresh instrument, so
// nothing from the player's patch or a previous example leaks into it.
function theoryLessons(){
  const chord=[40,47,52,55,59,66]
  const phrase=[[.25,1.8,40],[.6,1.45,47],[.95,1.1,55],[1.3,.75,59],
    [2.35,1.95,48],[2.7,1.6,52],[3.05,1.25,55],[3.4,.9,64]]
  const held=[[.3,4.3,52]]
  const taps=[[.3,1.85,52],[2.65,1.85,52]]
  const strums=[[.3,1.9,chord],[2.55,1.9,chord]]
  const touch={damper:'Timed touch',delay:480,duration:350,amount:38,point:50}
  const plate={body:'Shared',size:48,thickness:4,spread:75,coupling:66,bodyMix:80}
  const sweep={gather:30,gap:38}
  const moving={position:{enabled:true,amount:83,speed:.25}}
  const repeated=Array.from({length:9},(_,i)=>[.25+i*.5,.44,52])
  const scene=(tag,title,caption,figure,patch,score=held)=>({tag,title,caption,figure,patch,score})
  const chordScene=scene('Six strings','A chord has a shape',
    'The mapper gives each note a string. Watch the pick cross the chord and come back.',
    'neck',sweep,strums)
  const half=scene('Halfway','Touch the middle and an octave emerges',
    'A touch silences the root. The octave survives because its midpoint already stands still.',
    'touch',touch,taps)
  const rise=scene('Feedback','A tiny tap can grow',
    'Feedback returns energy to the string. Swell level sets how loud that tiny tap can grow.',
    'drive',{path:'Feedback',source:'Strike',force:4,swell:85,feed:100,build:2.3})
  const shared=scene('Shared','Six strings can move one body',
    'The strings bend a shared plate. Its motion pushes back through the six bright points.',
    'plate',{...plate,...sweep,substance:100},strums)
  return [
    ['Overview',[chordScene,half,rise,shared]],
    ['Fretboard',[
      scene('One pitch','Three places to play E',
        'Hear the same E on three strings. Each change of fret shortens the vibrating length.',
        'neck',{stiffness:75},[[.2,1.35,64,5],[1.8,1.35,64,4],[3.4,1.35,64,3]]),
      scene('Let it ring','One string can only hold one note',
        'The mapper finds a nearby free string so earlier notes can keep ringing.',
        'neck',{},phrase),
      scene('Spread','A place for each string',
        'Width places the bass on the left and treble on the right. Try headphones.',
        'stereo',{width:100},phrase)
    ]],
    ['Picking',[
      scene('Together','One chord, one instant',
        'Six simultaneous attacks merge into one sharp edge. Listen for the start of each chord.',
        'neck',{},strums),
      scene('Across','A chord becomes a gesture',
        'Strum spaces the attacks 38 ms apart. Hear the bass lead, then the treble.',
        'neck',sweep,strums),
      scene('Accents','The same key can have a pulse',
        'Equal MIDI velocities, alternating strokes. Force balance gives each downstroke a stronger attack.',
        'pick',{balance:-92},repeated)
    ]],
    ['Damper',[
      scene('Free','A single note contains many pitches',
        'These three shapes vibrate together. Listen for the low root beneath the brighter partials.',
        'touch',{},taps),half,
      scene('One third','Move the touch to reveal a fifth',
        'The third harmonic stays still under the finger. Hear it ring an octave and a fifth above the root.',
        'touch',{...touch,point:100/3},taps)
    ]],
    ['Excitation',[
      scene('Pluck','Pull the string, then let go',
        'Position sets where the pick pulls. A pluck near the middle favours lower partials.',
        'pick',{position:43},taps),
      scene('Near bridge','Move the pick toward the end',
        'A sharper bend near the bridge adds smaller ripples. Hear the brighter edge.',
        'pick',{position:9},taps),
      scene('Strike','A hammer starts with speed',
        'A hammer gives the string a sudden push. Compare the upper partials with the last pluck.',
        'pick',{position:9,source:'Strike'},taps)
    ]],
    ['String material',[
      ...['Fibre','Wire','Glass'].map((name,i)=>scene(name,
        ['The top fades first','Let the overtones hang on','A stiffer string stretches the partials'][i],
        ['Fibre loses high frequencies quickly. Listen for the round tone underneath the bright attack.',
         'Wire holds on to the upper partials longer. Hear the same strike keep its edge.',
         'Stiff glass pushes the upper partials slightly above exact multiples of the root.'][i],
        'partials',{...materials[name],material:name,source:'Strike',edge:80,position:13},taps))
    ]],
    ['Side modes',[
      ...[0,45,200,200,200].map((sideModes,i)=>scene(['Single','Paired','Original','Smooth','Slow'][i],
        ['One motion per partial','Two close pitches drift apart','A fast shimmer','Keep the lower pulse','Let the upper pairs drift'][i],
        ['Watch the upper partials fade smoothly. The first three stay unpaired in every example.',
         'Partials 4 to 16 gain sharper partners in violet. Their waves reinforce and cancel in turn.',
         'At 200% the pairs nearly cancel on each beat. Listen to the rapid shimmer on this high E.',
         'Same strike and depth. Smooth slows the faster pairs while leaving beats below 6 Hz alone.',
         'Slow brings the fastest beats below 8 Hz. Compare the same ringing note with Original.'][i],
        'sides',{sideModes,upperBeats:i===4?'Slow':i===3?'Smooth':'Original',loss:12,edge:90,source:'Strike',ring:94,position:14},[[.3,4.3,64]]))
    ]],
    ['Sustain',[
      scene('Decay','Energy leaves the string',
        'Ring sets how long the root lasts. Smaller ripples fade faster.',
        'drive',{ring:74}),
      scene('Climb','Bring a higher pitch forward',
        'Climb feeds higher partials in turn. Listen for a new pitch rising out of the held note.',
        'drive',{path:'Climb',focus:5,feed:100,ring:93,loss:8,position:12}),rise
    ]],
    ['Resonator',[
      scene('Separate','Six independent plates',
        'Each string drives its own plate. The six surfaces ring independently after each stroke.',
        'plate',{...plate,...sweep,substance:100,body:'Separate'},strums),shared,
      scene('One mount','Bring the attachments together',
        'With Mount spread at zero, every string excites the same bending shapes at one spot.',
        'plate',{...plate,...sweep,substance:100,spread:0},strums)
    ]],
    ['Body material',[
      ...[0,50,100].map((substance,i)=>scene(['Wood','Plastic','Metal'][i],
        ['A wooden soundboard','A softer, shorter answer','A plate that keeps singing'][i],
        ['Hear the plate alone. Size and thickness stay fixed as the material changes.',
         'Plastic bends at lower frequencies and loses energy faster. Listen for the short hollow response.',
         'Metal loses energy slowly. Hear the plate ringing after the strings stop.'][i],
        'plate',{...plate,substance,bodyMix:100,source:'Strike',coupling:80},[[.3,.85,[40,52,59]],[2.55,.85,[40,52,59]]]))
    ]],
    ['Modulation',[
      scene('Fixed','Nine equal strokes',
        'Each pluck starts at the same point. Listen for the repeated tone colour.',
        'pick',{position:25},repeated),
      scene('Moving pick','Each pluck catches a different position',
        'The orange marker follows a sine wave. Each pluck catches a different point along the string.',
        'pick',{position:25,mods:moving},repeated),
      scene('Moving touch','Same pluck, different harmonics',
        'The pink fingertip lands 100 ms after each pluck. Listen for what keeps ringing as the touch point moves.',
        'pick',{position:25,damper:'Timed touch',delay:100,duration:90,amount:52,point:38,
          mods:{point:{enabled:true,amount:61,speed:.26}}},repeated)
    ]]
  ]
}

// Same model as the live worklet. Render audio and visual measurements on
// the same timeline so pausing and seeking never have to re-trigger notes.
function renderLesson(scenes,patch){
  const {Instrument}=sixStringModel(),rate=44100,fps=30,frames=150
  const left=new Float32Array(scenes.length*rate*5),right=new Float32Array(left.length)
  const views=[]
  let offset=0
  for(const scene of scenes){
    const synth=new Instrument(rate,{...patch,path:'Off',feed:0,volume:100,ring:90,width:0,sideModes:0,...scene.patch})
    const events=[]
    for(const [id,[start,length,pitches,pin]] of scene.score.entries()){
      const notes=[].concat(pitches).map((pitch,i)=>({id:id*6+i,pitch,pin,velocity:.83}))
      events.push({at:Math.round(start*rate),type:'on',notes})
      for(const n of notes)events.push({at:Math.round((start+length)*rate),type:'off',id:n.id})
    }
    events.sort((a,b)=>a.at-b.at)
    let pos=0,cursor=0
    for(let f=0;f<frames;f++){
      const end=(f+1)*rate/fps
      while(pos<end){
        while(events[cursor]?.at<=pos)synth.message(events[cursor++])
        const count=Math.min(end,events[cursor]?.at??end)-pos
        synth.render(left.subarray(offset,offset+count),right.subarray(offset,offset+count))
        pos+=count;offset+=count
      }
      const view=synth.snapshot()
      if(view.plate){
        const {q,v}=synth.plate
        view.plate.amplitudes=Array.from(q.subarray(0,scene.patch.body==='Separate'?144:24),(x,j)=>Math.hypot(x,v[j]))
      }
      views.push(view)
    }
    for(let j=0;j<rate*.1;j++){
      const fade=j/(rate*.1)
      left[offset-1-j]*=fade;right[offset-1-j]*=fade
    }
  }
  return {left,right,views,rate,fps}
}
