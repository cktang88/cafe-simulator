import * as T from 'three'
import type {Palette} from './interior'
import {ball,cyl,group,lathe,line,rod,shape} from './build'

// See docs/interior-study.md. All dimensions in metres. Use the gaps
// between picture frames so new lighting never masks an existing print.
function base(g:T.Group,m:Palette,r:number){
  cyl(g,m.iron,0,0,.012,r,.024,r,28).rotation.x=Math.PI/2
  cyl(g,m.brass,0,0,.024,r*.91,.006,r*.91,28).rotation.x=Math.PI/2
  for(const side of [-1,1])ball(g,m.brass,0,side*r*.78,.028,.006,8)
}

function disk(g:T.Group,m:Palette,bulb:T.Material){
  base(g,m,.141)
  const inset=shape(g,new T.TorusGeometry(.113,.013,6,28),m.brass,0,0,.038)
  inset.name='brass lip'
  const glass=lathe(g,bulb,[[.108,0],[.11,.014],[.098,.045],[.066,.062],[0,.068]],28)
  glass.position.z=.034
  glass.rotation.x=Math.PI/2
}

function guard(g:T.Group,m:Palette,bulb:T.Material){
  base(g,m,.092)
  const cage=group(g,0,0,.115)
  const body=lathe(cage,bulb,[[0,-.172],[.052,-.162],[.065,-.146],[.07,-.123],[.07,.123],[.065,.146],[.052,.162],[0,.172]],24)
  body.scale.z=.94
  for(const h of [-.112,0,.112]){
    shape(cage,new T.TorusGeometry(.092,.0035,5,24),m.iron,0,h,0).rotation.x=Math.PI/2
  }
  for(let k=0;k<8;k++){
    const a=k*Math.PI/4,x=.092*Math.cos(a),z=.092*Math.sin(a)
    line(cage,m.iron,[[x*.21,-.19,z*.21],[x*.86,-.165,z*.86],[x,-.112,z],
      [x,.112,z],[x*.86,.165,z*.86],[x*.21,.19,z*.21]],.0037,5,10)
  }
  for(const s of [-1,1]){
    cyl(cage,m.brass,0,s*.182,0,.038,.023,.038,15)
    rod(g,m.iron,[0,s*.182,.112],[0,s*.182,.001],.009,.009,8)
  }
}

function gooseneck(g:T.Group,m:Palette,bulb:T.Material){
  base(g,m,.086)
  line(g,m.iron,[[0,0,.026],[0,.001,.087],[0,.036,.158],[0,.036,.208],
    [0,.009,.252],[0,-.03,.267],[0,-.073,.267]],.012,7,16)
  const shade=group(g,0,-.13,.267)
  cyl(shade,m.brass,0,.068,0,.026,.048,.021,18)
  const shell=[[.135,-.025],[.134,-.017],[.104,.009],[.063,.025],[.042,.058],[.026,.062],[0,.063]]
  lathe(shade,m.iron,shell,26)
  lathe(shade,m.ceramic,shell.slice().reverse().map(([x,y])=>[x*.984,y-.0037]),26)
  shape(shade,new T.TorusGeometry(.135,.0036,5,26),m.brass,0,-.022,0).rotation.x=Math.PI/2
  ball(shade,bulb,0,-.029,0,.041,18)
}

// The wall wash is local to the plaster. A small shared additive mesh
// receives depth testing from the real frames, sconces and display cabinets.
// No extra point lights or shadow maps are needed.
function wash(parent:T.Group,m:Palette,centers:number[],y:number){
  const kind=m.design.sconce,hood=kind==='gooseneck'
  const warm=m.lamp.emissive.clone().multiply(new T.Color(m.design.wall).lerp(new T.Color(0xffedca),.36))
    .multiplyScalar(.012*m.design.wallLight)
  const material=new T.ShaderMaterial({
    uniforms:{warm:{value:warm},hood:{value:+hood}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec3 warm;uniform float hood;varying vec2 v;
      void main(){
        float radius=length(v);
        float fall=(1.-smoothstep(.21,1.,radius))/(1.+radius*radius*25.);
        float cone=smoothstep(-.07,.16,-v.y)*(1.-smoothstep(.02,.19,abs(v.x)+v.y*.67));
        gl_FragColor=vec4(warm,fall*mix(1.,.15+1.8*cone,hood));
      }`,
  })
  const width=hood?.93:.683,height=hood?1.089:kind==='guard'?.838:.683
  const x=-4.998
  const position:number[]=[],uv:number[]=[],index:number[]=[]
  for(const z of centers){
    const i=position.length/3
    for(const b of [-1,1])for(const a of [-1,1]){
      position.push(x,y+(hood?-.148:0)+height*b,z-width*a)
      uv.push(a,b)
    }
    index.push(i,i+1,i+2,i+1,i+3,i+2)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(index)
  const pool=shape(parent,geometry,material)
  pool.castShadow=pool.receiveShadow=false
  pool.name='sconce glow'
}

export function sconces(parent:T.Group,m:Palette){
  const {sconce,wallLight,retail}=m.design
  if(sconce==='none')return
  const centers=retail==='none'?[-6.17,-4.63,-3.09]:[-6.17,-4.63]
  const y=sconce==='gooseneck'?2.324:2.221
  const bulb=m.lamp.clone()
  bulb.emissiveIntensity=wallLight*.023
  bulb.onBeforeCompile=m.lamp.onBeforeCompile
  for(const z of centers){
    const fixture=group(parent,-5,y,z,Math.PI/2)
    fixture.name='wall light'
    if(sconce==='opal')disk(fixture,m,bulb)
    if(sconce==='guard')guard(fixture,m,bulb)
    if(sconce==='gooseneck')gooseneck(fixture,m,bulb)
    fixture.traverse(o=>{if(o instanceof T.Mesh&&o.material===bulb)o.castShadow=false})
  }
  if(wallLight)wash(parent,m,centers,y)
}
