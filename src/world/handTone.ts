import * as T from 'three'

// The body and head come from separate scans. The shirts, wristwatch
// and shoes share the hands' texture. Mark only the exposed islands, in
// the neutral pose, so the correction stays put through a wrist turn.
export function handTone(body:T.SkinnedMesh,key:string){
  const {position,normal,uv}=body.geometry.attributes
  const {bones,boneInverses}=body.skeleton
  const wrists=['LHand','RHand'].map(name=>bones.findIndex(b=>b.name===name))
  const male=bones[wrists[0]].position.x>.26
  const {smoothstep}=T.MathUtils
  const tone=new T.Uint8BufferAttribute(new Uint8Array(position.count*3).fill(255),3,true)
  const p=new T.Vector3(),n=new T.Vector3()
  const bare=key==='staff0'||key==='staff4'
  const warm=key==='staff0'||key==='staff1'||key==='guest14'
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),u=Math.abs(uv.getX(i)-.5),v=uv.getY(i)
    if(Math.abs(x)<.158||position.getY(i)<.825)continue
    const rolled=key==='guest4'||key==='guest15'&&x<0
    const hand=male?u>.266&&v>.833:u>.31&&v<.25
    const arm=bare&&(male?u>.215&&v>.588:u>.189&&v>.293&&v<.49)
      ||rolled&&u>.236&&v>.706
    if(!hand&&!arm)continue
    const wrist=boneInverses[wrists[x>0?0:1]]
    p.fromBufferAttribute(position,i).applyMatrix4(wrist)
    n.fromBufferAttribute(normal,i).transformDirection(wrist)
    const palm=smoothstep(n.y,-.63,.74)
    const digits=smoothstep(p.x,.072,.105)*(1-smoothstep(p.x,.133,.164))
    // The webbing catches less light between adjacent fingers. Let the
    // outside edge of the index and little finger pick up the room light.
    const side=p.z*(x>0?1:-1)
    const web=digits*(1-n.y*n.y)*smoothstep(side,-.033,-.017)*(1-smoothstep(side,.035,.048))
    const knuckle=1-smoothstep(Math.abs(p.x-.094),.002,.022)
    const elbow=1-smoothstep(Math.abs(p.x+(male?.269:.235)),.008,.068)
    const cuff=bare?-.385:rolled?-.193:.012
    const shade=(1-.48*web)*(1-(bare?.23:.39)*(1-smoothstep(p.x,cuff-.03,cuff+.041)))
    const flush=.1*knuckle+.135*elbow+.048*palm
    const value=shade*(bare?.808:key==='guest12'?1:.91)
    tone.setXYZ(i,value,value*(warm?.88:1)*(1-flush),value*(warm?.81:1)*(1-.74*flush))
  }
  body.geometry.setAttribute('color',tone)
}
