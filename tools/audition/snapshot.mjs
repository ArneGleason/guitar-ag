// Optional self-contained listening copy for machines without a local host.
import { readFile,writeFile,mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { phrases,styles,picks,defaults } from './performance.mjs'
import { render } from './server.mjs'

const root=fileURLToPath(new URL('../../dist/',import.meta.url))
const read=name=>readFile(new URL(name,import.meta.url),'utf8')
const jobs=[]
for(const source of ['vst','engine'])
  for(const [name,notes] of Object.entries(phrases))
    for(const style of styles.keys())
      for(const pick of picks.keys()){
        if(source==='vst' && pick>1) continue
        jobs.push({source,name,notes,bpm:80,...defaults[style?1:0],style,pick})
      }
const audio={}
async function worker(){
  while(jobs.length){
    const score=jobs.shift()
    const wav=await render(score)
    // Guitar AG sends identical left and right channels in this test rig.
    const flac=await new Promise((resolve,reject)=>{
      const child=execFile('ffmpeg',['-v','error','-i','pipe:0','-af','pan=mono|c0=c0',
        '-sample_fmt','s16','-f','flac','pipe:1'],{windowsHide:true,encoding:'buffer',maxBuffer:3000000},
        (error,data)=>error?reject(error):resolve(data))
      child.stdin.end(wav)
    })
    audio[[score.source,score.name,score.style,score.pick]]=flac.toString('base64')
    if(jobs.length%20===0) console.log(jobs.length,'remaining')
  }
}
await mkdir(root,{recursive:true})
const cache=join(root,'audition-cache.json')
if(!process.argv.includes('--reuse')){
  await Promise.all([worker(),worker(),worker()])
  await writeFile(cache,JSON.stringify(audio))
}
const css=await read('studio.css'), data=await readFile(cache,'utf8')
const js=(await read('performance.mjs')).replaceAll('export ','')+'\n'+
    (await read('app.mjs')).replace(/^import .*$/gm,'')
const html=(await read('index.html'))
  .replace('rel="noopener" hidden',existsSync(join(root,'Guitar-AG-Physics.html'))?'rel="noopener"':'rel="noopener" hidden')
  .replace('<link rel="stylesheet" href="studio.css">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="app.mjs"></script>',()=>'<script type="module">const embedded='+data+';\n'+js+'</script>')
await writeFile(join(root,'Guitar-AG-Audition.html'),html)
