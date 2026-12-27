import {Material} from 'three'

type Shader=Parameters<Material['onBeforeCompile']>[0]
type Hook=Material['onBeforeCompile']
const emission='#include <emissivemap_fragment>',surface='#include <opaque_fragment>'

// Small finish details use no extra texture, light or vertex data. Keep
// one copy of the BRDF for all of them on the software renderer. Native
// Three materials receive only their own snippet through the same hook.
const finishes={
  velvet:{slot:surface,code:/* glsl */`
    outgoingLight += .19 * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.8) * sqrt(diffuseColor.rgb);
  `},
  opal:{slot:emission,code:/* glsl */`
    float facing=max(.0,dot(normal,normalize(vViewPosition)));
    float height=(normal*mat3(viewMatrix)).y;
    // The lamp holder interrupts light near the top. The bottom is a
    // little brighter than the rim but the hot spot stays off centre.
    float collar=1.-.48*smoothstep(.47,.99,height);
    float core=facing*facing;
    float opal=collar*(.30+.40*facing+.77*core-.147*height);
    vec3 tint=mix(vec3(1.,.73,.54),vec3(1.,.998,1.08),core);
    totalEmissiveRadiance*=opal*tint;
  `},
  leaf:{slot:surface,code:/* glsl */`
    #if defined(CAFE_SUN) || NUM_DIR_LIGHTS > 0
      float through = max(0., -dot(normal,directionalLights[0].direction));
      outgoingLight += diffuseColor.rgb * (.15 + .15*through*directionalLights[0].color);
    #endif
  `},
  menu:{slot:surface,code:/* glsl */`
    #if defined(CAFE_SUN) || NUM_DIR_LIGHTS > 0
      float nightPrint=1.-smoothstep(.1,1.67,directionalLights[0].color.g);
      outgoingLight+=nightPrint*diffuseColor.rgb*vec3(1.25,1.08,.72);
    #endif
  `},
  price:{slot:surface,code:/* glsl */`
    vec3 paperLight=min(outgoingLight,diffuseColor.rgb*1.52);
    outgoingLight=mix(paperLight,diffuseColor.rgb*.88,.4);
  `},
  glass:{slot:surface,code:/* glsl */`
    vec3 view=normalize(vViewPosition);
    float fresnel=pow(1.-abs(dot(view,normal)),4.);
    vec3 reflected=inverseTransformDirection(reflect(-view,normal),viewMatrix);
    outgoingLight+=vec3(.57,.68,.74)*smoothstep(-.12,.49,reflected.y);
    diffuseColor.a*=1.+4.*fresnel;
  `},
}
type Finish=keyof typeof finishes

function append(shader:Shader,name:Finish){
  const {slot,code}=finishes[name]
  shader.fragmentShader=shader.fragmentShader.replace(slot,slot===surface?code+'\n'+slot:slot+'\n'+code)
}

// Each native cache key derives from its distinct hook, including on
// cloned upholstery, lamps and vertex-lit copies of a material.
export const roomFinish:Record<Finish,Hook>={
  velvet:shader=>append(shader,'velvet'),
  opal:shader=>append(shader,'opal'),
  leaf:shader=>append(shader,'leaf'),
  menu:shader=>append(shader,'menu'),
  price:shader=>append(shader,'price'),
  glass:shader=>append(shader,'glass'),
}

const ids=new Map<Hook,number>([[Material.prototype.onBeforeCompile,0]])
const branches=new Map([[emission,''],[surface,'']])
for(const kind of Object.keys(finishes) as Finish[]){
  const {slot,code}=finishes[kind]
  const id=ids.size
  ids.set(roomFinish[kind],id)
  branches.set(slot,branches.get(slot)+`if(uFinish==${id}){${code}}\n`)
}
export const finishIndex=(source:Material)=>ids.get(source.onBeforeCompile)
export function sharedFinish(shader:Shader){
  for(const [slot,code] of branches)shader.fragmentShader=shader.fragmentShader.replace(slot,code)
  shader.fragmentShader='uniform int uFinish;\n'+shader.fragmentShader
}
