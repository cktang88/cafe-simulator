// Exercise the actual GLB eye axes, facial morphs and arm captures. This
// does not load a café, initialize WebGL or render a frame.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try {
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium'})
  const page=await browser.newPage()
  await page.route('**/__expressions',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Expressions</title>'}))
  await page.goto(new URL('/__expressions',server.resolvedUrls.local[0]).href)
  const seals=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const errors=[]
    for(const role of ['guest','staff'])for(let id=0;id<(role==='guest'?16:5);id++){
      const person=await makePerson(id,role),key=role+id
      const head=person.root.getObjectByName('actor_head')
      const eye=person.root.getObjectByName('actor_eyes').geometry.boundingBox.getCenter(head.position.clone())
      const {oral,position,clothPanel}=head.geometry.attributes
      const controls=head.morphTargetDictionary
      // The shader derives mouth opening from the captured displacements.
      if(controls.bigSmile!==2||controls.aa!==7||controls.ee!==8||controls.oh!==9)
        errors.push(key+' aperture controls')
      let inside=0
      for(let i=0;i<position.count;i++){
        if(!oral.getX(i))continue
        const drop=eye.y-position.getY(i)
        if(drop<.044||drop>.094||clothPanel?.getX(i))errors.push(key+' mask outside mouth')
        inside++
      }
      if(inside<300||inside>350)errors.push(key+' oral vertex count '+inside)
      person.dispose()
    }
    return errors
  })
  assert.deepEqual(seals,[])
  console.log('Verified oral shading masks and aperture controls on all 21 rigs')
  const rows=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const results=[]
    for(const id of [0,2,5,13]){
      const person=await makePerson(id,'guest')
      const root=person.root
      const face=root.getObjectByName('actor_head')
      const weight=name=>face.morphTargetInfluences[face.morphTargetDictionary[name]]
      const bone=name=>root.getObjectByName(name)
      const eye=name=>{
        const obj=bone(name)
        return root.position.clone().set(1,0,0).applyQuaternion(obj.getWorldQuaternion(obj.quaternion.clone()))
      }
      let peakBlink=0,peakVoice=0,width=0,convergence=0,focus=0,samples=0,unhappy=1
      for(let i=0;i<180;i++){
        if(i===86)root.userData.patience=0
        if(i===144)root.userData.ready=true
        person.update(1/30,false,i<72)
        peakBlink=Math.max(peakBlink,weight('blink'))
        peakVoice=Math.max(peakVoice,weight('aa'))
        if(i===143)unhappy=weight('smile')+weight('bigSmile')
        if(i<72){
          const l=eye('LEye'),r=eye('REye')
          convergence+=r.x-l.x
          const offset=id<4?.04:.08
          focus+=Math.hypot((l.x+r.x)*.5,(l.y+r.y)*.5+offset)
          samples++
          const wrist=side=>bone(side+'Hand').getWorldPosition(root.position.clone()).x
          width=Math.max(width,wrist('L')-wrist('R'))
        }
      }
      const received=weight('smile')+weight('bigSmile')
      results.push({id,peakBlink,peakVoice,width,convergence:convergence/samples,focus:focus/samples,
        quiet:weight('aa')+weight('oh'),unhappy,received})
      person.dispose()
    }
    return results
  })
  for(const row of rows){
    const {id,peakBlink,peakVoice,width,convergence,focus,quiet,unhappy,received}=row
    const reason=JSON.stringify(row)
    assert(peakBlink>.9 && peakBlink<=1,reason)
    assert(peakVoice>.14 && peakVoice<.36 && quiet<.001,reason)
    assert(width<.66,reason)
    assert(convergence>.022 && convergence<.04 && focus<.05,reason)
    assert(unhappy<.18 && received>.9,reason)
    console.log('Verified guest',id,'gaze, speech, gesture, blink and service reaction')
  }
  const greetings=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const read=async(customer,main=true,reply,engaged=false)=>{
      const person=await makePerson(2,'guest')
      Object.assign(person.root.userData,{customer,main,reply,replyStrength:reply?1:0,engaged})
      for(let i=0;i<30;i++)person.update(1/30,false,false)
      const face=person.root.getObjectByName('actor_head')
      const amount=k=>face.morphTargetInfluences[face.morphTargetDictionary[k]]
      const grin=amount('bigSmile')
      const result={smile:amount('smile')+grin,jaw:grin+amount('aa')+amount('ee')+amount('oh')}
      person.dispose()
      return result
    }
    return {
      chatty:await read('Eli'),reserved:await read('Nia'),waiting:await read('Eli',false),
      personal:await read('Eli',true,'chat',true),declined:await read('Nia',true,'chat'),
      speedy:await read('Nia',true,'quick'),particular:await read('Luca',true,'confirm'),
      hurried:await read('Luca',true,'quick'),
    }
  })
  const {chatty,reserved,waiting,personal,declined,speedy,particular,hurried}=greetings
  const reason=JSON.stringify(greetings)
  assert(waiting.smile<chatty.smile-.21 && reserved.smile<chatty.smile-.21 && personal.smile>chatty.smile+.23,reason)
  assert(waiting.jaw<.001 && reserved.jaw<.001 && personal.jaw>.4,reason)
  assert(declined.smile<reserved.smile && speedy.smile>reserved.smile+.21 && particular.smile>hurried.smile+.11,reason)
  console.log('Verified restrained greetings in line and reactions by personality')
  const cup=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const person=await makePerson(14,'guest')
    const root=person.root,face=root.getObjectByName('actor_head')
    const weight=k=>face.morphTargetInfluences[face.morphTargetDictionary[k]]
    Object.assign(root.userData,{customer:'Tara',main:true,ready:true,checking:true,
      ownerPoint:root.position.clone().set(0,1.62,1.4)})
    function read(cupConcern,cupGlance=0){
      Object.assign(root.userData,{cupConcern,cupGlance})
      for(let i=0;i<30;i++)person.update(1/30,false,false)
      const eye=root.getObjectByName('LEye')
      const gaze=root.position.clone().set(1,0,0).applyQuaternion(eye.getWorldQuaternion(eye.quaternion.clone()))
      return {smile:weight('smile')+weight('bigSmile'),brow:weight('brow'),gaze:gaze.y}
    }
    const report={issue:read(1),glance:read(1,1),credit:read(.54),fixed:read(0)}
    person.dispose()
    return report
  })
  assert(cup.issue.smile<.17&&cup.issue.brow>.27,JSON.stringify(cup))
  assert(cup.glance.gaze<cup.issue.gaze-.23&&Math.abs(cup.fixed.gaze-cup.issue.gaze)<.06,JSON.stringify(cup))
  assert(cup.credit.smile>cup.issue.smile+.17&&cup.fixed.smile>cup.credit.smile+.3,JSON.stringify(cup))
  console.log('Verified a concerned glance at the counter and relief after a replacement')
  const lashes=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const gaps=[]
    for(const key of ['guest0','guest1','guest2','guest3','guest8','guest9','guest12','guest14','staff0','staff1']){
      const actor=await makePerson(parseInt(key.slice(5)),key.slice(0,5))
      const head=actor.root.getObjectByName('actor_head')
      const cards=actor.root.getObjectByName('actor_opacity')
      const {groups,index}=cards.geometry
      if(groups.length!==2||groups[1].count!==104*3||groups[0].count+groups[1].count!==index.count)
        gaps.push({key,groups})
      const read=(mesh,name)=>mesh.morphTargetInfluences[mesh.morphTargetDictionary[name]]
      for(let i=0;i<100;i++){
        actor.update(.05,false,i<20)
        for(const name of ['blink','squint','cheeks'])
          if(read(cards,name)!==read(head,name))gaps.push({key,i,name})
      }
      actor.dispose()
    }
    return gaps
  })
  assert.deepEqual(lashes,[])
  console.log('Verified matching eyelash motion on all 10 rigs with lash cards')
  const staff=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const results=[]
    for(const id of [0,2]){
      const person=await makePerson(id,'staff')
      const root=person.root
      const hand=side=>root.getObjectByName(side+'Hand').getWorldPosition(root.position.clone())
      let maxJump=0,previous=hand('L')
      const poses=[]
      for(const work of ['idle','cash','brew','mix','idle']){
        root.userData.work=work
        let height=0,reach=0,blend=0
        const active=work==='mix'||work==='brew'
        const frames=active?1750:75
        for(let f=0;f<frames;f++){
          person.update(1/60,false,work==='cash')
          const next=hand('L')
          maxJump=Math.max(maxJump,next.distanceTo(previous))
          previous=next
          if(f<45)continue
          height+=(next.y+hand('R').y)/((frames-45)*2)
          reach+=(next.z+hand('R').z)/((frames-45)*2)
          blend=root.userData.workBlend
        }
        poses.push({height,reach,blend})
      }
      results.push({id,poses,maxJump})
      person.dispose()
    }
    return results
  })
  for(const row of staff){
    const [idle,,brew,mix,again]=row.poses
    const reason=JSON.stringify(row)
    assert(row.maxJump<.112,reason)
    // Deformed finger-to-vessel distances are checked in check-contact.mjs.
    assert(brew.blend>.99 && mix.blend>.99 && again.blend===0,reason)
    assert(Math.abs(idle.height-again.height)<.1,reason)
    assert(brew.height>idle.height+.22 && mix.reach>idle.reach+.17,reason)
    console.log('Verified staff',row.id,'working and returning to idle')
  }
  const conversation=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const group=await Promise.all([0,1,2].map(id=>makePerson(id,'guest')))
    const turns=[0,0,0]
    let overlap=0,smile=0
    for(let frame=0;frame<360;frame++){
      let active=0
      for(const [member,person] of group.entries()){
        Object.assign(person.root.userData,{seated:1,company:member<2,ready:true,member})
        person.update(1/30,false,false)
        const head=person.root.getObjectByName('actor_head')
        const amount=key=>head.morphTargetInfluences[head.morphTargetDictionary[key]]
        smile=Math.max(smile,amount('bigSmile'))
        if(amount('aa')+amount('oh')>.015){active++;turns[member]++}
      }
      if(active>1)overlap++
    }
    for(const p of group)p.dispose()
    return {turns,overlap,smile}
  })
  const {turns,overlap,smile}=conversation
  assert(turns[0]>20 && turns[1]>20 && !turns[2] && !overlap && smile<.5,JSON.stringify(conversation))
  console.log('Verified alternating speech in company and quiet solo visitors')
} finally {
  await browser?.close()
  await server.close()
}
