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
  u.taskLight.value=d.taskLight*.01
  const spread={globe:1.31,lantern:1.22,schoolhouse:1.1,bell:.89,cone:.69,drum:.97}
  u.lampSettings.value.set((1080-d.drop)*.001,spread[d.shade],d.brightness*.01,d.diameter/310)
}

// Both the room and the moving cast receive light from the row nearest
// their side of the central aisle. Interpolate between two fixtures using
// the weighted mean direction and squared distance. The extra term is the
// variance of their positions, so the midpoint never becomes a new bulb.
export const diningLight=/* glsl */ `
float diningIrradiance(vec3 p,vec3 n) {
  float row=clamp((-p.z-2.12)/2.19,0.,2.);
  float weight=smoothstep(.24,.76,fract(row));
  float k=floor(row)+weight;
  vec3 v=vec3(p.x<.0?-2.66:2.66,2.69-.06*abs(k-1.)+lampSettings.x,-2.12-2.19*k)-p;
  float lateral=dot(v.xz,v.xz)+(2.19*2.19)*weight*(1.-weight);
  // Opal shades diffuse light across both rows of tables. Metal shades
  // keep the narrow pool directly below the fixture.
  float opal=smoothstep(.74,1.26,lampSettings.y);
  float radius=clamp(.18*lampSettings.w+.68*max(.0,v.y)*lampSettings.y+.55*opal,.26,2.56);
  float beam=1.-smoothstep(.04,radius*radius,lateral);
  float d2=lateral+v.y*v.y;
  float incidence=dot(v,n)*inversesqrt(max(.001,d2));
  float facing=max(.0,.13*opal+(1.-.13*opal)*incidence);
  // Furniture intercepts some of the pool before it reaches the floor.
  float clearance=.34+.66*smoothstep(.035,.68,p.y);
  return beam*facing*clearance*smoothstep(.035,.51,v.y)/(1.+.32*d2);
}
`

export const pendantLight=/* glsl */ `
uniform vec4 lampSettings;
uniform vec3 lampTint;
uniform float taskLight;
${diningLight}
// Use the nearest bar pendant. Its narrow pool fades to zero
// before the next station. Use the room depth normals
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
// The side and back shelving have a thin strip under the front lip.
// Heights match the two shelf pitches in larder.ts. At the bottom tier
// the same strip carries down onto the sink and work surface.
float stripWash(float level,float depth,float first,float pitch,float tiers){
  float i=clamp(ceil((level-first)/pitch),0.,tiers-1.);
  float below=first+i*pitch-level;
  float reach=max(.08,depth);
  float profile=reach/(.18+reach*reach+below*below);
  float end=i<.5?.823:.61;
  float under=smoothstep(.006,.115,below)*(1.-smoothstep(.36,end,below));
  return under*profile*(1.-smoothstep(.25,.56,abs(depth)));
}
float taskWash(vec3 p,vec3 n){
  float wash=0.;
  if(p.z>3.365){
    float shelf=1.-smoothstep(1.02,1.32,abs(abs(p.x)-2.94));
    wash=shelf*stripWash(p.y,p.z-3.976,1.553,.49,3.);
    // The lowest strip also reaches the pale worktop under each bay.
    float sink=1.-smoothstep(.032,.23,abs(p.y-.948));
    wash+=.33*shelf*sink*max(.0,n.y)*(1.-smoothstep(.2,.48,abs(p.z-3.976)));
    // Wide, soft light on the chalkboard. Avoid losing dark chalk marks
    // or burning out a white paper menu under a warm fixture.
    float board=(1.-smoothstep(1.08,1.59,abs(p.x)))*smoothstep(4.02,4.142,p.z);
    float beam=smoothstep(1.06,2.68,p.y)*(1.-smoothstep(2.75,3.128,p.y));
    float center=abs(abs(p.x)-.634);
    float spot=1.-smoothstep(.18,.71,center);
    wash+=board*beam*(.247+.291*spot);
  }
  if(p.x< -4.03&&abs(p.z-.19)<1.95){
    float shelf=1.-smoothstep(1.45,1.8,abs(p.z-.19));
    wash+=shelf*stripWash(p.y,-4.546-p.x,1.248,.536,4.);
  }
  return wash*(.31+.69*smoothstep(-.76,.12,n.y))*taskLight;
}
// A diffuse globe casts some light above itself. A closed metal reflector
// shields the ceiling. Blur the edge near the support beam and let exposed
// wood, ceiling plaster and the moulding around the windows catch the spill.
float uplight(vec3 p,vec3 n,vec3 source,float extent) {
  vec3 delta=source-p;
  delta.y+=lampSettings.x;
  float r2=dot(delta,delta);
  float fall=1.-smoothstep(.0,extent*extent,dot(delta.xz,delta.xz));
  float diffuse=.31+.69*clamp(dot(delta,n)*inversesqrt(max(.001,r2)),.0,1.);
  return diffuse*fall/(.48+r2);
}
vec3 localLighting(vec3 c,vec3 p,vec3 n) {
  if(p.y>3.93||p.z>4.31||p.z< -8.03||abs(p.x)>5.)return c;
  float flux=0.;
  if(p.y>.764&&p.y<3.24&&taskLight>0.){
    flux=taskWash(p,n)*(.42+night*.21);
  }
  if(p.z<1.32){
    float k=floor(clamp((-p.z-2.12)/2.19+.5,0.,2.));
    vec3 fixture=vec3(sign(p.x)*2.66,2.63+.06*mod(k,2.),-2.12-2.19*k);
    float x=p.x< -1.565?-2.52:p.x<.34?-.61:1.29;
    vec3 service=vec3(x,2.32,-.18);
    float down=0.;
    if(p.y<2.84){
      float seating=p.z< .46?diningIrradiance(p,n):0.;
      float bar=spotIrradiance(p,n,service,.945);
      down=seating*1.71+bar*.92;
    }
    float up=0.;
    if(p.y>2.79){
      float spread=.175+.825*smoothstep(.73,1.235,lampSettings.y);
      up=(uplight(p,n,fixture,1.23)+uplight(p,n,service,1.11))*
          smoothstep(2.79,3.58,p.y)*spread*.72;
    }
    // Broad wash on the joinery at the front and the side walls.
    float rim=max(smoothstep(3.15,4.92,abs(p.x)),smoothstep(6.98,7.974,-p.z));
    float wall=rim*smoothstep(.3,1.35,p.y)*(1.-smoothstep(2.63,3.86,p.y));
    float wash=wall*(.53+.47*(1.-smoothstep(.24,1.17,abs(p.z-fixture.z))));
    flux+=(down+up+wash*.218)*lampSettings.z;
  }
  float boost=.25+.33*cloud+night*1.85;
  vec3 response=sqrt(max(vec3(.0),min(c,vec3(.76))));
  return c+flux*boost*lampTint*response*.43;
}
`
