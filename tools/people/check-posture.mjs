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
    for(const id of [0,1,2,4,5,6]){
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
      for(let step=24;step>=0;step--)pose(step/24)
      const again=pelvis.position.y
      const portrait=await makePerson(id,'seated')
      const fixed=portrait.root.getObjectByName('Pelvis').position.y
      results.push({id,standing,sitting,again,maxStep,fixed})
      portrait.dispose()
      guest.dispose()
    }
    return results
  })
  for(const {id,standing,sitting,again,maxStep,fixed} of measurements) {
    assert(standing>.84 && Math.abs(standing-again)<.05,'standing pose '+id)
    assert(sitting<.65 && Math.abs(sitting-fixed)<.02,'seated pose '+id)
    assert(maxStep<.025,'discontinuous transition '+id)
  }
  console.log('Checked six sitting and standing transitions on both proportions.')
} finally {
  await browser?.close()
  await server.close()
}
