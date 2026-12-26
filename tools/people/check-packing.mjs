// Measure the working fingers on a moving cover, then both hands
// carrying the same prop out of the room. No WebGL context required.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {strict as assert} from 'node:assert'
const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-packing',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl']})
  const page=await browser.newPage()
  await page.route('**/__packing',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Work interrupted</title>'}))
  await page.goto(new URL('/__packing',server.resolvedUrls.local[0]).href)
  const rows=await page.evaluate(async ids=>{
    const {makePerson}=await import('/src/world/people.ts')
    const {Vector3,Quaternion,MathUtils}=await import('/node_modules/three/build/three.module.js')
    const {deskHeight}=await import('/src/world/guestMotion.ts')
    const rows=[]
    for(const id of ids){
      const actor=await makePerson(id,'guest'),root=actor.root
      const data=root.userData
      const body=root.getObjectByName('actor_body'),head=root.getObjectByName('Head')
      const {skinIndex,skinWeight}=body.geometry.attributes
      const hands=[]
      for(let i=0;i<skinIndex.count;i++)for(let j=0;j<4;j++){
        if(skinWeight.getComponent(i,j)<.39)continue
        const name=body.skeleton.bones[skinIndex.getComponent(i,j)].name
        if(/Hand|Finger|Forearm/.test(name))hands.push({i,left:name[0]==='L'})
        break
      }
      const p=new Vector3(),v=new Vector3(),q=new Quaternion(),prev=new Quaternion()
      for(const furniture of ['bistro','stool','bench'])for(const prop of ['laptop','read']){
        Object.assign(data,{furniture,seated:1,seatHeight:furniture==='stool'?.73:.48,
          pastime:prop,activity:'seated',packing:undefined,customer:'Blair'})
        for(let i=0;i<6;i++)actor.update(.1,false,false)
        const laptop=prop==='laptop',desk=deskHeight(furniture,data.rig,data.seatHeight)
        const row={id,prop,furniture,lip:0,clear:1,turn:0,hand:0,desk:1}
        data.pastime='break'
        data.packing={prop,angle:1.19,immediate:false}
        actor.update(0,false,false)
        const object=root.getObjectByName('guest-'+prop)
        const cover=object.getObjectByName('cover')
        for(let frame=1;frame<=116;frame++){
          const t=(frame-60)/26
          data.packing.collect=MathUtils.smoothstep(t,0,1)
          data.packing.leaving=t>=1
          data.seated=1-MathUtils.smoothstep(frame,86,102)
          actor.update(.05,!data.seated,false)
          root.updateMatrixWorld(true)
          if(object.parent!==root)throw Error('lost '+prop+' at '+frame)
          if(frame>1)row.turn=Math.max(row.turn,head.getWorldQuaternion(q).angleTo(prev)*180/Math.PI)
          head.getWorldQuaternion(prev)
          if(frame<31||frame>50&&frame<65||frame>85&&frame%4)continue
          const closing=frame<=50
          let edge=1,leftGap=1,rightGap=1
          q.copy(closing?cover.quaternion:object.quaternion).invert()
          for(const {i,left} of hands){
            body.getVertexPosition(i,p)
            if(frame<86&&furniture==='bistro'&&Math.hypot(p.x,p.z-.603)<.365)row.desk=Math.min(row.desk,p.y-desk)
            v.copy(p).sub(object.position)
            if(closing){
              v.sub(cover.position).applyQuaternion(q)
              const {x,y,z}=v
              const d=laptop?Math.max(Math.abs(z)-.004,Math.abs(x)-.143,Math.abs(y-.089)-.092):
                Math.max(Math.abs(z)-.091,Math.abs(x+.068)-.067,Math.abs(y+.0115)-.0115)
              row.clear=Math.min(row.clear,d)
              if(!left)edge=Math.min(edge,laptop?Math.hypot(y-.181,z):Math.hypot(x+.134,Math.max(0,y,-.022-y)))
            }else{
              const {x,y,z}=v.applyQuaternion(q)
              const d=laptop?Math.max(Math.abs(z)-.092,Math.abs(x)-.143,Math.abs(y-.0125)-.0125):
                Math.max(Math.abs(z)-.091,Math.abs(x-.068)-.067,Math.abs(y-.0185)-.0185)
              if(left)leftGap=Math.min(leftGap,d)
              else rightGap=Math.min(rightGap,d)
            }
          }
          if(closing&&frame>=35)row.lip=Math.max(row.lip,edge)
          if(!closing){
            row.clear=Math.min(row.clear,leftGap,rightGap)
            if(frame>=81)row.hand=Math.max(row.hand,leftGap,rightGap)
          }
        }
        rows.push(row)
      }
      actor.dispose()
    }
    return rows
  },process.env.ID?process.env.ID.split(',').map(Number):Array.from({length:16},(_,i)=>i))
  if(process.env.DEBUG)console.log(JSON.stringify(rows))
  for(const r of rows){
    const detail=JSON.stringify(r)
    assert(r.lip<.01&&r.hand<.01,detail)
    assert(r.desk>-.004&&r.clear>-.006,detail)
    assert(r.turn<16,detail)
  }
  console.log('Checked',rows.length,'interruptions, closures and departures.')
}finally{await browser?.close();await server.close()}
