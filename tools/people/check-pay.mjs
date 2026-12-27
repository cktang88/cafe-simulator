// Measure a tap with every body and grip, without assembling the room.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-pay',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl']})
  const page=await browser.newPage()
  await page.route('**/__pay',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Visit</title>'}))
  await page.goto(new URL('/__pay',server.resolvedUrls.local[0]).href)
  const rows=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const {lane}=await import('/src/world/castPath.ts')
    const {Vector3}=await import('/node_modules/three/build/three.module.js')
    const {tapTime,reader}=await import('/src/world/contactless.ts')
    const {portraitRoster}=await import('/src/sim/customers.ts')
    const names=portraitRoster()
    const rows=[]
    const p=new Vector3(),q=p.clone(),v=p.clone(),face=p.clone()
    const point=o=>p.setFromMatrixPosition(o.matrixWorld)
    for(let id=0;id<16;id++){
      const person=await makePerson(id,'guest'),{root}=person
      const [elbow,wrist,knuckle,eye]=['RForearm','RHand','RFinger2','REye'].map(b=>root.getObjectByName(b))
      const fingers=[]
      root.traverse(o=>{if(/^RFinger/.test(o.name))fingers.push(o)})
      for(const {name} of names.filter(n=>n.portrait===id)){
        const row={name,id,frames:0,angle:0,wrist:0,shift:0,above:1,gap:1,miss:0,eye:0,glass:1,near:1}
        const till=lane(0)
        root.rotation.y=id*.005
        root.position.set(till.x,0,till.z)
        Object.assign(root.userData,{activity:'waiting',task:'line',customer:name,main:true,atTill:true,paymentTime:undefined})
        for(let i=0;i<21;i++)person.update(.05,false,i<13)
        let last
        for(let i=0;i<=33;i++){
          const t=i/30
          root.userData.paymentTime=t<tapTime.end?t:undefined
          person.update(1/30,false,false)
          root.updateMatrixWorld(true)
          const base=point(wrist).clone()
          if(last)row.shift=Math.max(row.shift,last.distanceTo(base))
          last=base
          const phone=root.getObjectByName('line-phone')
          if(!phone?.visible)continue
          if(!phone.userData.wallet)throw Error('Texting at till')
          const angle=q.subVectors(base,point(elbow)).angleTo(v.subVectors(point(knuckle),base))*180/Math.PI
          row.wrist=Math.max(row.wrist,angle)
          for(const finger of fingers){
            const {x,y,z}=point(finger)
            if(z>-.49)row.above=Math.min(row.above,y-1.036)
            if(Math.abs(x-reader.x)<.051&&Math.abs(z-reader.z)<.055)row.gap=Math.min(row.gap,y-reader.y-(z-reader.z)*Math.tan(reader.tilt))
          }
          for(const x of [-.037,.037])for(const y of [-.077,.077]){
            p.set(x,y,.009).applyMatrix4(phone.matrixWorld)
            if(p.z>-.487)row.glass=Math.min(row.glass,p.y-reader.y-(p.z-reader.z)*Math.tan(reader.tilt))
          }
          if(t<tapTime.arrive||t>tapTime.release)continue
          row.frames++
          row.angle=Math.max(row.angle,angle)
          q.set(0,.063,.009).applyMatrix4(phone.matrixWorld)
          row.miss=Math.max(row.miss,Math.hypot(q.x-reader.x,q.z-reader.z))
          row.near=Math.min(row.near,q.y-reader.y)
          const gaze=face.set(1,0,0).transformDirection(eye.matrixWorld)
          row.eye=Math.max(row.eye,gaze.angleTo(v.subVectors(q,point(eye)))*180/Math.PI)
        }
        rows.push(row)
      }
      person.dispose()
    }
    return rows
  })
  assert.equal(rows.length,208)
  for(const row of rows){
    const note=JSON.stringify(row)
    assert.equal(row.frames,8,note)
    assert(row.angle<27&&row.wrist<49&&row.shift<.075,note)
    assert(row.above>.04&&row.gap>.012&&row.glass>.012,note)
    assert(row.miss<.002&&row.near>.024&&row.near<.04&&row.eye<7,note)
  }
  for(const key of Object.keys(rows[0]).slice(2)){
    const a=rows.slice().sort((a,b)=>a[key]-b[key])
    const fixed=x=>x[key].toFixed(4)
    console.log(key,fixed(a[0]),fixed(a[104]),fixed(a[197]),fixed(a.at(-1)),a[0].name,a.at(-1).name)
  }
}finally{
  await browser?.close()
  await server.close()
}
