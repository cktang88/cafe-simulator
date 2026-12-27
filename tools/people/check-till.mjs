// Project an actual customer's eyes, brow and chin onto the running UI.
// node --import tsx tools/people/check-till.mjs
// WEBGL=1 loads the complete shop and saves review frames.
// READY=1 verifies a thumb swipe to a ready guest below the fold.
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createGame,openDay,setHouse,validateGame,startOrder,finishOrder} from '../../src/sim/index.ts'
import {arrive} from '../../src/sim/customers.ts'
import {key} from '../../src/state.ts'

const live=!!process.env.WEBGL
const ready=!!process.env.READY
const dir=process.env.FRAMES||'frames/till-ui'
const line=+(process.env.LINE||4)
const viewports=(process.env.SIZES||'960x620 393x852 320x568 667x375 768x1024').split(' ')
const g=createGame(+(process.env.SEED||45))
setHouse(g,{service:'takeaway'})
openDay(g)
for(let i=0;i<18&&g.orders.length<line;i++)arrive(g)
if(ready){
  assert(line>=4)
  const last=g.orders.at(-1).id
  assert.equal(startOrder(g,last),null)
  assert.equal(finishOrder(g,last,.95),null)
}
assert(g.orders.length===line&&validateGame(g))
const names=g.orders.map(q=>q.customer)
console.log('Queue',...names)
if(live)await mkdir(dir,{recursive:true})
const app=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-check-till',server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
 plugins:[{name:'till-study',enforce:'pre',transform(source,id){
   // The headless venue below replaces WebGL, so skip the document's
   // context probe in this mode only. Live checks still require WebGL.
   if(!live&&id.endsWith('/World.tsx'))return source.replace('useState(graphicsEnabled)','useState(true)')
   if(!id.endsWith('/world/venue.ts'))return
   if(live)return source.replace('const lens=new Lens(canvas,quality)','const lens=window.__lens=new Lens(canvas,quality)')
   // Keep the real reservation, body rigs, poses, camera, UI and game.
   // Skip building the shop, drawing the viewport or contacting a GPU.
   return `
    import * as T from 'three'
    import {createCast} from './cast'
    export function venue(canvas,quality,g){
      const gl={isContextLost:()=>false,flush:()=>{},fenceSync:()=>null}
      const config={clip:{value:new T.Vector2()},focus:{},aperture:{},quality:{},weatherTime:{value:0}}
      const actors=new T.Group(),camera=new T.PerspectiveCamera()
      const stage={scene:new T.Scene(),staticRoot:new T.Group(),actors}
      const lens=window.__lens={...stage,camera,quality,config,software:false,renderer:{getContext:()=>gl},
        resize(w,h){camera.aspect=w/h},render(){camera.updateMatrixWorld()},select(){},forgetRoom(){},present(){}}
      const room={...createCast(lens,g,[]),colliders:[],syncDisplays:()=>false,setSun(){}}
      return {lens,visit:async()=>({stage,room}),close:room.dispose}
    }`
 }}]})
let browser
try{
  await app.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:['--disable-dev-shm-usage',live?'--enable-unsafe-swiftshader':'--disable-webgl']})
  const size=s=>{const [width,height]=s.split('x').map(Number);return {width,height}}
  const page=await browser.newPage({viewport:size(viewports[0]),hasTouch:true})
  page.setDefaultTimeout(live?240000:22000)
  const issues=[]
  page.on('pageerror',e=>issues.push(e.message.slice(0,150)))
  page.on('console',msg=>{if(msg.type()==='error')issues.push(msg.text().slice(0,180))})
  await page.addInitScript(({key,g})=>{
    localStorage.setItem(key,JSON.stringify({game:g,stage:'play'}))
    localStorage.setItem('cd.sound','off')
  },{key,g})
  await page.goto(app.resolvedUrls.local[0]+'?renderer=local')
  await page.locator('canvas.shown[data-view=floor]').waitFor()
  await page.waitForFunction(names=>names.every(name=>window.__lens.actors.children
    .some(a=>a.userData.customer===name&&a.userData.activity==='waiting')),names)
  await page.evaluate(()=>document.fonts.ready)
  const measure=async(view,name,speaking)=>{
    const {width,height}=size(view)
    await page.setViewportSize({width,height})
    await page.waitForFunction(({width,height,name,speaking,ready,last})=>{
      const l=window.__lens
      if(Math.abs(l.camera.aspect-width/height)>.005)return false
      const actor=l.actors.children.find(a=>a.userData.customer===name)
      if(!speaking){
        const atPickup=ready&&name===last
        if((l.camera.position.x>0)!==atPickup)return false
        if(!atPickup)return true
        // The camera can settle one frame after the first held pose.
        // A pickup guest should meet the new lens even before speaking.
        if(!actor.userData.atTill)return false
      }else if(l.camera.view?.fullWidth!==width||!actor.userData.checking)return false
      return ['LEye','REye'].every(n=>{
        const eye=actor.getObjectByName(n)
        const axis=eye.position.clone().set(1,0,0).applyQuaternion(eye.getWorldQuaternion(eye.quaternion.clone()))
        return axis.angleTo(l.camera.position.clone().sub(eye.getWorldPosition(eye.position.clone())))<.054
      })
    },{width,height,name,speaking,ready,last:names.at(-1)})
    const label=view+'-'+(speaking?'talk':'order')+'-'+name
    const result=await page.evaluate(async name=>{
      const {actors,camera,renderer}=window.__lens
      const gl=renderer.getContext()
      const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      if(fence){
        gl.flush()
        while(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)
          await new Promise(resolve=>requestAnimationFrame(resolve))
        gl.deleteSync(fence)
      }
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      const guest=actors.children.find(a=>a.userData.customer===name&&a.userData.member===0)
      const project=world=>{
        const p=world.project(camera)
        return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2]
      }
      const eye=side=>guest.getObjectByName(side+'Eye').getWorldPosition(guest.position.clone())
      const mid=eye('L').add(eye('R')).multiplyScalar(.5)
      const [x,y]=project(mid.clone())
      const r=y-project(mid.clone().setY(mid.y+.073))[1]
      const errors=[]
      if(!guest.visible||x<r||x>innerWidth-r||y<r||y>innerHeight-r)errors.push('off camera')
      if(document.querySelector('.ticket .speaker span')?.textContent===name&&!document.querySelector('.counter-talk')&&
         (x<innerWidth*.305||x>innerWidth*.595))errors.push('ticket and speaker misaligned')
      const selectors='.order-slip,.queue-item,.handoff,.sheet,.dialogue,.unpause,.side-tools button,.shift-status,.clock,.brand-tag,.stats,.dock'
      const resumeHeight=innerWidth<=760&&innerHeight>560?44:36
      for(const el of document.querySelectorAll(selectors)){
        const b=el.getBoundingClientRect()
        if(!b.width||getComputedStyle(el).visibility==='hidden')continue
        if(b.left<x+r&&b.right>x-r&&b.top<y+r*1.34&&b.bottom>y-r*.83)
          errors.push(el.className+' '+[b.left,b.top,b.right,b.bottom].map(Math.round))
        if(el.matches('.unpause')&&(b.width<40||b.height<resumeHeight||b.right>innerWidth||b.left<0||
          !el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))))errors.push('Resume hit target')
      }
      return {face:[x,y,r].map(Math.round),errors}
    },name)
    console.log(label,result.face.join(','),...result.errors)
    issues.push(...result.errors.map(e=>label+' '+e))
    if(live)await page.screenshot({path:dir+'/'+label+'.jpg',quality:94})
  }
  if(ready){
    // On small phones the final ticket begins outside the scrollport.
    // Swipe the queue, then tap the revealed portrait. Locator.click
    // would silently scroll it into view and mask broken touch scrolling.
    await page.setViewportSize({width:320,height:568})
    const queue=page.locator('.queue-roll')
    const first=queue.locator('.queue-item').first()
    const last=queue.locator('.queue-item').last()
    await first.tap()
    assert.equal(await first.getAttribute('aria-pressed'),'true')
    const handoff=page.locator('.queue .handoff')
    await handoff.waitFor()
    assert.equal(await handoff.getAttribute('aria-label'),'Serve '+names.at(-1))
    const b=await queue.boundingBox(),hidden=await last.boundingBox()
    assert.ok(hidden.y+hidden.height>b.y+b.height)
    const cdp=await page.context().newCDPSession(page)
    const finger=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,
      touchPoints:y?[{x:b.x+b.width/2,y:b.y+y}]:[]})
    for(let attempt=0;attempt<4;attempt++){
      await finger('touchStart',b.height-5)
      for(let i=1;i<=7;i++)await finger('touchMove',b.height-5-(b.height-9)*i/7)
      await finger('touchEnd')
      await page.waitForFunction(()=>document.querySelector('.queue-roll').scrollTop>0)
      const q=await last.boundingBox()
      if(q.y+q.height<b.y+b.height+1)break
    }
    await cdp.detach()
    await page.waitForFunction(()=>{
      const b=document.querySelector('.queue-roll').getBoundingClientRect()
      const q=Array.from(document.querySelectorAll('.queue-item')).at(-1).getBoundingClientRect()
      return q.bottom<=b.bottom+1
    })
    assert.ok(await handoff.isVisible())
    const target=await last.boundingBox()
    await page.touchscreen.tap(target.x+target.width/2,target.y+target.height/2)
    await page.locator('.ticket .serve').waitFor()
    assert.equal(await handoff.count(),0)
    assert.equal(await last.getAttribute('aria-pressed'),'true')
    assert.equal(await page.locator('.ticket .speaker span').innerText(),names.at(-1))
    console.log('320x568 revealed and selected the final ready guest by touch')
    for(const view of viewports)await measure(view,names.at(-1),false)
    await page.setViewportSize({width:320,height:568})
    await first.tap()
  }
  for(const view of viewports)await measure(view,names[0],false)
  for(const [index,name] of names.entries()){
    if(index>0)await page.locator('.queue-item').nth(index).click()
    await page.getByRole('button',{name:'Talk to '+name,exact:true}).click()
    await page.locator('.counter-talk').waitFor()
    for(const view of index?viewports.slice(0,1):viewports)await measure(view,name,true)
    await page.keyboard.press('Escape')
    await page.locator('.counter-talk').waitFor({state:'hidden'})
  }
  assert.deepEqual(issues,[])
}finally{
  await browser?.close()
  await app.close()
}
