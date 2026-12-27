// Measure the standing cast through the live order cameras with no WebGL or shop build.
// Add DETAIL=1 to see individual heights over the first 3.8 seconds at the register.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-stature',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl']})
  const page=await browser.newPage()
  await page.route('**/__height',r=>r.fulfill({contentType:'text/html',body:'<title>Standing guests</title>'}))
  await page.goto(new URL('/__height',server.resolvedUrls.local[0]).href)
  const rows=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const {dressGuest}=await import('/src/world/wardrobe.ts')
    const {portraitRoster}=await import('/src/sim/customers.ts')
    const {lane}=await import('/src/world/castPath.ts')
    const {aim}=await import('/src/world/room.ts')
    const {PerspectiveCamera,Vector2,Vector3}=await import('/node_modules/three/build/three.module.js')
    const cameras=[[1000,620],[390,844],[360,640]].map(([width,height])=>{
      const camera=new PerspectiveCamera(52,width/height,.014,70)
      aim({camera,config:{clip:{value:new Vector2()},focus:{},aperture:{}}},'floor',true,width,height)
      camera.updateMatrixWorld()
      return {camera,height}
    })
    const {x,z}=lane(0)
    const mid=new Vector3(),other=new Vector3(),projected=new Vector3(),vertex=new Vector3()
    const median=a=>{
      a.sort((a,b)=>a-b)
      return (a[37]+a[38])/2
    }
    const rows=[]
    for(const {name,portrait} of portraitRoster().sort((a,b)=>a.portrait-b.portrait)){
      const guest=await makePerson(portrait,'guest'),{root}=guest
      dressGuest(root,portrait,name,0)
      root.position.set(x,0,z)
      Object.assign(root.userData,{customer:name,main:true,activity:'waiting',task:'line',atTill:true,
        ownerPoint:cameras[0].camera.position.clone().sub(root.position)})
      const left=root.getObjectByName('LEye'),right=root.getObjectByName('REye')
      // A shorter reach can drop a fingertip below the counter during
      // the greeting. Check the deformed skin, including the fingertips.
      const body=root.getObjectByName('actor_body')
      const {skinIndex,skinWeight}=body.geometry.attributes
      const hand=[]
      for(let i=0;i<skinIndex.count;i++)for(let j=0;j<4;j++){
        if(skinWeight.getComponent(i,j)<.15)continue
        const bone=body.skeleton.bones[skinIndex.getComponent(i,j)]
        if(!/Hand|Finger/.test(bone.name))continue
        hand.push(i)
        break
      }
      const heights=[],pixels=[]
      let clip=0,clearance=Infinity
      for(let i=1;i<=76;i++){
        guest.update(.05,false,i<=53)
        root.updateMatrixWorld(true)
        for(const index of hand){
          body.getVertexPosition(index,vertex).applyMatrix4(body.matrixWorld)
          clearance=Math.min(clearance,Math.max(-.48-vertex.z,vertex.y-1.036))
        }
        left.getWorldPosition(mid).lerp(right.getWorldPosition(other),.5)
        heights.push(Math.round(1000*mid.y))
        for(const {camera,height} of cameras){
          projected.copy(mid).project(camera)
          clip=Math.max(clip,Math.abs(projected.y),Math.abs(projected.x))
          if(camera===cameras[0].camera)pixels.push(Math.round(height*(1-projected.y)/2))
        }
      }
      rows.push({name,portrait,rig:root.userData.rig,mm:median(heights),y:median(pixels),clip,clearance})
      guest.dispose()
    }
    return rows
  })
  if(process.env.DETAIL)console.table(rows)
  const closest=rows.reduce((a,b)=>a.clearance<b.clearance?a:b)
  assert(Number.isFinite(closest.clearance)&&closest.clearance>.002,JSON.stringify(closest))
  console.log(closest.name,'minimum counter clearance',Math.round(closest.clearance*1000),'mm')
  assert(rows.every(r=>r.clip<.9),'A guest’s eyes left the inner 90% of an order camera')
  for(const rig of ['f','m']){
    const group=rows.filter(r=>r.rig===rig)
    const heights=group.map(r=>r.mm),pixels=group.map(r=>r.y)
    const spread=Math.max(...heights)-Math.min(...heights)
    // A few leaning guests can stretch the range. Also bound the densest
    // five-pixel band so the rest cannot snap back onto a single row.
    const peak=Math.max(...pixels.map(y=>pixels.filter(p=>Math.abs(p-y)<=2).length))
    console.log(rig,group.length,'guests',spread,'mm range,',peak,'in the densest 5 px band')
    assert(spread>75&&spread<150)
    assert(peak<group.length*.32)
  }
}finally{await browser?.close();await server.close()}
