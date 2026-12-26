// Judge the actual three-dimensional opal profiles and task lighting in a
// small neutral rig. No people, baked probes or room meshes are needed.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'

const {FAST,OUT}=process.env
const server=await createServer({cacheDir:'node_modules/.vite-opal',logLevel:'warn',optimizeDeps:{exclude:['three']},
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try {
  const page=await browser.newPage({viewport:{width:758,height:342}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_'))errors.push(m.text().slice(0,550))})
  await page.route('**/opal',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="/bean.svg"><canvas></canvas>'}))
  await page.goto(server.resolvedUrls.local[0]+'opal')
  const {shots,tints,spill}=await page.evaluate(async({fast,shotsWanted})=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {Lens}=await import('/src/world/lens.ts')
    const {luminaire}=await import('/src/world/lamps.ts')
    const {furnitureMaterials}=await import('/src/world/finishes.ts')
    const {oak,choices}=await import('/src/sim/design.ts')
    const {batch,box,dispose,group}=await import('/src/world/build.ts')
    const lens=new Lens(document.querySelector('canvas'))
    const {scene,renderer,camera}=lens
    // A wide aperture selects the full optical kernel on CPU renderers.
    // The diffuser stays at the focus distance in both modes.
    if(!fast)lens.config.aperture.value=2.47
    const {width,height}=renderer.domElement
    const sun=new T.DirectionalLight(0xfff5ef,0)
    sun.position.set(5,2,-1)
    const fill=new T.DirectionalLight(0xffddaa,.48)
    fill.position.set(-3.5,3.8,4.5)
    const sky=new T.HemisphereLight(0xbbdcff,0xd99560,.35)
    scene.add(sun,fill,sky)
    const quick=fast?(await import('/src/world/fast.ts')).fast(scene):null
    const gl=renderer.getContext(),pixel=new Uint8Array(4)
    const v=new T.Vector3()
    function pick(x,y,z){
      v.set(x,y,z).project(camera)
      const i=Math.floor((v.x+1)*width/2),j=Math.floor((v.y+1)*height/2)
      if(i<0||j<0||i>=width||j>=height)throw Error('Sample off screen at '+[x,y,z])
      gl.readPixels(i,j,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      return [...pixel].slice(0,3)
    }
    const tints=[],shots={}
    function draw(name){
      quick?.update()
      lens.render(true,true)
      if(gl.getError())throw Error('GL error in '+name)
      if(shotsWanted)shots[name]=renderer.domElement.toDataURL('image/jpeg',.96)
    }
    camera.position.set(0,1.64,3.5)
    camera.fov=27
    camera.lookAt(0,1.64,0)
    camera.updateProjectionMatrix()
    lens.config.focus.value=3.5
    for(const [name,bulb,brightness,power] of [['normal',2800,100,0],['dim',2800,15,0],['bright',2800,160,0],
        ['warm',2200,100,0],['cool',5000,100,0],['day',2800,100,12.5]]){
      sun.intensity=power
      const rig=group(lens.staticRoot)
      const coat=new T.MeshStandardMaterial({color:0x604530,roughness:.77})
      box(rig,coat,0,1.88,-.86,6,4.5,.18)
      const palette=furnitureMaterials({...oak,bulb,brightness})
      for(const [i,shade] of choices.shade.entries()){
        luminaire(rig,{...palette,design:{...palette.design,shade}},(i-2.5)*.602,1.64,0,.223)
      }
      batch(rig)
      draw(name)
      const x=-1.505
      const sample=y=>pick(x,1.64+y,.223*Math.sqrt(1-y*y/(.223*.223)))
      // A fixed, wide bloom tap used to duplicate the gleam on this
      // brass socket as a vertical streak nearly 17 pixels to its right.
      let streak=0
      const lines=new Uint8Array(4*10*11)
      gl.readPixels(89,height-117,10,11,gl.RGBA,gl.UNSIGNED_BYTE,lines)
      for(let i=0;i<10;i++){
        let average=0
        for(let j=0;j<11;j++)average+=lines[(j*10+i)*4]/11
        streak=Math.max(streak,Math.round(average))
      }
      tints.push({name,upper:sample(.168),core:sample(0),lower:sample(-.177),streak})
      dispose(rig)
    }
    // Probe the light falling on real positions of the two shelf runs,
    // menu and painted ceiling. Use identical matte receivers to separate
    // the effect of a light from the way different finishes reflect it.
    const {hangLamps}=await import('/src/world/pendantLight.ts')
    const neutral=new T.MeshBasicMaterial({color:0x513d35})
    const mounts=group(lens.staticRoot)
    box(mounts,neutral,0,1.96,4.307,10,3.92,.05)
    box(mounts,neutral,-4.982,1.96,.188,.04,3.92,3.44)
    box(mounts,neutral,0,3.944,-1.85,10,.05,12.2)
    sun.intensity=0
    lens.config.night.value=1
    lens.config.aperture.value=.355
    const spill={}
    const sampleWall=(name,settings)=>{
      hangLamps(lens,fill,{...oak,...settings})
      draw(name)
      return {
        menu:pick(.634,2.66,4.282),
        bottom:pick(.634,1.79,4.282),
        shelf:pick(2.81,1.31,4.282),
        end:pick(4.64,1.31,4.282),
      }
    }
    camera.fov=47
    camera.position.set(0,1.82,-2.02)
    camera.lookAt(0,1.82,4.28)
    camera.updateProjectionMatrix()
    lens.config.focus.value=6.3
    spill.off=sampleWall('off',{taskLight:0})
    spill.on=sampleWall('on',{taskLight:100})
    // Read the guest-facing tickets on each tier and a point outside
    // the case. The counter reflection should stay local to the display.
    const tickets=box(mounts,neutral,1.755,1.37,-.229,2.2,.59,.06)
    camera.position.set(1.755,1.37,-2.23)
    camera.lookAt(1.755,1.37,-.259)
    lens.config.focus.value=1.97
    for(const taskLight of [0,100]){
      hangLamps(lens,fill,{...oak,taskLight})
      draw('case-'+taskLight)
      spill['case'+taskLight]={
        lower:pick(1.755,1.237,-.259),upper:pick(1.755,1.478,-.259),end:pick(2.76,1.237,-.259),
      }
    }
    tickets.visible=false
    camera.position.set(.12,1.36,.62)
    camera.lookAt(-4.91,1.48,.19)
    lens.config.focus.value=5
    for(const side of [0,100]){
      hangLamps(lens,fill,{...oak,taskLight:side})
      draw('side'+side)
      spill['side'+side]=pick(-4.962,1.53,.18)
    }
    camera.position.set(2.66,1.16,-2.12)
    camera.up.set(0,0,-1)
    camera.lookAt(2.66,3.919,-2.12)
    lens.config.focus.value=2.76
    for(const shade of ['globe','cone']){
      hangLamps(lens,fill,{...oak,shade})
      draw('ceiling-'+shade)
      spill[shade]=pick(2.66,3.919,-2.12)
    }
    // Compare the light falling on identical pieces of wood in the
    // inner and outer table positions and directly below the pendant.
    const {seating}=await import('/src/world/seating.ts')
    const layout=Array(12).fill('bistro')
    const [inner,outer]=seating(layout).slice(6,8)
    camera.fov=58
    camera.position.set(2.66,3.28,inner.z)
    camera.lookAt(2.66,.74,inner.z)
    camera.updateProjectionMatrix()
    lens.config.focus.value=2.54
    const bench=box(mounts,neutral,2.66,.70,inner.z,4.3,.08,3.8)
    const seat=(name,shade,brightness=100)=>{
      hangLamps(lens,fill,{...oak,shade,brightness})
      draw('tables-'+name)
      const y=bench.position.y+.04
      return {
        inner:pick(inner.x,y,inner.z),outer:pick(outer.x,y,outer.z),
        under:pick(2.66,y,-4.31),between:pick(2.66,y,-3.215),
      }
    }
    spill.dark=seat('off','globe',0)
    spill.opal=seat('globe','globe')
    spill.metal=seat('cone','cone')
    bench.position.y=-.04
    spill.floor=seat('floor','globe')
    dispose(mounts)
    quick?.dispose()
    lens.dispose()
    return {shots,tints,spill}
  },{fast:!!FAST,shotsWanted:!!OUT})
  assert.deepEqual(errors,[])
  if(OUT){
    await mkdir(OUT,{recursive:true})
    for(const [name,image] of Object.entries(shots))await writeFile(OUT+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
  }
  for(const s of tints){
    console.log(s.name,s.upper,s.core,s.lower,s.streak)
    assert.ok(s.streak<54,'bloom repeated a brass highlight')
    if(s.name!=='day'){
      assert.ok(s.core[1]>s.upper[1]+18,'collar should darken the bulb')
      assert.ok(s.core[1]>s.lower[1]+12,'bottom should retain shading')
    }
  }
  console.log('spill',spill)
  assert.ok(spill.on.menu[0]>spill.off.menu[0]+21)
  assert.ok(spill.on.bottom[0]>spill.off.bottom[0]+21)
  assert.ok(spill.on.shelf[0]>spill.off.shelf[0]+21)
  assert.deepEqual(spill.on.end,spill.off.end)
  for(const tier of ['lower','upper'])assert.ok(spill.case100[tier][0]>spill.case0[tier][0]+18)
  assert.deepEqual(spill.case100.end,spill.case0.end)
  assert.ok(spill.side100[0]>spill.side0[0]+21)
  assert.ok(spill.globe[0]>spill.cone[0]+18)
  const {opal,dark,metal,floor}=spill
  for(const seat of ['inner','outer']){
    assert.ok(opal[seat][0]>dark[seat][0]+20,'dark table at '+seat)
    assert.ok(opal[seat][0]>metal[seat][0]+12,'shade has no effect at '+seat)
    assert.ok(opal[seat][0]>floor.under[0],'a brighter floor than table at '+seat)
  }
  assert.ok(metal.under[0]>dark.under[0]+25,'cone lost its pool')
  assert.ok(opal.between[0]>dark.between[0]+15&&opal.between[0]<opal.under[0],'row transition')
  const sample=name=>tints.find(s=>s.name===name)
  assert.ok(sample('normal').core[1]>sample('dim').core[1]+55)
  assert.ok(sample('bright').core[1]>sample('normal').core[1]+6)
  assert.ok(sample('cool').core[2]>sample('warm').core[2]+32)
  assert.ok(sample('day').upper[2]>sample('normal').upper[2]+5)
}finally{await browser.close();await server.close()}
