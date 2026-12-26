// Uses skinned eye axes from the actual guest motions, without WebGL.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'
const app=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,watch:null,hmr:false},cacheDir:'node_modules/.vite-eyes'})
let browser
try{
 await app.listen()
 browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--disable-webgl']})
 const page=await browser.newPage()
 await page.route('**/__look',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Gaze</title>'}))
 await page.goto(new URL('/__look',app.resolvedUrls.local[0]).href)
 const results=await page.evaluate(async()=>{
  const {makePerson}=await import('/src/world/people.ts')
  const result=[]
  for(let id=0;id<16;id++){
   const p=await makePerson(id,'guest'),{root}=p
   const eyes=['LEye','REye'].map(name=>root.getObjectByName(name))
   const point=root.position.clone(),q=root.quaternion.clone(),target=point.clone(),v=point.clone()
   const poses=[]
   for(const task of ['waiting','laptop','read','chat','phone','break']){
    let total=0,max=0,samples=0
    for(const sign of [-1,1]){
     const reach=task==='waiting'?1.42:1.48
     const angle=sign*(task==='waiting'?.19:.59)
     const y=task==='waiting'?1.65:root.userData.rig==='m'?1.656:1.581
     target.set(Math.sin(angle)*reach,y,Math.cos(angle)*reach)
     Object.assign(root.userData,{main:task==='waiting',checking:true,seated:+(task!=='waiting'),ownerPoint:target,ready:true,
       seatHeight:.48,furniture:'bistro',pastime:task,company:task==='chat',partner:.33,tableTime:1})
     for(let j=0;j<21;j++){
      p.update(.073,false,j<15)
      if(j<7)continue
      for(const eye of eyes){
       const axis=point.set(1,0,0).applyQuaternion(eye.getWorldQuaternion(q))
       const diff=eye.getWorldPosition(v).sub(target).negate()
       const slip=axis.angleTo(diff)*180/Math.PI
       total+=slip
       max=Math.max(max,slip)
       samples++
      }
     }
    }
    poses.push([task,total/samples,max])
   }
   result.push([id,poses])
   p.dispose()
  }
  return result
 })
 for(const [id,poses] of results){
   for(const [task,mean,max] of poses)assert(mean<1&&max<3,JSON.stringify({id,task,mean,max}))
 }
 console.log('Checked eye contact on all 16 guest rigs from both sides of each table, plus the counter.')
}finally{await browser?.close();await app.close()}
