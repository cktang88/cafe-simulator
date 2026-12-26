// Browser tests with real media elements and decoded AudioBuffers. No scene.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
const server=await createServer({server:{port:0,host:'127.0.0.1',watch:null,hmr:false},cacheDir:'node_modules/.vite-audio'})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl','--no-sandbox']})
const errors=[]
async function session(touch=false){
 const p=await browser.newPage({hasTouch:touch})
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/__sound',r=>r.fulfill({contentType:'text/html',body:'<button id="mute">Mute</button> <button id="start">Begin</button>'}))
 await p.goto(server.resolvedUrls.local[0]+'__sound')
 await p.evaluate(async()=>{
   window.streams=[]
   window.live=new Set()
   window.starts=0
   const audio=window.Audio
   window.Audio=function(...args){const e=new audio(...args);streams.push(e);return e}
   const play=AudioBufferSourceNode.prototype.start
   AudioBufferSourceNode.prototype.start=function(...args){
     live.add(this)
     window.starts++
     this.addEventListener('ended',()=>live.delete(this))
     return play.apply(this,args)
   }
   const gain=AudioContext.prototype.createGain
   AudioContext.prototype.createGain=function(){const g=gain.call(this);window.bus??=g;return g}
   const {sound,prepCue,playlist}=await import('/src/audio.ts')
   Object.assign(window,{sound,prepCue,playlist})
   sound.inside=true
   document.querySelector('#mute').onclick=()=>{sound.enabled=!sound.enabled;sound.save()}
   window.heard=()=>streams.filter(s=>!s.paused).map(s=>s.src.split('/').at(-1)).sort()
   window.hide=hidden=>{
     Object.defineProperty(document,'hidden',{value:hidden,configurable:true})
     document.dispatchEvent(new Event('visibilitychange'))
   }
 })
 return p
}
try{
 const p=await session()
 await p.click('#mute')
 assert.deepEqual(await p.evaluate(()=>heard()),[])
 await p.click('#mute')
 await p.waitForFunction(()=>heard().length===2)
 assert.deepEqual(await p.evaluate(()=>heard()),['morning.mp3','room.mp3'])
 await p.evaluate(()=>{prepCue('grind')})
 await p.waitForFunction(()=>live.size===1)
 await p.evaluate(()=>{sound.ambience=.8;sound.save()})
 await p.waitForFunction(()=>Math.abs(bus.gain.value-.8)<.002)
 await p.evaluate(()=>{sound.ambience=.96;sound.save()})
 await p.waitForFunction(()=>Math.abs(bus.gain.value-.96)<.002)
 await p.evaluate(()=>{prepCue('pour');prepCue('sift');window.stopWhisk=prepCue('whisk')})
 await p.waitForFunction(()=>starts>=2)
 assert.equal(await p.evaluate(()=>starts),2)
 await p.evaluate(()=>stopWhisk())
 await p.waitForFunction(()=>!live.size)
 for(const end of ['mute','hide','leave','slider']){
   await p.evaluate(()=>{prepCue('steam')})
   await p.waitForFunction(()=>live.size===1)
   await p.evaluate(end=>{
     if(end==='hide'){hide(true);return}
     if(end==='mute')sound.enabled=false
     if(end==='leave')sound.inside=false
     if(end==='slider')sound.ambience=0
     sound.save()
   },end)
   await p.waitForFunction(()=>!live.size)
   assert.deepEqual(await p.evaluate(()=>heard()),['mute','hide'].includes(end)?[]:['morning.mp3'])
   await p.evaluate(()=>{sound.enabled=true;sound.ambience=.32;sound.inside=true;hide(false);sound.save()})
 }
 await p.evaluate(()=>{sound.next();sound.next();sound.next()})
 await p.waitForFunction(()=>heard().includes('rain.mp3')&&heard().length===2)
 await p.evaluate(()=>{streams.find(e=>e.src.endsWith('rain.mp3')).dispatchEvent(new Event('ended'))})
 await p.waitForFunction(()=>heard().includes('dusk.mp3')&&heard().length===2)
 assert.equal(await p.evaluate(()=>playlist.length),6)
 console.log('Desktop mute, volume, replaced work, visibility, skip and natural end passed')
 await p.close()

 const q=await session(true)
 await q.route('**/morning.mp3',r=>r.abort())
 await q.tap('#start')
 await q.waitForFunction(()=>heard().includes('apricot.mp3'))
 assert.equal(await q.evaluate(()=>sound.current()),1)
 await q.evaluate(()=>{prepCue('ice')})
 await q.waitForFunction(()=>starts===1)
 await q.tap('#mute')
 await q.waitForFunction(()=>!live.size)
 assert.deepEqual(await q.evaluate(()=>heard()),[])
 console.log('Touch start, missing track fallback and mute passed')
 await q.close()
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
 await server.close()
}
