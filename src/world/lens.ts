import * as T from 'three'
import type {visibleGeometry} from './visibility'
import {sunAir,sunlightInAir,airSlices} from './sunAir'
import {solarResponse} from './sunBounce'
import {edgeLight} from './edgeLight'
import {roomFrames} from './roomFrames'
import {pendantLight} from './pendantLight'
import {projection,streetWeather,windowRain} from './weather'
import {MovingSun,liveOptics} from './liveLight'

const vertex=`
varying vec2 vUv;
void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }
`
const common=`
varying vec2 vUv;
uniform sampler2D src;
uniform sampler2D depth;
uniform vec2 pixel;
uniform vec2 clip;
uniform float focus;
uniform float aperture;
uniform float exposure;
uniform float quality;
uniform float night;
uniform float rain;
float dist(vec2 p){
 float d=texture2D(depth,p).r;
 return clip.x*clip.y/(clip.y-d*(clip.y-clip.x));
}
float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005838))));}
vec3 tone(vec3 v){
 // Soft shoulder, a warm midtone and a cool toe.
 v*=exposure;
 vec3 c=(v*(2.51*v+.03))/(v*(2.43*v+.59)+.14);
 c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.07);
 c=pow(max(vec3(0.),c),vec3(1.08,1.105,1.125));
 c+=vec3(.004,.003,.003);
 return c;
}
`
const optics=common+projection+streetWeather+pendantLight+edgeLight+solarResponse+sunAir+`
void main(){
 vec2 uv=vUv;
 float z=dist(uv);
 vec3 color=texture2D(src,uv).rgb;
 vec3 sum=vec3(0.);
 float weight=0., occ=0.;
 float dw=clamp(abs(z-focus)/max(.01,z),0.,1.);
 float coc=aperture*dw;
 float sigma=max(.001*z,.004);
 vec2 dir=vec2(.98,.2);
 float grain=noise(gl_FragCoord.xy);
 if(quality>.1){
   #ifdef SOFTWARE_OPTICS
    const int count=6;
    const int bloomSamples=3;
   #else
    const int count=16;
    const int bloomSamples=8;
   #endif
   float lod=max(0.,log2(max(.5,coc)*.41));
   for(int i=0;i<count;i++){
     float s=(float(i)+grain)/float(count);
     dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
     vec2 q=uv+dir*pixel*sqrt(s)*max(.6,coc);
     float ds=dist(q);
     float k=1.-smoothstep(.33,.97,(z-ds)/max(.001,z));
     vec3 sampleColor=textureLod(src,q,lod).rgb;
     k*=1.+min(2.6,max(sampleColor.r-1.,0.));
     sum+=sampleColor*k;weight+=k;
     vec2 p=uv+dir*pixel*(1.+s*s*min(24.,34./z));
     float a=z-dist(p);
     occ+=smoothstep(sigma,sigma*5.,a)*(1.-smoothstep(.048,.22,a));
   }
   color=resolveEdge(color,uv,pixel,coc);
   color=mix(color,sum/max(.1,weight),smoothstep(.55,2.3,coc));
   color*=1.-.60*occ/float(count);
   // Rotate a compact glare kernel independently at each pixel. A fixed
   // three-point pattern made copies of every bright sliver in a dark room.
   // Concentrate taps near the source, keep their colour and cap the energy
   // of single-pixel specular highlights. No additional texture reads.
   vec3 bloom=vec3(0.);
   vec2 compass=abs(fract(grain+vec2(0.,.25))-.5)*4.-1.;
   dir=normalize(compass);
   float jitter=fract(grain*11.73);
   for(int i=0;i<bloomSamples;i++){
     dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
     float t=(float(i)+jitter)/float(bloomSamples);
     vec3 c=texture2D(src,uv+dir*pixel*(1.12+13.1*t*t)).rgb;
     float peak=max(c.r,max(c.g,c.b));
     float glare=clamp(peak-.82,.0,1.43)/max(.82,peak);
     bloom+=c*glare*(1.77-1.54*t);
   }
   color+=(.082/float(bloomSamples))*(1.-.94*smoothstep(2.,10.,coc))*bloom;
 }
 if(exterior>.5){
   vec3 p=worldAt(uv,texture2D(depth,uv).r);
   vec3 n=cross(dFdx(p),dFdy(p));
   n*=inversesqrt(max(1e-24,dot(n,n)));
   // Shade the cached surfaces in scene-linear units. The indirect
   // term is diffuse. Reduce it on a sun patch, on exterior objects
   // seen through glass, and on the bright core of an opal globe.
   if(exterior<1.5&&p.z> -8.01&&p.x<5.01&&solarTint.r>.0){
     vec3 incoming=sunlightBounce(p,n);
     vec3 receiver=color/(.67+max(.0,max(color.r,max(color.g,color.b))));
     color+=receiver*incoming;
   }
   color=streetLight(color,p);
   if(exterior<1.5)color=throughAir(color,p,uv);
   if(exterior<1.5&&lampSettings.z>.0)color=localLighting(color,p,n);
 }
 float vig=dot(uv-.5,uv-.5);
 color*=max(.48,1.06-vig*.89);
 gl_FragColor=vec4(color,1.);
}
`
const show=common+projection+windowRain+`
uniform bool outsideActors;
#ifdef LIVE_PEOPLE
 ${edgeLight}
 ${liveOptics}
#endif
void main(){
 vec3 col=texture2D(src,vUv).rgb;
 #ifdef LIVE_PEOPLE
 col=finishCast(col,vUv);
 #endif
 if(outsideActors) {
   float d=texture2D(visibleDepth,vUv).r;
   if(d<texture2D(depth,vUv).r-.00000015) {
     vec3 p=worldAt(vUv,d);
     col=streetAir(col,p);
     #ifndef LIVE_PEOPLE
     if(pastWall(p)>.012)col*=max(.48,1.06-dot(vUv-.5,vUv-.5)*.89);
     #endif
   }
 }
 if(exterior>.5&&rain>.0)col=onGlass(col);
 col=tone(col);
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=(noise(gl_FragCoord.xy)-.5)*.012;
}
`
const composite=common+`
void main(){
 gl_FragDepth=texture2D(depth,vUv).r;
 gl_FragColor=texture2D(src,vUv);
}
`

// Scenes and their cast, lighting and camera detail rules can stay warm
// between visits. All rooms share a single camera and set of render targets.
export class Stage {
 visibility?:ReturnType<typeof visibleGeometry>
 readonly scene=new T.Scene()
 readonly staticRoot=new T.Group()
 readonly actors=new T.Group()
 readonly detail:((camera:T.PerspectiveCamera,travel?:boolean)=>void)[]=[]
 readonly config={night:{value:0},rain:{value:0},cloud:{value:0},exterior:{value:0},
   solarMap:{value:null as T.Data3DTexture|null},solarTint:{value:new T.Color(0)},
   lampSettings:{value:new T.Vector4(0,1,0,1)},lampTint:{value:new T.Color()},taskLight:{value:0},
 }
 constructor(){
  this.scene.add(this.staticRoot,this.actors)
 }
}

// The camera can move, but most of a shift is spent at one station. Preserve
// the opaque scene and its depth until the view, room or lighting changes.
// Cost while serving scales with the animated cast instead of all the fixtures.
export class Lens {
 readonly renderer:T.WebGLRenderer
 readonly camera=new T.PerspectiveCamera(58,1,.014,70)
 private stage=new Stage()
 get scene(){return this.stage.scene}
 get staticRoot(){return this.stage.staticRoot}
 get actors(){return this.stage.actors}
 get detail(){return this.stage.detail}
 select(stage:Stage){
  this.stage=stage
  Object.assign(this.config,stage.config)
 }
 readonly software:boolean
 quality=true
 private frames=roomFrames()
 private raw:T.WebGLRenderTarget
 private cached:T.WebGLRenderTarget
 private composed:T.WebGLRenderTarget
 private full=new T.Scene()
 private ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
 private screen=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial())
 private post:T.ShaderMaterial
 private blit:T.ShaderMaterial
 private output:T.ShaderMaterial
 private castOutput:T.ShaderMaterial
 private castSun:MovingSun
 private air=sunlightInAir()
 private sunPaths:T.ShaderMaterial
 private directional(){
   return this.scene.children.find((o):o is T.DirectionalLight=>(o as T.DirectionalLight).isDirectionalLight&&o.castShadow)
 }
 readonly config={
   src:{value:null as null|T.Texture},depth:{value:null as null|T.Texture},
   pixel:{value:new T.Vector2(1,1)},clip:{value:new T.Vector2(.014,70)},
   edgeMix:{value:1},focus:{value:2},aperture:{value:1.6},exposure:{value:.82},quality:{value:1},
   outsideActors:{value:false},visibleDepth:{value:null as null|T.Texture},weatherTime:{value:0},
   toWorld:{value:new T.Matrix4()},eye:{value:new T.Vector3()},toScreen:{value:new T.Matrix4()},
   ...this.air.uniforms,...this.stage.config
 }
 private readonly borrowed:boolean
 constructor(canvas:HTMLCanvasElement,quality=true,existing?:T.WebGLRenderer){
  this.borrowed=!!existing
  const renderer=this.renderer=existing??new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:true})
  const gl=renderer.getContext()
  const ext=gl.getExtension('WEBGL_debug_renderer_info')
  this.software=!!ext&&/swiftshader|llvmpipe|software/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
  this.quality=quality
  this.config.edgeMix.value=this.software?1:.54
  const type=gl.getExtension('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
  this.raw=new T.WebGLRenderTarget(1,1,{type,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),samples:this.software||!quality?0:2})
  this.raw.texture.generateMipmaps=false
  this.raw.texture.minFilter=T.LinearFilter
  this.cached=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
  this.composed=new T.WebGLRenderTarget(1,1,{type,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),samples:this.software||!quality?0:2})
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  this.full.add(this.screen)
  this.full.matrixWorldAutoUpdate=false
  this.screen.frustumCulled=false
  const make=(code:string,depthWrite=false)=>new T.ShaderMaterial({vertexShader:vertex,fragmentShader:code,uniforms:this.config,depthWrite,depthTest:depthWrite})
  this.post=make(optics);this.blit=make(composite,true);this.output=make(show)
  this.sunPaths=make(common+projection+airSlices)
  if(this.software)this.sunPaths.defines.SOFTWARE_OPTICS=1
  this.castSun=new MovingSun(this.software)
  this.castOutput=make(show)
  this.castOutput.uniforms={...this.config,...this.castSun.uniforms,peopleDepth:{value:this.composed.depthTexture}}
  this.castOutput.defines={LIVE_PEOPLE:1}
  if(this.software){
    this.post.defines.SOFTWARE_OPTICS=1
    this.castOutput.defines.SOFTWARE_OPTICS=1
  }
  if(!existing&&typeof innerWidth!=='undefined')this.resize()
 }
 resize(w=innerWidth,h=innerHeight,density=1,pixelBudget=this.software?900000:this.quality?2800000:1200000,dpr=globalThis.devicePixelRatio??1){
  w=Math.max(1,w);h=Math.max(1,h)
  const scale=Math.min(dpr,this.quality?1.55:1,Math.sqrt(pixelBudget/(w*h)))*density
  const x=Math.max(1,Math.round(w*scale)),y=Math.max(1,Math.round(h*scale))
  this.camera.aspect=w/h;this.camera.updateProjectionMatrix()
  if(x!==this.raw.width||y!==this.raw.height)this.frames.clear()
  if(this.renderer.domElement.width!==x||this.renderer.domElement.height!==y)this.renderer.setSize(x,y,false)
  this.raw.setSize(x,y);this.cached.setSize(x,y);this.composed.setSize(x,y)
  this.config.pixel.value.set(1/x,1/y)
  this.config.quality.value=+this.quality
 }
 private pass(program:T.ShaderMaterial,from:T.WebGLRenderTarget,to:T.WebGLRenderTarget|null){
   this.config.src.value=from.texture
   this.config.depth.value=this.raw.depthTexture
   this.screen.material=program
   this.renderer.setRenderTarget(to)
   this.renderer.render(this.full,this.ortho)
 }
 forgetRoom(id=this.scene.uuid){this.frames.invalidate(id)}
 // Only the software service camera needs to retain the extra targets.
 // Hardware, studio and preparation keep the single-buffer path.
 render(refresh=true,shadow=true,travel=false,present=true,remember?:string){
   const r=this.renderer
   this.actors.visible=false
   this.staticRoot.visible=true
   if(refresh&&this.software&&remember!==undefined){
     const next=this.frames.select({raw:this.raw,cached:this.cached},this.scene.uuid,remember,
       ()=>({raw:this.raw.clone(),cached:this.cached.clone()}))
     this.raw=next.raw;this.cached=next.cached
     if(next.hit){
       this.camera.updateMatrixWorld()
       this.projection()
       refresh=false
     }
   }
   if(refresh){
    // The blur kernel never requests mip levels for normal room views.
    // Keep the pyramid on wide-aperture close-ups of drinks and tools.
    const mips=this.config.quality.value>.1&&this.config.aperture.value*.41>1
    if(this.raw.texture.generateMipmaps!==mips){
      this.raw.dispose()
      this.raw.texture.generateMipmaps=mips
      this.raw.texture.minFilter=mips?T.LinearMipMapLinearFilter:T.LinearFilter
      // Keep the full disk on close-ups where broad highlights reveal
      // the sampling pattern. Ordinary CPU views can use a shorter kernel.
      if(this.software){
        this.post.defines=mips?{}:{SOFTWARE_OPTICS:1}
        this.post.needsUpdate=true
      }
    }
    for(const update of this.detail)update(this.camera,travel)
    r.shadowMap.needsUpdate=shadow
    r.setRenderTarget(this.raw)
    // Shadows also need casters outside the camera frustum. Hardware
    // renderers do their own clipping and never pay the CPU cost here.
    const visible=this.software?this.stage.visibility:null
    if(visible&&shadow)castShadows(r,this.scene,this.camera,visible)
    if(visible){
      try{
        visible.trim(this.camera,this.raw.width,this.raw.height)
        r.render(this.scene,this.camera)
      }finally{visible.restore()}
    }else r.render(this.scene,this.camera)
    this.projection()
    const scatter=this.config.exterior.value===1&&this.config.quality.value>.1
    if(this.air.update(this.raw.width,this.raw.height,scatter?this.directional():undefined)){
      this.pass(this.sunPaths,this.raw,this.air.target)
    }
    this.pass(this.post,this.raw,this.cached)
   }
   const live=this.actors.children.length>0
   let finish=this.output
   if(live){
     this.pass(this.blit,this.cached,this.composed)
     const background=this.scene.background
     this.staticRoot.visible=false;this.actors.visible=true
     this.scene.background=null
     try{
       const people=this.config.quality.value>.1&&this.actors.children.some(a=>a.visible&&a.userData.customer)
       if(people){
         const sun=this.directional()
         if(sun&&this.castSun.capture(r,this.scene,this.actors,this.camera,sun)){
           Object.assign(this.castOutput.uniforms,this.stage.config)
           finish=this.castOutput
         }
       }
       r.autoClear=false
       r.render(this.scene,this.camera)
     }finally{
       this.scene.background=background
       r.autoClear=true
       this.staticRoot.visible=true
     }
   }
   this.config.outsideActors.value=live&&this.config.exterior.value===1&&
     this.actors.children.some(a=>a.visible&&(a.userData.street||a.userData.customer))
   this.config.visibleDepth.value=live?this.composed.depthTexture:this.raw.depthTexture
   this.finish=finish
   this.finishTarget=live?this.composed:this.cached
   if(present)this.present()

   this.staticRoot.visible=true;this.actors.visible=true
 }
 private projection(){
   const c=this.camera
   this.config.eye.value.setFromMatrixPosition(c.matrixWorld)
   this.config.toWorld.value.multiplyMatrices(c.matrixWorld,c.projectionMatrixInverse)
   this.config.toScreen.value.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
 }
 private finish?:T.ShaderMaterial
 private finishTarget?:T.WebGLRenderTarget
 // An idle rainy day can animate the glass without submitting the café,
 // its people, shadow maps or the depth-of-field kernel again.
 present(){
   if(this.finish&&this.finishTarget)this.pass(this.finish,this.finishTarget,null)
 }
 dispose(){
  this.frames.clear()
  this.raw.dispose();this.cached.dispose();this.composed.dispose()
  this.castSun.dispose();this.castOutput.dispose()
  this.air.target.dispose();this.sunPaths.dispose()
  this.screen.geometry.dispose();this.blit.dispose();this.post.dispose();this.output.dispose()
  if(!this.borrowed){
    // The same canvas can be used again after changing graphics mode.
    // Reset pixel unpack flags before Three creates placeholder 3D textures.
    if(!this.renderer.getContext().isContextLost())this.renderer.resetState()
    this.renderer.dispose()
  }
 }
}

// Only lights use layer 31 during this pass. The shadow camera keeps
// the regular casters in its own mask, even outside the player's view.
// Calling WebGLRenderer.render also establishes the current light state
// and invokes the same material hooks as the ordinary combined draw.
export function castShadows(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,visible?:Stage['visibility']){
 const previous=camera.layers.mask
 const shadows=new Map<T.Layers,number>()
 const lights:T.Light[]=[]
 function include(layers:T.Layers){
   if(!shadows.has(layers))shadows.set(layers,layers.mask)
   layers.enable(31)
 }
 try{
   scene.traverseVisible(o=>{
     if(!(o instanceof T.DirectionalLight||o instanceof T.PointLight||o instanceof T.SpotLight))return
     if(!o.castShadow||!o.layers.test(camera.layers))return
     lights.push(o)
     include(o.layers)
     const layers=o.shadow.camera.layers
     // As in WebGLShadowMap, an unmodified shadow camera inherits the
     // view's layer filter. Explicit extra caster layers stay intact.
     const inherit=layers.mask===1
     include(layers)
     if(inherit)layers.mask|=previous
   })
   const light=lights[0]
   // A single directional shadow map has one well-defined texel grid.
   // Keep the unmodified draw list for cube, cascaded or mixed lights.
   if(visible&&lights.length===1&&light instanceof T.DirectionalLight&&
      renderer.shadowMap.type===T.PCFShadowMap&&light.shadow.getViewportCount()===1){
     visible.sunlight(light)
   }
   camera.layers.set(31)
   renderer.render(scene,camera)
 }finally{
   visible?.restore()
   camera.layers.mask=previous
   shadows.forEach((mask,layer)=>{layer.mask=mask})
 }
}
