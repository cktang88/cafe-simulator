// Exercise the actual GLB eye axes, facial morphs and arm captures. This
// does not load a café, initialize WebGL or render a frame.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try {
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium'})
  const page=await browser.newPage()
  await page.route('**/__expressions',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Expressions</title>'}))
  await page.goto(new URL('/__expressions',server.resolvedUrls.local[0]).href)
  const rows=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const results=[]
    for(const id of [0,2,5,13]){
      const person=await makePerson(id,'guest')
      const root=person.root
      const face=root.getObjectByName('actor_head')
      const weight=name=>face.morphTargetInfluences[face.morphTargetDictionary[name]]
      const bone=name=>root.getObjectByName(name)
      const eye=name=>{
        const obj=bone(name)
        return root.position.clone().set(1,0,0).applyQuaternion(obj.getWorldQuaternion(obj.quaternion.clone()))
      }
      let peakBlink=0,peakVoice=0,width=0,convergence=0,focus=0,samples=0,unhappy=1
      for(let i=0;i<180;i++){
        if(i===86)root.userData.patience=0
        if(i===144)root.userData.ready=true
        person.update(1/30,false,i<72)
        peakBlink=Math.max(peakBlink,weight('blink'))
        peakVoice=Math.max(peakVoice,weight('aa'))
        if(i===143)unhappy=weight('smile')+weight('bigSmile')
        if(i<72){
          const l=eye('LEye'),r=eye('REye')
          convergence+=r.x-l.x
          const offset=id<4?.04:.08
          focus+=Math.hypot((l.x+r.x)*.5,(l.y+r.y)*.5+offset)
          samples++
          const wrist=side=>bone(side+'Hand').getWorldPosition(root.position.clone()).x
          width=Math.max(width,wrist('L')-wrist('R'))
        }
      }
      const received=weight('smile')+weight('bigSmile')
      results.push({id,peakBlink,peakVoice,width,convergence:convergence/samples,focus:focus/samples,
        quiet:weight('aa')+weight('oh'),unhappy,received})
      person.dispose()
    }
    return results
  })
  for(const row of rows){
    const {id,peakBlink,peakVoice,width,convergence,focus,quiet,unhappy,received}=row
    const reason=JSON.stringify(row)
    assert(peakBlink>.9 && peakBlink<=1,reason)
    assert(peakVoice>.14 && peakVoice<.36 && quiet<.001,reason)
    assert(width<.66,reason)
    assert(convergence>.022 && convergence<.04 && focus<.05,reason)
    assert(unhappy<.18 && received>.9,reason)
    console.log('Verified guest',id,'gaze, speech, gesture, blink and service reaction')
  }
  const staff=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const results=[]
    for(const id of [0,2]){
      const person=await makePerson(id,'staff')
      const root=person.root
      const hand=side=>root.getObjectByName(side+'Hand').getWorldPosition(root.position.clone())
      let maxJump=0,previous=hand('L')
      const poses=[]
      for(const work of ['idle','cash','brew','mix','idle']){
        root.userData.work=work
        let height=0,reach=0
        for(let f=0;f<75;f++){
          person.update(1/60,false,work==='cash')
          const next=hand('L')
          maxJump=Math.max(maxJump,next.distanceTo(previous))
          previous=next
          if(f<45)continue
          height+=(next.y+hand('R').y)/60
          reach+=(next.z+hand('R').z)/60
        }
        poses.push({height,reach})
      }
      results.push({id,poses,maxJump})
      person.dispose()
    }
    return results
  })
  for(const row of staff){
    const [idle,,brew,mix,again]=row.poses
    const reason=JSON.stringify(row)
    assert(row.maxJump<.18,reason)
    assert(Math.abs(idle.height-again.height)<.1,reason)
    assert(brew.height>idle.height+.22 && mix.reach>idle.reach+.17,reason)
    console.log('Verified staff',row.id,'working and returning to idle')
  }
} finally {
  await browser?.close()
  await server.close()
}
