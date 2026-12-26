// Reuse one real workroom to compare preparation gestures. Example
// FAST=1 node tools/bench-study.mjs croissant croissant:.4 croissant:1 cookie:1:matcha:chips
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdirSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'

const {OUT='frames/bench',FAST,W=960,H=580,STOCK,DESIGN}=process.env
const shots=process.argv.slice(2)
const errors=[]
mkdirSync(OUT,{recursive:true})
const app=await createServer({cacheDir:'node_modules/.vite-bench',
 server:{host:'127.0.0.1',watch:null,hmr:false,port:0},logLevel:'warn'})
await app.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
 args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
 const page=await browser.newPage({viewport:{width:+W,height:+H}})
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||/INVALID_OPERATION/.test(m.text()))errors.push(m.text().slice(0,250))})
 const url=app.resolvedUrls.local[0]
 await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body style="margin:0"><canvas style="width:100vw;height:100vh"></canvas></body>'}))
 await page.goto(url)
 await page.evaluate(async ({fast,stock,design})=>{
   const {Lens}=await import('/src/world/lens.ts')
   const {room,aim}=await import('/src/world/room.ts')
   const {focusBack,stockFocus}=await import('/src/world/backView.ts')
   const {ready}=await import('/src/world/readiness.ts')
   const {createGame}=await import('/src/sim/index.ts')
   const g=createGame()
   if(design){
     const {collections}=await import('/src/sim/design.ts')
     g.decor.design={...collections[design].design}
   }
   const l=new Lens(document.querySelector('canvas'))
   const view=stock?'stock':'kitchen'
   const r=await room(l,g,view,fast)
   await ready()
   const quick=fast?(await import('/src/world/fast.ts')).fast(l.scene):null
   l.resize(innerWidth,innerHeight,1)
   window.run=async spec=>{
     const [item,drag='0',flavor,topping]=spec.split(':')
     const recipe=g.products.find(p=>p.id===item)
     let id=item
     if(flavor||topping){
       id=spec
       g.products.push({...recipe,id,flavor:flavor||'',topping:topping||''})
     }
     r.setSun()
     quick?.update()
     aim(l,view,false,innerWidth,innerHeight)
     focusBack(l,view,id==='room'?null:stock ? stockFocus(id)??{bay:'desk'} : {bay:'bench',item:id,drag:+drag})
     r.syncDisplays()
     l.render(true,true)
     return l.renderer.domElement.toDataURL('image/jpeg',.96)
   }
 },{fast:!!FAST,stock:!!STOCK,design:DESIGN})
 for(const shot of shots.length?shots:['croissant','croissant:.5','croissant:1','cookie:.8','tart:.5','bread:1']){
   const jpg=await page.evaluate(spec=>window.run(spec),shot)
   const path=OUT+'/'+shot.replaceAll(':','-')+'.jpg'
   writeFileSync(path,Buffer.from(jpg.split(',')[1],'base64'))
   console.log(path)
 }
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
 await app.close()
}
