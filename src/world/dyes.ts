import * as T from 'three'
import {localMaterial,tintStrands} from './localPaint'
import {preferenceRoll} from '../sim/house'
import {guestLook} from '../guestLook'
import {eyewear} from './eyewear'
import {features} from './features'
import {colorWrap} from './headscarf'

// Jacket fronts, backs and sleeves share the body texture with bare hands,
// the neck, shoes and trousers. Cut the panels once in the source A-pose.
// The same one-byte mask follows the skinning on every instance.
export function cutPanels(geometry:T.BufferGeometry,id:number){
  if(id===2)return // This visitor has a separate canvas coat.
  const uv=geometry.getAttribute('uv'),p=geometry.getAttribute('position')
  if(!uv||!p)return
  const masks=new Uint8Array(p.count)
  const male='ffffmmmmffmmfmfm'[id]==='m'
  for(let i=0;i<p.count;i++){
    const side=Math.abs(uv.getX(i)-.5),v=uv.getY(i),y=p.getY(i)
    if(id===3){
      if(side<.161||v>.36&&v<.62)masks[i]=255
    }else if(male){
      // The roll-up on one or both forearms exposes a longer skin island.
      const rolled=id===4||id===15&&uv.getX(i)<.5
      const sleeve=v>.432&&v<(rolled?.706:.833)
      if(id===11&&v>.852)continue // tie
      if(id===7&&side<.053&&v>.424&&v<.589)continue // printed jersey
      if(id===13&&(side>.204||v>.786))continue // canvas vest over a dark knit
      if(y>.76&&(side<.193||sleeve))masks[i]=255
    }else{
      // The wine knit has its own full sleeve island, extending below the
      // hem in the rest pose. The skin sits entirely below v=.25.
      if(id===0&&v>.41&&v<.61&&side>.19&&y>1){masks[i]=255;continue}
      if(id===0&&y<1.033)continue
      if((id===1||id===14)&&side<.064&&v>.425&&v<.543)continue
      if(id===9&&v>.796)continue // roll neck
      if(y>.75&&(side<.193||v>.278&&v<.533))masks[i]=255
    }
  }
  geometry.setAttribute('clothPanel',new T.Uint8BufferAttribute(masks,1,true))
}

// Panel boundaries also separate warm dyed cloth from skin. Apply the
// same diffuse nap to the original jackets and their recolored variants.
export function wovenPanels(m:T.MeshStandardMaterial){
  const base=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'-woven'
  m.onBeforeCompile=(shader,renderer)=>{
    base.call(m,shader,renderer)
    shader.vertexShader='in float clothPanel; varying float panel;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n panel=clothPanel;')
    shader.fragmentShader='#define WOVEN_PANEL\nvarying float panel;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        // Specular points on folds are broad and faint. A short pile of
        // fibers picks up a little more light along the outer edge.
        float edge=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
        vec3 threadLight=max(vec3(0.),outgoingLight-totalSpecular);
        vec3 nap=.055*edge*edge*sqrt(threadLight);
        outgoingLight+=panel*(nap-.68*totalSpecular);
        #include <opaque_fragment>
      `)
  }
}

// In linear light. Each swatch sets a new midtone, allowing the scan's dye
// irregularities, creases, stitching, normal and specular maps to show through.
// Each jacket is paired with a complementary scarf.
const swatches=[
  [0x5383a1,0xbe8c5f],[0x316660,0xa35b41],[0x664f70,0x9a9594],
  [0x293c59,0x9b493d],[0x956040,0x375465],[0xa69f98,0x56747b],
  [0x666e4e,0x90674d],[0x833647,0x5e7182],[0x8689a9,0x896e54],
  [0x37444a,0x68794d],[0x627a76,0xa28250],[0xad7365,0x4f586b],
]
// A block contains the same first names with a different surname initial.
// The first block keeps the clean swatches. Later blocks alternate lighter
// and darker dye lots without changing the textures or compiling new shaders.
const lots=[0,-.5,.5,-.375,.375,-.25,.25,-.125]
const collars=[0xc6b394,0xe0d4bf,0x767270,0x404c4b]
const wraps=[0x87a7c5,0x507f7c,0x8c7487,0x394e69,0xbe8671,0xd5c8b9,
  0x98a890,0x8d4651,0xb2a9bd,0x47505b,0xc6a98c,0xffffff]
const midtones=[.041,.027,1,.11,.024,.051,.52,.015,.21,.02,.046,.016,.008,.34,.016,.081]
const strength=[1,.45,1,1,.91,1,1.14,.53,1,.54,.83,.4,.46,1,.46,1]

type Layer=T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>
function tintBody(mesh:Layer,id:number,color:T.Color,original=false){
  const m=localMaterial(mesh)
  const base=m.onBeforeCompile,key=m.customProgramCacheKey()
  const mid=original?0:midtones[id]
  m.userData.clothTone=[...color.toArray(),mid]
  m.customProgramCacheKey=()=>key+'-dyed'
  m.onBeforeCompile=(shader,renderer)=>{
    base.call(m,shader,renderer)
    shader.uniforms.clothTone={value:new T.Vector4(color.r,color.g,color.b,mid)}
    shader.fragmentShader='uniform vec4 clothTone;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        float ink=dot(diffuseColor.rgb, vec3(.30,.59,.11));
        float fabric=panel*(1.-smoothstep(.13,.37,ink)*(1.-step(.16,clothTone.a)));
        vec3 pigment=clothTone.a>0.?vec3(min(2.35,ink/clothTone.a)):diffuseColor.rgb;
        vec3 dyed=clothTone.rgb*pigment;
        diffuseColor.rgb=mix(diffuseColor.rgb,dyed,.92*fabric);
        #include <roughnessmap_fragment>
      `)
  }
}

// Re-dye the woven threads without regenerating the 128² atlas for
// every visitor. Preserve the pale checks, fringe shading and dark warp.
function tintScarf(mesh:Layer,pigment:T.Color){
  const m=localMaterial(mesh)
  m.userData.scarfDye=pigment.toArray()
  m.customProgramCacheKey=()=>'woven-threads'
  m.onBeforeCompile=shader=>{
    shader.uniforms.scarfDye={value:pigment}
    shader.fragmentShader='uniform vec3 scarfDye;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        float lightness=dot(diffuseColor.rgb,vec3(.3,.59,.11));
        float pale=smoothstep(.17,.5,lightness);
        vec3 thread=mix(scarfDye*min(lightness*8.2,1.45),
          vec3(1.07,1.015,.91)*lightness,pale);
        diffuseColor.rgb=mix(diffuseColor.rgb,thread,.82);
      `)
  }
}

// Outfit choice is stable through reload, re-entry, or a different chair.
// Companions have their own key. No simulation random numbers are consumed.
export function dressGuest(root:T.Group,portrait:number,name:string,member:number){
  const body=root.getObjectByName('actor_body') as Layer|undefined
  if(!body||root.userData.dressed)return
  root.userData.dressed=true
  const options=swatches.length
  const look=member?undefined:guestLook(portrait,name)
  const index=look?.slot,block=look?.block??0,identity=look?.name??name
  features(root,portrait,identity,member)
  eyewear(root,portrait,identity,member)
  // Stagger the two tailored blazers and the two longest scarves that
  // otherwise repeat a swatch in the same part of the roster.
  const start=portrait===12?3:portrait*5+Math.floor(portrait/options)*7
  const selection=index===undefined?Math.floor(preferenceRoll(name,607+member*313)*options):
    (index+start)%options
  if(portrait===3){
    const head=root.getObjectByName('actor_head') as Layer|undefined
    if(head?.geometry.hasAttribute('clothPanel')){
      const pigment=new T.Color(wraps[selection])
      const m=localMaterial(head)
      wovenPanels(m)
      colorWrap(m,pigment)
      tintStrands(root,pigment)
    }
  }
  // Use the existing lapels on tailored jackets and a rolled collar under
  // the V-neck and canvas coat. Only one neck layer is drawn at a time.
  const scarf=root.getObjectByName('woven scarf') as Layer|undefined
  if(scarf){
    const knit=root.getObjectByName('roll neck') as Layer|undefined
    const style=index===undefined?Math.floor(preferenceRoll(name,129+member)*options):
      (index+(portrait===12||portrait===10?1:0))%options
    scarf.visible=[0,2,5,8,9,11].includes(style)
    if(knit&&!scarf.visible){
      knit.visible=true
      localMaterial(knit).color.setHex(collars[selection%collars.length])
    }
  }
  const offset=index===undefined?preferenceRoll(name,401+member)-.5:lots[block]??0
  if(index!==undefined&&selection===options-1){
    // Leave the original pattern in place and shift its value only.
    if(block){
      const value=1+offset*.83
      if(body.geometry.hasAttribute('clothPanel'))tintBody(body,portrait,new T.Color(value,value,value),true)
      for(const label of ['field jacket','newsboy cap','wool cap','woven scarf']){
        const layer=root.getObjectByName(label) as Layer|undefined
        if(layer?.visible)localMaterial(layer).color.multiplyScalar(value)
      }
    }
    return
  }
  function dye(n:number){
    const color=new T.Color(n)
    if(!offset)return color
    const {h,s,l}=color.getHSL({h:0,s:0,l:0},T.SRGBColorSpace)
    return color.setHSL(h+.065*offset,s-.08*offset,l+.18*offset,T.SRGBColorSpace)
  }
  const color=dye(swatches[selection][0]).multiplyScalar(strength[portrait])
  if(body.geometry.hasAttribute('clothPanel'))tintBody(body,portrait,color)
  if(scarf?.visible){
    // Give the tartan its own order of accents, so it rarely echoes the
    // dominant colour of a nearby silk wrap or checked neck scarf.
    const accent=portrait===0?(selection+3)%options:selection
    tintScarf(scarf,dye(swatches[accent][1]))
  }
  // Separate knitted layers already carry their own color in the vertex data.
  for(const [label,tint] of [['field jacket',0xa86234],['newsboy cap',0x635d49],['wool cap',0x98743b]] as const){
    const layer=root.getObjectByName(label) as Layer|undefined
    if(!layer)continue
    const base=new T.Color(tint)
    const cloth=label==='field jacket'?color:base.clone().lerp(color,.45)
    localMaterial(layer).color.setRGB(cloth.r/base.r,cloth.g/base.g,cloth.b/base.b)
  }
}
