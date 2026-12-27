// Measure the five actual skinned staff models in vessel space. No renderer,
// room geometry or screenshots are needed to check the moving fingertips.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try {
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:['--disable-webgl','--disable-dev-shm-usage']})
  const page=await browser.newPage()
  await page.route('**/__grip',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Grip</title>'}))
  await page.goto(new URL('/__grip',server.resolvedUrls.local[0]).href)
  const results=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const {crewVessel}=await import('/src/world/crew.ts')
    const {whiskTip,whiskAxis,frontBowl}=await import('/src/world/workPose.ts')
    const {createGame}=await import('/src/sim/index.ts')
    const game=createGame(),rows=[]
    for(let id=0;id<5;id++){
      const person=await makePerson(id,'staff')
      const {root}=person
      const body=root.getObjectByName('actor_body')
      const {skinIndex,skinWeight}=body.geometry.attributes
      const samples=[]
      for(let i=0;i<skinIndex.count;i++){
        for(let j=0;j<4;j++){
          if(skinWeight.getComponent(i,j)<.005)continue
          const bone=body.skeleton.bones[skinIndex.getComponent(i,j)].name
          if(!/Hand|Finger/.test(bone))continue
          samples.push({index:i,side:bone[0]==='L'?0:1})
          break
        }
      }
      for(const bench of ['mix','front','brew']){
        const mix=bench!=='brew',work=mix?'mix':'brew'
        const product=game.products.find(p=>p.id===(mix?'matcha-hot':'latte-hot'))
        const prop=crewVessel(product,mix?undefined:{shop:game,request:{takeaway:false},modifier:'',side:1})
        root.userData.frontBowl=bench==='front'
        if(root.userData.frontBowl)prop.position.copy(frontBowl)
        const p=root.position.clone(),q=p.clone(),tool=p.clone()
        const wrist=root.getObjectByName('LHand')
        const arms=['LForearm','LHand','RForearm','RHand'].map(name=>root.getObjectByName(name))
        const previous=arms.map(arm=>arm.quaternion.clone())
        let twist=0,jump=0
        const eyes=['LEye','REye'].map(k=>root.getObjectByName(k))
        const toward=p.clone(),line=p.clone(),rotation=root.quaternion.clone()
        const aim=prop.position.clone()
        aim.y+=mix?.078:.067
        let meanAngle=0,worstAngle=0
        let collisions=0,gap=0,lowest=1,shell=1,slip=0,high=-1,low=1
        const first=p.clone()
        root.userData.work=work
        for(let step=0;step<30;step++)person.update(1/30,false,false)
        for(let f=0;f<36;f++){
          person.update(.13,false,false)
          root.updateMatrixWorld(true)
          for(const [i,arm] of arms.entries()){
            const {x,w}=arm.quaternion
            const turn=Math.abs(Math.atan(x/w))*360/Math.PI
            twist=Math.max(twist,turn)
            if(f)jump=Math.max(jump,arm.quaternion.angleTo(previous[i])*180/Math.PI)
            previous[i].copy(arm.quaternion)
          }
          for(const eye of eyes){
            toward.copy(aim).sub(eye.getWorldPosition(q))
            line.set(1,0,0).applyQuaternion(eye.getWorldQuaternion(rotation))
            const angle=toward.angleTo(line)*180/Math.PI
            meanAngle+=angle/72
            worstAngle=Math.max(worstAngle,angle)
          }
          const offset=root.userData.whiskOffset
          tool.copy(whiskTip).add(offset)
          wrist.getWorldPosition(q).sub(offset)
          if(!f)first.copy(q)
          if(mix){
            slip=Math.max(slip,first.distanceTo(q))
            high=Math.max(offset.x,high)
            low=Math.min(offset.x,low)
          }
          const contacts=[1,1]
          let hit=false
          for(const {index,side} of samples){
            body.getVertexPosition(index,p).sub(prop.position)
            const {x,y,z}=p,r=Math.hypot(x,z)
            if(mix){
              if(r<.065 && y>.023 && y<.078)hit=true
              lowest=Math.min(lowest,y)
              if(y>.042&&y<.095)shell=Math.min(shell,r-.074-(y-.042)*.002/.053)
              if(side===1&&y>.042&&y<.095)contacts[1]=Math.min(contacts[1],r-.075)
              if(side===0){
                q.copy(p).sub(tool)
                const along=q.dot(whiskAxis)
                if(along>.046&&along<.181)contacts[0]=Math.min(contacts[0],q.cross(whiskAxis).length()-.011)
              }
            }else{
              if(r<.037 && y>.013 && y<.067)hit=true
              if(r<.08)contacts[side]=Math.min(contacts[side],-.008-y)
            }
          }
          if(hit)collisions++
          gap=Math.max(gap,Math.abs(contacts[0]),Math.abs(contacts[1]))
        }
        rows.push({id,bench,work,twist,jump,collisions,gap,slip,stroke:high-low,lowest,shell,meanAngle,worstAngle})
      }
      person.dispose()
    }
    return rows
  })
  for(const row of results){
    const reason=JSON.stringify(row)
    // Axial rotations are split at the forearm. Neither joint should
    // wind up to a half turn or abruptly jump between two tray poses.
    assert(row.twist<140 && row.jump<25,reason)
    assert.equal(row.collisions,0,reason)
    assert(row.meanAngle<5&&row.worstAngle<9,reason)
    if(row.work==='mix'){
      assert(row.stroke>.024&&row.slip<.001,reason)
      assert(row.lowest>0 && row.shell>-.001,reason)
      assert(row.gap<.005,reason)
    }else assert(row.gap<.002,reason)
    console.log('Verified staff',row.id,row.bench,'for 36 frames, gaze error',row.meanAngle.toFixed(2),'degrees, no fingers in the drink')
  }
} finally {
  await browser?.close()
  await server.close()
}
