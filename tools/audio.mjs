// Browser tests with real media elements and decoded AudioBuffers. No scene.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
const server=await createServer({server:{port:0,host:'127.0.0.1',watch:null,hmr:false},cacheDir:'node_modules/.vite-audio'})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl','--no-sandbox']})
const errors=[]
async function session(touch=false,useContext=true){
 const p=await browser.newPage({hasTouch:touch})
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/__sound',r=>r.fulfill({contentType:'text/html',body:'<button id="mute">Mute</button> <button id="start">Begin</button>'}))
 await p.goto(server.resolvedUrls.local[0]+'__sound')
 await p.evaluate(async useContext=>{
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
   // Measure the actual nodes connected to each HTML media stream. This
   // observes the transport without adding a test interface to the game.
   const connect=AudioNode.prototype.connect
   const paths=new WeakMap()
   window.lastCue=()=>{
     const clip=Array.from(live).at(-1)
     if(!clip)return null
     const level=paths.get(clip),tone=paths.get(level),pan=paths.get(tone)
     return {pan:pan?.pan.value,rate:clip.playbackRate.value,gain:level.gain.value,
       length:clip.buffer.duration,cutoff:tone?.frequency.value}
   }
   AudioNode.prototype.connect=function(next,...rest){
     if(next instanceof AudioNode)paths.set(this,next)
     return connect.call(this,next,...rest)
   }
   const create=AudioContext.prototype.createMediaElementSource
   const starts=new Map()
   AudioContext.prototype.createMediaElementSource=function(element){
     const node=create.call(this,element)
     starts.set(element,node)
     return node
   }
   window.field=key=>{
     const track=streams.find(s=>s.src.endsWith('/'+key+'.mp3'))
     const tone=paths.get(starts.get(track)),pan=paths.get(tone),volume=paths.get(pan)
     return {
       pan:pan?.pan.value,gain:volume?.gain.value??track.volume,
       cutoff:tone?.frequency.value,rate:track.playbackRate,head:track.currentTime,
     }
   }
   if(!useContext)Object.defineProperty(window,'AudioContext',{value:undefined,configurable:true})
   const {sound,prepCue,playlist}=await import('/src/audio.ts')
   Object.assign(window,{sound,prepCue,playlist})
   sound.inside=true
   document.querySelector('#mute').onclick=()=>{sound.enabled=!sound.enabled;sound.save()}
   window.heard=()=>streams.filter(s=>!s.paused).map(s=>s.src.split('/').at(-1)).sort()
   window.hide=hidden=>{
     Object.defineProperty(document,'hidden',{value:hidden,configurable:true})
     document.dispatchEvent(new Event('visibilitychange'))
   }
 },useContext)
 return p
}
try{
 const p=await session()
 await p.click('#mute')
 assert.deepEqual(await p.evaluate(()=>heard()),[])
 await p.click('#mute')
 await p.waitForFunction(()=>heard().length===2)
 assert.deepEqual(await p.evaluate(()=>heard()),['closed.mp3','morning.mp3'])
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
 const crowd=await p.evaluate(async()=>{
   const {createGame}=await import('/src/sim/game.ts')
   const g=createGame()
   g.phase='open'
   g.guests.push({portrait:1,customer:'Ivy',party:2,activity:'chat',until:500},
     {portrait:2,customer:'Nia',party:1,activity:'laptop',until:530})
   window.testRoom=g
   sound.room(g,'floor')
   return g.guests.length
 })
 assert.equal(crowd,2)
 await p.waitForFunction(()=>heard().length===5)
 const speakerLevel=()=>p.evaluate(()=>streams.find(e=>e.src.endsWith('dusk.mp3')).volume)
 const personal=await p.evaluate(()=>sound.volume)
 assert.equal(await speakerLevel(),personal)
 const setSpeakers=music=>p.evaluate(music=>{
   testRoom.house={music}
   sound.room(testRoom,'floor')
 },music)
 await setSpeakers('off')
 assert.equal(await p.evaluate(()=>heard().includes('dusk.mp3')),false)
 assert.equal(await p.evaluate(()=>heard().includes('typing.mp3')),true)
 assert.equal(await p.evaluate(()=>sound.volume),personal)
 await setSpeakers('lively')
 await p.waitForFunction(()=>heard().includes('dusk.mp3'))
 assert.ok(await speakerLevel()>personal&&await speakerLevel()<=personal*1.15)
 await setSpeakers('soft')
 assert.equal(await speakerLevel(),personal)
 await p.evaluate(()=>{sound.volume=0;sound.save()})
 await setSpeakers('lively')
 assert.equal(await p.evaluate(()=>heard().includes('dusk.mp3')),false)
 await setSpeakers('soft')
 await p.evaluate(v=>{sound.volume=v;sound.save()},personal)
 await p.waitForFunction(()=>heard().length===5)
 console.log('Shop speaker levels preserve personal mute, music levels and guest audio')
 const level=()=>p.evaluate(()=>field('conversation').gain)
 await p.waitForTimeout(970)
 const busy=await level()
 assert.ok(busy>0)
 await p.evaluate(()=>{testRoom.house={sound:'quiet'};sound.room(testRoom,'floor')})
 await p.waitForTimeout(920)
 const quiet=await level()
 assert.ok(quiet>0&&quiet<busy*.8)
 await p.evaluate(()=>{sound.room(testRoom,'stock')})
 await p.waitForTimeout(920)
 assert.ok(await level()<quiet*.24)
 await p.evaluate(()=>{testRoom.guests.shift();sound.room(testRoom,'floor')})
 await p.waitForFunction(()=>heard().length===3)
 assert.deepEqual(await p.evaluate(()=>heard()),['closed.mp3','dusk.mp3','typing.mp3'])
 await p.evaluate(()=>{sound.enabled=false;sound.save()})
 assert.deepEqual(await p.evaluate(()=>heard()),[])
 await p.evaluate(()=>{sound.enabled=true;sound.volume=0;sound.save()})
 await p.waitForFunction(()=>heard().length===2)
 assert.deepEqual(await p.evaluate(()=>heard()),['closed.mp3','typing.mp3'])
 await p.evaluate(()=>{testRoom.guests=[];sound.room(testRoom,'floor')})
 await p.waitForFunction(()=>heard().length===1)
 assert.deepEqual(await p.evaluate(()=>heard()),['closed.mp3'])
 console.log('Voices, house rules, room isolation, laptop and empty shop passed')
 await p.evaluate(()=>{
   testRoom.guests=[{portrait:3,customer:'Hana',party:1,activity:'call',since:420,until:470,chairs:['7-0']}]
   sound.listen('floor',{x:0,z:-4},{x:0,z:-1})
   sound.room(testRoom,'floor')
 })
 await p.waitForFunction(()=>field('call').head>.15&&field('call').pan>.59)
 assert.deepEqual(await p.evaluate(()=>heard()),['call.mp3','closed.mp3'])
 await p.waitForTimeout(620)
 const start=await p.evaluate(()=>field('call'))
 assert.ok(start.gain>.12&&start.cutoff>6900)
 await p.evaluate(()=>sound.listen('floor',{x:0,z:-4},{x:0,z:1}))
 await p.waitForFunction(()=>field('call').pan<-.59)
 await p.evaluate(()=>sound.listen('floor',{x:3.53,z:-4.12},{x:0,z:-1}))
 await p.waitForFunction(busy=>field('call').gain>1.32*busy,start.gain)
 await p.evaluate(()=>sound.room(testRoom,'stock'))
 await p.waitForFunction(()=>field('call').cutoff<1600)
 await p.evaluate(()=>{testRoom.house.calls='outside';sound.room(testRoom,'floor')})
 await p.waitForFunction(()=>heard().length===1)
 await p.evaluate(()=>{
   testRoom.guests[0].activity='phone'
   testRoom.weather='Rain'
   sound.room(testRoom,'floor')
 })
 await p.waitForFunction(()=>field('shower').head>.15)
 assert.deepEqual(await p.evaluate(()=>heard()),['closed.mp3','shower.mp3'])
 await p.evaluate(()=>{
   testRoom.house.calls='inside'
   testRoom.guests[0].activity='call'
   sound.room(testRoom,'floor')
 })
 await p.waitForFunction(()=>field('call').rate!==1&&field('call').gain>.10)
 await p.evaluate(()=>{
   testRoom.guests[0].activity='phone'
   sound.room(testRoom,'floor')
   testRoom.guests[0].activity='call'
   sound.room(testRoom,'floor')
   sound.room(testRoom,'floor','paused')
 })
 await p.waitForTimeout(900)
 assert.deepEqual(await p.evaluate(()=>heard()),['call.mp3','closed.mp3','shower.mp3'])
 assert.ok(await p.evaluate(()=>field('call').gain)<start.gain*.75)
 await p.evaluate(()=>{sound.listen();hide(true)})
 assert.deepEqual(await p.evaluate(()=>heard()),[])
 await p.evaluate(()=>hide(false))
 await p.waitForFunction(()=>field('shower').gain>.012)
 assert.equal(await p.evaluate(()=>streams.filter(t=>t.src.endsWith('/call.mp3')).length),1)
 console.log('Caller at a seat, front/back acoustics, turning, approaching, weather and quick recovery passed')
 // Run a real guest rig in isolation. No WebGL context or full café needed.
 await p.evaluate(async()=>{
   const {makePerson}=await import('/src/world/people.ts')
   window.caller=await makePerson(3,'guest')
   const d=caller.root.userData
   Object.assign(d,{customer:'Hana',activity:'moving',seated:0})
   sound.actors([caller.root],true)
 })
 await p.waitForFunction(()=>field('call').gain<.002)
 const choose=async speaking=>p.evaluate(speaking=>{
   const d=caller.root.userData
   Object.assign(d,{activity:'seated',seated:1,pastime:'call',furniture:'bistro'})
   for(let i=0;i<80;i++){
     caller.update(.1,false,false)
     if(speaking?d.tableVoice>.7:d.tableVoice<.02){
       sound.actors([caller.root],true)
       return true
     }
   }
   return false
 },speaking)
 assert.ok(await choose(true))
 await p.waitForFunction(()=>field('call').gain>.026)
 const talking=await p.evaluate(()=>field('call').gain)
 assert.ok(await choose(false))
 await p.waitForFunction(loud=>field('call').gain<loud*.15,talking)
 await p.evaluate(()=>sound.actors([caller.root],false))
 await p.waitForFunction(()=>field('call').gain>.026)
 await p.evaluate(()=>{
   caller.dispose()
   sound.listen('floor',{x:-1,z:0},{x:0,z:-1})
   sound.room(testRoom,'floor')
   sound.handoff(true)
 })
 await p.waitForFunction(()=>lastCue()?.pan>.4)
 const firstCup=await p.evaluate(()=>lastCue())
 await p.evaluate(()=>{
   sound.listen('floor',{x:-1,z:0},{x:0,z:1})
   sound.handoff(true)
 })
 await p.waitForFunction(()=>lastCue()?.pan<-.4)
 const secondCup=await p.evaluate(()=>lastCue())
 assert.notEqual(firstCup.length,secondCup.length)
 assert.notEqual(firstCup.rate,secondCup.rate)
 await p.evaluate(()=>{sound.room(testRoom,'kitchen');sound.handoff(true,true)})
 await p.waitForFunction(()=>lastCue()?.cutoff<=1650)
 assert.ok((await p.evaluate(()=>lastCue().gain))<firstCup.gain/4)
 console.log('Live animated guest, reduced motion, pickup angles, takes and wall attenuation passed')
 await p.waitForFunction(()=>!live.size)
 const before=await p.evaluate(()=>starts)
 await p.evaluate(()=>{
   sound.room(testRoom,'floor')
   sound.watchDoor(0)
   sound.watchDoor(.4,true)
 })
 await p.waitForFunction(n=>starts===n+1,before)
 await p.evaluate(()=>{
   for(const angle of [.7,1.47,1.2,.13,.87,1.3])sound.watchDoor(angle,true)
   sound.arrival() // The ticket should be silent once the door has rung.
   sound.watchDoor(.01,true)
   sound.watchDoor(.9,false) // Fast-forward or held scene
   sound.watchDoor(1.4,true)
 })
 await p.waitForTimeout(120)
 assert.equal(await p.evaluate(()=>starts),before+1)
 await p.evaluate(()=>{sound.watchDoor(0);sound.watchDoor(.2,true)})
 await p.waitForFunction(n=>starts===n+2,before)
 await p.evaluate(()=>{sound.watchDoor();sound.arrival()})
 await p.waitForFunction(n=>starts===n+3,before)
 console.log('Threshold timing, held door, fast-forward, next party and fallback bell passed')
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
 const fallback=await session(false,false)
 await fallback.click('#start')
 await fallback.waitForFunction(()=>heard().length===2&&field('closed').gain>.11)
 await fallback.evaluate(async()=>{
   const {createGame}=await import('/src/sim/game.ts')
   const g=createGame()
   g.phase='open'
   g.guests=[{portrait:2,customer:'Nia',party:1,activity:'laptop',until:515,chairs:['1-0']}]
   sound.room(g,'floor')
 })
 await fallback.waitForFunction(()=>heard().length===3&&field('typing').gain>.07)
 await fallback.click('#mute')
 assert.deepEqual(await fallback.evaluate(()=>heard()),[])
 console.log('No-Web-Audio fallback passed')
 await fallback.close()
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
 await server.close()
}
