// Check the back posts against seated guest meshes without creating WebGL.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({cacheDir:'node_modules/.vite-chair',logLevel:'warn',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl']})
  const page=await browser.newPage()
  await page.route('**/__chair',r=>r.fulfill({contentType:'text/html',body:'<title>Seat check</title>'}))
  await page.goto(server.resolvedUrls.local[0]+'__chair')
  const results=await page.evaluate(async ids=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {makePerson}=await import('/src/world/people.ts')
    const {chairs}=await import('/src/world/furnish.ts')
    const {oak}=await import('/src/sim/design.ts')
    const {surfaces}=await import('/src/world/interior.ts')
    const {dispose}=await import('/src/world/build.ts')
    const point=new T.Vector3(),near=point.clone()
    const profiles=[0,50,100].map(bend=>{
      const model=new T.Group(),palette=surfaces('oak',{...oak,bend,chair:'hoop'})
      chairs(model,palette,0,0,0)
      const rails=['Steam bend','Inner bow'].map(name=>{
        const {radius,path,tubularSegments}=model.getObjectByName(name).geometry.parameters
        const nodes=path.getSpacedPoints(tubularSegments)
        const segments=nodes.slice(1).map((p,i)=>new T.Line3(nodes[i],p))
        return {name,radius,segments}
      })
      dispose(model)
      return {bend,rails}
    })
    const rows=[]
    for(const id of ids){
      const p=await makePerson(id,'guest'),{root}=p
      root.position.y=root.userData.rig==='f'?.018:.007
      Object.assign(root.userData,{seatHeight:.48,seated:1,furniture:'bistro',ready:true})
      const body=root.getObjectByName('actor_body'),count=body.geometry.attributes.position.count
      for(const pastime of ['laptop','read','phone','chat','call','break']){
        root.userData.pastime=pastime
        for(let k=0;k<12;k++)p.update(.14,false,false)
        root.updateMatrixWorld(true)
        let worst=1
        const record={id,pastime}
        for(let i=0;i<count;i++){
          body.getVertexPosition(i,point)
          point.applyMatrix4(body.matrixWorld)
          if(point.y>.946||point.z>-.03||point.y<.469||Math.abs(point.x)>.26)continue
          for(const {bend,rails} of profiles)for(const {name,radius,segments} of rails){
            for(const line of segments){
              if(point.y>Math.max(line.start.y,line.end.y)+.147||point.y<Math.min(line.start.y,line.end.y)-.147)continue
              line.closestPointToPoint(point,true,near)
              const gap=point.distanceTo(near)-radius
              if(gap<worst){
                worst=gap
                Object.assign(record,{bend,name,xyz:point.toArray().map(n=>Math.round(1000*n)).join('/'),mm:Math.round(gap*10000)/10})
              }
            }
          }
        }
        rows.push(record)
      }
      p.dispose()
    }
    return rows
  },process.argv.length>2?process.argv.slice(2).map(Number):Array.from({length:16},(_,i)=>i))
  const sorted=results.sort((a,b)=>a.mm-b.mm)
  console.table(sorted.slice(0,12))
  console.log(sorted.length,'seated poses,',sorted.filter(r=>r.mm<0).length,'with clothing contact')
  assert.ok(results.every(r=>Number.isFinite(r.mm)&&r.mm>=0))
}finally{
  await browser?.close()
  await server.close()
}
