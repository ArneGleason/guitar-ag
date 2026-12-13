// Optional portable previews. The checkout's SixStrings.html also opens directly.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const root=new URL('../../',import.meta.url)
const read=file=>readFileSync(new URL(file,root),'utf8')
const dist=new URL('dist/',root)
mkdirSync(dist,{recursive:true})
for(const name of ['SixStrings.html','OnePluck.html']){
  const page=read(name)
    .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,f)=>'<style>'+read(f)+'</style>')
    .replace(/<script src="([^"]+)"><\/script>/g,(_,f)=>'<script>'+read(f)+'</script>')
  writeFileSync(new URL(name,dist),page)
}
const {study,rate}=runInNewContext([read('tools/audition/contact.js'),
  read('tools/six-strings/study.js'),';({study,rate})'].join('\n'),{Math})
const parts=['Pluck','Hold','Climb'].map(mode=>study('Wire',mode).pcm)
const size=parts.reduce((total,x)=>total+x.length,0)*2
const wav=Buffer.alloc(44+size)
wav.write('RIFF')
wav.writeUInt32LE(size+36,4)
wav.write('WAVEfmt ',8)
wav.writeUInt32LE(16,16)
wav.writeUInt16LE(1,20)
wav.writeUInt16LE(1,22)
wav.writeUInt32LE(rate,24)
wav.writeUInt32LE(rate*2,28)
wav.writeUInt16LE(2,32)
wav.writeUInt16LE(16,34)
wav.write('data',36)
wav.writeUInt32LE(size,40)
let pos=44
for(const part of parts)for(const v of part){
  if(!Number.isFinite(v)||Math.abs(v)>1)throw Error('Invalid sample')
  wav.writeInt16LE(Math.round(v*32767),pos)
  pos+=2
}
writeFileSync(new URL('SixStrings-Wire.wav',dist),wav)
