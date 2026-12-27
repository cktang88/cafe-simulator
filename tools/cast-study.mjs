import {createServer} from 'vite'
import {chromium} from 'playwright'
import {writeFileSync, mkdirSync} from 'node:fs'
// Reproducible service lineup with seated party, separate bar and tea shifts.
// FAST=1 FACE=2 node tools/cast-study.mjs main:4 face:3 staff:6 tea:4 in:42
// DESK=1 FAST=1 node tools/cast-study.mjs friends:46 visit-friends:28 call:4 visit-call:18 bite:0
// DESK=1 FAST=1 node tools/cast-study.mjs laptop:10 pack:14 pack:22 pack:9 pack:17 leave:16 leave:26
// CUSTOMER=Ethan FACE=5 LINE=4 FAST=1 node tools/cast-study.mjs main:20 talk:17 queue1:12 queue2:12
const dir=process.env.FRAMES??'frames/cast-study'
mkdirSync(dir,{recursive:true})
const app=await createServer({cacheDir:'node_modules/.vite-cast-review',server:{host:'127.0.0.1',watch:null,hmr:false,port:0},plugins:[{
 name:'review-page',
 configureServer(server){server.middlewares.use((req,res,next)=>{
 if(req.url==='/TEST') {
  res.setHeader('Content-Type','text/html')
  res.end('<!doctype html><html><head><link rel="icon" href="/bean.svg"></head><body><canvas id="c"></canvas></body></html>')
 } else next()
 })},
}]})
await app.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try {
 const page=await browser.newPage({viewport:{width:+process.env.W||1016,height:+process.env.H||592}})
 page.on('pageerror',e=>{console.error(e.message);process.exitCode=1})
 page.on('console',m=>{if(['log','error','warning'].includes(m.type()))console.log(m.text().slice(0,1200));if(m.type()==='error')process.exitCode=1})
 await page.goto(app.resolvedUrls.local[0]+'TEST')
 await page.evaluate(async({id,weather,fast,study,customer,line,take,qty})=>{
 const {Lens}=await import('/src/world/lens.ts')
 const {conversationView}=await import('/src/world/conversationView.ts')
 const {room,aim}=await import('/src/world/room.ts')
 const {fresh}=await import('/src/state.ts')
 const {openDay,hire,onDuty}=await import('/src/sim/index.ts')
 const g=fresh(2026).game
 for(let i=0;i<2;i++)hire(g,g.staff[i].id)
 openDay(g)
 g.weather=weather
 const order=g.orders[0]
 order.customer=customer
 order.portrait=id
 order.takeaway=true
 order.party=1
 // This fixture bypasses the ordinary walk-in and party allocator. Reserve
 // the requested face and name first, including when the subject is one of
 // the regulars who usually appears elsewhere in the study.
 if(!Number.isInteger(id)||id<0||id>=16)throw Error('FACE must be a guest index from 0 to 15')
 const used=new Set([id])
 const face=preferred=>{
   let portrait=preferred
   while(used.has(portrait))portrait=(portrait+1)%16
   used.add(portrait)
   return portrait
 }
 const guest=(name,portrait)=>({customer:customer===name?name+' B.':name,portrait:face(portrait)})
 g.guests=[{...guest('Eli',4),party:2,until:500,activity:'chat'}]
 if(study){
   g.guests.push(...['laptop','call',study==='read'?'read':'phone'].map((activity,i)=>({
     activity,...guest(['Alice','Luca','Ivy'][i],[1,6,0][i]),party:1,until:510,since:g.time,
   })))
 }
 const crew=g.staff.filter(e=>e.hired&&onDuty(g,e))
 for(const [i,worker] of crew.entries()){
   const id=i?'matcha-iced':'latte-hot'
   const p=g.products.find(p=>p.id===id)
   const o={...structuredClone(order),...guest(i?'Priya':'Vera',i?14:8),id:'worker'+i,status:'making',assigned:worker.id}
   o.items=[{productId:p.id,name:p.name,price:p.price,qty:1}]
   g.orders.push(o)
 }
 g.visits[g.guests[0].customer]={day:1,rating:5,favorite:'matcha-iced'}
 if(study){
   g.visits[g.guests[1].customer]={day:1,rating:5,favorite:'latte-hot'}
   g.visits[g.guests[2].customer]={day:1,rating:5,favorite:'matcha-iced'}
   g.visits[g.guests[3].customer]={day:1,rating:5,favorite:'croissant'}
   g.guests[1].pastry='croissant'
   g.guests[1].portions=1
 }
 const lineCount=Math.min(5,Math.max(0,line-1))
 for(let i=0;i<lineCount;i++)g.orders.push({...order,id:'line-'+i,...guest(['June','Ian','Nori','Miles','Adam'][i],[0,11,9,7,13][i])})
 g.guests[0].companions=[face(9)]
 const arrival=guest('Noor',3)
 if(take){
   const product=g.products.find(p=>p.id===take)
   if(!product)throw Error('Unknown product '+take)
   order.items=[{productId:take,name:product.name,price:product.price,qty}]
   order.total=product.price*qty
   order.status='ready'
   order.assigned='player'
   order.readyAt=g.time
   g.nextArrival=g.time+50
 }
 const l=new Lens(document.querySelector('#c'),true)
 const talk=conversationView(l)
 l.resize(innerWidth,innerHeight)
 window.world=l
 const r=await room(l,g,'floor',fast)
 window.solarCompare=()=>{
   const tint=l.config.solarTint.value
   const on=tint.clone()
   if(!l.config.solarMap.value || !on.r)throw Error('Sun field unavailable')
   try{
     tint.set(0)
     l.pass(l.post,l.raw,l.cached)
     l.render(false,false)
     return l.renderer.domElement.toDataURL('image/jpeg',.97)
   }finally{
     tint.copy(on)
     l.pass(l.post,l.raw,l.cached)
   }
 }
 window.windowCompare=()=>{
   if(!r.field)throw Error('No light field loaded')
   r.field.mix.value=0
   l.render(false,false)
   r.field.mix.value=1
   return l.renderer.domElement.toDataURL('image/jpeg',.97)
 }
 await (await import('/src/world/readiness.ts')).ready()
 if(fast)(await import('/src/world/fast.ts')).fast(l.scene)
 aim(l,'floor',true)
 r.sync(order)
 const waitFor=async(target)=>{
   for(let i=0;i<200;i++){
     if(l.actors.children.filter(q=>q.userData.customer).length>=target)return
     await new Promise(ok=>setTimeout(ok,60))
   }
 }
 await waitFor(3+crew.length*2+(study?3:0)+lineCount)
 const run=n=>{for(let i=0;i<n;i++){r.sync(g.orders[0]);r.animate(.05,true)}}
 const worker=g.guests[1]
 run(3)
 let last
 window.renderView=async ([view,n,fovOffset])=>{
   const c=l.camera
   const visiting=view.startsWith('visit-')
   const shot=visiting?view.slice(6):view==='pack'||view==='leave'?'laptop':view
   let sitter
   talk.restore()
   let at=[.004,1.545,.887],target=[.005,1.39,-5],fov=52
   c.clearViewOffset()
   if(view==='ready'||view==='receive'){
     at=[1.31,1.49,-1.572];target=[.11,1.23,-.624];fov=40
     if(view==='receive'&&g.orders.includes(order)){
       g.orders=g.orders.filter(o=>o!==order)
       g.visits[order.customer]={day:g.day,rating:5,favorite:take,takeaway:true}
     }
   }
   if(view==='staff'){at=[-.67,1.61,.63];target=[-1.61,1.31,.87];fov=59}
   if(view==='tea'){at=[1.23,1.62,3.89];target=[.16,1.25,3.26];fov=61}
   if(view==='companions'){
     const seat=l.actors.children.find(x=>x.userData.customer===g.guests[0].customer&&!x.userData.member)
     const {x,z}=seat.position
     at=[x+Math.sign(x)*1.74,1.31,z-.52]
     target=[x,1.016,z-.49]
     fov=58
   }
   if(shot==='friends'){
     const group=l.actors.children.filter(a=>a.userData.customer===g.guests[0].customer)
     sitter=group.find(a=>!a.userData.member)
     const partner=group.find(a=>a.userData.member===1)
     const middle=sitter.position.clone().lerp(partner.position,.5)
     const across=sitter.position.clone().sub(partner.position).setY(0).normalize()
     // Frame the pair from the aisle, independent of table rotation.
     const aisle=middle.clone().addScaledVector(across,-.173)
     at=[aisle.x-1.46*across.z,1.334,aisle.z+1.46*across.x]
     target=[middle.x,1.024,middle.z]
     fov=47
   }
   if(view==='room'){at=[.158,1.42,-.81];target=[.3,1.16,-6];fov=63}
   if(['laptop','read','call','phone','keyboard','pages','screen','ear','bite'].includes(shot)){
     if(!study)throw Error('Set DESK=1 to include seated desk users')
     const name=shot==='laptop'?worker.customer:g.guests[['keyboard','screen','bite'].includes(shot)?1:['call','ear'].includes(shot)?2:3].customer
     sitter=l.actors.children.find(x=>x.userData.customer===name)
     const {x,y,z}=sitter.position,a=sitter.rotation.y
     const behind=['keyboard','screen','pages'].includes(shot)
     const front=shot==='bite'?.843:behind?-.42:1.05
     const side=shot==='ear'?-.92:behind?.72:.81
     at=[x+side*Math.cos(a)+front*Math.sin(a),1.374+y,z+front*Math.cos(a)-side*Math.sin(a)]
     target=[x+.27*Math.sin(a),y+(front<0?.89:1.025),z+.27*Math.cos(a)]
     fov=front<0?43:47
   }
   if(view==='seats'){at=[.475,1.40,-2.68];target=[-1.54,.995,-2.35];fov=57}
   if(view==='low'){at=[.35,.651,-2.53];target=[-1.54,.635,-2.31];fov=50}
   if(view==='line'){at=[-2.2,1.6,-.94];target=[.26,1.22,-1.96];fov=62}
   if(view==='face'){at=[-.18,1.576,.025];target=[-.06,1.559,-1.163];fov=38}
   if(view==='in'){
    if(!g.orders.some(o=>o.id==='wait2')){
      g.orders.push({...order,...arrival,id:'wait2'})
      r.sync(order)
      await waitFor(4+crew.length*2+(study?3:0)+lineCount)
    }
    at=[-.1,1.505,-4.81];target=[-.17,1.167,-8.01];fov=54
   }
   c.position.set(...at);c.lookAt(...target);c.fov=fov+(fovOffset||0);c.updateProjectionMatrix()
   l.config.focus.value=c.position.distanceTo(c.position.clone().set(...target))
   l.config.aperture.value=1.4
   if(view==='main'||view==='talk'||view.startsWith('queue'))aim(l,'floor',true)
   if(visiting){
     if(!sitter)throw Error('Pick a seated guest to visit')
     for(let i=0;i<n;i++)r.animate(.05,false,1,sitter.userData.customer)
   }else if(view==='pack'){
     worker.shortened=true
     worker.until=g.time+12
     run(n)
   }else if(view==='leave'){
     worker.until=Math.min(worker.until,g.time+2)
     for(let i=0;i<n;i++){
       g.time+=.075
       if(g.time>=worker.until)g.guests=g.guests.filter(other=>other!==worker)
       run(1)
     }
   }else if(shot==='bite'){
     // Catch the approach to the lips for any rig. The setup remains
     // frozen at opening time, so a long study can exhaust one bite.
     const {lipPoint}=await import('/src/world/sip.ts')
     const head=sitter.getObjectByName('Head')
     const lip=lipPoint(g.guests[1].portrait)
     const mouth=c.position.clone(),point=c.position.clone()
     if(sitter.userData.snack?.level&&!sitter.userData.snack.piece.visible)g.time+=10
     let lifted=false
     for(let i=0;i<500&&!lifted;i++){
       run(1)
       const piece=sitter.userData.snack?.piece
       if(!piece)await new Promise(ok=>setTimeout(ok,25))
       else lifted=piece.visible&&piece.getWorldPosition(point).distanceTo(head.localToWorld(mouth.copy(lip)))<.05
     }
     if(!lifted)throw Error('A bite never reached the guest')
     run(n)
   }else if(view==='talk'||view.startsWith('queue')){
     const guest=view==='talk'?order:g.orders.find(o=>o.id==='line-'+(+view.slice(5)-1))
     if(!guest||!talk.frame(guest.customer,innerWidth,innerHeight,false))throw Error('Guest is not ready')
     r.sync(guest)
     for(let i=0;i<n;i++)r.animate(.05,false,1,guest.customer)
   }else run(n)
   l.render(last!==view,!last)
   last=view
   return {image:l.renderer.domElement.toDataURL('image/jpeg',.97),actors:l.actors.children.filter(q=>q.userData.customer).map(q=>[q.userData.customer,q.userData.activity,q.position.x.toFixed(2),q.position.z.toFixed(2),q.userData.task,q.userData.work,q.userData.pastime,q.visible])}
 }
 },{take:process.env.TAKE,qty:+process.env.QTY||1,line:+process.env.LINE||1,customer:process.env.CUSTOMER||'Nia',study:process.env.DESK,id:+(process.env.FACE||2),weather:process.env.SKY||'Sunny',fast:!!process.env.FAST})
 await page.waitForLoadState("networkidle")
 let last=''
 const views=process.argv.length>2?process.argv.slice(2).map(v=>{
   const [angle,steps='3',fov='0']=v.split(':')
   return [angle,Number(steps),Number(fov)]
 }):[
   ['main',4],['main',14],['face',3],['line',6],['staff',5],['tea',4],['companions',3],['in',44],['in',9],
 ]
 let n=0
 for(const v of views){
   const {image,actors}=await page.evaluate(v=>window.renderView(v),v)
   if(last!==v[0]){n=0; console.log(v[0],JSON.stringify(actors))}
   else console.log(v,n,actors.at(-1))
   const path=dir+'/'+v[0]+'-'+String(n++).padStart(2,'0')
   writeFileSync(path+'.jpg',Buffer.from(image.split(',')[1],'base64'))
   if(process.env.SOLAR){
     const image=await page.evaluate(()=>window.solarCompare())
     writeFileSync(path+'-sky.jpg',Buffer.from(image.split(',')[1],'base64'))
   }
   if(process.env.FIELD){
     const base=await page.evaluate(()=>window.windowCompare())
     writeFileSync(path+'-base.jpg',Buffer.from(base.split(',')[1],'base64'))
   }
   last=v[0]
 }
} finally {
 await browser.close()
 await app.close()
}
