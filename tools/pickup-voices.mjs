// node --import tsx tools/pickup-voices.mjs
// Exercise the actual bundled speech clips, including a narrow second name,
// a cancellation before playback, muted hands and an interrupted surname.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {portraitRoster} from '../src/sim/customers.ts'
import {recordings} from '../src/callIndex.ts'

const app=await createServer({server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
  cacheDir:'node_modules/.vite-pickup',logLevel:'silent'})
await app.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--disable-webgl','--no-sandbox','--disable-dev-shm-usage']})
try{
  const errors=[]
  const p=await browser.newPage()
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  await p.route('**/__pickup',r=>r.fulfill({contentType:'text/html',body:'<button>Begin</button>'}))
  await p.goto(app.resolvedUrls.local[0]+'__pickup')
  const names=portraitRoster().map(p=>p.name)
  assert.deepEqual(recordings.map(r=>r[0]),[...names,...'BCHKPST'])
  const result=await p.evaluate(async()=>{
    const {pickupLine}=await import('/src/calls.ts')
    const {recordings}=await import('/src/callIndex.ts')
    const {sound}=await import('/src/audio.ts')
    const context=new AudioContext()
    const files=new Map()
    let minRMS=1,maxRMS=0
    for(const [name] of recordings){
      const {at,length,file}=pickupLine(name)[0]
      if(!files.has(file)){
        const req=await fetch('/audio/counter/'+file+'.mp3')
        files.set(file,await context.decodeAudioData(await req.arrayBuffer()))
      }
      const buffer=files.get(file)
      if(at<0||at+length>buffer.duration||length<.33)throw Error(name+' clipped')
      const data=buffer.getChannelData(0).slice(Math.floor(at*buffer.sampleRate),Math.floor((at+length)*buffer.sampleRate))
      const rms=Math.sqrt(data.reduce((s,v)=>s+v*v,0)/data.length)
      minRMS=Math.min(rms,minRMS)
      maxRMS=Math.max(rms,maxRMS)
    }
    await context.close()
    window.sound=sound
    sound.inside=true
    sound.volume=0
    window.played=[]
    window.liveCalls=0
    window.overlap=0
    let next=0
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(t,offset,length){
      if(length>.1){
        played.push([offset,length])
        window.liveCalls++
        window.overlap=Math.max(window.overlap,next-t)
        next=t+length
        this.addEventListener('ended',()=>--window.liveCalls)
      }
      return start.apply(this,arguments)
    }
    window.call=name=>sound.call({id:name,customer:name})
    return {n:files.size,minRMS,maxRMS,
      sequence:['Ivy','Molly','Jeanette P.'].flatMap(n=>pickupLine(n).map(s=>[s.at,s.length]))}
  })
  assert.equal(result.n,14)
  assert(result.minRMS>.02&&result.maxRMS<.2)
  await p.locator('button').click()
  await p.evaluate(()=>{
    call('Ivy');call('Ivy')
    sound.call({id:'skip',customer:'Zara'},()=>false)
    call('Molly');call('Jeanette P.')
  })
  await p.waitForFunction(()=>played.length===4&&liveCalls===0,null,{timeout:9000})
  const played=await p.evaluate(()=>({overlap,played}))
  assert.deepEqual(played.played,result.sequence)
  assert(played.overlap<.005,played.overlap+'s of overlapping speech')
  await p.evaluate(()=>{call('Ivy');call('Jasper')})
  await p.waitForFunction(()=>liveCalls===1)
  await p.evaluate(()=>{sound.callNames=false;sound.save();call('Joe')})
  await p.waitForFunction(()=>liveCalls===0)
  assert.equal(await p.evaluate(()=>localStorage.getItem('cd.pickup')),'off')
  await p.evaluate(()=>{sound.callNames=true;sound.save();call('Ivy')})
  await p.waitForFunction(()=>liveCalls===1)
  await p.evaluate(()=>{sound.enabled=false;sound.save();call('Luz')})
  await p.waitForFunction(()=>liveCalls===0)
  assert.equal(await p.evaluate(()=>played.length),6)
  assert.deepEqual(errors,[])
  console.log(names.length+' calls and 7 initials decoded. No overlap, mute, cancellation and repeat passed.',result)
}finally{
  await browser.close()
  await app.close()
}
