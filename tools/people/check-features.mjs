// Check every named guest on the actual GLBs. No room or WebGL context.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-fittings',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl']})
  const page=await browser.newPage()
  await page.route('**/__fitting',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Fitting</title>'}))
  await page.goto(new URL('/__fitting',server.resolvedUrls.local[0]).href)
  const result=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const {dressGuest}=await import('/src/world/wardrobe.ts')
    const {portraitRoster}=await import('/src/sim/customers.ts')
    const shapes=['breadth','chin','jaw','nose']
    const names=portraitRoster().sort((a,b)=>a.portrait-b.portrait)
    const unique=new Set(),frames=new Set()
    let visitors=0,glasses=0,maxDelta=0,clearance=1
    for(const {name,portrait:id} of names){
      const actor=await makePerson(id,'guest')
      const root=actor.root
      root.userData.customer=name
      dressGuest(root,id,name,0)
      const head=root.getObjectByName('actor_head'),frame=root.getObjectByName('spectacles')
      const controls=shapes.map(key=>head.morphTargetDictionary[key])
      if(id===3){
        const {clothPanel}=head.geometry.attributes
        const dressed=clothPanel.array.reduce((sum,x)=>sum+(x===255),0)
        if(dressed!==668)throw Error('Scarf no longer covers exactly the cloth islands')
        const body=root.getObjectByName('actor_body'),g=body.geometry
        const p=g.attributes.position,first=p.count-14
        // The side insets share the seam bindings. In a seated pose the
        // knee can pull the inset 15 cm from the top of the same panel.
        if(first!==2270||g.index.count!==10932)throw Error('Missing tunic side panels')
        for(let i=first;i<p.count;i++){
          if(!g.attributes.clothPanel.getX(i))throw Error('Undyed side panel')
          let joined=false
          for(let j=0;j<first;j++){
            if(p.getY(j)!==p.getY(i)||p.getX(j)!==p.getX(i)||p.getZ(j)!==p.getZ(i))continue
            joined=['skinIndex','skinWeight'].every(key=>[0,1,2,3].every(k=>
              g.attributes[key].getComponent(i,k)===g.attributes[key].getComponent(j,k)))
            if(joined)break
          }
          if(!joined)throw Error('Detached tunic seam')
        }
        // Some speech targets move folds against the jaw. Eyelids and
        // brows should always remain on the undyed facial islands.
        for(const key of ['blink','squint','brow']){
          const target=head.geometry.morphAttributes.position[head.morphTargetDictionary[key]]
          for(let i=0;i<clothPanel.count;i++){
            if(!clothPanel.getX(i))continue
            if(target.getX(i)||target.getY(i)||target.getZ(i))throw Error('Facial expression overlaps scarf')
          }
        }
      }
      const signature=()=>controls.map(i=>head.morphTargetInfluences[i]).join(',')
      const before=signature()
      if(!before||unique.has(before))throw Error('Missing or repeated head weights for '+name)
      unique.add(before)
      // Expressions get their own capture. Only the neutral shape should
      // differ at rest. Check the actual displacement on this sitter.
      const delta=root.position.clone(),v=delta.clone()
      const targets=head.geometry.morphAttributes.position
      const vertices=head.geometry.attributes.position.count
      for(let i=0;i<vertices;i++){
        delta.set(0,0,0)
        for(const c of controls)delta.addScaledVector(v.fromBufferAttribute(targets[c],i),head.morphTargetInfluences[c])
        maxDelta=Math.max(maxDelta,delta.length())
      }
      if(frame){
        if(root.getObjectByName('actor_glasses')?.visible)throw Error('Double glasses on '+name)
        if(frame.parent.name!=='Head')throw Error('Detached frame on '+name)
        frames.add(id)
        glasses++
      }
      Object.assign(root.userData,{main:true,checking:true,ownerPoint:v.clone().set(.16,1.62,1.4)})
      for(let t=0;t<8;t++){
        actor.update(.08,t<2,t>=3)
        if(signature()!==before)throw Error('Expression overwrote head shape for '+name)
        if(!frame||t%3!==1)continue
        // Project the rim onto a plane normal to each eye axis. A frame
        // or bridge crossing the pupil reads as a dark stripe in close-up.
        root.updateMatrixWorld(true)
        for(const side of ['L','R']){
          const eye=root.getObjectByName(side+'Eye')
          const local=eye.matrixWorld.clone().invert().multiply(frame.matrixWorld)
          const vertices=frame.geometry.attributes.position
          for(let i=0;i<vertices.count;i++){
            v.fromBufferAttribute(vertices,i).applyMatrix4(local)
            if(v.x>0)clearance=Math.min(clearance,Math.hypot(v.y,v.z))
          }
        }
      }
      actor.dispose()
      visitors++
    }
    return {visitors,glasses,rigs:frames.size,clearance,maxDelta}
  })
  const details=JSON.stringify(result)
  assert.equal(result.visitors,208,details)
  assert.equal(result.rigs,16,details)
  assert(result.clearance>.006,details)
  assert(result.maxDelta>.005&&result.maxDelta<.015,details)
  console.log('Verified named facial shapes, animated expressions and frame clearances',details)
}finally{
  await browser?.close()
  await server.close()
}
