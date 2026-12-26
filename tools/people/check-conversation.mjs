// No WebGL required. Animate real Rocketbox guests on furniture at different
// angles, then measure each eye against the other person's moving face.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {strict as assert} from 'node:assert'
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,watch:null,hmr:false},cacheDir:'node_modules/.vite-conversation'})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl']})
  const page=await browser.newPage()
  await page.route('**/__talk',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Table study</title>'}))
  await page.goto(new URL('/__talk',server.resolvedUrls.local[0]).href)
  const cases=await page.evaluate(async options=>{
    const {makePerson}=await import('/src/world/people.ts')
    const {createGame}=await import('/src/sim/index.ts')
    const {createCast}=await import('/src/world/cast.ts')
    const {seating}=await import('/src/world/seating.ts')
    const {Group,Vector3,Quaternion,PerspectiveCamera}=await import('/node_modules/three/build/three.module.js')
    const camera=new PerspectiveCamera()
    camera.position.set(0,1.55,.85)
    camera.lookAt(0,1.17,-5)
    const actors=new Group()
    const out=[]
    const left=new Vector3(),right=new Vector3(),point=new Vector3(),direction=new Vector3(),q=new Quaternion()
    const fixture=async(furniture,second,id)=>{
      const g=createGame()
      g.decor.layout[5]=furniture
      g.decor.pieces=[null,null,null,null,null,{turns:id%4,angle:id%2===1?-11:13}]
      const seats=seating(g.decor.layout,g.decor.pieces).flatMap(f=>f.seats)
      const companion=[5,6,7,4,9,8,3,2,13,11,0,1,10,14,15,12][id]
      g.guests=[{customer:'Eli',portrait:id,party:2,companions:[companion],activity:'chat',chairs:['5-0','5-'+second],until:550}]
      const loads=[]
      const cast=createCast({camera,actors,quality:true,software:false},g,seats,(...args)=>{
        const result=makePerson(...args)
        loads.push(result)
        return result
      })
      cast.sync()
      const players=await Promise.all(loads)
      const pair=actors.children.filter(o=>o.userData.customer==='Eli').sort((a,b)=>a.userData.member-b.userData.member)
      if(pair.length!==2)throw Error('Missing pair')
      const eyes=pair.map(person=>['LEye','REye'].map(name=>person.getObjectByName(name)))
      const slips=[],sweeps=[],neck=[]
      const headRest=pair.map(o=>o.getObjectByName('Head').quaternion.clone())
      const before=[new Vector3(),new Vector3()]
      for(let i=0;i<options.frames;i++){
        cast.animate(.05)
        if(i<12)continue
        actors.updateMatrixWorld(true)
        for(let j=0;j<2;j++){
          const data=pair[j].userData
          if(!data.company)throw Error('Missing friend')
          const partner=eyes[1-j]
          const target=partner[0].getWorldPosition(left).lerp(partner[1].getWorldPosition(right),.5)
          const head=eyes[j][0].parent
          neck.push(headRest[j].angleTo(head.quaternion)*180/Math.PI)
          for(const eye of eyes[j]){
            const axis=direction.set(1,0,0).applyQuaternion(eye.getWorldQuaternion(q))
            const actual=point.copy(target).sub(eye.getWorldPosition(right))
            slips.push(axis.angleTo(actual)*180/Math.PI)
            if(eye===eyes[j][0]){
              if(i>12)sweeps.push(axis.angleTo(before[j])*180/Math.PI)
              before[j].copy(axis)
            }
          }
        }
      }
      // A held pose should still target the companion after the first
      // pass. Reapplying upper body turns during pause must not accumulate.
      for(const player of players)player.update(0,false,false)
      const previous=pair.map(o=>o.getObjectByName('Head').getWorldQuaternion(new Quaternion()).normalize())
      for(let i=0;i<8;i++)for(const player of players)player.update(0,false,false)
      const drift=Math.max(...pair.map((o,i)=>previous[i].angleTo(o.getObjectByName('Head').getWorldQuaternion(q).normalize())*180/Math.PI))
      cast.dispose()
      const sorted=slips.sort((a,b)=>a-b)
      const mean=slips.reduce((a,b)=>a+b)/slips.length
      out.push({id,second,companion,furniture,mean,low:sorted[0],p95:sorted[Math.floor(sorted.length*.95)],max:sorted.at(-1),sweep:Math.max(...sweeps),neck:Math.max(...neck),drift})
    }
    for(const id of options.ids){
      for(const [furniture,second] of [['bistro',1],['communal',3],['communal',1],['bench',1],['sofa',1]]){
        await fixture(furniture,second,id)
      }
    }
    return out
  },{ids:process.env.ID?process.env.ID.split(',').map(Number):[0,1,2,3,8,9,12,14],frames:+process.env.FRAMES||106})
  if(process.env.DEBUG)console.log(JSON.stringify(cases))
  assert(cases.length)
  for(const test of cases){
    const info=JSON.stringify(test)
    assert(test.mean<1.6&&test.p95<3.2&&test.max<6.5,'lost focus '+info)
    assert(test.sweep<5.6&&test.neck<84,'abrupt movement '+info)
    assert(test.drift<.03,'drift on pause '+info)
  }
  const worst=k=>Math.max(...cases.map(row=>row[k])).toFixed(2)
  console.log(cases.length,'pairs. Worst mean',worst('mean'),'°, 95th percentile',worst('p95'),'°, max',worst('max'),'°, paused drift',worst('drift'),'°')
}finally{await browser?.close();await server.close()}
