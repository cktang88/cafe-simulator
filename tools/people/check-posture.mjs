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
      let sole=0,plate=1,legs=1,tip=0,samples=0
      // Check each sole independently. A planted heel on one side can
      // conceal the other shoe lifting when a guest leans over a desk.
      for(const [height,furniture] of [[.465,'sofa'],[.48,'bistro']]) {
        Object.assign(guest.root.userData,{seatHeight:height,furniture,ready:true})
        const rise=height-.48+(guest.root.userData.rig==='f'?.018:.007)
        for(const pastime of ['break','chat','read','laptop','phone','call']){
          guest.root.userData.pastime=pastime
          for(const dt of [.1,.31,.39]){
            guest.update(dt,false,false)
            guest.root.updateMatrixWorld(true)
            const low=[1,1]
            for(let v=0;v<pos.count;v++){
              if(pos.getY(v)>.21)continue
              body.getVertexPosition(v,point)
              const side=pos.getX(v)<0?0:1
              const y=point.y+rise
              low[side]=Math.min(low[side],y)
              tip=Math.max(tip,point.z)
              if(y<.05)plate=Math.min(plate,Math.hypot(point.x,point.z-.603))
              legs=Math.min(legs,Math.hypot(Math.abs(point.x)-.17,point.z-.16))
            }
            sole=Math.max(sole,Math.abs(low[0]),Math.abs(low[1]))
            samples+=2
          }
        }
      }
      for(const key of ['seatHeight','pastime','furniture'])delete guest.root.userData[key]
      guest.root.userData.ready=false
      for(let step=24;step>=0;step--)pose(step/24)
      const again=pelvis.position.y
      const portrait=await makePerson(id,'seated')
      const fixed=portrait.root.getObjectByName('Pelvis').position.y
      results.push({id,standing,sitting,again,maxStep,fixed,sole,plate,legs,tip,samples})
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
  const drift=Math.max(...measurements.map(r=>r.sole))
  const samples=measurements.reduce((n,r)=>n+r.samples,0)
  console.log('Checked '+measurements.length+' sit/stand transitions and '+samples+' seated shoe clearances. Maximum drift '+(drift*1000).toFixed(3)+' mm.')
} finally {
  await browser?.close()
  await server.close()
}
