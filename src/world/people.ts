import {faceCurve} from './faceCurve'
import {addHoops} from './hoops'
import {expressionLight,expressionLighting} from './expressionLight'
import {asset} from '../paint'
import {hairLight,scalpWeight} from './hair'
import {fitCrown,fringeDepth,roundCrown} from './hairFit'
import {crownLocks,lockCoverage} from './hairLocks'
import {flyaways} from './flyaways'
import {featureTargets,reactionTargets} from './features'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {dispose as disposeAttachments} from './build'
import {expression} from './expression'
import {skinLight} from './skinLight'
import {handTone} from './handTone'
import {workPose} from './workPose'
import {stationPose} from './stationPose'
import {seatPose} from './seatPose'
import {guestPose} from './guestPose'
import {fitGuestBuild} from './guestBuild'
import {settle} from './guestMotion'
import {wardrobe} from './wardrobe'
import {wovenPanels} from './dyes'
import {apronFabric, knit} from './textiles'

export type Role = 'guest' | 'staff' | 'seated'
export type Work = 'idle' | 'cash' | 'brew' | 'mix' | 'tend'
export interface Person {
  root: T.Group
  update(dt: number, walking: boolean, talking: boolean): void
  dispose(): void
}

// All 21 rigs use the Rocketbox hierarchy. Motion curves are shared within
// each set of proportions. See docs/people.md for the conversion and license.
const rigs = { guest: 'ffffmmmmffmmfmfm', staff: 'ffmfm' }
const path = (key: string) => asset('people/'+key+'.glb')
const loader = new GLTFLoader()
const motions = new Map<string, Promise<Map<string, T.AnimationClip>>>()
type Entry = { ready: Promise<T.Group>, users: number }
const models = new Map<string, Entry>()

function motionSet(rig: string) {
  const ready = motions.get(rig)
  if (ready) return ready
  const clips = loader.loadAsync(path('motions-' + rig))
    .then(file => new Map(file.animations.map(clip => [clip.name, clip])))
    .catch(error => { motions.delete(rig); throw error })
  motions.set(rig, clips)
  return clips
}

function materialOf(mesh: T.SkinnedMesh) {
  return mesh.material as T.MeshStandardMaterial
}

function skinned(object: T.Object3D): object is T.SkinnedMesh {
  return 'isSkinnedMesh' in object
}

// A highlight may cover a whole pupil once the eye is only a few pixels
// across. Filter the two window reflections and conserve their energy as
// the projected footprint of a pixel grows. The upper lid shades the iris.
function cornea(mat: T.MeshStandardMaterial) {
  mat.roughness = .34
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 r = reflect(-normalize(vViewPosition), normal);
      // The source left and right eyes share an iris island. Preserve its
      // striations and pupil, letting light reach the lower half of the iris.
      vec2 uv = (vMapUv - vec2(.26325, .9324)) * 62.;
      float radial = length(uv);
      float width = min(.46, fwidth(radial));
      float iris = (1. - smoothstep(.89-width, 1.14+width, radial))
                  * smoothstep(.18, .53, radial);
      float sclera = smoothstep(.97-width, 1.23+width, radial);
      float lower = smoothstep(-.18, .76, uv.y);
      vec3 base = max(vec3(0.), outgoingLight - totalSpecular);
      // Fade the two highlights painted into the source texture before
      // adding the actual view-dependent window catchlight below.
      float baked = max(1.-smoothstep(.136,.417,length(uv-vec2(-.515,-.286))),
                        1.-smoothstep(.085,.282,length(uv-vec2(.492,-.036))));
      float ring = smoothstep(.72-width,.925,radial)*(1.-smoothstep(.94,1.16+width,radial));
      base *= 1.-.72*baked*(1.-width) - .33*ring;
      float lid = .892 - .39 * smoothstep(-.11, .255, normal.y);
      // A recessed iris catches light on the side opposite the bright
      // corneal reflection. Let part of the upper lid shadow reach it.
      float opposite = smoothstep(-.23,.69,uv.y-.32*uv.x);
      base *= lid + iris * (.082 + .47 * opposite);
      // The source pigment contains warm baked light. Rebalance the lighter
      // irises and desaturate the whites where the cornea meets the sclera.
      float value = dot(base, vec3(.3, .59, .11));
      base *= mix(vec3(1.), vec3(.794, .906, 1.24), iris * smoothstep(.031, .13, value));
      base = mix(base, mix(base, vec3(value), .51) * vec3(.877, .97, 1.18), sclera);
      base *= 1.-.25*smoothstep(1.17,1.81,radial);
      // A larger pupil in the dim room. Use the lit iris to ease the
      // pupil boundary into the source texture in direct sunshine.
      float pupil=1.-smoothstep(.37-.29*width,.47+.53*width,radial);
      base *= 1.-pupil*(.73-.39*smoothstep(.027,.18,value));
      // The curved eyeball sits in a socket. Keep directed light on the
      // upper iris and sclera under the brow, especially in afternoon sun.
      float shade=smoothstep(.076,.49,value);
      base/=1.+(1.65+1.47*(1.-lower))*max(.0,value-.06);
      // Integrate the window reflection over the footprint of a pixel.
      // The narrow pane is dimmer and the brow shades the top of the eye.
      float spread = length(fwidth(r.xy));
      float radius = .127 + .37 * min(.91, spread);
      float cover = .063 / (.063 + .34 * spread * spread);
      vec2 windowUV = (r.xy - vec2(.311, .123)) * vec2(1.16,.91);
      vec2 fillUV = r.xy - vec2(-.467, .085);
      float glint = 1. - smoothstep(.016, radius, max(abs(windowUV.x),abs(windowUV.y)));
      glint += .144 * (1. - smoothstep(.01, .76 * radius, length(fillUV)));
      float border = 1.-smoothstep(.78,1.43,radial);
      // A thin tear film catches light near the lower edge of the iris.
      // Integrate the band at subpixel sizes to avoid a white outline.
      float rim=abs(uv.y-.67+.177*uv.x*uv.x);
      float tear=(1.-smoothstep(.0,.078+width,rim))*(1.-smoothstep(.61,1.61,abs(uv.x)));
      vec3 wet = totalSpecular * (.186 + .29 * cover) * (.21+.79*border) * (1.-.48*shade);
      wet += tear*cover*(.41+.59*opposite)*vec3(.031,.033,.038);
      outgoingLight = base + wet / (1. + wet * 2.2)
        + glint * cover * (.63+.37*border) * smoothstep(.37, .72, r.z) * vec3(.413, .465, .521);
      #include <opaque_fragment>
    `)
  }
}

// The original game models share scalp, eyebrows and facial skin on a
// texture. Keep the scalp matte, retaining the painted strands. Approximate
// the wider red scattering lobe of skin with a wrapped direct-light term.
// This reuses the shadowed incident lights and adds no screen-space pass.
function complexion(mat: T.MeshStandardMaterial,key:string) {
  const face=mat.name==='head'
  mat.normalScale.multiplyScalar(face?.99:.77)
  if(face)mat.customProgramCacheKey=()=>'complexion-7'
  mat.onBeforeCompile = shader => {
    const physical = T.ShaderChunk.lights_physical_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
      `
      float cosTheta = dot(geometryNormal, directLight.direction);
      vec3 softLight = directLight.color * skinWrap(cosTheta);
      reflectedLight.directDiffuse += (irradiance + softLight * faceSkin)
        * diffuseBRDF * (1. - F);
      `
    )
    if(face){
      // The source atlases vary in exposure. Scale the transition between
      // the two materials by the contrast at each model's hairline.
      shader.uniforms.rootContrast={value:key==='staff2'?.33:key==='guest7'?.69:1}
      shader.uniforms.hairTone={value:new T.Color()}
      shader.vertexShader=shader.vertexShader.replace('#include <morphnormal_vertex>',expressionLighting)
      shader.vertexShader='in vec3 lidTurn; in vec3 grinTurn; in float scalp; in float oral; varying float hairZone; varying vec2 mouthDetail;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        hairZone=scalp;
        mouthDetail=vec2(0.);
        #if defined(USE_MORPHTARGETS) && MORPHTARGETS_COUNT >= 10
          // The first ten shape keys have the same order on both rigs.
          // Estimate the aperture in millimetres from the displacement
          // of the lip centre for a smile, aa, ee and oh respectively.
          float grin=morphTargetInfluences[2];
          float gap=6.7*grin+22.6*morphTargetInfluences[7]
                    +6.3*morphTargetInfluences[8]+10.*morphTargetInfluences[9];
          mouthDetail.x=oral*(1.-smoothstep(.38,4.8,gap));
          mouthDetail.y=clamp(.45*morphTargetInfluences[1]+.79*grin,0.,1.);
        #endif
      `)
      shader.fragmentShader='#define FACE_PROFILE\nuniform float rootContrast;\nuniform vec3 hairTone;\nvarying float hairZone;\nvarying vec2 mouthDetail;\n'+hairLight+shader.fragmentShader
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', 'float faceSkin;\n' + skinLight + physical)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        vec3 albedo = diffuseColor.rgb;
        float warmth = (albedo.r - albedo.g) / max(albedo.r, .02);
        faceSkin = smoothstep(.13, .34, warmth) * smoothstep(.012, .067, albedo.r)
                    * smoothstep(.09, .29, albedo.g / max(albedo.r, .02));
        #ifdef WOVEN_PANEL
          faceSkin*=1.-panel;
        #endif
        #ifdef FACE_PROFILE
          float density=dot(albedo,vec3(.30,.57,.13));
          float growth=mix(1.-smoothstep(.026,.106,density/rootContrast),1.,smoothstep(.84,.997,hairZone));
          float scalpMask=growth*smoothstep(.05,.52,hairZone);
          faceSkin*=1.-scalpMask;
        #endif
        // The color maps already include warm bounce. Leave room for the
        // actual timber, lamps and afternoon sun to tint the skin in-game.
        float balance=faceSkin;
        #ifdef FACE_PROFILE
          balance+=scalpMask*.94;
        #endif
        diffuseColor.rgb *= mix(vec3(1.), vec3(.81, .965, 1.32), balance);
        float skinRough = clamp(roughnessFactor, .456, .67);
        #ifdef FACE_PROFILE
          // The source atlas uses the same nose, lips, temples and ears
          // across the cast. Dye only warm skin within those islands.
          vec2 side=vec2(abs(vMapUv.x-.5),vMapUv.y);
          vec2 cheek=(side-vec2(.091,.342))*vec2(17.3,22.);
          float flush=exp(-dot(cheek,cheek));
          vec2 mouth=(side-vec2(.0,.407))*vec2(22.,73.);
          float lip=exp(-dot(mouth,mouth))*smoothstep(.07,.29,warmth);
          vec2 ear=(side-vec2(.245,.363))*vec2(29.,18.);
          float rim=exp(-dot(ear,ear));
          vec2 socket=(side-vec2(.067,.287))*vec2(19.,39.);
          float orbit=exp(-dot(socket,socket));
          // The soft tissues gather at the mouth corners and below
          // the outer eye as the cheeks lift. Keep the narrow contact
          // shadows attached to the atlas throughout speech and smiles.
          vec2 pixel=fwidth(side);
          float cheekLift=mouthDetail.y;
          float lidArc=side.y-.297+10.*(side.x-.068)*(side.x-.068);
          float lid=1.-smoothstep(.001,.006+pixel.y,abs(lidArc));
          lid*=1.-smoothstep(.019,.043,abs(side.x-.068));
          vec2 corner=(side-vec2(.047,.404))*vec2(104.,87.);
          float dimple=exp(-dot(corner,corner));
          float fold=side.x-.049-.48*(side.y-.373)+6.*(side.y-.373)*(side.y-.373);
          float crease=1.-smoothstep(.001,.009+pixel.x,abs(fold));
          crease*=smoothstep(.339,.364,side.y)*(1.-smoothstep(.385,.407,side.y));
          float tint=(.65+.22*cheekLift)*flush+.87*lip+.73*rim;
          float relief=(.062+.134*cheekLift)*crease+(.126+.19*cheekLift)*dimple
                       +(.081+.096*cheekLift)*lid+.138*orbit;
          diffuseColor.rgb*=1.+faceSkin*(vec3(.154,-.108,-.054)*tint
                                        -vec3(.81,1.02,1.1)*relief);
          // The T-zone catches a stronger reflection than the cheeks and jaw.
          vec2 bridge = (vMapUv - vec2(.5,.298)) * vec2(32.,11.4);
          vec2 forehead = (vMapUv - vec2(.5,.201)) * vec2(8.8,19.);
          float oil = max(exp(-dot(bridge,bridge)), exp(-dot(forehead,forehead)));
          float gloss = smoothstep(.02,.15,albedo.r);
          skinRough = clamp(.507 + 1.28*(roughnessFactor-.545)
                             - gloss*(.087*oil+.019+.073*lip)+.047*orbit, .378, .71);
        #endif
        roughnessFactor = mix(.86, skinRough, faceSkin);
      `)
      .replace('#include <opaque_fragment>', `
        vec3 skin = max(outgoingLight - totalSpecular, vec3(0.));
        float brightness = dot(skin, vec3(.299,.587,.114));
        // Broaden and compress small highlights on curved cheeks and hands.
        // Keep the shape and pigment of sunlit foreheads and hands. Start
        // the shoulder below the film curve but leave faces in shadow alone.
        float sunlit=smoothstep(.23,1.53,brightness);
        float excess=max(0.,brightness-.205);
        vec3 soft = mix(skin, vec3(brightness), .116+.071*sunlit)
          * ((1.+.096*excess)/(1.+1.21*excess));
        // Soft, neutral reflections come from the room's probe. Keep the
        // original normal and specular maps visible across larger areas.
        vec3 sheen = totalSpecular * vec3(1., 1.075, 1.17);
        float grazing = 1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.);
        float fuzz = grazing * grazing * grazing;
        float shadow = .62 + .38*smoothstep(.009, .062, brightness);
        soft += sheen * (1.25 - .18*fuzz-.45*sunlit) * shadow / (1. + 2.2 * sheen);
        soft += vec3(.095,.083,.076) * sqrt(brightness) * fuzz;
        #ifdef FACE_PROFILE
          // A crease beneath the lower lip retains the original pigment.
          // Thin, backlit skin transmits the warm components more strongly.
          float profile = smoothstep(.14,.81,grazing);
          vec3 transmitted = sqrt(max(vec3(.0),skin))*vec3(.123,.027,.012);
          soft += transmitted*(rim*(.45+profile)+flush*profile*.38);
          // Diffuse light from surrounding tissue softens the terminator
          // at the cheek and just under the chin. Backscatter grows where
          // direct light is lost and retains the local pigment.
          float shade=1.-smoothstep(.018,.165,brightness);
          soft+=sqrt(max(skin,vec3(0.)))*vec3(.035,.027,.025)*shade;
          soft+=sheen*(.18*lip+.092*flush)*shadow/(1.+4.*sheen);
          float seam=1.-smoothstep(.0006,.0041+fwidth(vMapUv.y),abs(vMapUv.y-.407));
          soft*=1.-lip*seam*.227;
        #endif
        outgoingLight = mix(outgoingLight, soft, faceSkin);
        #ifdef FACE_PROFILE
          vec3 hair=fiberLight(albedo*hairTone,skin*hairTone,totalSpecular,normal,normalize(vViewPosition),viewMatrix[1].xyz);
          outgoingLight=mix(outgoingLight,hair,scalpMask);
          // Light reaches the teeth as the mouth opens. Shading after the
          // specular pass keeps a highlight from leaking through closed lips.
          outgoingLight*=1.-vec3(.952,.978,.984)*mouthDetail.x;
        #endif
        #include <opaque_fragment>
      `)
  }
}

// An eyelash can cover less than a pixel. Treating every dark strand
// above the hair alpha cutoff as fully opaque forms a black ring. The lash
// cards have their own sparse motion, making them identifiable without a
// model-specific UV atlas. Draw just one side of the duplicated strips with
// partial coverage, reusing the same map, morph targets and skeleton.
function featherLashes(scene:T.Group){
  const mesh=scene.getObjectByName('actor_opacity') as T.SkinnedMesh|undefined
  const names=mesh?.morphTargetDictionary
  if(!mesh||!names||names.squint===undefined)return
  const g=mesh.geometry
  const motion=g.morphAttributes.position![names.squint]
  const {normal}=g.attributes
  const active=(i:number)=>Math.abs(motion.getY(i))+Math.abs(motion.getX(i))+Math.abs(motion.getZ(i))>0
  const index=g.index!,hair:number[]=[],lashes:number[]=[]
  for(let j=0;j<index.count;j+=3){
    const a=index.getX(j),b=index.getX(j+1),c=index.getX(j+2)
    if(!active(a)&&!active(b)&&!active(c))hair.push(a,b,c)
    else if(normal.getZ(a)+normal.getZ(b)+normal.getZ(c)>0)lashes.push(a,b,c)
  }
  const cutout=materialOf(mesh)
  const thin=new T.MeshBasicMaterial({map:cutout.map,transparent:true,
    opacity:.59,depthWrite:false,side:T.FrontSide,color:0x564137})
  thin.name='eyelashes'
  g.setIndex(hair.concat(lashes))
  g.addGroup(0,hair.length,0)
  g.addGroup(hair.length,lashes.length,1)
  mesh.material=[cutout,thin]
}

// The source uses paired front/back hair cards. The normal of a flat
// strip can face away from the scalp, putting abrupt dark bands in sunlit
// curls. Orient the cards around the head in bind space, keeping a little
// of the original contour and leaving lash movement to its own material.
function groom(scene:T.Group,key:string){
  const mesh=scene.getObjectByName('actor_opacity') as T.SkinnedMesh|undefined
  if(!mesh)return
  const eyes=scene.getObjectByName('actor_eyes') as T.SkinnedMesh
  const origin=eyes.geometry.boundingBox!.getCenter(new T.Vector3())
  const {position,normal}=mesh.geometry.attributes
  const outward=new T.Vector3(),source=new T.Vector3()
  for(let i=0;i<position.count;i++){
    outward.fromBufferAttribute(position,i).sub(origin)
    outward.set(outward.x*1.23,Math.max(-.03,outward.y-.008),outward.z+.094).normalize()
    source.fromBufferAttribute(normal,i)
    const sign=source.dot(outward)<0?-1:1
    outward.addScaledVector(source,.15*sign).normalize()
    normal.setXYZ(i,outward.x,outward.y,outward.z)
  }
  const strands=Array.isArray(mesh.material)?mesh.material[0] as T.MeshStandardMaterial:materialOf(mesh)
  strands.roughness=.85
  strands.transparent=true
  strands.depthWrite=false
  strands.alphaTest=.005
  strands.side=T.FrontSide
  strands.opacity=key==='staff0'?.39:key==='guest7'?.52:.74
  if(key==='staff0')strands.color.setRGB(.91,1,1.32)
  const swept=mesh.geometry.hasAttribute('lockGuide')
  if(swept)strands.customProgramCacheKey=()=>'swept locks'
  strands.onBeforeCompile=shader=>{
    if(swept){
      shader.vertexShader='in vec2 lockGuide; varying vec2 lockUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        lockUV=lockGuide;
      `)
      shader.fragmentShader='varying vec2 lockUV;\n'+shader.fragmentShader
    }
    shader.fragmentShader=hairLight+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 fibers=max(outgoingLight-totalSpecular,vec3(0.));
      outgoingLight=fiberLight(diffuseColor.rgb,fibers,totalSpecular,normal,
                               normalize(vViewPosition),viewMatrix[1].xyz);
      ${swept?lockCoverage:''}
      #include <opaque_fragment>
    `)
  }
  strands.forceSinglePass=true
  mesh.castShadow=false
}

// Faces are lit as moving objects, outside the static room bake. Locate
// the hollow under the jaw in the neutral mesh relative to the eye sockets.
// The attenuation travels with the skin in both lighting paths.
function faceProfile(scene:T.Group,key:string) {
  const head=scene.getObjectByName('actor_head') as T.SkinnedMesh
  const eyes=scene.getObjectByName('actor_eyes') as T.SkinnedMesh
  eyes.geometry.computeBoundingBox()
  const center=eyes.geometry.boundingBox!.getCenter(new T.Vector3())
  addHoops(scene,head,key)
  faceCurve(head.geometry,center,roundCrown(key))
  if(fringeDepth(key)||key==='staff1'||key==='guest9'){
    const cards=scene.getObjectByName('actor_opacity') as T.SkinnedMesh|undefined
    if(cards){
      fitCrown(head.geometry,cards.geometry,center,key)
      cards.geometry=crownLocks(cards.geometry,center,key,cards.skeleton.bones.findIndex(b=>b.name==='Head'))
    }
  }
  scalpWeight(head,center,key)
  flyaways(scene,key,center)
  if(key.startsWith('guest'))featureTargets(head,center,Number(key.slice(5)))
  reactionTargets(head,center)
  const {position,normal,uv}=head.geometry.attributes
  const oral=new T.Uint8BufferAttribute(new Uint8Array(position.count),1,true)
  const shade=new T.Uint8BufferAttribute(new Uint8Array(position.count*3),3,true)
  const smooth=T.MathUtils.smoothstep
  // These two necklines are always covered by wool or a rolled collar.
  // Shade the recess where the fabric meets the neck in either outfit.
  const covered=key==='guest0'||key==='guest2'
  const wide=center.z>.08
  for(let i=0;i<position.count;i++){
    const drop=center.y-position.getY(i)
    const depth=center.z-position.getZ(i)
    const width=Math.abs(position.getX(i)-center.x)
    const band=smooth(drop,.067,.109)*(1-smooth(drop,.124,.198))
    const front=smooth(depth,-.028,.003)*(1-smooth(depth,.074,.122))
    const under=smooth(-normal.getY(i),.01,.77)
    const collar=covered?.53*smooth(drop+.38*width,.123,.216):0
    const jaw=band*front*(1-smooth(width,.041,.088))*(.29+.26*under)
    let shadow=jaw+collar*(1-jaw)
    // Some hairstyles share this corner of the atlas with the teeth.
    // Restrict bounce inside the mouth using both UV and skull position.
    const u=uv.getX(i),v=uv.getY(i)
    if(u<.198 && v>.638 && width<.042 && drop>.033 && drop<.103 && depth<.064){
      oral.setX(i,1)
      shadow=.31+.47*smooth(width,.006,.025)+.19*smooth(depth,-.016,.009)
    }
    // Close the sub-millimetre gap in the neutral lip seam. Preserve all
    // relative shape keys for speech, broad smiles and eating.
    const seal=(1-smooth(Math.abs(v-(wide?.4037:.4045)),.002,.006))*(1-smooth(width,.013,.021))
    if(seal && Math.abs(u-.5)<.056)position.setY(i,position.getY(i)+(wide?.00062:.00056)*normal.getY(i)*seal)
    shade.setXYZ(i,1-shadow*.91,1-shadow,1-shadow)
  }
  expressionLight(head.geometry)
  head.geometry.setAttribute('oral',oral)
  head.geometry.setAttribute('color',shade)
  materialOf(head).vertexColors=true
}

function prepare(scene: T.Group, key: string) {
  wardrobe(scene, key)
  faceProfile(scene,key)
  scene.traverse(mesh => {
    if (!skinned(mesh)) return
    mesh.userData.shared = true
    mesh.castShadow = mesh.name !== 'temple hair' && mesh.name !== 'hoops'
    mesh.receiveShadow = true
    // Pose-independent bounds keep sitting and reaching hands from clipping.
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 1.25)
    const mat = materialOf(mesh)
    if (mat.map) mat.map.anisotropy = 4
    if (mat.name === 'head' || mat.name === 'body') complexion(mat,key)
    if (mat.name === 'body') {
      handTone(mesh,key)
      mat.vertexColors=true
      knit(mat,key)
      if(mesh.geometry.hasAttribute('clothPanel'))wovenPanels(mat)
    }
    if (mat.name === 'apron') apronFabric(mesh, mat)
    if (mat.name === 'eyes') cornea(mat)
    if (mat.name === 'glasses') {
      mat.depthWrite = false
      mesh.castShadow = false
    }
  })
  featherLashes(scene)
  groom(scene,key)
  return scene
}

function acquire(key: string) {
  let model = models.get(key)
  if (!model) {
    const ready = loader.loadAsync(path(key)).then(file => prepare(file.scene, key)).catch(error => {
      // A later request should retry a transient fetch failure.
      if (models.get(key) === model) models.delete(key)
      throw error
    })
    model = {ready, users: 0}
  }
  model.users++
  models.delete(key)
  models.set(key, model)
  return model
}

// Keep the last few visitors warm without pinning every WebGL texture for
// the lifetime of the tab. Models in use by others are never evicted.
function release(model: Entry) {
  model.users--
  for (const [name, entry] of models) {
    if (models.size <= 5) break
    if (entry.users) continue
    models.delete(name)
    void entry.ready.then(scene => {
      const textures = new Set<T.Texture>()
      scene.traverse(o => {
        if (!skinned(o)) return
        for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
          for (const item of Object.values(mat)) if (item?.isTexture) textures.add(item)
          mat.dispose()
        }
        o.geometry.dispose()
        o.skeleton.dispose()
      })
      for (const map of textures) {
        map.dispose()
        const bitmap = map.image as ImageBitmap | undefined
        bitmap?.close?.()
      }
    }, () => {})
  }
}

// Parse one likely morning guest while the room is already visible.
// Share source meshes and clips with makePerson and the same small LRU.
// A failed hint is optional. The actual visit gets its own attempt.
export function warmGuest(portrait:number) {
  const index=Math.abs(Math.trunc(portrait))%rigs.guest.length
  const model=acquire('guest'+index)
  void Promise.all([model.ready,motionSet(rigs.guest[index])])
    .then(()=>release(model),()=>release(model))
}

export async function makePerson(id: number, role: Role): Promise<Person> {
  const family = role === 'staff' ? 'staff' : 'guest'
  const index = Math.abs(Math.trunc(id)) % rigs[family].length
  const rig = rigs[family][index]
  const key = family + index
  const model = acquire(key)
  const [source, clips] = await Promise.all([model.ready, motionSet(rig)]).catch(error => {
    release(model)
    throw error
  })
  const root = new T.Group()
  root.name = 'person-' + key
  root.userData.rig = rig
  root.userData.patience = 1
  root.userData.ready = false
  root.userData.seated = role==='seated' ? 1 : 0
  root.userData.stride = 1
  const actor = clone(source) as T.Group
  root.add(actor)
  // The GLB primitives have identical bind matrices and joint indices.
  // Use a single bone texture for the person's eyes, hair, skin and clothes.
  const skin = actor.getObjectByName('actor_body') as T.SkinnedMesh
  actor.traverse(o => {
    if (skinned(o)) o.skeleton = skin.skeleton
  })
  // Only the original lip morphs move the ring. The face also gains
  // additional expressions after its jewelry has been separated.
  const ring=key==='staff1'?(actor.getObjectByName('hoops') as T.SkinnedMesh|undefined)?.morphTargetInfluences:undefined
  const lips=ring?(actor.getObjectByName('actor_head') as T.SkinnedMesh).morphTargetInfluences:undefined
  const mixer = new T.AnimationMixer(actor)
  const seed = (Math.sin(1.73 + index * 5.187) + 1) / 2
  const seatClip = ['sit', 'seated', 'listen'][index % 3]
  const base = role === 'seated' ? seatClip : index % 3 === 0 ? 'breath' : 'idle'
  const motion = (name: string) => {
    const clip = clips.get(name)!
    const action = mixer.clipAction(clip)
    // Start table work after the performer has stepped up to the surface.
    const phase = name === 'walk' ? 0 : name === 'work' ? .185 + seed * .418 : seed
    action.time = clip.duration * phase
    return action
  }
  const rest = motion(base)
  // Blend directly into the seated capture on the same skeleton. The
  // fixed 'seated' portrait role still starts in its final seated pose.
  const sit = role === 'guest' ? motion(seatClip) : undefined
  const walk = motion('walk')
  const chat = motion('talk')
  // A new duty can interrupt a previous transition. Retain each current
  // weight rather than fading from a single, possibly outdated, capture.
  if (role === 'staff') root.userData.whiskOffset = new T.Vector3()
  const duties = role === 'staff' ? {
    actions: [rest, chat, motion('prepare'), motion('work')],
    weights: new Float32Array(4),
    aim: workPose(actor,root.userData.whiskOffset,index),
    equipment:stationPose(root,actor),
    mix: 0, brew: 0,
    fallback: index % 2 ? 'brew' : 'mix',
  } : undefined
  const fitLegs = role === 'staff' ? undefined : seatPose(actor, rig, seed)
  const pastime = role==='guest' ? guestPose(root,actor,rig,index,seed) : undefined
  const stature=role==='guest'?fitGuestBuild(root,actor):undefined
  const animateFace = expression(actor, role, rig, seed, key)
  let age = 0, speech = 0, step = 0, done = false
  const gait=role==='guest'?settle(12):undefined

  function blend(action: T.AnimationAction, weight: number) {
    if (weight < .001) {
      if (action.isRunning()) {
        const phase = action.time
        action.stop()
        if (action !== walk) action.time = phase
      }
      return
    }
    if (!action.isRunning()) action.play()
    action.setEffectiveWeight(weight)
  }

  function update(dt: number, walking: boolean, talking: boolean) {
    if (done) return
    age += dt
    // Let the last walking arm swing finish as the guest stops to order.
    if(dt)step=gait?gait(step,+walking,dt):T.MathUtils.damp(step,walking&&role!=='seated'?1:0,14,dt)
    if(root.userData.waitingPhone&&!root.userData.reply)talking=false
    // A paused refocus can land in the middle of a syllable and show it
    // for several seconds. Settle the lips and arm together for listening.
    speech = !dt && !talking && root.userData.holdPose ? 0 :
      T.MathUtils.damp(speech, talking ? 1 : 0, 10, dt)
    const time = age + 9 * seed
    // The recorded talk clip includes an expansive two-handed gesture.
    // Mix the resting posture back in for a small exchange at a counter.
    const expressive=root.userData.reply==='chat'&&root.userData.engaged
    const emphasis=root.userData.reply?(expressive?1.12:.47):1
    const gesture = role === 'seated' ? 0 : emphasis * speech * (.48 + .093 * Math.sin(time * 3.51))
    const standing = sit ? 1-T.MathUtils.clamp(root.userData.seated,0,1) : 1
    if (sit) blend(sit,1-standing)
    walk.setEffectiveTimeScale(T.MathUtils.clamp(root.userData.stride,.55,1.52))
    blend(walk, step*standing)
    const planted = (1 - step) * standing
    if (duties) {
      const mode: Work = root.userData.work ?? duties.fallback
      const job = root.userData.handTask ? 0 : mode === 'brew' || mode === 'tend' ? 2 : mode === 'mix' ? 3 : 0
      const speak = root.userData.handTask ? 0 : mode === 'cash' ? .16 + .67 * gesture : mode === 'idle' ? .48 * gesture : 0
      const t = age === 0 ? 1 : 1 - Math.exp(-5.9 * dt)
      // A default portrait capture has no equipment in hand. Only reach
      // for a cup once the station has actually requested that task.
      duties.mix += (Number(root.userData.work === 'mix') - duties.mix) * t
      duties.brew += (Number(root.userData.work === 'brew') - duties.brew) * t
      for (let i = 0; i < duties.actions.length; i++) {
        const settle = job===3 && root.userData.work ? .23 : 0
        const target = i === job ? 1 - speak - settle : i === 1 ? speak : i === 0 ? settle : 0
        duties.weights[i] += (target - duties.weights[i]) * t
        blend(duties.actions[i], duties.weights[i] * planted)
      }
    } else {
      blend(rest, (1 - gesture) * planted)
      blend(chat, gesture * planted)
    }
    pastime?.restore()
    duties?.equipment.restore()
    mixer.update(dt)
    stature?.(standing)
    if (duties) {
      duties.equipment.capture()
      const mix = duties.mix * planted, brew = duties.brew * planted
      duties.aim(mix, brew, time,root.userData.frontBowl)
      duties.equipment.pose(dt,time,planted)
      root.userData.workBlend = root.userData.work === 'mix' ? mix : root.userData.work === 'brew' ? brew : 0
    }
    if(pastime)root.userData.speech=speech
    const look=pastime?.prepare(dt,time,1-standing,root.userData)
    animateFace(dt, time, step, speech, standing, root.userData,look)
    if(ring&&lips)for(let i=0;i<ring.length;i++)ring[i]=lips[i]
    pastime?.finish(time)
    // The thighs are children of Spine on both rigs. Fit the feet after
    // the seated lean so reading and typing never lift the soles.
    fitLegs?.(role === 'seated' ? 1 : 1 - standing, root.userData.seatHeight)
  }

  update(0, false, false)
  root.updateMatrixWorld(true)
  return {
    root, update,
    dispose() {
      if (done) return
      done = true
      // Reclaim this visitor’s contact shadow, preserving shared models and maps.
      disposeAttachments(root)
      mixer.stopAllAction()
      mixer.uncacheRoot(actor)
      skin.skeleton.dispose()
      release(model)
    }
  }
}
