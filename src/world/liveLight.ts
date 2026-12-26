import * as T from 'three'

// Keep the baked room and its sun depth intact while the cast moves. The
// second sheet covers only the moving silhouettes, in the same light space.
// The final pass can look up both depths for any visible point in the café.
export class MovingSun {
  readonly screenToSun=new T.Matrix4()
  private sheet:T.WebGLRenderTarget
  private solid=new T.MeshDepthMaterial({side:T.BackSide})
  private hidden:T.Mesh[]=[]
  readonly uniforms={
    peopleShadow:{value:null as T.Texture|null},
    sunlight:{value:null as T.Texture|null},
    screenToSun:{value:this.screenToSun},
    shadowStep:{value:0},sunStrength:{value:0},
  }

  constructor(software:boolean){
    const size=software?768:1536
    this.uniforms.shadowStep.value=1/size
    this.sheet=new T.WebGLRenderTarget(size,size,{
      depthTexture:new T.DepthTexture(size,size,T.UnsignedIntType),
      depthBuffer:true,
    })
    // Compare four neighboring depth texels before filtering. With raw
    // depth interpolation the space between a hand and a wall fills in.
    const depth=this.sheet.depthTexture!
    depth.minFilter=depth.magFilter=T.LinearFilter
    depth.compareFunction=T.LessEqualCompare
    this.solid.colorWrite=false
  }

  capture(r:T.WebGLRenderer,scene:T.Scene,actors:T.Group,camera:T.PerspectiveCamera,sun:T.DirectionalLight){
    const u=this.uniforms
    const walls=sun.shadow.map?.depthTexture
    if(!walls?.compareFunction)return false
    // The shadow matrix maps model world coordinates to normalized light
    // coordinates. Undo the exact lens shift and projection first.
    this.screenToSun.copy(sun.shadow.matrix)
      .multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse)
    u.sunlight.value=walls
    u.peopleShadow.value=this.sheet.depthTexture
    u.sunStrength.value=T.MathUtils.smoothstep(sun.intensity,.1,11)
    if(u.sunStrength.value<.001){
      // The fill and contact terms still matter after the sun goes down.
      // A bound comparison sampler must have an initialized depth target.
      u.peopleShadow.value=walls
      return true
    }
    const target=r.getRenderTarget(),override=scene.overrideMaterial
    const sky=scene.background
    const old=r.autoClear
    try{
      actors.traverseVisible(o=>{
        if(!(o as T.Mesh).isMesh)return
        const mesh=o as T.Mesh
        // Thin cards, glass, contact decals and catchlights must not block
        // light across their rectangular support polygons.
        const source=Array.isArray(mesh.material)?mesh.material[0]:mesh.material
        if(!o.castShadow||source?.transparent||!source?.depthWrite){
          o.visible=false
          this.hidden.push(mesh)
        }
      })
      scene.overrideMaterial=this.solid
      scene.background=null
      r.autoClear=true
      r.setRenderTarget(this.sheet)
      r.render(scene,sun.shadow.camera)
      return true
    }finally{
      this.hidden.forEach(o=>{o.visible=true})
      this.hidden.length=0
      r.autoClear=old
      r.setRenderTarget(target)
      scene.overrideMaterial=override
      scene.background=sky
    }
  }

  dispose(){
    this.solid.dispose()
    this.sheet.dispose()
  }
}

export const liveOptics=/* glsl */ `
uniform sampler2D peopleDepth;
uniform highp sampler2DShadow peopleShadow;
uniform highp sampler2DShadow sunlight;
uniform mat4 screenToSun;
uniform float shadowStep;
uniform float sunStrength;
float linearDepth(float d){
 return clip.x*clip.y/(clip.y-d*(clip.y-clip.x));
}
float occluder(vec3 p,vec2 offset){
 return 1.-texture(peopleShadow,vec3(p.xy+offset*shadowStep,p.z-.00036));
}
float castShade(vec2 uv,float d){
 if(sunStrength<.001)return 0.;
 vec4 h=screenToSun*vec4(2.*vec3(uv,d)-1.,1.);
 vec3 p=h.xyz/h.w;
 if(any(greaterThan(abs(p-.5),vec3(.498))))return 0.;
 // Check the architecture first, avoiding a second shadow under the
 // window mullions and behind the building's solid walls.
 float direct=texture(sunlight,vec3(p.xy,p.z-.00030));
 if(direct<.01)return 0.;
 vec2 a=vec2(.28,.66),b=vec2(-.66,.28);
 float block=occluder(p,a)+occluder(p,-a)+occluder(p,b)+occluder(p,-b);
 return .25*block*direct*sunStrength;
}

// Only add contact darkening where a moving object participates. Comparing
// the cached and current depth avoids applying a second AO pass to the room.
vec3 finishCast(vec3 col,vec2 uv){
 float d=texture2D(peopleDepth,uv).r;
 float room=texture2D(depth,uv).r;
 bool moving=d<room-.00000015;
 float z=linearDepth(d);
 float bias=clamp(.0011*z,.002,.016);
 float radius=min(17.,max(2.,.05/(pixel.y*z)));
 vec2 v=vec2(.968,.251);
 float ao=0.;
 float grain=.36;
 #ifdef SOFTWARE_OPTICS
 const int samples=5;
 #else
 const int samples=10;
 #endif
 vec3 sum=vec3(0.);
 float w=0.;
 float blur=clamp(aperture*abs(focus-z)/z,0.,2.6);
 // Estimate the receiver's slope. Tilted cheeks and tabletops are not
 // occluders for themselves. Cap this at silhouettes with a depth jump.
 vec2 grad=clamp(vec2(dFdx(z),dFdy(z)),vec2(-.009),vec2(.009));
 for(int i=0;i<samples;i++){
   float t=(float(i)+grain)/float(samples);
   v=mat2(-.73737,.67549,-.67549,-.73737)*v;
   vec2 stepPx=v*(1.+radius*t*t);
   vec2 p=uv+pixel*stepPx;
   float nearD=texture2D(peopleDepth,p).r;
   if(moving||nearD<texture2D(depth,p).r-.00000015){
     float delta=z-linearDepth(nearD)+clamp(dot(stepPx,grad),-.026,.026);
     ao+=smoothstep(bias,bias*4.,delta)*(1.-smoothstep(.034,.158,delta));
   }
   if(moving){
     vec2 tap=uv+v*pixel*sqrt(t)*max(.59,blur);
     float gap=abs(z-linearDepth(texture2D(peopleDepth,tap).r));
     float k=1.-.81*smoothstep(.014,.19,gap);
     sum+=k*texture2D(src,tap).rgb;
     w+=k;
   }
 }
 if(moving){
   col=mix(col,sum/max(w,.001),.42+.48*smoothstep(.63,2.1,blur));
   col*=max(.48,1.06-dot(uv-.5,uv-.5)*.89);
 }
 float light=dot(col,vec3(.27,.67,.06));
 float strength=mix(.26,.79,smoothstep(.07,.63,light));
 col*=mix(vec3(1.),vec3(1.)-vec3(1.,.94,.84)*strength,castShade(uv,d));
 return col*max(.44,1.-.72*ao/float(samples));
}
`
