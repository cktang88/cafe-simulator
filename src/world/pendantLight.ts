import type * as T from 'three'
import type {InteriorDesign} from '../sim/design'
import type {Stage} from './lens'
import {lampColor} from './finishes'

// The bake stores indirect illumination from the default lamps. The local
// pool beneath each fitting also follows its current shade, drop and lamp.
// Use the same values for the design preview and the trading floor.
export function hangLamps(l:Pick<Stage,'config'>,bounce:T.DirectionalLight,d:InteriorDesign){
  const u=l.config
  u.exterior.value=1
  bounce.color.copy(lampColor(d.bulb))
  bounce.intensity=.0069*d.brightness
  u.lampTint.value.copy(bounce.color)
  const spread={globe:1.31,lantern:1.22,schoolhouse:1.1,bell:.89,cone:.69,drum:.97}
  u.lampSettings.value.set((1080-d.drop)*.001,spread[d.shade],d.brightness*.01,d.diameter/310)
}

export const pendantLight=/* glsl */ `
uniform vec4 lampSettings;
uniform vec3 lampTint;
// Evaluate only the closest pendant in each run. Support fades to zero
// before the midpoint of neighbouring tables. Use the room depth normals
// to light counters and seat cushions without bleaching their undersides.
float spotIrradiance(vec3 p,vec3 n,vec3 light,float extent) {
  vec3 delta=light-p;
  delta.y+=lampSettings.x;
  float fall=max(.0,delta.y);
  float width=min(extent,.16*lampSettings.w+.473*fall*lampSettings.y);
  float cone=1.-smoothstep(.014,1.,dot(delta.xz,delta.xz)/(width*width));
  float incidence=max(.0,dot(normalize(delta),n));
  float d2=dot(delta,delta);
  return cone*incidence*smoothstep(.08,.55,fall)/(1.+.32*d2);
}
vec3 localLighting(vec3 c,vec3 p,vec3 n) {
  if(p.y>3.||p.z>1.32||p.z< -8.03||abs(p.x)>5.)return c;
  float k=floor(clamp((-p.z-2.12)/2.19+.5,0.,2.));
  vec3 fixture=vec3(sign(p.x)*2.66,2.63+.06*mod(k,2.),-2.12-2.19*k);
  float seating=spotIrradiance(p,n,fixture,1.09);
  float x=p.x< -1.565?-2.52:p.x<.34?-.61:1.29;
  float bar=spotIrradiance(p,n,vec3(x,2.32,-.18),.945);
  // Broader diffuse wall bounce from the globes near the front windows.
  float wall=smoothstep(3.15,4.92,abs(p.x))*smoothstep(.3,1.2,p.y)*(1.-smoothstep(2.4,3.36,p.y));
  float wash=wall*(1.-smoothstep(.24,1.17,abs(p.z-fixture.z)));
  float flux=(seating*1.66+bar*.92+wash*.137)*lampSettings.z;
  float boost=.25+.33*cloud+night*1.85;
  vec3 response=sqrt(max(vec3(.0),min(c,vec3(.76))));
  return c+flux*boost*lampTint*response*.43;
}
`
