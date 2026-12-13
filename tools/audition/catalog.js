// Original Gen 2 demo scores. Positions and gates are in sixteenths.
// String numbers follow guitar tab (1 = high E). Shapes read low to high.
const harbourName='Glass Harbour'
const tuning=[40,45,50,55,59,64]
const catalog=new Map()
function addDemo(group,name,bpm,meter,bars,hint,score={}){
  const [beats,unit]=meter.split('/').map(Number)
  const ticks=bars*beats*16/unit
  catalog.set(name,{group,name,bpm,meter,bars,ticks,hint,...score})
}
function arrangement(group,name,bpm,meter,hint,bars){
  const [beats,unit]=meter.split('/').map(Number)
  const size=beats*16/unit
  const events=[]
  for(const [bar,parts] of bars.entries()){
    const last=[]
    // Each part pairs a grip with a pattern. A stroke is
    // [tick, strings in pick order, velocity, optional gate].
    for(const [shape,pattern] of parts){
      for(const [tick,sweep,v,gate=size-tick] of pattern){
        const strings=String(sweep)
        for(const [order,s] of [...strings].entries()){
          const index=6-Number(s), fret=Number(shape[index])
          const start=bar*size+tick
          if(!Number.isInteger(fret)||tick<0||tick+gate>size||gate<=0)
            throw Error('Invalid fingering in '+name+' bar '+(bar+1))
          if(last[index]){
            if(last[index].start>=start)throw Error('Stroke order in '+name)
            last[index].end=Math.min(last[index].end,start)
          }
          const up=strings.length>1?strings[0]<strings.at(-1):tick%4>=2
          const event={start,end:start+gate,index,pitch:tuning[index]+fret,up,
            v,order,count:strings.length,curve:[],bend:0}
          last[index]=event
          events.push(event)
        }
      }
    }
  }
  events.sort((a,b)=>a.start-b.start||a.order-b.order)
  addDemo(group,name,bpm,meter,bars.length,hint,{events})
}
function cycle(shapes,...patterns){
  return shapes.split(' ').map((shape,i)=>[[shape,patterns[i%patterns.length]]])
}
function eighths(route,accents,gate){
  return route.map((s,i)=>[i*2,s,accents[i%accents.length],gate])
}

const picking='Picking'
addDemo(picking,harbourName,112,'4/4',8,'Cross-picking with ringing chords')
arrangement(picking,'Porch Light',98,'4/4','Alternating thumb under a high melody',
  cycle('320003 320033 022000 022003 332010 332013 320003 200232',
    [[0,61,102],[2,3,74],[4,4,83],[5,2,72],[7,1,91],[8,6,96],[10,3,71],[12,42,89],[14,3,75]],
    [[0,62,99],[2,1,80],[4,4,90],[6,3,77],[8,61,102],[11,2,72],[12,4,83],[14,3,80]]))
arrangement(picking,'Saltwater',84,'6/8','A rolling six with a descending bass',
  cycle('x02210 302010 133210 032000 x02210 302010 200232 020100',
    eighths([5,4,3,1,2,3],[101,72,80,94,76,70]),
    eighths([6,3,2,12,3,4],[104,73,81,89,69,79]),
    eighths([6,4,3,21,2,4],[101,74,78,91,78,72]),
    eighths([6,4,2,3,1,2],[103,73,84,92,79,74])))
arrangement(picking,'Needlework',126,'4/4','Sixteenth-note rolls across the middle strings',
  cycle('x32010 x20030 x02210 x02010 x32010 x20030 x02200 x02210',
    [...'5324321324321234'].map((s,t)=>[t,s,t%3===0?98:71]),
    [...'5321324321234232'].map((s,t)=>[t,s,t%4===0?99:75])))
arrangement(picking,'Paper Lanterns',91,'4/4','Low pedal notes with a high pair answering',
  cycle('024000 045000 057000 045000 024000 022000 042000 021000',
    [[0,6,105],[3,43,86],[6,12,94],[8,5,85],[10,4,79],[12,3,92],[14,2,71]],
    [[0,64,101],[2,3,81],[5,2,75],[7,1,94],[10,4,81],[12,32,84],[15,5,76]]))

const strums='Strumming'
const sweep=[[0,654321,103],[4,4321,92],[6,123,79],[10,1234,83],[12,54321,100],[14,12,70]]
const lift=[[0,65432,105],[3,123,75],[6,4321,89],[8,543,95],[10,12,79],[12,4321,96]]
arrangement(strums,'Open Road',112,'4/4','Full downstrokes and lighter upstrokes',
  cycle('320033 032033 022033 200233 320033 032033 200233 200232',sweep,lift))
arrangement(strums,'Last Waltz',128,'3/4','Bass first, then two short brushes',
  cycle('x32010 x32000 x02210 x02010 x33211 x32010 x00232 x20003',
    [[0,5,103],[4,4321,87,3],[8,321,80,2],[10,12,71]],
    [[0,5,96],[3,4,74],[4,321,88,3],[8,4321,94]]))
arrangement(strums,'Half a Beat',142,'4/4','Clipped upstrokes against bass pickups',
  cycle('x02220 x04230 x24232 x02020',
    [[0,5,94,2],[2,123,93,1],[6,1234,99,1],[8,4,87,2],[10,123,92,1],[13,5,74,1],[14,123,100,1]],
    [[2,1234,103,1],[5,3,65,1],[6,123,99,1],[10,123,93,1],[12,5,91,2],[14,1234,108,2]]))
arrangement(strums,'Turning Tide',78,'6/8','Broad swells in two groups of three',
  cycle('022000 320003 332010 200232 022000 320003 332010 020100',
    [[0,654321,99],[4,12,69],[6,4321,92],[9,123,72],[10,432,85]],
    [[0,6543,104],[2,21,77],[5,123,72],[6,54321,98],[10,12,79]]))
arrangement(strums,'Loose Ends',103,'4/4','Suspended chords resolving mid-bar',
  [['x02230','x02220'],['x00233','x00232'],['x02200','x02220'],['x24452','x24442']].map(([sus,res])=>[
    [sus,[[0,54321,108,6],[6,123,77,2]]],
    [res,[[8,54321,96],[11,12,78],[12,4321,101],[14,123,72]]]]))

// Use the shared two-bar interpreter independently for each solo sentence.
function solo(name,bpm,hint,...sentences){
  addDemo('Solos',name,bpm,'4/4',sentences.length*2,hint,{sentences})
}
for(const name of ['Hold the bend','Room to breathe','One bent string'])solo(name,80,'',phrases[name])
solo('Blue Hour',87,'A minor call and response',
  [[0,57,2,103],[2,60,2,86],[4,62,2,101],[6,64,4,93],[10,62,1,56],[12,60,3,90],
   [16,64,2,98],[18,67,2,84],[20,69,7,103],[28,67,2,77],[30,64,2,91]],
  [[0,62,3,100],[3,64,5,90],[9,60,2,82],[11,57,4,98],[16,55,2,91],[18,57,8,101],
   [27,52,1,77],[28,55,2,91],[30,56,2,82]])
solo('High Wire',118,'A climbing run and a high sustained answer',
  [[0,64,2,101],[2,67,2,82],[4,69,2,100],[6,71,5,93],[12,74,2,91],[14,71,2,80],
   [16,72,2,98],[18,74,2,101],[20,76,9,106],[30,74,2,76]],
  [[0,71,1,98],[1,72,1,83],[2,74,2,100],[4,71,2,86],[6,67,2,81],[8,69,6,104],
   [16,66,2,97],[18,67,4,91],[23,62,1,78],[24,64,7,103]])
solo('Fast Exit',148,'A sixteenth-note sprint with a long landing',
  [52,55,57,59,60,59,57,55,57,60,62,64,65,64,62,60,62,65,67,69,71,69,67,65,64].map(
    (p,i)=>[i,p,i===24?7:1,i%4?79:104]),
  [[0,67,2,100],[2,69,6,95],[9,67,1,73],[10,64,2,88],[12,62,2,94],[14,60,2,76],
   [16,59,1,101],[17,60,1,78],[18,62,2,92],[20,57,2,88],[22,55,2,79],[24,52,6,107]])

const rock='Rock'
const power=['022xxx','133xxx','244xxx','355xxx','466xxx','577xxx','688xxx','799xxx']
arrangement(rock,'Breaker',136,'4/4','Low E chugs between power chords',
  [[3,5],[7,3],[5,3],[1,0]].map(([a,b])=>[
    [power[0],[[0,654,111,2],[2,6,87,1],[4,6,96,1],[5,6,79,1]]],
    [power[a],[[6,654,108,3]]],[power[0],[[10,6,90,1],[11,6,76,1]]],
    [power[b],[[12,654,115,3]]]]))
arrangement(rock,'Redline',164,'4/4','Straight eighths opening into a long downstroke',
  [0,3,5,7,0,3,7,5].map((f,i)=>[[power[f],i%4===3?
    [[0,654,113,7],[8,6,89,1],[10,65,95,1],[12,654,110,3]]:
    eighths([654,6,65,6,654,6,65,65],[111,82,94,84,106,86,95,90],2)]]))
arrangement(rock,'Heavy Water',83,'4/4','Half-time gaps and moving power chords',
  [[0,3,1],[0,6,5],[0,1,3],[5,3,1]].map(([a,b,c])=>[
    [power[a],[[0,654,116,5],[6,65,97,1]]],[power[b],[[7,654,112,4]]],
    [power[c],[[12,654,109,2],[15,6,78,1]]]]))
arrangement(rock,'Back Alley',126,'12/8','A shuffle alternating fifths and sixths',
  [['022xxx','042xxx'],['x022xx','x042xx'],['022xxx','042xxx'],['x244xx','x264xx']].map(([a,b])=>{
    const s=a[0]==='x'?54:65
    return [[a,[[0,s,106,3],[4,s,79,2]]],[b,[[6,s,98,3],[10,s,83,2]]],
      [a,[[12,s,108,3],[16,s,81,2]]],[b,[[18,s,102,3],[22,s,84,2]]]]
  }))
arrangement(rock,'Signal Fire',122,'4/4','Octaves punctuated by open-string pickups',
  [2,5,7,5,3,2,0,2].map((f,i)=>[
    ['x'+f+'x'+(f+2)+'xx',i%2?[[0,53,106,3],[4,53,99,2],[7,53,108,4],[12,53,103,2]]:
      [[0,53,107,2],[3,53,94,2],[6,53,103,3],[10,53,89,1],[12,53,112,2]]],
    ['000000',[[14,6,83,1],[15,5,76,1]]]]))

const groove='Funk & soul'
arrangement(groove,'Pocket Change',106,'4/4','Sixteenth-note cuts and clipped ninths',
  cycle('x7677x x7677x x5455x x6566x',
    [[0,5,106,2],[3,234,78,1],[4,432,103,1],[6,32,69,1],[9,234,99,1],[11,5,82,1],[14,432,107,1]],
    [[0,5432,104,1],[2,32,67,1],[5,234,92,1],[7,23,79,1],[8,5,104,2],[11,432,100,1],[13,23,70,1],[15,234,91,1]]))
arrangement(groove,'Soft Focus',82,'4/4','A major seventh moving through inner voices',
  cycle('x3545x x3543x x2423x x2421x x1312x x1311x x0201x x0200x',
    [[0,5432,96,6],[7,23,82,3],[10,4,78,3],[12,32,95,3]],
    [[0,5,98,4],[3,432,86,4],[8,5432,95,3],[13,234,88,2]]))
arrangement(groove,'Side Street',114,'4/4','Single-note bass answers high triads',
  cycle('x57565 x79787 x35353 x57565',
    [[0,5,102,2],[2,4,80,1],[4,321,105,1],[7,12,79,1],[9,5,93,1],[10,4,78,2],[12,321,99,2],[15,1,77,1]],
    [[0,5,104,3],[3,12,77,1],[5,321,97,2],[8,4,91,2],[11,123,81,1],[12,321,108,1],[14,5,83,1]]))
arrangement(groove,'Off the Cuff',97,'4/4','Short double stops and an answering low line',
  cycle('x0221x x0223x x0201x x0200x',
    [[0,5,106,3],[4,32,104,2],[7,23,87,1],[8,4,99,3],[12,32,105,1],[14,23,81,2]],
    [[1,32,91,1],[3,23,74,1],[4,32,104,2],[8,5,102,2],[10,4,82,1],[12,32,98,3]]))
arrangement(groove,'Night Bus',89,'6/8','Slow paired brushes with an offbeat pickup',
  cycle('x5756x x3535x x1313x x0202x',
    [[0,54,96,6],[3,32,83,2],[6,5432,102,3],[10,23,78,2]],
    [[0,5432,103,5],[6,5,92,3],[8,32,84,2],[11,23,75,1]]))

const prog='Angular prog'
arrangement(prog,'Split Prism',134,'7/8','A low 3 + 2 + 2 pulse interlocked with high offbeats',
  cycle('025030 036040 014020 025030 036040 047050 036040 014020',
    [...'62314562315243'].map((s,i)=>[i,s,[0,6,10].includes(i)?111:i%2?83:73,Math.min(2,14-i)]),
    [...'62413562315234'].map((s,i)=>[i,s,[0,6,10].includes(i)?108:i%2?87:70,1])))
arrangement(prog,'Five Mirrors',117,'5/4','A five-note cell turns against four bass attacks',
  ['024030','035040','046050','013020'].map((shape,i)=>{
    const cell=i%2?[2,4,1,3,4]:[4,2,3,1,3]
    return [[shape,[[0,6,108,4],[5,5,92,4],[10,6,101,4],[15,5,88,4]]],
      [shape,Array.from({length:20},(_,t)=>[t,cell[t%5],t%4===0?100:73,Math.min(3,20-t)])]]
  }))
arrangement(prog,'Fault Line',129,'11/8','Tritones in groups of 3 + 3 + 2 + 3',
  [[0,3,1],[3,2,0],[0,6,5],[1,3,0]].map(([a,b,c])=>[
    [String(a)+(a+1)+'xxxx',[[0,65,110,3],[4,6,76,2]]],
    [String(b)+(b+1)+'xxxx',[[6,65,107,2],[9,5,82,1],[10,6,91,1]]],
    [power[0],[[12,65,115,3]]],[power[c],[[16,654,109,3],[20,6,88,2]]]]))
arrangement(prog,'Clock Drift',126,'4/4','A three-note figure shifts over a steady low E',
  ['024030','025030','035040','024030','013020','024030','035040','013020'].map((shape,i)=>[
    [shape,[[0,6,102,3],[4,6,94,3],[8,6,104,3],[12,6,93,3]]],
    [shape,Array.from({length:8},(_,j)=>{
      const k=(i*8+j)%3
      return [2*j+1,[4,2,3][k],k?74:104,Math.min(5,15-j*2)]
    })]]))
arrangement(prog,'Iron Orchard',148,'13/8','An angular bass riff breaks into wide chords',
  [[0,1,6,5],[0,3,1,6],[5,6,1,0],[3,1,6,0]].map(([a,b,c,d])=>[
    [power[a],[[0,6,110,2],[2,5,79,1],[4,4,86,2]]],
    [power[b],[[6,65,108,2],[8,6,78,1],[10,5,90,2]]],
    [power[c],[[12,654,112,3],[16,6,89,2]]],
    [power[d],[[18,654,110,5],[24,65,93,2]]]]))
// Same B string, same fret and velocity, then stops and ringing pairs.
// The open high E in the final chord forms a unison with fret 5 on B.
arrangement(picking,'Second Touch',96,'4/4','Repeated B string, finger stops, then a unison with open E',[
  [['xxxx5x',eighths([2,2,2,2,2,2,2,2],[91])]],
  [['xxxx5x',[[0,2,91,2],[4,2,91,1],[6,2,91,2],[10,2,91,6]]]],
  [['xxx45x',[[0,32,95],[4,2,85],[6,23,95],[10,2,85],[12,32,95]]]],
  [['xxx450',[[0,321,94],[6,2,90],[8,321,98]]]]
])
solo('Hammer & Pull',108,'Connected notes on B and high E, separated by rests',
  [[0,64,2,100],[2,66,2,90],[4,68,2,95],[6,66,2,85],[8,64,5,100],
   [16,69,2,103],[18,71,2,93],[20,72,2,99],[22,71,2,87],[24,69,6,95]],
  [[0,72,2,101],[2,71,2,93],[4,69,4,100],[8,68,2,100],[10,66,2,83],[12,64,3,96],
   [16,64,2,102],[18,66,2,91],[20,68,2,95],[22,66,2,84],[24,64,7,98]])
const passages=[...catalog.keys()]

// Fixed mix trims measured on the neutral Written patch (~0.095 RMS).
// Keep the same trim during edits and A/B, preserving dynamics.
const demoTrim={
  'Glass Harbour':.46,'Second Touch':.69,'Hammer & Pull':.8,
  'Porch Light':.54,'Saltwater':.68,'Needlework':.51,'Paper Lanterns':.61,
  'Open Road':.39,'Last Waltz':.51,'Half a Beat':.69,'Turning Tide':.43,'Loose Ends':.38,
  'Blue Hour':.88,'High Wire':.71,'Fast Exit':.77,
  'Breaker':.53,'Redline':.52,'Heavy Water':.53,'Back Alley':.63,'Signal Fire':.60,
  'Pocket Change':.66,'Soft Focus':.64,'Side Street':.63,'Off the Cuff':.81,'Night Bus':.53,
  'Split Prism':.70,'Five Mirrors':.49,'Fault Line':.62,'Clock Drift':.55,'Iron Orchard':.58
}
