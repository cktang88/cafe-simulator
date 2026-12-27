// Uses skinned eye axes from the actual guest motions, without WebGL.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'
const app=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,watch:null,hmr:false},cacheDir:'node_modules/.vite-eyes'})
let browser
try{
 await app.listen()
 browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--disable-webgl']})
 const page=await browser.newPage()
 await page.route('**/__look',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Gaze</title>'}))
 await page.goto(new URL('/__look',app.resolvedUrls.local[0]).href)
 const results=await page.evaluate(async()=>{
  const {makePerson}=await import('/src/world/people.ts')
  const {pickupMark,passEyeX,passLens}=await import('/src/world/orderView.ts')
  const {lane,FloorRoutes}=await import('/src/world/castPath.ts')
  const {createGame}=await import('/src/sim/index.ts')
  const floor=new FloorRoutes(createGame().decor.layout)
  const result=[]
  for(let id=0;id<16;id++){
   const p=await makePerson(id,'guest'),{root}=p
   const eyes=['LEye','REye'].map(name=>root.getObjectByName(name))
   const point=root.position.clone(),q=root.quaternion.clone(),target=point.clone(),v=point.clone()
   const poses=[]
   const angleToLens=eye=>{
    const axis=point.set(1,0,0).applyQuaternion(eye.getWorldQuaternion(q))
    return axis.angleTo(eye.getWorldPosition(v).sub(target).negate())*180/Math.PI
   }
   // A ticket can open before the guest has loaded. Re-aim the still
   // pose as soon as the camera follows the guest to the side counter.
   Object.assign(root.userData,{main:true,checking:false,atTill:true,seated:0,ready:true,holdPose:true,activity:'waiting'})
   for(const [task,place] of [['ticket',lane(0)],['pickup',pickupMark]]){
    root.position.set(place.x,0,place.z)
    root.rotation.y=place.yaw
    target.set(-.329,1.566,.893)
    for(const offset of [0,place.x]){
     target.x=-.329+offset
     root.userData.ownerPoint=root.worldToLocal(target.clone())
     p.update(0,false,false)
    }
    const [left,right]=eyes.map(angleToLens)
    poses.push([task,(left+right)*.5,Math.max(left,right)])
   }
   // The camera now sights along the pickup lane for people behind
   // the first cup. Assert the angle on the paused, then the live pose.
   Object.assign(root.userData,{atPass:true,task:'line',customer:'Peter'})
   for(const row of [1,2,4]){
    const place=floor.atPass(row)
    root.position.set(place.x,0,place.z)
    root.rotation.y=place.yaw
    target.set(passEyeX(place),passLens.y,passLens.z)
    root.userData.ownerPoint=root.worldToLocal(target.clone())
    for(const dt of [0,.05]){
     root.userData.holdPose=!dt
     p.update(dt,false,false)
     const [left,right]=eyes.map(angleToLens)
     poses.push(['pass-'+row+'-'+dt,(left+right)*.5,Math.max(left,right)])
    }
   }
   root.position.set(0,0,0)
   root.rotation.y=0
   Object.assign(root.userData,{atTill:false,atPass:false,holdPose:false,task:undefined,customer:undefined})
   for(const task of ['waiting','laptop','read','chat','phone','call','break']){
    let total=0,max=0,samples=0
    for(const sign of [-1,1]){
     const reach=task==='waiting'?1.42:1.48
     const angle=sign*(task==='waiting'?.19:.59)
     const y=task==='waiting'?1.65:root.userData.rig==='m'?1.656:1.581
     target.set(Math.sin(angle)*reach,y,Math.cos(angle)*reach)
     Object.assign(root.userData,{main:task==='waiting',checking:true,seated:+(task!=='waiting'),ownerPoint:target,ready:true,
       seatHeight:.48,furniture:'bistro',pastime:task,company:task==='chat',partner:.33,tableTime:1})
     if(task==='call'){
       root.userData.checking=false
       for(let j=0;j<11;j++)p.update(.073,false,false)
       root.userData.checking=true
     }
     for(let j=0;j<21;j++){
      p.update(.073,false,j<15)
      if(j<7)continue
      for(const eye of eyes){
       const slip=angleToLens(eye)
       total+=slip
       max=Math.max(max,slip)
       samples++
      }
     }
    }
    poses.push([task,total/samples,max])
   }
   result.push([id,poses])
   p.dispose()
  }
  return result
 })
 for(const [id,poses] of results){
   for(const [task,mean,max] of poses)assert(mean<1&&max<3,JSON.stringify({id,task,mean,max}))
 }
 console.log('Checked eye contact on all 16 guest rigs at the till, at pickup and from both sides of each table.')
 const sales=await page.evaluate(async()=>{
  const {makePerson}=await import('/src/world/people.ts')
  const {pickupStand}=await import('/src/world/pickup.ts')
  const {parting}=await import('/src/world/goodbye.ts')
  const {stepToPickup,collectAt}=await import('/src/world/collection.ts')
  const {createGame,openDay}=await import('/src/sim/index.ts')
  const g=createGame(),rows=[]
  openDay(g)
  const template=g.orders[0]
  for(let id=0;id<16;id++){
   const actor=await makePerson(id,'guest'),root=actor.root,data=root.userData
   const face=root.getObjectByName('actor_head')
   const amount=name=>face.morphTargetInfluences[face.morphTargetDictionary[name]]
   const eye=root.getObjectByName('REye'),rotation=root.quaternion.clone()
   const lens=root.position.clone().set(-.329,1.566,.893)
   const axis=lens.clone(),point=lens.clone(),toward=lens.clone()
   for(const [rating,remedy] of [[5,'remake'],[3,'credit'],[2,undefined]]){
    const order={...template,customer:'Eli',persona:'Commuter',status:'ready',party:1,takeaway:true,
      portrait:id,items:[{productId:'latte-hot',qty:1,name:'Latte',price:4}],concern:remedy?'cool':undefined,remedy}
    g.orders=[order]
    const stand=pickupStand(root,g)
    stand.sync(order)
    const item=stand.take(order)
    const stance={x:0,z:-.88,yaw:0}
    collectAt(stance,item)
    root.position.set(0,0,-.88)
    root.rotation.y=0
    Object.assign(data,{customer:'Eli',main:true,task:'line',atTill:true,holdPose:true,activity:'waiting',
      ready:true,carry:undefined,parting:undefined,ownerPoint:root.worldToLocal(lens.clone())})
    for(let i=0;i<24;i++)actor.update(.05,false,false)
    Object.assign(data,{main:false,activity:'moving',task:'leave',parting:parting(order,rating),carry:item})
    root.add(item)
    const row={id,rating,voice:0,smile:0,brow:0,down:0,met:100,away:0}
    for(let i=0;i<22;i++){
      stepToPickup(stance,item,.05)
      root.position.set(stance.x,0,stance.z)
      root.rotation.y=stance.yaw
      data.ownerPoint=root.worldToLocal(lens.clone())
      actor.update(.05,false,false)
      root.updateMatrixWorld(true)
      axis.set(1,0,0).applyQuaternion(eye.getWorldQuaternion(rotation))
      const angle=axis.angleTo(toward.copy(lens).sub(eye.getWorldPosition(point)))*180/Math.PI
      if(i<11)row.down=Math.max(row.down,angle)
      else{
        row.voice=Math.max(row.voice,amount('aa')+amount('ee')+amount('oh'))
        if(i>=17)row.smile=Math.max(row.smile,amount('bigSmile'))
        if(i>=15)row.brow=Math.max(row.brow,amount('brow'))
        row.met=Math.min(row.met,angle)
        if(i>=19)row.away=Math.max(row.away,angle)
      }
    }
    rows.push(row)
    item.removeFromParent()
    stand.dispose()
   }
   actor.dispose()
  }
  return rows
 })
 for(const row of sales){
   const info=JSON.stringify(row)
   assert(row.down>42&&row.met<5&&row.voice>.036,info)
   if(row.rating===5)assert(row.smile>.5&&row.brow<.29&&row.away<2.6,info)
   else if(row.rating===3)assert(row.smile<.1&&row.brow<.33&&row.away>3,info)
   else assert(row.smile<.04&&row.brow>.37&&row.away>3,info)
 }
 console.log('Checked eye contact, a short answer and facial reactions on',sales.length,'physical handoffs.')
}finally{await browser?.close();await app.close()}
