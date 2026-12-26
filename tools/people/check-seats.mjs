// Probe the deformed hand mesh near each upholstered sofa arm and measure
// the separation of hands at rest. No WebGL context or furniture required.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {strict as assert} from 'node:assert'
const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-seat-poses',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl']})
  const page=await browser.newPage()
  await page.route('**/__seats',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Seated hands</title>'}))
  await page.goto(new URL('/__seats',server.resolvedUrls.local[0]).href)
  const rows=await page.evaluate(async ids=>{
    const {makePerson}=await import('/src/world/people.ts')
    const {Vector3}=await import('/node_modules/three/build/three.module.js')
    const rows=[]
    for(const id of ids){
      const actor=await makePerson(id,'guest'),root=actor.root
      const data=root.userData
      Object.assign(data,{seated:1,seatHeight:.465,pastime:'chat',activity:'seated',company:true,
        turn:{voice:0,next:1,nod:0,gesture:0}})
      const body=root.getObjectByName('actor_body')
      const {skinIndex,skinWeight}=body.geometry.attributes
      const hand=[[],[]],sleeve=[[],[]]
      for(let i=0;i<skinIndex.count;i++)for(let j=0;j<4;j++){
        if(skinWeight.getComponent(i,j)<.39)continue
        const name=body.skeleton.bones[skinIndex.getComponent(i,j)].name
        const side=name[0]==='L'?1:0
        if(/Hand|Finger/.test(name))hand[side].push(i)
        if(/Forearm|UpperArm/.test(name))sleeve[side].push(i)
        break
      }
      const p=new Vector3(),w=new Vector3()
      const wrists=['RHand','LHand'].map(name=>root.getObjectByName(name))
      const centre=data.rig==='m'?.430:.419
      function gap(v,side){
        // Signed distance to the rounded cushion in banquette.ts.
        const x=Math.abs(v.x-side*.367)-.0725+.064
        const y=Math.abs(v.y-centre)-.198+.064
        const z=Math.abs(v.z+.089)-.332+.064
        return 1000*(Math.hypot(Math.max(0,x),Math.max(0,y),Math.max(0,z))+Math.min(0,Math.max(x,y,z))-.064)
      }
      for(const [customer,member,furniture,side] of [
        ['Eli',0,'sofa',0],['Joan',1,'sofa',1],
        ['El',0,'bench',1],['Eli',2,'bench',0],
        ['Eli',0,'bench',0],['Eli',1,'bench',1],
      ]){
        const sign=member?-1:1
        Object.assign(data,{customer,member,furniture,seat:'5-'+member,
          partner:sign*1.57,partnerEyes:new Vector3(.51*sign,1.28,0)})
        for(let i=0;i<14;i++)actor.update(.1,false,false)
        root.updateMatrixWorld(true)
        const armrest=furniture==='sofa',folded=!armrest&&(member===2||customer==='El')
        const row={id,customer,member,furniture,armrest,folded}
        const height=wrists.map(b=>b.getWorldPosition(p).y)
        row.above=height[side]-height[1-side]
        row.reach=wrists[0].getWorldPosition(p).distanceTo(wrists[1].getWorldPosition(w))
        if(armrest){
          row.arm=Math.min(...hand[side].map(i=>gap(body.getVertexPosition(i,p),-sign)))
          row.cuff=Math.min(...sleeve[side].map(i=>gap(body.getVertexPosition(i,p),-sign)))
        }else{
          row.width=Math.max(...sleeve.flat().map(i=>Math.abs(body.getVertexPosition(i,p).x)))
          if(folded){
            let near=1
            const fingers=hand[1-side].map(i=>body.getVertexPosition(i,new Vector3()))
            for(const i of hand[side]){
              body.getVertexPosition(i,p)
              for(const q of fingers)near=Math.min(near,p.distanceToSquared(q))
            }
            row.contact=Math.sqrt(near)*1000
          }
        }
        rows.push(row)
      }
      actor.dispose()
    }
    return rows
  },process.env.ID?process.env.ID.split(',').map(Number):Array.from({length:16},(_,i)=>i))
  if(process.env.DEBUG)console.log(JSON.stringify(rows))
  for(const row of rows){
    const detail=JSON.stringify(row)
    if(row.armrest)assert(row.arm>=-5&&row.arm<14&&row.cuff>=-5,detail)
    else{
      assert(row.width<.284,detail)
      if(row.folded)assert(row.above>.046&&row.contact<14,detail)
      else assert(row.reach>.193,detail)
    }
  }
  console.log('Checked',rows.length,'resting poses across sofas and shared benches.')
}finally{await browser?.close();await server.close()}
