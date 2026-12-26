// Render nursery specimens in the game's own light without loading a shift.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const {OUT='frames/planting',FAST,W=890,H=659}=process.env
const server=await createServer({cacheDir:'node_modules/.vite-plants',logLevel:'warn',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  await server.listen()
  await mkdir(OUT,{recursive:true})
  const page=await browser.newPage({viewport:{width:+W,height:+H}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const url=server.resolvedUrls.local[0]
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><canvas></canvas>'}))
  await page.goto(url)
  const frames=await page.evaluate(async({useFast,only})=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {light}=await import('/src/world/light.ts')
    const {relight}=await import('/src/world/daylight.ts')
    const {surfaces}=await import('/src/world/interior.ts')
    const {palm}=await import('/src/world/palm.ts')
    const {props}=await import('/src/world/shop.ts')
    const {planters}=await import('/src/world/planting.ts')
    const {dressSills}=await import('/src/world/windowSills.ts')
    const {box,plane,group,dispose}=await import('/src/world/build.ts')
    const {ready}=await import('/src/world/readiness.ts')
    const {lampColor}=await import('/src/world/finishes.ts')
    const l=new Lens(document.querySelector('canvas'))
    const lamps=await light(l.scene,false,useFast)
    const quick=useFast?(await import('/src/world/fast.ts')).fast(l.scene):null
    const m=surfaces('oak')
    lamps.bounce.color.copy(lampColor(m.design.bulb))
    lamps.bounce.intensity=.0069*m.design.brightness
    lamps.sun.shadow.mapSize.set(1024,1024)
    Object.assign(lamps.sun.shadow.camera,{left:-2,right:2,top:2,bottom:-2})
    lamps.sun.shadow.camera.updateProjectionMatrix()
    const study=group(l.staticRoot),root=group(study)
    plane(root,m.plaster,0,1.8,-.6,7,3.8)
    plane(root,m.floor,0,0,0,8,8,-Math.PI/2)
    box(root,m.trim,0,.067,-.568,7,.133,.053)
    for(let i=0;i<3;i++)palm(group(root,(i-1)*1.03,0,0),m,(i+2)%3)
    await ready()
    l.camera.near=.014
    l.config.clip.value.set(.014,70)
    const shots={}
    function render(name,eye,target,fov,time,weather='Sunny'){
      if(only.length&&!only.includes(name))return
      relight(l,lamps,time,weather)
      l.camera.position.set(...eye)
      l.camera.fov=fov
      l.camera.lookAt(...target)
      l.camera.updateProjectionMatrix()
      l.config.aperture.value=.89
      l.config.focus.value=Math.hypot(...eye.map((v,i)=>v-target[i]))
      quick?.update()
      l.render()
      shots[name]=l.renderer.domElement.toDataURL('image/jpeg',.965)
    }
    render('palms',[.33,1.3,2.74],[0,.91,0],49,14)
    render('palm',[.32,1.235,1.236],[0,1.205,.066],44,13.4,'Overcast')
    render('fan',[.41,1.68,.549],[0,1.338,.116],40,13.52)
    render('planter',[-.114,.664,.89],[0,.352,0],45,14)
    if(only.includes('bay')||only.includes('flowers')||only.includes('ledge')){
      const {plantings}=await import('/src/world/storefrontGarden.ts')
      for(const child of root.children)child.visible=child.position.z<-.55||child.position.y===0&&child.isMesh===true
      const porch=group(root,1.378,.015,-8.676,Math.PI)
      plantings(porch,m.design)
      await ready()
      render('bay',[.516,1.106,1.984],[0,.822,-.02],51,14.6)
      porch.position.set(3.621,-.7,-8.402)
      const ledge=box(root,m.wood,0,.016,0,2.5,.045,.26)
      render('flowers',[.204,.432,.862],[.025,.333,0],43,14.62)
      render('ledge',[-.481,.236,.786],[-.06,.313,-.024],47,9.75,'Overcast')
      ledge.visible=false
      porch.visible=false
    }
    if(!only.length||only.includes('vines')||only.includes('ivy')){
      const garden=surfaces('canopy')
      const mount=group(root,4.935,-1.595,4.414,Math.PI/2)
      dressSills(mount,garden)
      for(const node of root.children)node.visible=node===mount||node.position.z<-.55
      box(root,m.iron,0,1,-.577,.17,4,.059)
      await ready()
      render('vines',[.12,.867,1.69],[0,.955,-.31],53,14.13)
      render('ivy',[-.331,1.158,.62],[0,1.006,-.38],47,11.5,'Overcast')
    }
    if(only.includes('sidepots')||only.includes('spider')||only.includes('drip')){
      const end=group(root,4.107,-.785,4.855,Math.PI/2)
      dressSills(end,m)
      for(const node of root.children)node.visible=node===end||node.position.z<-.55
      box(root,m.wood,0,-.023,-.03,5,.045,.226)
      box(root,m.trim,0,-.057,-.017,5,.021,.229)
      await ready()
      render('sidepots',[-.081,.49,.862],[0,.195,-.032],39,13.9)
      render('spider',[-.221,.356,.695],[-.122,.21,.044],42,11.4,'Overcast')
      render('drip',[-1.623,.432,.667],[-1.608,.13,.041],42,10.74,'Rain')
    }
    if(!only.length||only.includes('corners')||only.includes('cane')||only.includes('ficus')){
      for(const node of root.children)node.visible=node.position.z<=-.56||node.position.y===0&&node.isMesh===true
      const corners=surfaces('canopy')
      corners.design={...corners.design,foliage:'spare'}
      const front=await props(corners)
      // Recenter the two front pots without upsetting batched ceramics.
      for(const {x,z,yaw} of planters('spare')){
        const face=group(root,Math.sign(x)*.53,0,0,-yaw)
        const mount=group(face,-x,0,-z)
        mount.add(x>0?front:front.clone())
      }
      await ready()
      render('corners',[.12,1.253,2.438],[0,.999,-.11],51,13.94)
      render('cane',[.26,1.558,1.403],[.55,1.416,-.06],47,12.24,'Overcast')
      render('ficus',[-.23,1.368,1.39],[-.56,1.279,-.041],48,14.63)
    }
    if(only.includes('ferns')){
      for(const node of root.children)node.visible=node.position.z<=-.56||node.position.y===0&&node.isMesh===true
      const sides=await props(surfaces('canopy'))
      sides.updateMatrixWorld()
      for(const child of sides.children)if(child.position.y>.5)child.visible=false
      let count=0
      sides.traverse(o=>{
        if(o.name!=='Boston fern')return
        count++
        const pos=o.geometry.attributes.position
        const world=o.position.clone().setFromMatrixPosition(o.matrixWorld)
        const v=world.clone()
        for(let i=0;i<pos.count;i++){
          v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld)
          const radius=Math.hypot(v.x-world.x,v.z-world.z)
          if(v.x>4.766||v.x< -4.83||v.z> -.512||v.y>1.25||radius>(v.x>0?.463:.394))
            throw Error('Fern clips counter, sill or aisle at '+v.toArray())
        }
      })
      if(count!==2)throw Error('Expected one batched fern per side')
      for(const {x,z} of planters('garden').slice(2)){
        const face=group(root,Math.sign(x)*.57,0,0,Math.sign(x)*Math.PI/2)
        const mount=group(face,-x,0,-z)
        mount.add(x>0?sides:sides.clone())
      }
      await ready()
      render('ferns',[.099,1.143,2.045],[0,.733,.015],48,13.5)
    }
    if(only.includes('front')||only.includes('window')||only.includes('booth')||only.includes('sill')){
      const {architecture}=await import('/src/world/interior.ts')
      const {furnish}=await import('/src/world/furnish.ts')
      const {fresh}=await import('/src/state.ts')
      root.visible=false
      const game=fresh(2026).game,garden=surfaces('canopy')
      lamps.bounce.color.copy(lampColor(garden.design.bulb))
      lamps.bounce.intensity=.0069*garden.design.brightness
      Object.assign(lamps.sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8})
      lamps.sun.shadow.camera.updateProjectionMatrix()
      study.add(architecture(garden,undefined,game.brand),await props(garden),(await furnish(game.decor.layout,garden,game.decor.pieces)).root)
      await ready()
      render('front',[.015,1.5,1.18],[.005,1.38,-5],59,7)
      render('window',[.95,1.34,-3.4],[4.2,1.36,-6.15],63,7)
      render('sill',[2.8,1.31,-.304],[4.559,.759,-1.21],54,10)
      render('booth',[2.09,1.44,-6.08],[4.16,1.07,-7.23],58,10.2)
    }
    quick?.dispose()
    dispose(study)
    l.dispose()
    return shots
  },{useFast:!!FAST,only:process.argv.slice(2)})
  assert.deepEqual(errors,[])
  for(const [name,image] of Object.entries(frames)){
    const path=OUT+'/'+name+'.jpg'
    await writeFile(path,Buffer.from(image.split(',')[1],'base64'))
    console.log(path)
  }
}finally{
  await browser.close()
  await server.close()
}
