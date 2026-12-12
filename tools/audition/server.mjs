import { createServer } from 'node:http'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { midi, validate, interpret } from './performance.mjs'

const here=fileURLToPath(new URL('.',import.meta.url))
const build=resolve(process.env.GUITAR_AG_BUILD || join(here,'../../build-vs2022-x64'))
const binary=name=>join(build,name+'_artefacts','Release',name+'.exe')
const bundle=join(build,'GuitarAG_artefacts','Release','VST3','Guitar AG.vst3')
const renderer=binary('GuitarAGOfflineRender')
const physics=join(here,'../../dist/Guitar-AG-Physics.html')
const host=binary('GuitarAGAuditionHost')
export const available=()=>({vst:existsSync(host)&&existsSync(bundle), engine:existsSync(renderer)})
const run=promisify(execFile)

export async function render(score) {
  validate(score)
  const {source,pick,style,expression}=score
  if(source!=='engine' && source!=='vst') throw Error('Unknown audio source')
  if(!available()[source]) throw Error('Build the selected audio source first.')
  if(source==='vst' && pick>1) throw Error('Pick layer isolation requires the offline engine.')
  const dir=await mkdtemp(join(tmpdir(),'guitar-ag-'))
  try {
    const input=join(dir,'phrase.mid'), output=join(dir,'take.wav')
    await writeFile(input,midi(score))
    const texture=pick===1?'0.02':'0.25', bite=pick===1?'0.05':'0.5'
    const strum=style===3?String(expression/500):'0'
    // The offline renderer stops at the last MIDI event, ignoring end-of-track.
    // Preserve written rests so both transports have a full two bars.
    const lastStep=Math.max(...interpret(score).map(n=>n.end))
    const tail=0.65+(32-lastStep)*15/score.bpm
    const args=source==='vst' ? [bundle,input,output,texture,bite,strum] :
      ['--midi',input,'--output',output,'--input-octave','midi','--sample-rate','44100',
       '--block-size','256','--player-feel','0','--mpe-mode','1','--mpe-bend-range','48',
       '--pick-texture',texture,'--pick-bite',bite,'--strum-speed',strum,
       '--legacy-pick-transient',[2,4].includes(pick)?'0':'1',
       '--legacy-contact-layer',[3,4].includes(pick)?'0':'1','--gain','0.5','--tail-seconds',String(tail)]
    await run(source==='vst'?host:renderer,args,{windowsHide:true,timeout:20000})
    return await readFile(output)
  } finally {
    await rm(dir,{recursive:true,force:true})
  }
}

const pages=new Map([['/','index.html'],['/studio.css','studio.css'],
  ['/app.mjs','app.mjs'],['/performance.mjs','performance.mjs']])
const address='127.0.0.1:3187'
const url='http://'+address
let running=0
export const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
  if(req.headers.host!==address || (req.headers.origin && req.headers.origin!==url))
    return res.writeHead(403).end()
  try {
    if(req.method==='GET' && pages.has(req.url)){
      const name=pages.get(req.url)
      const data=await readFile(join(here,name))
      const type=name.endsWith('.mjs')?'javascript':name.split('.')[1]
      return res.writeHead(200,{'Content-Type':'text/'+type+'; charset=utf-8'}).end(data)
    }
    if(req.method==='GET' && req.url==='/sources')
      return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({...available(),physics:existsSync(physics)}))
    if(req.method==='GET' && req.url==='/Guitar-AG-Physics.html' && existsSync(physics)){
      const html=await readFile(physics,'utf8')
      const script=html.slice(html.indexOf('<script>')+8,html.indexOf('</script>'))
      const hash=createHash('sha256').update(script).digest('base64')
      res.setHeader('Content-Security-Policy',`default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; frame-ancestors 'none'`)
      return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html)
    }
    if(req.method!=='POST' || req.url!=='/render' || req.headers['content-type']!=='application/json')
      return res.writeHead(404).end()
    let body=''
    for await (const chunk of req){
      body+=chunk
      if(body.length>16384) return res.writeHead(413).end()
    }
    if(running>=4) return res.writeHead(429).end('Busy. Try rendering again.')
    running++
    try {
      const wav=await render(JSON.parse(body))
      res.writeHead(200,{'Content-Type':'audio/wav'}).end(wav)
    } finally { running-- }
  } catch(e){
    console.error(e.message)
    res.writeHead(400).end(e.code!==undefined?'Render failed. Check the audition console.':e.message)
  }
})

if(resolve(process.argv[1]||'')===fileURLToPath(import.meta.url)){
  const open=()=>{ if(process.argv.includes('--open'))
    execFile('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true}) }
  server.on('error', async err=>{
    if(err.code==='EADDRINUSE'){
      const check=await fetch(url+'/sources',{signal:AbortSignal.timeout(2000)}).then(r=>r.json()).catch(()=>null)
      if(typeof check?.engine==='boolean') return open()
    }
    console.error(err.message)
    process.exitCode=1
  })
  server.listen(3187,'127.0.0.1',()=>{
    console.log('Guitar AG audition   '+url+'   |   Close this window to stop.')
    open()
  })
}
