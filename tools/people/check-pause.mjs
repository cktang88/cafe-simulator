// Use the live cast and animation mixer with WebGL disabled. Pause at
// transient poses, then request a second frame at the same game time.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-hold',server:{port:0,host:'127.0.0.1',hmr:false,watch:null}})
let browser
try{
 await server.listen()
 browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl']})
 const page=await browser.newPage()
 await page.route('**/__probe',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Measure</title>'}))
 await page.goto(new URL('/__probe',server.resolvedUrls.local[0]).href)
 const result=await page.evaluate(async()=>{
   const {makePerson}=await import('/src/world/people.ts')
   const {createCast}=await import('/src/world/cast.ts')
   const {seating}=await import('/src/world/seating.ts')
   const {startShift}=await import('/src/sim/featured.ts')
   const {fresh}=await import('/src/state.ts')
   const {Group,PerspectiveCamera}=await import('/node_modules/three/build/three.module.js')
   const {aim}=await import('/src/world/room.ts')
   const rows=[]
   for(const seed of [42,1,11,32]){
    const g=fresh(seed).game;startShift(g)
    const [o]=g.orders
    const actors=new Group(),camera=new PerspectiveCamera(52,1000/620,.014,70)
    aim({camera,config:{clip:{value:{set(){}}},focus:{},aperture:{}}},'floor',true,1000,620)
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    const pending=[]
    const load=(id,role)=>{const response=makePerson(id,role);pending.push(response);return response}
    const cast=createCast({actors,camera,software:false,quality:true},g,seating(g.decor.layout).flatMap(f=>f.seats),load)
    cast.sync(o)
    await Promise.all(pending)
    const person=actors.children.find(q=>q.userData.customer===o.customer),face=person.getObjectByName('actor_head')
    const weight=key=>face.morphTargetInfluences[face.morphTargetDictionary[key]]
    const read=()=>({blink:weight('blink'),voice:weight('aa')+weight('ee')+weight('oh'),held:person.userData.holdPose})
    const samples=[]
    for(let i=0;i<400;i++){
      cast.animate(1/60,true,1)
      const before=read()
      if(before.blink>.72||before.voice>.24||i===0||i===2||i===4){
        cast.sync(o)
        const drew=cast.animate(1/60,false,1)
        const after=read()
        const repeat=cast.animate(1/60,false,1)
        samples.push({frame:i,before,after,drew,repeat})
      }
    }
    rows.push({seed,guest:o.customer,id:o.portrait,samples})
    cast.dispose()
   }
   return rows
 })
 const pauses=result.flatMap(r=>r.samples)
 const blinks=pauses.filter(s=>s.before.blink>.72)
 const speaking=pauses.filter(s=>s.before.voice>.24)
 assert(blinks.length&&speaking.length)
 for(const sample of pauses){
   const {drew,repeat,after}=sample
   assert(drew&&!repeat&&after.held&&after.blink<.35&&after.voice<.02,JSON.stringify(sample))
 }
 console.log('Held frames',pauses.length,'blinks',blinks.length,'syllables',speaking.length,'repeat redraws',0)
}finally{await browser?.close();await server.close()}
