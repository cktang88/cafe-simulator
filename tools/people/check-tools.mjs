// Test the skinned work meshes without a renderer, GPU or café load.
// node tools/people/check-tools.mjs
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-staff-check',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:['--disable-webgl','--disable-dev-shm-usage']})
  const page=await browser.newPage()
  await page.route('**/__tools',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Work</title>'}))
  await page.goto(server.resolvedUrls.local[0]+'__tools')
  const rows=await page.evaluate(async()=>{
    const {Vector3,Quaternion,MathUtils}=await import('/node_modules/three/build/three.module.js')
    const {createGame,openDay}=await import('/src/sim/index.ts')
    const {barPlan}=await import('/src/sim/barFlow.ts')
    const {StationMotion}=await import('/src/world/stationMotion.ts')
    const {jugSize}=await import('/src/world/milkLevel.ts')
    const {crewJobs,beginDuty,equipDuty}=await import('/src/world/crew.ts')
    const {makePerson}=await import('/src/world/people.ts')
    const {dispose}=await import('/src/world/build.ts')
    const g=createGame(5)
    openDay(g)
    const order=g.orders[0]
    g.orders=[order]
    const rows=[]
    const motion=new StationMotion(),p=new Vector3(),v=p.clone(),axis=p.clone()
    const q=new Quaternion(),rad=MathUtils.radToDeg
    // Millimetres, measured at a small patch of each control's surface.
    // Compare skinned vertices with the grip region, never bone markers.
    const {abs,hypot,max,min,cos,sin}=Math
    const frame=(root,p)=>root.localToWorld(p.clone())
    function surface(tool,grip,level,lane,root){
      if(tool==='stage'){
        if(grip==='shot'){
          axis.copy(motion.setup.axis).applyQuaternion(root.quaternion)
          return p=>max(v.crossVectors(p,axis).length()-26,abs(p.dot(axis))-21)
        }
        if(grip==='carry'){
          q.copy(root.quaternion).multiply(motion.setup.rotation).invert()
          return p=>{
            const {x,y,z}=v.copy(p).applyQuaternion(q)
            return max(abs(x)-39.5,abs(z)-48,5-y)
          }
        }
      }
      switch(grip){
        case 'cup':return ({x,y,z})=>max(hypot(x,z)-37,abs(y+18)-66)
        case 'shot':return ({x,y,z})=>max(hypot(x,y)-30,abs(z+3)-13)
        case 'support':return ({x,y,z})=>max(hypot(x-2,z-13)-26,y+6)
        case 'point':{
          if(root.userData.handTask.tap)return p=>max(hypot(p.x,p.z)-10,p.y+1)
          if(tool==='till'){
            axis.set(-sin(.42)*cos(.32),sin(.32),cos(.42)*cos(.32))
            return p=>p.dot(axis)
          }
          axis.set(0,.16,tool==='group'?.987:-.987).normalize()
          return p=>max(p.dot(axis),v.crossVectors(p,axis).length()-(tool==='group'?14:18))
        }
        case 'carry':return ({x,y,z})=>max(abs(x)-33,abs(z)-30,-y)
        case 'clamp':{
          // Each spring blade meets a different finger. Resolve the
          // opening angle at the vertex rather than a solid cylinder.
          q.copy(root.quaternion).multiply(motion.pastry.rotation).invert()
          return p=>{
            const {x,y,z}=v.copy(p).applyQuaternion(q)
            const lip=(.049*.438-.011)/.188+.14*motion.pastry.open
            return max(abs(x)-7.5,abs(abs(y)-11-(z+48)*sin(lip))-2,abs(z)-41)
          }
        }
        default:{
          if(tool==='steam'||tool==='stage')axis.set(0,1,0)
          else if(tool==='grind')axis.set(.754,-.008,.657).normalize()
          else if(tool==='group'){
            const a=[[-.39],[-.25,.25],[-.25,-.39,.25]][level][lane]
            axis.set(sin(a)*cos(.195),-sin(.195),cos(a)*cos(.195))
          }else axis.copy(motion.cold.axis).applyQuaternion(root.quaternion)
          const {setup,steam}=root.userData.handTask
          const size=steam?jugSize(steam.ml):setup?jugSize(setup.milk):1
          const radius=grip==='handle'?6*size:tool==='grind'?13:tool==='group'?15.5:9
          return p=>max(v.crossVectors(p,axis).length()-radius,abs(p.dot(axis))-(grip==='handle'?32*size:41))
        }
      }
    }

    const tests=[
      ['till','latte-hot',0,0,.27],['till','latte-hot',0,0,.65],
      ['blend','smoothie-iced',0,0,.5],
      ['assemble','lemonade-iced',2,0,.32],['assemble','green-tea-hot',2,0,.32],
      ...[.08,.22,.43,.62,.83,.98].flatMap(t=>[
        ['stage','cortado-hot',0,0,t],['steam','cortado-hot',0,0,t],['steam','cappuccino-hot',2,0,t],
        ['stage','latte-hot',0,0,t],['stage','latte-iced',0,0,t],['stage','smoothie-iced',0,0,t],
        ['pack','croissant',0,0,t],['assemble','smoothie-iced',0,0,t],
        ['assemble','latte-iced',0,0,t],['assemble','chai-hot',0,0,t],
        ['ice','lemonade-iced',0,0,t],
      ]),
    ]
    for(let level=0;level<3;level++){
      tests.push(['grind','latte-hot',level,0,.5])
      for(let lane=0;lane<=level;lane++){
        tests.push(['group','espresso-hot',level,lane,.17])
        tests.push(['assemble','latte-iced',level,lane,.5])
        if(lane<2)tests.push(['steam','latte-hot',level,lane,.5])
      }
    }
    for(let id=0;id<5;id++){
      const employee=g.staff[id]
      const person=await makePerson(id,'staff'),root=person.root
      const body=root.getObjectByName('actor_body')
      const {skinWeight,skinIndex}=body.geometry.attributes
      const samples={L:[],R:[]}
      for(let i=0;i<skinIndex.count;i++){
        for(let j=0;j<4;j++){
          if(skinWeight.getComponent(i,j)<.005)continue
          const bone=body.skeleton.bones[skinIndex.getComponent(i,j)].name
          if(!/Hand|Finger/.test(bone))continue
          samples[bone[0]].push(i)
          break
        }
      }
      for(const [tool,productId,level,lane,t] of tests){
        g.equipment.espresso.level=g.equipment.prep.level=level
        g.time=546
        Object.assign(order,{assigned:employee.id,status:'making',startedAt:g.time,modifier:'',till:undefined,checkoutAt:undefined})
        order.items=[{...order.items[0],qty:1,productId}]
        Object.assign(order,barPlan(g,order,employee.id,5))
        order.readyAt=g.time+5
        const step=tool==='ice'?order.bar.findLast(s=>s.tool==='assemble'):order.bar.find(s=>s.tool===tool)
        if(tool==='till'){
          Object.assign(order,{status:'waiting',till:{id:employee.id,start:g.time},checkoutAt:g.time+1,assigned:undefined,bar:undefined})
          g.time+=t
        }else{
          step.lane=lane
          g.time=step.from+(step.to-step.from)*t
        }
        const job=crewJobs(g,[employee],new Map()).get(employee.id)
        const {at,task}=job
        root.position.set(at.x,0,at.z)
        root.rotation.y=at.yaw
        beginDuty(root,job,task.from+(task.to-task.from)*t)
        root.userData.holdPose=false
        for(let n=0;n<21;n++)person.update(.05,false,false)
        const held=equipDuty(root,job)
        if((task.cup||task.pack||task.setup)&&!held)throw Error('Missing held tool '+tool)
        root.updateMatrixWorld(true)
        if(!motion.at(root,task,t,0))throw Error('Missing task '+tool)
        const goal=frame(root,motion.gaze)
        let gaze=0
        const posed=[]
        for(const [side,hand] of [['L',motion.left],['R',motion.right]]){
          const eye=root.getObjectByName(side+'Eye')
          const line=new Vector3(1,0,0).applyQuaternion(eye.getWorldQuaternion(q))
          gaze=max(gaze,rad(line.angleTo(v.copy(goal).sub(eye.getWorldPosition(p)))))
          const {grip}=hand
          if(grip==='rest')continue
          const target=frame(root,hand.target)
          const wrist=root.getObjectByName(side+'Hand')
          const w=wrist.getWorldPosition(new Vector3())
          const elbow=root.getObjectByName(side+'Forearm').getWorldPosition(p)
          const along=new Vector3(1,0,0).applyQuaternion(wrist.getWorldQuaternion(q))
          const flex=rad(v.subVectors(w,elbow).angleTo(along))
          const gap=surface(tool,grip,level,lane,root)
          let closest=Infinity,above=Infinity,below=Infinity
          for(const i of samples[side]){
            body.getVertexPosition(i,p).applyMatrix4(body.matrixWorld)
            const d=gap(p.sub(target).multiplyScalar(1000))
            closest=min(closest,d)
            if(grip==='clamp'){
              if(v.y>0)above=min(above,d)
              else below=min(below,d)
            }
          }
          posed.push({wrist,w,side,grip,flex,closest,above,below})
        }
        if(!posed.length)throw Error('No working hands '+tool)
        root.userData.holdPose=true
        for(let n=0;n<4;n++)person.update(0,false,false)
        root.updateMatrixWorld(true)
        for(const {wrist,w,...hand} of posed){
          const drift=w.distanceTo(wrist.getWorldPosition(p))*1000
          rows.push({id,tool,level,lane,t,productId,gaze,drift,...hand})
        }
        if(held)dispose(held)
      }
      person.dispose()
    }
    return rows
  })
  if(process.env.OUT)await (await import('node:fs/promises')).writeFile(process.env.OUT,JSON.stringify(rows))
  for(const row of rows){
    const reason=JSON.stringify(row)
    assert(row.flex<78,reason)
    assert(row.gaze<10,reason)
    assert(row.drift<1,reason)
    assert(row.closest> -6.5&&row.closest<4,reason)
    if(row.grip==='clamp')assert(row.above<4&&row.below<4,reason)
  }
  console.log('Verified',rows.length,'grips on five staff rigs and three equipment widths')
}finally{
  await browser?.close()
  await server.close()
}
