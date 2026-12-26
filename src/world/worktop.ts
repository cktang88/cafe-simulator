import * as T from 'three'
import type {InteriorDesign} from '../sim/design'
import {pbr,texture} from './build'
import {counterMaterial,lampColor,polish} from './finishes'
import {luminousCenters,pendants} from './pendantPlan'

// Keep cuts in the slab continuous across the bullnose. Box UVs otherwise
// compress a metre of grain or stone into each 89 mm vertical edge.
export function unwrapWorktop(geo:T.BufferGeometry,w:number,h:number){
  const {position:p,normal:n,uv}=geo.attributes
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),fall=.0445-p.getY(i)
    uv.setXY(i,.5+(x+n.getX(i)*fall)/w,.5-(z+n.getZ(i)*fall)/h)
  }
}

// Project the reflected eye ray onto the two window walls. Convolve each
// opening with the roughness lobe. Unlike a screen reflection this survives
// when the player looks down at a drink and all the windows are out of view.
const glazing=/* glsl */`
  uniform sampler2D uWear;
  uniform vec4 uOpal[${pendants.length}];
  uniform vec3 uBulb;
  float counterLight(vec3 p,vec3 r,float blur){
    float result=0.;
    for(int i=0;i<${pendants.length};i++){
      vec4 globe=uOpal[i];
      vec3 delta=globe.xyz-p;
      float reach=dot(delta,r);
      vec3 miss=delta-max(0.,reach)*r;
      float width=globe.w+.017+abs(reach)*blur;
      float d2=dot(miss,miss)/(width*width);
      result+=globe.w*globe.w/(width*width*(1.+d2*d2));
    }
    return result;
  }
  float apertureBand(float offset,float radius,float spread) {
    float t=offset/(radius+spread);
    return radius/((radius+spread)*(1.+t*t*t*t));
  }
  float counterSky(vec3 p,vec3 r,float blur){
    float front=max(.052,-r.z);
    float distance=(8.+p.z)/front;
    float x=abs(p.x+distance*r.x);
    float spread=.072+distance*blur;
    float windows=apertureBand(x,1.,spread)+apertureBand(x-2.9,1.13,spread);
    float facing=windows*apertureBand(p.y+distance*r.y-2.18,1.38,spread);
    float side=max(.052,r.x);
    distance=(5.-p.x)/side;
    float z=p.z+distance*r.z;
    float jamb=clamp(floor((z+6.49)/3.08+.5),0.,3.)*3.08-6.49;
    spread=.093+distance*blur;
    float right=apertureBand(z-jamb,1.21,spread)*apertureBand(p.y+distance*r.y-2.18,1.38,spread);
    return facing*smoothstep(.07,.48,front)+right*smoothstep(.07,.48,side);
  }
`

const wear=/* glsl */`
  vec3 bench=cameraPosition-vViewPosition*mat3(viewMatrix);
  vec2 markUv=vec2((bench.x+1.94)/3.2,.5-bench.z);
  float apron=smoothstep(1.035,1.0359,bench.y)*(1.-smoothstep(.46,.50,abs(markUv.x-.5)));
  vec3 marks=texture2D(uWear,markUv).rgb;
  diffuseColor.rgb*=1.+apron*(marks.r-.502)*1.45;
  float wax=roughnessFactor+(marks.g-.502)*1.22*apron;
  roughnessFactor=clamp(mix(wax,.109,marks.b*apron),.075,.97);
`
const glint=/* glsl */`
  vec3 eye=normalize(vViewPosition)*mat3(viewMatrix);
  vec3 grainNormal=normal*mat3(viewMatrix);
  vec3 reflected=reflect(-eye,grainNormal);
  float blur=roughnessFactor*roughnessFactor;
  float sky=counterSky(bench,reflected,blur*.71);
  // Polished patches return a broad, cool image of the arched panes.
  // Blend the rough part of the grain separately from the waxy glints.
  vec3 rising=normalize(vec3(reflected.x,.538*reflected.y,reflected.z));
  float broadSky=counterSky(bench,rising,.029+blur*.354);
  float blue=.0;
  float grazing=pow(1.-clamp(dot(grainNormal,eye),0.,1.),5.);
  vec3 tint=vec3(.18,.20,.26);
  #if NUM_DIR_LIGHTS > 0 || defined(CAFE_SUN)
    tint+=directionalLights[0].color*.142;
    blue=smoothstep(.7,6.75,directionalLights[0].color.g);
  #endif
  float glow=counterLight(bench,reflected,blur*.95);
  outgoingLight+=uBulb*glow*(.31+1.49*grazing);
  float sheen=.96+.62*marks.b*apron;
  vec3 skyColor=vec3(.694,.84,.977)*blue;
  outgoingLight+=tint*sky*(.076+1.08*grazing)*sheen;
  outgoingLight+=skyColor*(.072*sky+.185*broadSky)*(.338+1.55*grazing)*sheen;
`

export function worktop(d:InteriorDesign){
  const timber=d.worktop==='timber'
  const m=timber?pbr('timber',d.counter,4.53,.724,1.42,polish(d)*.94):counterMaterial(d)
  if(timber){
    m.color.multiply(new T.Color(1.77,2.89,4.38))
    // Avoid the dark perimeter trim. The texture matrices are cached by
    // repeat rate. Keep the source image and GPU storage shared.
    for(const key of ['map','normalMap','roughnessMap'] as const){
      m[key]=m[key]!.clone()
      m[key].offset.y=.149
    }
  }
  const marks=texture('counter-wear')
  const lamps=luminousCenters(d).map(p=>new T.Vector4(p.x,p.y,p.z,p.radius))
  const bulb=lampColor(d.bulb).multiplyScalar(d.brightness*.01)
  m.name='Service worktop'
  m.onBeforeCompile=shader=>{
    shader.uniforms.uWear={value:marks}
    shader.uniforms.uOpal={value:lamps}
    shader.uniforms.uBulb={value:bulb}
    shader.fragmentShader=glazing+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+wear)
      .replace('#include <opaque_fragment>',glint+'\n#include <opaque_fragment>')
  }
  return m
}
