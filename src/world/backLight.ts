import { Color, Vector2, type MeshStandardMaterial } from 'three'
import { oak, type InteriorDesign } from '../sim/design'
import { backLamp } from './backPendant'

// Nearby window openings and globe fixtures are absent from the shared café
// HDR. Project the view ray to those real dimensions after Three's PBR pass.
// Normal maps perturb the projected reflection, and roughness softens it.
const response = /* glsl */ `
varying vec3 backPoint;
uniform vec2 backFixture;
uniform vec3 backTint;
float backEdge(float x, float lo, float hi, float blur) {
  return smoothstep(lo-blur,lo+blur,x)*(1.-smoothstep(hi-blur,hi+blur,x));
}
float backBand(float x, float width) {
  float u=x/width;
  return 1./(1.+u*u);
}
float backBulb(vec3 P, vec3 R, vec3 center, float rough) {
  vec3 v=center-P;
  float along=dot(v,R);
  float miss=length(v-along*R);
  float width=backFixture.y+rough*length(v);
  return smoothstep(0.,.35,along)*backBand(miss,width)*backFixture.y/width;
}
vec3 backSource(vec3 P, vec3 R, float rough) {
  float distance=(2.54-P.x)/max(.061,R.x);
  vec2 hit=P.zy+distance*R.zy;
  float blur=.017+distance*rough;
  float arch=2.56+.72*sqrt(max(0.,1.-pow(abs(hit.x+1.03)/1.27,2.)));
  float rear=backEdge(hit.x,-2.3,.24,blur)*backEdge(hit.y,1.04,arch,blur);
  float prep=backEdge(hit.x,.887,2.399,blur)*backEdge(hit.y,1.04,3.146,blur);
  float glass=clamp(rear+prep,0.,1.)*smoothstep(.07,.38,R.x);
  vec2 frame=abs(fract((hit-vec2(-2.3,1.04))/vec2(.3175,.38)+.5)-.5);
  glass*=1.-.77*backBand(min(frame.x,frame.y),.048)/(1.+blur*6.);
  // A warm penumbra around the diffusers gives the same highlights at
  // different viewing angles without a second camera or screen-space blur.
  #ifdef BAKERY_LIGHTS
    float lamps=backBulb(P,R,vec3(-1.108,backFixture.x,-1.007),rough)
               +backBulb(P,R,vec3( 1.108,backFixture.x,-1.007),rough);
  #else
    float lamps=backBulb(P,R,vec3(0.,backFixture.x,-.775),rough)
               +backBulb(P,R,vec3(0.,2.607,-1.874),rough);
  #endif
  return vec3(1.,.772,.523)*glass*1.58 + backTint*lamps*2.52;
}
`

const sample = /* glsl */ `
  vec3 P=backPoint;
  vec3 N=inverseTransformDirection(normal, viewMatrix);
  vec3 E=normalize(cameraPosition-P);
  vec3 R=reflect(-E,N);
  float blur=max(.012,roughnessFactor*roughnessFactor);
  float edge=pow(1.-clamp(abs(dot(N,E)),0.,1.),3.);
  vec3 warm=backSource(P,R,blur);
`

const metal = /* glsl */ `
  // Brushed panels pick up narrow highlights from upright steel posts and
  // shelving in the room. Spread the streaks in the direction of the grain.
  float s=R.x+.172*P.x;
  float band=backBand(s+.756,.047+blur)+backBand(s+.571,.018+blur)
    +backBand(s+.154,.026+blur)+backBand(s-.382,.049+blur)
    +backBand(s-.611,.012+blur)+backBand(s-.864,.034+blur);
  float frame=backBand(s+.309,.058+blur)+backBand(s-.118,.034+blur);
  float sweep=abs(R.z)/(1.+13.*blur);
  float strength=clamp(metalnessFactor,0.,1.);
  vec3 local=warm*.728 + vec3(1.,.7,.444)*band*sweep*.613;
  outgoingLight*=vec3(.855,.791,.738)*(1.-.39*frame);
  outgoingLight+=diffuseColor.rgb*local*(.116+.885*strength);
  outgoingLight+=warm*edge*.24;
  #ifdef BAKERY_LIGHTS
    if(P.x>1.46 && P.z>-.742 && P.z<.473 && P.y<2.42) {
      float tube=backBand(abs(P.y-1.284)-.53,.21);
      outgoingLight+=vec3(.346,.117,.024)*tube*max(0.,N.z+.38)*(.15+band);
    }
  #endif
`

const glass = /* glsl */ `
  float rim=max(edge,.0);
  float light=max3(warm);
  diffuseColor.a=min(.824,diffuseColor.a+.624*rim+.093*light);
  outgoingLight=outgoingLight*.465+warm*.552+vec3(.245,.193,.164)*rim;
`

const ceramic = /* glsl */ `
  outgoingLight+=warm*(.058+.166*edge);
`

const globe = /* glsl */ `
  // Translucent opal glass is thinner and warmer toward the rim.
  float centre=abs(dot(N,E));
  outgoingLight*=mix(vec3(.56,.412,.335),vec3(1.,1.,1.16),smoothstep(.01,.975,centre));
  outgoingLight+=warm*.421;
`

const effects={metal,glass,ceramic,globe}

export function nearby(material:MeshStandardMaterial,room:string,kind:keyof typeof effects,d:InteriorDesign=oak) {
  const {centre,radius,tint,intensity,custom}=backLamp(room,d)
  const lamp=(d.bulb===oak.bulb?new Color(1,.555,.28):tint.clone()).multiplyScalar(intensity)
  material.userData.fixture=[...lamp.toArray(),centre,custom?radius:.145]
  const header=(room==='kitchen'?'#define BAKERY_LIGHTS 1\n':'')+response
  material.customProgramCacheKey=()=>['back',room,kind].join('.')
  material.onBeforeCompile=shader=>{
    shader.uniforms.backFixture={value:new Vector2(centre,custom?radius:.145)}
    shader.uniforms.backTint={value:lamp}
    shader.vertexShader='varying vec3 backPoint;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nbackPoint=position;')
    shader.fragmentShader=header+shader.fragmentShader
      .replace('#include <opaque_fragment>',sample+effects[kind]+'\n#include <opaque_fragment>')
  }
  return material
}
