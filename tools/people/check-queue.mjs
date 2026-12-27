// Run with node tools/people/check-queue.mjs. Exercise the actual skeletons
// in Chromium without a WebGL renderer, material compile or room assembly.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-waiting',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl']})
  const page=await browser.newPage()
  await page.route('**/__waiting',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Visit</title>'}))
  await page.goto(new URL('/__waiting',server.resolvedUrls.local[0]).href)
  const rows=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const {lane}=await import('/src/world/castPath.ts')
    const {Triangle}=await import('/node_modules/three/build/three.module.js')
    const rows=[]
    for(let id=0;id<16;id++){
      const person=await makePerson(id,'guest')
      const {root}=person
      const arm=['L','R'].map(s=>['UpperArm','Forearm','Hand','Finger2'].map(b=>root.getObjectByName(s+b)))
      const u=root.position.clone(),v=u.clone(),w=u.clone(),target=u.clone(),q=root.quaternion.clone()
      const point=o=>o.getWorldPosition(u).clone()
      const ang=(a,b,c)=>v.subVectors(point(b),point(a)).angleTo(w.subVectors(point(c),point(b)))*180/Math.PI
      const eyes=['LEye','REye'].map(name=>root.getObjectByName(name))
      function aimError(target){
        let worst=0
        for(const eye of eyes){
          v.set(1,0,0).applyQuaternion(eye.getWorldQuaternion(q))
          worst=Math.max(worst,Math.round(w.subVectors(target,point(eye)).angleTo(v)*180/Math.PI))
        }
        return worst
      }
      for(const name of ['Nia','Vera','Ian','Eli','Priya']){
        const main=['Nia','Eli'].includes(name)
        Object.assign(root.userData,{activity:'waiting',task:'line',customer:name,main})
        const row={id,name,forearm:0,bend:0,slip:0,roll:0,reach:0,reading:0,watch:false,released:false}
        const previous=arm.map(()=>null)
        for(let i=0;i<142;i++){
          person.update(.05,false,main)
          root.updateMatrixWorld(true)
          for(const [side,[shoulder,elbow,wrist,knuckle]] of arm.entries()){
            const at=point(wrist)
            if(i>15){
              row.forearm=Math.max(row.forearm,Math.round(ang(shoulder,elbow,wrist)))
              row.bend=Math.max(row.bend,Math.round(ang(elbow,wrist,knuckle)))
              const {x,w}=elbow.quaternion
              row.roll=Math.max(row.roll,Math.round(Math.abs(Math.atan(x/w))*360/Math.PI))
            }
            if(previous[side])row.slip=Math.max(row.slip,Math.round(previous[side].distanceTo(at)*1000))
            previous[side]=at
          }
          const device=root.getObjectByName('line-phone')
          if(name==='Ian'&&root.getObjectByName('wristwatch')?.visible)row.watch=true
          if(name==='Vera'&&i>16&&device?.visible){
            device.getWorldPosition(target)
            if(aimError(target)<9)row.reading++
            row.high=Math.max(row.high??0,target.y)
            row.low=Math.min(row.low??2,target.y)
            row.reach=Math.round(target.z*1000)
          }
        }
        rows.push(row)
        root.userData.activity='moving'
        for(let i=0;i<16;i++)person.update(.05,true,false)
        row.released=!root.getObjectByName('line-phone')?.visible&&!root.getObjectByName('wristwatch')?.visible
      }
      // Compare the thumb pad to the clothing surface on the actual
      // deformed mesh. Triangles on the wrist itself are not a contact.
      const body=root.getObjectByName('actor_body')
      function pocketGap(side){
        root.updateMatrixWorld(true)
        const {skinIndex,skinWeight}=body.geometry.attributes
        const cloth=[],thumb=[]
        for(let i=0;i<skinIndex.count;i++){
          let slot=0
          for(let j=1;j<4;j++)if(skinWeight.getComponent(i,j)>skinWeight.getComponent(i,slot))slot=j
          const name=body.skeleton.bones[skinIndex.getComponent(i,slot)].name
          if(name.startsWith(side+'Finger0'))thumb.push(body.getVertexPosition(i,v).clone())
          else if(/Pelvis|Spine|Thigh/.test(name))cloth[i]=body.getVertexPosition(i,v).clone()
        }
        const tri=new Triangle(),index=body.geometry.index.array
        let gap=1
        for(let i=0;i<index.length;i+=3){
          const a=cloth[index[i]],b=cloth[index[i+1]],c=cloth[index[i+2]]
          if(!a||!b||!c||a.y<.72||a.y>1.24)continue
          tri.set(a,b,c)
          for(const p of thumb)gap=Math.min(gap,tri.closestPointToPoint(p,w).distanceTo(p))
        }
        return gap
      }
      // Both hands meet without locking in the air. Compare the centres
      // of the two palms while breathing, including the mirrored grip.
      for(const name of ['Nia','Julia','June','Ana']){
        const clasp=name==='Nia'||name==='Julia'
        const row={id,name,clasp,near:1,far:0,bend:0,slip:0}
        const pelvis=root.getObjectByName('Pelvis')
        const active=name==='Ana'?0:1
        Object.assign(root.userData,{activity:'waiting',task:'line',customer:name,main:false})
        let last
        for(let i=0;i<51;i++){
          person.update(.05,false,false)
          const wrist=point(arm[active][2])
          if(last)row.slip=Math.max(row.slip,last.distanceTo(wrist))
          last=wrist.clone()
          if(i<16)continue
          // A hand resting on a hip should follow the captured pelvis
          // instead of floating as the guest shifts to the other foot.
          const distance=clasp?point(arm[0][3]).distanceTo(point(arm[1][3]))
            :Math.abs(pelvis.worldToLocal(wrist).z)
          row.near=Math.min(row.near,distance)
          row.far=Math.max(row.far,distance)
          for(const [,elbow,hand,finger] of arm)
            row.bend=Math.max(row.bend,ang(elbow,hand,finger))
        }
        if(!clasp)row.gap=pocketGap(active?'R':'L')
        rows.push(row)
        root.userData.activity='moving'
        for(let i=0;i<16;i++)person.update(.05,true,false)
      }
      // At the counter a speech beat lifts one arm while the other
      // stays loose. At rest, both hands should settle below the edge.
      const counter=['Eli','Ethan']
      const turns=[]
      for(const name of counter){
        Object.assign(root.userData,{activity:'waiting',task:'line',customer:name,main:true,checking:true})
        const row={id,name,still:0,gesture:0,elbows:0,contact:0,turn:0,retract:0,lateral:0}
        for(let i=0;i<122;i++){
          person.update(.05,false,i<86)
          root.updateMatrixWorld(true)
          if(i<14)continue
          const [left,right]=arm.map(([shoulder,elbow,wrist])=>[point(shoulder),point(elbow),point(wrist)])
          const difference=left[0].clone().sub(right[0])
          const angle=Math.atan2(-difference.z,difference.x)*180/Math.PI
          if(i===35)turns.push(angle)
          row.turn=Math.max(row.turn,Math.abs(angle))
          row.lateral=Math.max(row.lateral,left[1].x-right[1].x)
          row.elbows=Math.max(row.elbows,Math.abs(left[1].y-right[1].y))
          const low=Math.min(left[2].y,right[2].y)
          const high=Math.max(left[2].y,right[2].y)
          row.still=Math.max(row.still,low)
          if(i>111)row.retract=Math.max(row.retract,high)
          row.gesture=Math.max(row.gesture,high)
          for(const side of ['L','R'])for(const bone of ['Hand','Finger12','Finger22','Finger32','Finger42']){
            const at=point(root.getObjectByName(side+bone))
            if(at.y<1.058)row.contact=Math.max(row.contact,at.z)
          }
        }
        rows.push(row)
      }
      rows.push({id,turns})
      // Fingers can extend beyond the last joint. Sample the actual
      // skinned hand as the guest greets the cashier and queries a cup.
      const {skinIndex,skinWeight}=body.geometry.attributes
      const hand=[],touch=[]
      for(let i=0;i<skinIndex.count;i++)for(let j=0;j<4;j++){
        if(skinWeight.getComponent(i,j)<.33)continue
        const bone=body.skeleton.bones[skinIndex.getComponent(i,j)]
        if(!/Hand|Finger/.test(bone.name))continue
        hand.push(i)
        if(/^RFinger[02]2$/.test(bone.name))touch.push({index:i,thumb:bone.name==='RFinger02'})
        break
      }
      const edge=-.48-lane(0).z
      for(const ready of [false,true]){
        const name=ready?'Priya':'Nia'
        const row={id,name,ready,skin:hand.length,margin:1,reach:0,lift:0,loose:0}
        Object.assign(root.userData,{customer:name,ready,cupConcern:+ready})
        for(let i=0;i<32;i++){
          const t=i*.05
          root.userData.cupGlance=ready?Math.max(0,Math.min(1,(t-.1)/.21,(.87-t)/.36)):0
          person.update(.05,false,!ready||t<.95)
          root.updateMatrixWorld(true)
          const l=point(arm[0][2]),r=point(arm[1][2])
          if(i<16)row.lift=Math.max(row.lift,l.y,r.y)
          row.loose=Math.max(row.loose,Math.min(l.y,r.y))
          for(const index of hand){
            body.getVertexPosition(index,v)
            row.margin=Math.min(row.margin,Math.max(edge-v.z,v.y-1.036))
            row.reach=Math.max(row.reach,v.z)
          }
        }
        rows.push(row)
      }
      Object.assign(root.userData,{ready:false,cupConcern:0})
      // Standing in the second spot, aim at the shop objects in world
      // space. Both eyes must find them and then look away again.
      const spot=lane(1)
      root.position.set(spot.x,0,spot.z)
      root.rotation.y=spot.yaw
      for(const name of ['Priya','June']){
        const folded=name==='Priya'
        Object.assign(root.userData,{activity:'waiting',task:'line',customer:name,main:false,checking:false})
        if(folded)target.set(1.405,1.478,-.259) // pastry tray
        else target.set(.634,2.53,4.16) // menu
        const row={id,name,looking:0,away:0,near:1000,far:0}
        const finger=root.getObjectByName('RFinger22')
        for(let i=0;i<216;i++){
          person.update(.05,false,false)
          if(i<22)continue
          if(aimError(target)<9)row.looking++
          else row.away++
          if(!folded)continue
          // Distance from the far joint of the middle finger to the
          // opposite forearm segment, allowing for a cuff and finger pad.
          const tip=point(finger),start=point(arm[0][1]),axis=point(arm[0][2]).sub(start)
          const t=Math.max(0,Math.min(1,v.subVectors(tip,start).dot(axis)/axis.lengthSq()))
          const gap=Math.round(1000*tip.distanceTo(start.addScaledVector(axis,t)))
          row.near=Math.min(row.near,gap)
          row.far=Math.max(row.far,gap)
        }
        if(folded){
          // After a long wait she releases the sleeve and shifts her
          // weight before folding her arm again.
          row.low=2
          for(let i=0;i<50;i++){
            person.update(.1,false,false)
            row.low=Math.min(row.low,point(arm[1][2]).y)
          }
          row.back=point(arm[1][2]).y
        }
        rows.push(row)
      }
      // A selected, paid ticket is still in the crowd. Both the regular
      // phone reader and the guest who missed a name call should look at
      // the handset. They put it away when called and meet the new lens.
      root.position.set(0,0,0)
      root.rotation.y=0
      const owner=u.clone().set(-.31,1.62,1.52)
      const face=root.getObjectByName('actor_head')
      const weight=name=>face.morphTargetInfluences[face.morphTargetDictionary[name]]
      const row={id,readingPaid:0,heard:false,back:0,heldBend:0,reply:0,
        phoneBend:0,taps:0,raised:0,grip:0,screen:1}
      Object.assign(root.userData,{customer:'Ian',main:true,waitingPhone:true,ownerPoint:owner,atTill:true})
      for(let i=0;i<138;i++){
        if(i===111)Object.assign(root.userData,{waitingPhone:false,ready:true})
        person.update(.05,false,i<10)
        root.updateMatrixWorld(true)
        const device=root.getObjectByName('line-phone')
        if(i>14&&i<111&&device?.visible){
          if(aimError(point(device))<9&&weight('aa')<.001)row.readingPaid++
          row.phoneBend=Math.max(row.phoneBend,ang(...arm[1].slice(1)))
          // In phone space, a tap reaches the illuminated glass while
          // the other side stays balanced on the middle fingertip.
          const center=point(device)
          device.getWorldQuaternion(q).invert()
          let pad=1,support=1
          for(const {index,thumb} of touch){
            body.getVertexPosition(index,v).sub(center).applyQuaternion(q)
            if(thumb&&v.z<0&&Math.abs(v.x)<.033&&Math.abs(v.y)<.071)pad=Math.min(pad,-v.z-.0056)
            if(!thumb&&Math.abs(v.x)<.037&&Math.abs(v.y)<.077)support=Math.min(support,v.z-.005)
          }
          if(pad<.001)row.taps++
          if(pad>.0014)row.raised++
          row.screen=Math.min(row.screen,pad)
          row.grip=Math.max(row.grip,Math.abs(support))
        }
        if(i>130&&!device?.visible&&aimError(owner)<4)row.heard=true
      }
      // Capture a real speaking pose, then reframe without advancing
      // the game clock. A half spoken vowel or a limp offering hand
      // would otherwise last for the entire pause.
      Object.assign(root.userData,{customer:'Jane',ready:false,checking:true,holdPose:false})
      for(let i=0;i<60;i++){
        person.update(.05,false,true)
        const hand=point(arm[0][2])
        if(i>6)row.heldBend=Math.max(row.heldBend,ang(...arm[0].slice(1)))
        if(i<21)row.reply=Math.max(row.reply,hand.y)
        if(i>36)row.back=Math.max(row.back,hand.y)
      }
      root.userData.holdPose=true
      person.update(0,false,false)
      row.voicing=weight('aa')+weight('oh')
      row.hands=point(arm[0][3]).distanceTo(point(arm[1][3]))
      // Draw a phone, then listen for the name at pickup. The phone
      // must go back by the hip before the hands come together again.
      Object.assign(root.userData,{checking:false,holdPose:false,atPass:false,waitingPhone:false})
      person.update(0,false,false)
      const thumb=root.getObjectByName('RFinger0').quaternion
      const previous=thumb.clone()
      row.thumbStep=0
      for(let i=0;i<105;i++){
        if(!i)root.userData.waitingPhone=true
        if(i===50)Object.assign(root.userData,{atPass:true,waitingPhone:false,ready:true})
        person.update(1/30,false,false)
        row.thumbStep=Math.max(row.thumbStep,thumb.angleTo(previous)*180/Math.PI)
        previous.copy(thumb)
        const phone=root.getObjectByName('line-phone')
        if(phone?.visible)row.last=point(phone)
      }
      row.collected=point(arm[0][3]).distanceTo(point(arm[1][3]))
      rows.push(row)
      person.dispose()
    }
    return rows
  })
  for(const name of ['Nia','Vera','Ian','Eli','Priya']){
    const same=rows.filter(r=>r.name===name&&'forearm' in r)
    console.log(name,['forearm','bend','slip','roll','reach'].map(k=>{
      const max=same.reduce((a,r)=>a[k]>r[k]?a:r)
      return k+' '+max[k]+' (#'+max.id+')'
    }).join('  '))
  }
  const poses=rows.filter(r=>'contact' in r)
  if(process.env.DETAIL)console.table(poses)
  if(process.env.DETAIL)console.table(rows.filter(r=>'looking' in r))
  if(process.env.DETAIL)console.table(rows.filter(r=>'skin' in r))
  console.log('Motion ranges at the counter',Object.fromEntries(
    ['turn','lateral','contact','gesture','still','retract','elbows'].map(key=>{
      const values=poses.map(p=>p[key])
      return [key,[Math.min(...values),Math.max(...values)].map(v=>+v.toFixed(3))]
    })))
  for(const row of rows){
    const reason=JSON.stringify(row)
    if('readingPaid' in row){
      assert(row.readingPaid>68&&row.heard,reason)
      assert(row.phoneBend<35&&row.taps>6&&row.raised>12,reason)
      assert(row.grip<.003&&row.screen>-.0025,reason)
      assert(row.thumbStep<23&&row.last?.x<-.05&&row.last.y<.95&&row.last.z<.208,reason)
      assert(row.collected>.034&&row.collected<.052,reason)
      assert(row.voicing<.001&&row.hands<.052&&row.hands>.034,reason)
      assert(row.heldBend<30&&row.reply>1.09&&row.back<.99,reason)
      continue
    }
    if('clasp' in row){
      assert(row.bend<65 && row.slip<.16,reason)
      if(row.clasp)assert(row.near>.034 && row.far<.052,reason)
      else assert(row.near>.16 && row.far<.25 && row.far-row.near<.008 && row.gap<.012,reason)
      continue
    }
    if('skin' in row){
      assert(row.skin>750&&row.margin>.012,reason)
      assert(row.lift>1.08&&row.loose<.925,reason)
      if(row.ready)assert(row.reach>.338&&row.reach<.4,reason)
      continue
    }
    if('looking' in row){
      assert(row.looking>12&&row.away>30,reason)
      if(row.name==='Priya'){
        assert(row.near>=40&&row.far<=80,reason)
        assert(row.low<.98&&row.back>1.045,reason)
      }
      continue
    }
    if(row.turns){
      assert(row.turns[1]-row.turns[0]>12,reason)
      continue
    }
    if('contact' in row){
      assert(row.contact<.388&&row.lateral<.568,reason)
      assert(row.still<.925&&row.gesture>1.09&&row.retract<.99,reason)
      assert(row.turn<29&&row.elbows>.018,reason)
      continue
    }
    assert.ok(row.released,reason)
    assert.ok(row.forearm>45&&row.forearm<144,reason)
    assert.ok(row.bend<70&&row.roll<125&&row.slip<175,reason)
    if(row.name==='Vera')assert.ok(row.reach>287&&row.reading>65&&row.high-row.low>.07,reason)
    if(row.name==='Ian')assert.ok(row.watch,reason)
  }
}finally{await browser?.close();await server.close()}
