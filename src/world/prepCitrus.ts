import * as T from 'three'
import {group,mat,place,random,shade,shape,vec} from './build'
import {Details} from './drinkDetails'
import {instrument} from './prepTools'
import {hold} from './prepGrip'
import {shot,type PrepStep} from './prepStage'

const {sin,cos,PI}=Math

// Half a lemon with pebbled peel, pith, wedges and translucent-looking
// juice sacs. The cut face is also visible on the spare half by the press.
function lemon() {
  const fruit=new T.Group()
  const rind=new T.SphereGeometry(.039,52,27,0,PI*2,0,.5*PI)
  const v=rind.attributes.position
  const colors=new Float32Array(v.count*3)
  const rng=random(797)
  const color=new T.Color(0xe6a212)
  for(let i=0;i<v.count;i++){
    const x=v.getX(i),y=v.getY(i),z=v.getZ(i)
    const h=y/.039
    const scale=1-.11*h*h+.011*cos(519*x+202*z)+.007*sin(916*y+z*294)
    v.setXYZ(i,x*scale,y*(1.17+.11*h**38),z*scale)
    const f=.82+.148*rng()+.096*h+.07*sin(312*y+422*x)
    colors.set([color.r*f,color.g*f*(1+rng()*.25),color.b*f],i*3)
  }
  rind.setAttribute('color',new T.BufferAttribute(colors,3))
  rind.computeVertexNormals()
  const peel=mat(0xffffff,.458)
  peel.vertexColors=true
  const pixels=new Uint8Array(128*64*4)
  for(let i=0;i<pixels.length;i+=4){
    const r=47*rng(),a=rng()*2*PI
    pixels.set([128+r*cos(a),128+r*sin(a),248,255],i)
  }
  const pores=new T.DataTexture(pixels,128,64)
  pores.magFilter=T.LinearFilter;pores.needsUpdate=true
  peel.normalMap=pores
  shape(fruit,rind,peel)
  const cut=new Details()
  const ring=new T.CylinderGeometry(1,1,1,48)
  const seed=new T.SphereGeometry(1,6,4)
  const zero=vec(0,0,0),flat=new T.Euler()
  cut.add(ring,0xe9a71f,zero,vec(.039,.0012,.039),flat)
  cut.add(ring,0xffedca,zero,vec(.036,.0016,.036),flat)
  for(let i=0;i<10;i++){
    const start=i*.2*PI+.19
    const segment=new T.CylinderGeometry(1,1,1,7,1,false,start,.572)
    const r=.0305+.0011*rng()
    cut.add(segment,i%3?0xffc63c:0xffda6e,zero,vec(r,.0021,r),flat)
    segment.dispose()
    for(let j=0;j<12;j++){
      const t=start+.079+rng()*.42,d=.007+.021*rng()
      cut.add(seed,j%2?0xffed93:0xeead2d,vec(d*sin(t),-.00112,d*cos(t)),
        vec(.00036,.00029,.0012+.00158*rng()),new T.Euler(0,t,0))
    }
  }
  cut.add(ring,0xfff6d8,zero,vec(.0046,.0023,.0046),flat)
  ring.dispose();seed.dispose()
  cut.mesh(fruit,mat(0xffffff,.255))
  return fruit
}

export const press:PrepStep=()=>{
  const z=.084
  const s=shot('tea',[-.026,.048,z],[.019,.211,.294],[.259,.174])
  place(s.still,instrument('citrus'),0,0,z)
  const fresh=lemon()
  const spare=place(s.still,fresh.clone(),-.096,.048,z-.035)
  spare.rotation.set(PI+.37,.079,-.15)
  const half=group(s.live,0,.043,z)
  half.name='prep-pressed-lemon'
  // Share the surface buffers but keep the peel and fingers independent.
  half.add(fresh)
  hold(half,'press',0,.017,0,.71,PI/2)
  const juice=shape(s.live,new T.RingGeometry(.021,.045,40),mat(0xffce56,.217),0,.01,z)
  juice.rotation.x=-PI/2
  if(typeof document!=='undefined'){
    shade(s.still,0,0,z,.159,.149,.75)
    shade(s.still,spare.position.x,0,spare.position.z,.127,.114,.66)
  }
  s.pose=({time,fill,finish})=>{
    const twist=sin(time*6)
    half.position.y=.035+.0027*cos(time*12)-.007*fill+.043*finish
    half.rotation.y=.29*twist*(1-finish)
    half.rotation.z=.054*twist
    juice.position.y=.009+.009*fill
    juice.scale.setScalar(.93+.055*fill)
  }
  return s
}
