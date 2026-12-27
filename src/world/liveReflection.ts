import * as T from 'three'
import {barLayout} from './barLayout'
import {espressoTrayY,espressoSpout} from './barMachine'

// Only the vessels move against the steel panel. Intersect their measured
// profiles in the reflected ray and composite the soft reflected light
// in the actor pass. The cached frame, probes and shadow map stay valid.
export type MirrorCup={
  foot:number;rim:number;height:number;dish:number
  handle:boolean;glaze:number;flow:number
}
const vertexShader=/* glsl */`
  varying vec3 reflected;
  varying vec3 sheet;
  void main(){
    // This plane sits in the bar's local coordinate frame.
    vec3 eye=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix);
    sheet=position;
    reflected=(position-eye)*vec3(1.,1.,-1.);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`
const fragmentShader=/* glsl */`
  varying vec3 reflected;
  varying vec3 sheet;
  uniform vec4 cups[3];   // group x, foot radius, rim radius, height
  uniform vec4 finish[3]; // ceramic / paper tint, saucer radius
  uniform vec3 handles;
  uniform vec3 flow;
  uniform vec2 spout;
  uniform float grate;
  void main(){
    vec3 ray=normalize(reflected);
    // A lightly brushed surface scatters the reflected silhouette. The
    // brush strokes run horizontally and are fixed on the steel, so no
    // noise crawls with the cup or camera.
    float brush=.54*sin(5821.*sheet.y)+.28*cos(3691.*sheet.y+3.*sheet.x)
               +.18*sin(2863.*sheet.y-13.*sheet.x);
    ray.x+=brush*.016;
    ray.y+=brush*.005;
    float transparency=0.;
    vec3 color=vec3(.0);
    for(int i=0;i<3;i++){
      vec4 profile=cups[i];
      if(profile.w<=0.)continue;
      vec2 v=vec2(profile.x,spout.y)-sheet.xz;
      float t=dot(v,ray.xz)/max(.0001,dot(ray.xz,ray.xz));
      if(t<=0.)continue;
      vec2 offset=ray.xz*t-v;
      float side=offset.x;
      float r=length(offset);
      float blur=.0034+.101*t;
      float y=sheet.y-grate+ray.y*t;
      float h=clamp(y/profile.w,0.,1.);
      float width=mix(profile.y,profile.z,h*(1.+handles[i]*.56*(1.-h)));
      float cone=max(r-width,max(-y,y-profile.w));
      float edge=1.-smoothstep(-blur,blur,cone);
      float broad=1.-smoothstep(-blur*2.4,blur*2.4,cone);
      float body=.64*edge+.36*broad;
      float shade=.15+.23*h+.18*smoothstep(.07,.76,1.-r/width)+.13*smoothstep(.79,1.,h);
      vec3 light=finish[i].rgb*shade*vec3(.97,.87,.72);
      // A narrow dark stripe is the far rim of the paper cup, as seen
      // from the rear. The handle falls on the ceramic side only.
      float lip=1.-smoothstep(.0,.010,abs(y-profile.w));
      light+=vec3(.147,.121,.096)*lip;
      if(handles[i]>.0){
        vec2 arm=(vec2(side,y)-vec2(profile.z+.011,.6*profile.w))/vec2(.014,.23*profile.w);
        float band=abs(length(arm)-1.)*.014;
        float handle=.69*(1.-smoothstep(.001,.005+blur,band));
        body=max(body,handle);
      }
      float saucer=finish[i].a;
      if(saucer>.0){
        float d=max(r-saucer,abs(y-.009)-.005);
        float plate=1.-smoothstep(-blur,blur,d);
        light=mix(light,finish[i].rgb*vec3(.395,.346,.285),plate*(1.-body));
        body=max(body,plate);
      }
      float jet=flow[i]*(1.-smoothstep(.0,blur,abs(r-.025)));
      jet*=smoothstep(profile.w-.003,profile.w+.009,y)*(1.-smoothstep(spout.x-grate-.01,spout.x-grate,y));
      light=mix(light,vec3(.061,.019,.006),jet*(1.-body));
      float density=max(body,jet*.26);
      if(density>transparency){
        transparency=density;
        color=light;
      }
    }
    gl_FragColor=vec4(color*(1.+brush*.14),transparency*.53);
  }
`
export function panelReflection(root:T.Group,level:number){
  const {offset,groups}=barLayout(level)
  const cups=Array.from({length:3},()=>new T.Vector4(0,0,0,0))
  const finish=Array.from({length:3},()=>new T.Vector4())
  const handles=new T.Vector3(),flow=new T.Vector3(),glaze=new T.Color()
  const paint=new T.ShaderMaterial({
    uniforms:{cups:{value:cups},finish:{value:finish},handles:{value:handles},flow:{value:flow},
      spout:{value:new T.Vector2(espressoSpout.y,espressoSpout.z)},grate:{value:espressoTrayY}},
    vertexShader,fragmentShader,transparent:true,depthWrite:false,
  })
  const shape=new T.PlaneGeometry(.663+offset*.002,.224)
  shape.translate(0,.2,-.00372)
  const reflection=new T.Mesh(shape,paint)
  reflection.name='Backplate reflections'
  reflection.visible=false
  root.add(reflection)
  return (lane:number,cup?:MirrorCup)=>{
    if(cup){
      cups[lane].set(groups[lane]*.001,cup.foot,cup.rim,cup.height)
      glaze.setHex(cup.glaze)
      finish[lane].set(glaze.r,glaze.g,glaze.b,cup.dish)
      handles.setComponent(lane,+cup.handle)
      flow.setComponent(lane,cup.flow)
    }else cups[lane].w=0
    reflection.visible=cups.some(c=>c.w>0)
  }
}
