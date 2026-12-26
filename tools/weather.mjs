// Exercise the actual depth targets in a tiny scene, without loading the
// café. Each color band occupies its own depth. Rain can only reach the
// background, whether the nearer surface is a wall or a moving character.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import assert from 'node:assert/strict'

const server=await createServer({cacheDir:'node_modules/.vite-rain',server:{host:'127.0.0.1',port:0,watch:null,hmr:false},logLevel:'error'})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader']})
const errors=[]
try {
 const viewport={width:420,height:264}
 const page=await browser.newPage({viewport})
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||/INVALID_OPERATION/.test(m.text()))errors.push(m.text().slice(0,600))})
 await page.route('**/weather-check',route=>route.fulfill({contentType:'text/html',body:'<link rel="icon" href="/bean.svg">'}))
 await page.goto(server.resolvedUrls.local[0]+'weather-check')
 const results=await page.evaluate(async({width:w,height:h})=>{
   const {Lens,Stage}=await import('/src/world/lens.ts')
   const T=await import('/node_modules/three/build/three.module.js')
   const lens=new Lens(document.createElement('canvas'))
   const {renderer,camera}=lens
   const gl=renderer.getContext()
   function pixels(){
     const out=new Uint8Array(4*w*h)
     gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,out)
     return out
   }
   function delta(a,b){
     const result=[0,0,0]
     for(let y=0;y<h;y++)for(let x=0;x<w;x++){
       const i=(y*w+x)*4
       const d=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])
       if(d>2)result[x<w*.23?0:x>w*.77?2:1]++
     }
     return result
   }
   let submitted=0
   const cases=[]
   for(const [name,exterior,side,actor,shift,quality] of [
     ['front',1,false,true,0,1],['side',1,true,false,0,1],['kitchen',2,true,true,.027,0],
     ['portrait offset',1,false,true,.03,1],['studio',0,true,true,0,1],
   ]){
     const stage=new Stage()
     const anchor=new T.Group(),live=new T.Group()
     stage.staticRoot.add(anchor);stage.actors.add(live)
     live.userData.street=true
     if(side){
       anchor.rotation.y=live.rotation.y=-Math.PI/2
       anchor.position.set(exterior===2?1.7:4,1.69,-3.3)
     }else anchor.position.set(-2.9,1.65,-7.02)
     live.position.copy(anchor.position)
     camera.position.copy(anchor.position)
     camera.quaternion.copy(anchor.quaternion)
     camera.clearViewOffset()
     if(shift)camera.setViewOffset(w,h,shift*w,h*.06,w,h)
     camera.fov=58
     camera.updateProjectionMatrix()
     function panel(parent,x,z,width,color){
       const o=new T.Mesh(new T.PlaneGeometry(width,18),new T.MeshBasicMaterial({color}))
       parent.add(o);o.position.set(x,0,-z)
       o.onBeforeRender=()=>submitted++
       return o
     }
     const far=panel(anchor,0,12,44,0x9098a1)
     const ledge=panel(anchor,-.615,.656,.77,0x885830)
     const guest=actor?panel(live,.615,.656,.77,0xa06333):null
     stage.config.exterior.value=exterior
     stage.config.rain.value=1
     lens.select(stage)
     lens.config.quality.value=quality
     lens.config.weatherTime.value=0
     lens.render()
     const first=pixels(),draws=submitted
     lens.config.weatherTime.value=2.8
     lens.present()
     const second=pixels(),repeats=submitted-draws
     lens.render(true,false)
     const full=pixels()
     stage.config.rain.value=0
     lens.render()
     const clear=pixels()
     cases.push({name,actor,repeats,motion:delta(first,second),redraw:delta(second,full),wet:delta(clear,first)})
     for(const o of [far,ledge,guest])if(o){o.material.dispose();o.geometry.dispose()}
   }
   // Compare an identical wall section on the static and animated layers.
   // A figure moving from the door to the street must keep the same tint.
   const stage=new Stage()
   lens.select(stage)
   camera.clearViewOffset()
   camera.position.set(-1.64,1.1,-6.52)
   camera.rotation.set(0,0,0)
   camera.updateProjectionMatrix()
   stage.config.exterior.value=1
   lens.config.quality.value=0
   const wall=new T.Mesh(new T.PlaneGeometry(60,60),new T.MeshBasicMaterial({color:0x925b38}))
   wall.position.set(-1.64,1.1,-16.52)
   wall.userData.street=true
   for(const [night,cloud] of [[0,0],[0,1],[1,1]]){
     stage.config.night.value=night
     stage.config.cloud.value=cloud
     stage.staticRoot.add(wall)
     lens.render()
     const plate=pixels()
     stage.actors.add(wall)
     lens.render()
     const figure=pixels()
     const i=(w*Math.floor(h*.5)+Math.floor(w*.5))*4
     for(let j=i;j<i+3;j++)if(Math.abs(plate[j]-figure[j])>1)throw Error('Exterior layers differ in the center')
     if(delta(plate,figure).some(x=>x>15))throw Error('Mismatched street lighting')
   }
   wall.material.dispose();wall.geometry.dispose()
   lens.dispose()
   return cases
 },viewport)
 assert.deepEqual(errors.filter(m=>!/multiple instances of Three/.test(m)),[])
 for(const {name,actor,repeats,motion,redraw,wet} of results){
   console.log(name,{motion,redraw,wet})
   assert.equal(repeats,0,'idle rain resubmitted the scene')
   assert.deepEqual(redraw,[0,0,0],name+' changed when redrawn from scratch')
   assert.equal(motion[0]+wet[0],0,'rain on the window frame')
   if(actor)assert.equal(motion[2]+wet[2],0,name+' rain on an actor')
   if(name==='studio')assert.deepEqual(wet,[0,0,0])
   else assert.ok(motion[1]>75&&wet[1]>10000,name+' missing the street or rain')
 }
}finally{await browser.close();await server.close()}
