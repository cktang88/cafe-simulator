// Run with node tools/people/check-queue.mjs. Exercise the actual skeletons
// in Chromium without a WebGL renderer, material compile or room assembly.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-waiting',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl']})
  const page=await browser.newPage()
  await page.route('**/__waiting',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Visit</title>'}))
  await page.goto(new URL('/__waiting',server.resolvedUrls.local[0]).href)
  const rows=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const rows=[]
    for(let id=0;id<16;id++){
      const person=await makePerson(id,'guest')
      const {root}=person
      const arm=['L','R'].map(s=>['UpperArm','Forearm','Hand','Finger2'].map(b=>root.getObjectByName(s+b)))
      const u=root.position.clone(),v=u.clone(),w=u.clone(),target=u.clone(),q=root.quaternion.clone()
      const point=o=>o.getWorldPosition(u).clone()
      const ang=(a,b,c)=>v.subVectors(point(b),point(a)).angleTo(w.subVectors(point(c),point(b)))*180/Math.PI
      for(const name of ['Nia','Vera','Ian','Eli','Priya']){
        const main=['Nia','Eli'].includes(name)
        Object.assign(root.userData,{activity:'waiting',task:'line',customer:name,main})
        const row={id,name,forearm:0,bend:0,slip:0,roll:0,reach:0,reading:0,watch:false,released:false}
        const previous=arm.map(()=>null)
        for(let i=0;i<142;i++){
          person.update(.05,false,main)
          root.updateMatrixWorld(true)
          for(const [side,[shoulder,elbow,wrist,knuckle]] of arm.entries()){
            const at=point(wrist)
            if(i>15){
              row.forearm=Math.max(row.forearm,Math.round(ang(shoulder,elbow,wrist)))
              row.bend=Math.max(row.bend,Math.round(ang(elbow,wrist,knuckle)))
              const {x,w}=elbow.quaternion
              row.roll=Math.max(row.roll,Math.round(Math.abs(Math.atan(x/w))*360/Math.PI))
            }
            if(previous[side])row.slip=Math.max(row.slip,Math.round(previous[side].distanceTo(at)*1000))
            previous[side]=at
          }
          const device=root.getObjectByName('line-phone')
          if(name==='Ian'&&root.getObjectByName('wristwatch')?.visible)row.watch=true
          if(name==='Vera'&&i>16&&device?.visible){
            device.getWorldPosition(target)
            let glance=0
            for(const side of ['L','R']){
              const eye=root.getObjectByName(side+'Eye')
              v.set(1,0,0).applyQuaternion(eye.getWorldQuaternion(q))
              glance=Math.max(glance,Math.round(w.subVectors(target,point(eye)).angleTo(v)*180/Math.PI))
            }
            if(glance<9)row.reading++
            row.reach=Math.round(target.z*1000)
          }
        }
        rows.push(row)
        root.userData.activity='moving'
        for(let i=0;i<16;i++)person.update(.05,true,false)
        row.released=!root.getObjectByName('line-phone')?.visible&&!root.getObjectByName('wristwatch')?.visible
      }
      person.dispose()
    }
    return rows
  })
  for(const name of ['Nia','Vera','Ian','Eli','Priya']){
    const same=rows.filter(r=>r.name===name)
    console.log(name,['forearm','bend','slip','roll','reach'].map(k=>{
      const max=same.reduce((a,r)=>a[k]>r[k]?a:r)
      return k+' '+max[k]+' (#'+max.id+')'
    }).join('  '))
  }
  if(process.env.DETAIL)console.table(rows)
  for(const row of rows){
    const reason=JSON.stringify(row)
    assert.ok(row.released,reason)
    assert.ok(row.forearm>45&&row.forearm<144,reason)
    assert.ok(row.bend<70&&row.roll<125&&row.slip<175,reason)
    if(row.name==='Vera')assert.ok(row.reach>287&&row.reading>65,reason)
    if(row.name==='Ian')assert.ok(row.watch,reason)
  }
}finally{await browser?.close();await server.close()}
