// Exercise every seated animation on both rigs, with the real GLBs.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false}})
let browser
try {
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium'})
  const page=await browser.newPage()
  await page.route('**/__poses',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Pose checks</title>'}))
  await page.goto(new URL('/__poses',server.resolvedUrls.local[0]).href)
  const measurements=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const results=[]
    for(let id=0;id<16;id++){
      const guest=await makePerson(id,'guest')
      const pelvis=guest.root.getObjectByName('Pelvis')
      const standing=pelvis.position.y
      let maxStep=0
      const pose=weight=>{
        const y=pelvis.position.y
        guest.root.userData.seated=weight
        guest.update(1/30,false,false)
        maxStep=Math.max(maxStep,Math.abs(y-pelvis.position.y))
      }
      for(let step=0;step<=24;step++)pose(step/24)
      const sitting=pelvis.position.y
      const body=guest.root.getObjectByName('actor_body')
      const pos=body.geometry.getAttribute('position')
      const point=guest.root.position.clone()
      let sole=0,plate=1,legs=1,tip=0
      // Check real deformed vertices on sofas and chairs, including heels.
      for(const height of [.465,.48]) {
        let low=1
        guest.root.userData.seatHeight=height
        const rise=height-.48+(guest.root.userData.rig==='f'?.018:.007)
        guest.update(.1,false,false)
        guest.root.updateMatrixWorld(true)
        for(let v=0;v<pos.count;v++){
          if(pos.getY(v)>.21)continue
          body.getVertexPosition(v,point)
          const y=point.y+rise
          low=Math.min(low,y)
          tip=Math.max(tip,point.z)
          if(y<.05)plate=Math.min(plate,Math.hypot(point.x,point.z-.603))
          legs=Math.min(legs,Math.hypot(Math.abs(point.x)-.17,point.z-.16))
        }
        sole=Math.max(sole,Math.abs(low))
      }
      delete guest.root.userData.seatHeight
      for(let step=24;step>=0;step--)pose(step/24)
      const again=pelvis.position.y
      const portrait=await makePerson(id,'seated')
      const fixed=portrait.root.getObjectByName('Pelvis').position.y
      results.push({id,standing,sitting,again,maxStep,fixed,sole,plate,legs,tip})
      portrait.dispose()
      guest.dispose()
    }
    return results
  })
  for(const {id,standing,sitting,again,maxStep,fixed,sole,plate,legs,tip} of measurements) {
    assert(standing>.84 && Math.abs(standing-again)<.05,'standing pose '+id)
    assert(sitting<.65 && Math.abs(sitting-fixed)<.02,'seated pose '+id)
    assert(maxStep<.025,'discontinuous transition '+id)
    assert(sole<.001,'shoe is off the floor '+id)
    assert(plate>.24,'shoe hits the pedestal '+id)
    assert(legs>.02,'shoe hits a chair leg '+id)
    assert(tip<.44,'shoe extends into the opposite seat '+id)
  }
  console.log('Checked 16 sit/stand transitions and 32 seated shoe clearances.')
} finally {
  await browser?.close()
  await server.close()
}
