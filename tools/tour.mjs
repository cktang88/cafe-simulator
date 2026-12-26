// Use a real Three camera, movement, UI and simulation on both paths. With
// WEBGL=1 also load and display the full model, lighting, rigs and back rooms.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {strict as assert} from 'node:assert'
import {mkdirSync} from 'node:fs'
import {openDay,startOrder,finishOrder,serveOrder,setHouse,validateGame} from '../src/sim/index.ts'
import {arrive} from '../src/sim/customers.ts'
import {fresh,key} from '../src/state.ts'
import {seating} from '../src/world/seating.ts'
import {lane} from '../src/world/castPath.ts'

const live=!!process.env.WEBGL
const frames=process.env.FRAMES||'frames/'+(live?'walk-live':'walk')
mkdirSync(frames,{recursive:true})
const server=await createServer({optimizeDeps:{include:['react-dom']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false},cacheDir:'node_modules/.vite-tour',
plugins:[{name:'floor-study',enforce:'pre',
  transform(src,id){
    // The test uses its own GL-free venue. Bypass only the canvas probe
    // so that --disable-webgl can still exercise real camera controls.
    if(!live&&id.endsWith('/World.tsx'))return src.replace('useState(graphicsEnabled)','useState(true)')
    if(live&&id.endsWith('/world/drawing/drive.ts'))return src.replace('swap=!!fence',`
        window.__drawn=quick?'moving':[
          ...l.camera.position.toArray(),...l.camera.quaternion.toArray(),
          ...l.camera.projectionMatrix.toArray(),!!l.actors.getObjectByName('clear-7-1')
        ].join('|')
        swap=!!fence`)
    if(live&&id.endsWith('/world/walkRender/view.ts'))return src.replace('    get ready(){return warm}', '    get ready(){window.__travel=this;return warm}')
    if(!id.endsWith('/world/venue.ts'))return
    if(live)return src.replace('const lens=new Lens(canvas,quality)','const lens=window.__lens=new Lens(canvas,quality)')
    return `
    import * as T from 'three'
    import {seating} from './seating'
    import {lane} from './castPath'
    export function venue(canvas,quality,g) {
      const gl={isContextLost:()=>false,flush:()=>{},fenceSync:()=>null}
      const config={clip:{value:new T.Vector2()},focus:{},aperture:{},quality:{}}
      const actors=new T.Group(),camera=new T.PerspectiveCamera()
      const stage={staticRoot:new T.Group(),actors}
      const lens=window.__lens={...stage,camera,config,software:false,renderer:{getContext:()=>gl},
        resize(w,h){camera.aspect=w/h},render(){},select(){}}
      const seats=seating(g.decor.layout,g.decor.pieces).flatMap(p=>p.seats)
      const room={colliders:[],syncDisplays:()=>false,setSun(){},animate:()=>false,sync(){
        actors.clear()
        function actor(q,pos,activity){
          const root=new T.Group()
          root.position.set(pos.x,0,pos.z)
          root.userData={customer:q.customer,activity,member:0}
          actors.add(root)
        }
        g.orders.forEach((o,i)=>actor(o,lane(i),'waiting'))
        g.guests.forEach(q=>actor(q,seats.find(s=>s.id===q.chairs[0]),'seated'))
      }}
      return {lens,visit:async()=>({stage,room}),close(){}}
    }`
  }
}]})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage',live?'--enable-unsafe-swiftshader':'--disable-webgl']})
const wide={width:+process.env.W||969,height:+process.env.H||596}
const page=await browser.newPage({viewport:wide,hasTouch:true})
page.setDefaultTimeout(live?210000:29000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message.slice(0,170)))
page.on('console',m=>{if(/Walk renderer unavailable|WebGL:.*error|Could not initialize world|Error creating|shader error/i.test(m.text()))errors.push(m.text().slice(0,130))})
const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
const click=name=>button(name).click()
const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
const tick=async()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
const aim=async (from,to)=>{
 await page.evaluate(({from,to})=>{
   const c=window.__lens.camera
   c.position.set(...from)
   c.lookAt(...to)
 },{from,to})
 // Trigger the same view update that an actual drag requests.
 await page.mouse.move(106,235)
 await page.mouse.down()
 await page.mouse.move(107,235)
 await page.mouse.up()
 await tick()
}
const shot=async name=>{
 await page.evaluate(()=>document.fonts.ready)
 if(live&&name!=='failure'){
   // The simulation and DOM can be ready while the last GPU frame still
   // shows the previous room. Wait for the submitted view to be displayed.
   await page.waitForFunction(()=>{
     const l=window.__lens,c=l.camera
     const pose=[...c.position.toArray(),...c.quaternion.toArray(),...c.projectionMatrix.toArray(),!!l.actors.getObjectByName('clear-7-1')].join('|')
     return window.__drawn===pose&&!document.querySelector('.walk-film')
   })
   await page.evaluate(async()=>{
     const gl=window.__lens.renderer.getContext()
     const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
     if(!fence)return
     gl.flush()
     while(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)
       await new Promise(resolve=>requestAnimationFrame(resolve))
     gl.deleteSync(fence)
   })
   await tick()
 }
 await page.screenshot({path:frames+'/'+name+'.jpg',quality:94})
 console.log(name,await page.locator('.walk-action').allTextContents())
}
const waitForSpeaker=async name=>{
 if(!live)return
 await page.waitForFunction(name=>{
   const l=window.__lens
   const actor=l.actors.children.find(a=>a.userData.customer===name&&a.userData.member===0)
   return l.camera.view?.enabled&&actor?.userData.checking
 },name)
 // Let the guest finish turning from a screen or book to the visitor.
 await page.waitForFunction(name=>{
   const l=window.__lens
   const guest=l.actors.children.find(a=>a.userData.customer===name&&a.userData.member===0)
   return ['LEye','REye'].every(key=>{
     const eye=guest?.getObjectByName(key)
     if(!eye)return false
     const axis=eye.position.clone().set(1,0,0).applyQuaternion(eye.getWorldQuaternion(eye.quaternion.clone()))
     const toward=l.camera.position.clone().sub(eye.getWorldPosition(eye.position.clone()))
     return axis.angleTo(toward)<.054
   })
 },name)
}
const pose=()=>page.evaluate(()=>[...window.__lens.camera.position.toArray(),...window.__lens.camera.quaternion.toArray()])
const waitScene=async view=>page.locator('canvas.shown[data-view="'+view+'"]').waitFor()
const fit=()=>page.evaluate(()=>{
 const issues=[]
 for(const el of document.querySelectorAll('.walk-controls button,.modal button')){
   const r=el.getBoundingClientRect()
   if(!r.width||el.closest('[inert]'))continue
   if(r.x<0||r.y<0||r.right>innerWidth||r.bottom>innerHeight||
      !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))issues.push(el.outerHTML.slice(0,92))
 }
 return issues
})
try{
 if(!live){
   // Planning can be reached directly at either station while walking.
   // Loading and closing a test-pour slip should consume nothing.
   const plan=fresh(14).game
   await page.addInitScript(({key,plan})=>{
     if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({game:plan,stage:'play'}))
   },{key,plan})
   await page.goto(server.resolvedUrls.local[0]+'?renderer=local')
   await waitScene('floor')
   for(const [room,label,from,to] of [
     ['bar','Espresso bar',[-1.607,1.616,1.18],[-1.607,1.258,0]],
     ['tea','Tea station',[.149,1.616,2.62],[.149,1.202,3.834]],
   ]){
     await click('Walk around')
     await button('Exit walk mode').waitFor()
     await tick()
     await aim(from,to)
     await button(label).waitFor()
     await page.keyboard.press('e')
     await waitScene(room)
     await click('Test pour')
     await page.getByLabel('Test recipe').waitFor()
     await page.keyboard.press('Escape')
     await click('Back to counter')
     await waitScene('floor')
   }
   assert.deepEqual(await read(),plan)
 }
 const g=fresh(14).game
 setHouse(g,{service:'here'});openDay(g)
 const first=g.orders[0].id
 startOrder(g,first);finishOrder(g,first,.9);serveOrder(g,first)
 const person=g.guests[0]
 person.chairs=['9-0']
 g.clearing=['hot','iced'].map((cups,i)=>({chairs:['7-'+i],cups,plates:1,water:i===1,returned:false,from:g.time,due:g.time+8}))
 setHouse(g,{service:'takeaway'})
 for(let i=0;i<4&&!g.orders.length;i++)arrive(g)
 const ticket=g.orders[0]
 assert(ticket&&validateGame(g))
 await page.addInitScript(({key,g})=>{
    localStorage.setItem(key,JSON.stringify({game:g,stage:'play'}))
    localStorage.setItem('cd.sound','off')
 },{key,g})
 await page.goto(server.resolvedUrls.local[0]+'?renderer=local')
 await waitScene('floor')
 assert.equal(await button('Resume').count(),1)
 await click('Walk around')
 await button('Talk to '+ticket.customer).waitFor()
 await shot('at-counter')
 const start=await pose()
 await page.keyboard.press('e')
 await button('Small talk').waitFor()
 await waitForSpeaker(ticket.customer)
 await shot('small-talk')
 if(live && process.env.PORTRAIT){
   await page.setViewportSize({width:393,height:852})
   await page.waitForFunction(()=>window.__lens.camera.view?.fullWidth===393)
   await shot('phone-talk')
   await page.setViewportSize(wide)
 }
 await page.keyboard.press('Escape')
 assert.equal(await page.locator('.walk-controls').count(),1)
 await page.keyboard.press('Enter')
 assert.equal((await read()).orders[0].status,'waiting')
 if(!live){
   for(const [width,height] of [[320,568],[390,844],[667,375],[768,1024],[1450,822]]){
     await page.setViewportSize({width,height})
     await tick()
     assert.deepEqual(await fit(),[],width+' walk controls')
     await shot('walk-'+width)
     assert.deepEqual(await pose(),start)
   }
   await page.setViewportSize(wide)
 }
 if(live&&process.env.WORKER){
   await page.waitForFunction(()=>window.__travel?.ready||window.__travel?.active===false)
   assert.ok(await page.evaluate(()=>window.__travel.ready),'No warm worker')
   const initial=await page.evaluate(()=>window.__travel.stats)
   const clock=Date.now()
   await page.keyboard.down('d')
   try{
     await page.waitForFunction(n=>!window.__travel.active||window.__travel.stats.frames>=n+4,initial.frames)
     const data=await page.evaluate(()=>{
       const film=document.querySelector('.walk-film')
       return {...window.__travel.stats,w:film.width,h:film.height,pointer:getComputedStyle(film).pointerEvents}
     })
     assert.equal(data.pointer,'none')
     console.log('Walking',Date.now()-clock,data)
   }finally{await page.keyboard.up('d')}
   await page.waitForFunction(()=>!document.querySelector('.walk-film'))
   await shot('settled')
   await page.waitForFunction(()=>window.__travel.ready)
 }
 await page.keyboard.down('d')
 await page.waitForFunction(x=>window.__lens.camera.position.x>x+.06,start[0])
 await page.keyboard.up('d')
 // The saved visitor is actually seated. Look at that chair from the aisle.
 const chair=seating(g.decor.layout,g.decor.pieces).flatMap(f=>f.seats).find(s=>s.id===person.chairs[0])
 await aim([-.24,1.616,-3.34],[chair.x,1.261,chair.z])
 await button('Check on '+person.customer).waitFor()
 await shot('reader')
 await page.keyboard.press('e')
 await button('Bring water').waitFor()
 await waitForSpeaker(person.customer)
 await shot('check-in')
 if(!live){
   for(const [width,height] of [[320,568],[390,844],[667,375],[1280,800]]){
     await page.setViewportSize({width,height})
     await tick()
     assert.deepEqual(await fit(),[],width+' table visit')
   }
   await page.setViewportSize(wide)
 }
 await click('Bring water')
 assert.equal((await read()).guests[0].attention.kind,'water')
 if(live){
   await page.waitForFunction(()=>window.__lens.actors.getObjectByName('water-and-napkin'))
   await shot('water')
 }
 await click('Back to the floor')
 if(live)await page.waitForFunction(()=>!window.__lens.camera.view?.enabled)
 await aim([2.54,1.616,-4.1],[3.63,.79,-4.486])
 await button('Clear B4').waitFor()
 if(live)await page.waitForFunction(()=>window.__lens.actors.getObjectByName('clear-7-1'))
 await shot('dishes')
 await page.keyboard.press('e')
 await button('Clear B4').waitFor({state:'detached'})
 const cleared=await read()
 assert.equal(cleared.clearing,undefined)
 assert.equal(cleared.guests[0].customer,person.customer)
 if(live){
   await page.waitForFunction(()=>!window.__lens.actors.getObjectByName('clear-7-1'))
   await shot('cleared')
 }
 await aim([-2.53,1.616,2.22],[-4.79,1.39,2.61])
 await button('Stockroom').waitFor()
 await shot('passage')
 await page.keyboard.press('f')
 await waitScene('stock')
 await aim([0,1.616,.28],[1.92,1.88,-.145])
 await button('Chilled drinks').waitFor()
 await shot('fridge')
 await page.keyboard.press('e')
 await page.getByText('On the shelf').waitFor()
 assert.equal(await page.locator('.walk-controls').count(),0)
 await page.keyboard.press('Escape')
 await click('Back to counter')
 await waitScene('floor')
 await page.keyboard.press('w')
 await button('Exit walk mode').waitFor()
 await page.keyboard.press('c')
 await page.locator('.ticket').waitFor()
 assert.equal((await read()).time,g.time)
 await click('Resume')
 await click('Walk around')
 await button('Pause').waitFor()
 await page.waitForFunction(t=>document.querySelector('.walk-clock span')?.textContent!==t,'7:00 AM')
 await click('Pause')
 await page.keyboard.press('Escape')
 await button('Resume').waitFor()
 if(live&&process.env.WORKER)await page.waitForFunction(()=>!window.__travel.active&&!document.querySelector('.walk-film'))
 assert(validateGame(await read()))
 assert.deepEqual(errors,[])
 console.log('Tour passed with '+(live?'live WebGL':'the light camera harness'))
} catch(e){
 await shot('failure').catch(()=>{})
 console.log('errors',errors,await page.locator('body').innerText().catch(()=>''))
 throw e
}finally{await browser.close();await server.close()}
