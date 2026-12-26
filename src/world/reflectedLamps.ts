import * as T from 'three'
import type {InteriorDesign} from '../sim/design'
import {lampColor} from './finishes'
import {luminousCenters,pendants} from './pendantPlan'

export function reflectedLamps(d:InteriorDesign){
  const centers=luminousCenters(d).map(p=>new T.Vector4(p.x,p.y,p.z,p.radius))
  const tint=lampColor(d.bulb).multiplyScalar(.01*d.brightness)
  return {uOpal:{value:centers},uBulb:{value:tint}}
}

// Convolve a reflected ray with the apparent size of each pendant.
// The falloff preserves total energy as a rough surface widens the lobe.
export const lampProbe=/* glsl */ `
  uniform vec4 uOpal[${pendants.length}];
  uniform vec3 uBulb;
  float counterLight(vec3 p,vec3 r,float blur){
    float result=0.;
    for(int i=0;i<${pendants.length};i++){
      vec4 globe=uOpal[i];
      vec3 delta=globe.xyz-p;
      float reach=dot(delta,r);
      if(reach<=.0)continue;
      vec3 miss=delta-reach*r;
      float width=globe.w+.017+abs(reach)*blur;
      float d2=dot(miss,miss)/(width*width);
      result+=globe.w*globe.w/(width*width*(1.+d2*d2));
    }
    return result;
  }
`
