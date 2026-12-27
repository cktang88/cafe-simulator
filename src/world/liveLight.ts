import {diningLight} from './pendantLight'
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
uniform vec4 lampSettings;
uniform vec3 lampTint;
uniform float taskLight;
${diningLight}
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

// Guests move through the pools of pendant light after the room is cached.
// A diffuse shade is visible further off-axis than its bright pool on the
// floor. Blend the nearest two sources between fittings so that a shoulder
// does not jump from one direction of light to the other as it moves.
float shadeFalloff(vec3 v,vec3 n,float middle){
  v.y+=lampSettings.x;
  float spread=.38+.35*lampSettings.w+.95*lampSettings.y*clamp(.50+.51*v.y,.66,1.12);
  float radius=min(1.78,spread);
  float r2=dot(v,v);
  float beam=1.-smoothstep(.12,radius*radius,dot(v.xz,v.xz)+middle);
  float facing=max(.0,.23+.77*dot(v,n)*inversesqrt(max(.001,r2)));
  return beam*facing*smoothstep(.02,.48,v.y)/(.54+r2+middle);
}
vec3 castLamps(vec3 c,vec2 uv,float depthValue,float z,vec2 slope){
  vec3 p=worldAt(uv,depthValue);
  if(p.z< -8.||abs(p.x)>4.92||p.z>4.1||p.y>2.63)return c;
  // Differentiate P = eye + ray * z. Reuse the depth slope already taken
  // in uniform flow. This also handles a shifted conversation camera.
  vec3 ray=(p-eye)/z;
  vec3 dx=(2.*pixel.x*z)*toWorld[0].xyz+ray*slope.x;
  vec3 dy=(2.*pixel.y*z)*toWorld[1].xyz+ray*slope.y;
  vec3 n=normalize(cross(dx,dy));
  float flux=0.;
  if(p.z> -1.96&&p.z<1.6){
    float start=p.x< -.61?-2.52:-.61;
    float stepX=p.x< -.61?1.91:1.90;
    float blend=smoothstep(.29,.71,(p.x-start)/stepX);
    vec3 lamp=vec3(start+stepX*blend,2.32,-.18);
    flux=shadeFalloff(lamp-p,n,2.8*blend*(1.-blend));
  }
  // The coffee and tea worktops return a soft pool onto a barista
  // leaning over the counter. Keep it off the waiting line and street.
  if(p.z>.12&&taskLight>0.){
    float side=p.z>2.?1.:-1.;
    float depth=p.z>2.?3.83:.17;
    float band=1.-smoothstep(.53,1.64,abs(p.z-depth));
    float width=1.-smoothstep(2.32,3.72,abs(p.x));
    float face=max(.0,.33+.67*dot(n,vec3(.0,-.47,.88*side)));
    float height=smoothstep(.86,1.15,p.y)*(1.-smoothstep(1.58,2.04,p.y));
    flux+=.86*taskLight*width*band*height*face*smoothstep(.12,.53,p.z);
  }
  if(p.z< .46)flux+=3.28*diningIrradiance(p,n);
  float edge=1.-smoothstep(.007,.028,(abs(slope.x)+abs(slope.y))/z);
  float strength=.372*lampSettings.z*max(night,.31*cloud)*edge;
  return c+strength*flux*lampTint*sqrt(clamp(c,vec3(.0),vec3(.74)));
}

// Only add contact darkening where a moving object participates. Comparing
// the cached and current depth avoids applying a second AO pass to the room.
vec3 finishCast(vec3 col,vec2 uv){
 float d=texture2D(peopleDepth,uv).r;
 float room=texture2D(depth,uv).r;
 bool moving=d<room-.00000015;
 // The room has already passed through resolveEdge. Only follow a moving
 // contour into the adjacent pixel on targets without multisampling.
 #ifdef SOFTWARE_OPTICS
 float rim=min(1.,fwidth(float(moving)));
 #endif
 float z=linearDepth(d);
 float bias=clamp(.0018*z,.0037,.016);
 float radius=clamp(.035/(pixel.y*z),2.,12.);
 vec2 v=vec2(.968,.251);
 float ao=0.;
 float grain=.36;
 if(moving){
   // A fixed set of taps projects sharp copies of a collar onto the
   // neck. Jitter radius and angle independently, locked to the screen
   // so a stationary conversation has no flicker. Leave the room alone.
   float phase=noise(gl_FragCoord.xy);
   grain=.03+.94*fract(phase*11.73);
   v+=.63*(phase-.5)*vec2(-.251,.968);
 }
 #ifdef SOFTWARE_OPTICS
 const int samples=4;
 #else
 const int samples=10;
 #endif
 vec3 sum=vec3(0.);
 float w=0.;
 float blur=clamp(aperture*abs(focus-z)/z,0.,2.6);
 // Allow for the slope of a tilted cheek or tabletop. Discard derivatives
 // that straddle a silhouette, e.g. a strand of hair against a window.
 vec2 slope=vec2(dFdx(z),dFdy(z));
 vec2 grad=clamp(.74*slope,vec2(-.0066),vec2(.0066))*step(abs(slope),vec2(.026));
 bool lit=(night>.001||cloud>.1)&&exterior==1.&&lampSettings.z>.0;
 // Blend the two-pixel depth slope with the plane through nearby samples
 // on the same cheek or sleeve. Fitting the slope with the existing taps
 // softens individual facets under warm light without blurring the color.
 vec3 plane=vec3(1.16,1.16,0.);
 vec2 shift=vec2(.0);
 for(int i=0;i<samples;i++){
   float t=(float(i)+grain)/float(samples);
   v=mat2(-.73737,.67549,-.67549,-.73737)*v;
   vec2 stepPx=v*(1.+radius*t*t);
   vec2 p=uv+pixel*stepPx;
   float nearD=texture2D(peopleDepth,p).r;
   if(moving||nearD<texture2D(depth,p).r-.00000015){
     float dz=linearDepth(nearD)-z;
     #ifdef SOFTWARE_OPTICS
     if(t<.25)rim=max(rim,smoothstep(.041,.12,abs(dz)));
     #endif
     float delta=-dz+clamp(dot(stepPx,grad),-.026,.026);
     ao+=smoothstep(bias,bias*4.,delta-.004*t)*(1.-smoothstep(.034,.158,delta));
     if(moving&&lit){
       vec2 offset=floor(stepPx+.5);
       float error=dz-dot(offset,slope);
       float weight=(1.-smoothstep(.004,.018,abs(error)))/max(1.,dot(offset,offset));
       plane+=weight*offset.xyx*offset.xyy;
       shift+=weight*offset*error;
     }
   }
   if(moving){
     vec2 tap=uv+v*pixel*sqrt(t)*max(.81,blur);
     float gap=abs(z-linearDepth(texture2D(peopleDepth,tap).r));
     float k=1.-.61*smoothstep(.014,.19,gap);
     sum+=k*texture2D(src,tap).rgb;
     w+=k;
   }
 }
 #ifdef SOFTWARE_OPTICS
 if(rim>.01)col=mix(col,resolveEdge(col,uv,pixel,blur*float(moving)),rim);
 #endif
 if(moving){
   col=mix(col,sum/max(w,.001),.42+.48*smoothstep(.63,2.1,blur));
   if(lit){
     slope+=(plane.yx*shift-plane.z*shift.yx)/(plane.x*plane.y-plane.z*plane.z);
     col=castLamps(col,uv,d,z,slope);
   }
   col*=max(.48,1.06-dot(uv-.5,uv-.5)*.89);
 }
 float light=dot(col,vec3(.27,.67,.06));
 float strength=mix(.26,.79,smoothstep(.07,.63,light));
 col*=mix(vec3(1.),vec3(1.)-vec3(1.,.94,.84)*strength,castShade(uv,d));
 // Skin and cloth already carry local shadows. Keep stronger contact
 // where a guest meets the bench, floor or table.
 return col*max(.44,1.-(moving?.42:.605)*ao/float(samples));
}
`
