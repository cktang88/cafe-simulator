// A corner shop has two street-facing walls. Reconstruct a ray from the
// actual projection (including phone crops and conversations). The driver
// skips this in studios with no street. All distances below are in metres.
export const projection=/* glsl */ `
uniform float exterior;
uniform mat4 toWorld;
uniform vec3 eye;
vec3 worldAt(vec2 uv,float d) {
  vec4 p=toWorld*vec4(2.*vec3(uv,d)-1.,1.);
  return p.xyz/p.w;
}
float pastWall(vec3 p){
  return exterior>1.5?p.x-2.704:max(-8.048-p.z,p.x-5.048);
}
vec3 weatherSeed(vec2 p){
  vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
  h+=dot(h,h.yxz+33.33);
  return fract((h.xxy+h.yzz)*h.zyx);
}
`

// The street and people crossing it use the same air and lamplight.
// Only the static surface shader needs the wet road reflection pass.
const outdoorAir=/* glsl */ `
uniform float cloud;
// Pool of reflected amber beneath a street lamp. The four stems stand
// on the curb and the two smaller sconces flank the shop entrance.
float lanternFalloff(vec3 p,vec2 stem) {
  vec2 d=p.xz-stem;
  float side=dot(d,d);
  float fall=2.98-p.y;
  float beam=min(1.,fall*.52);
  float cone=1.-smoothstep(.0,7.5,side);
  return cone*cone*(.26+.74*beam)*smoothstep(.0,.34,fall);
}
vec3 nightStreet(vec3 c, vec3 p) {
  vec3 amber=vec3(1.,.519,.218);
  if(p.y<3.3) {
    float light=lanternFalloff(p,vec2(-1.64,-16.52))
      +lanternFalloff(p,vec2(14.55,-5.76))
      +lanternFalloff(p,vec2(7.45,-.68))
      +lanternFalloff(p,vec2(5.437,-10.37));
    c+=amber*light*(.029+.39*sqrt(min(vec3(1.),max(vec3(.0),c))));
  }
  if(p.z> -10.2&&p.z< -8.04&&abs(p.x)<3.23&&p.y<3.5) {
    vec3 d=vec3(abs(p.x)-1.38,p.y-2.161,p.z+8.621);
    float edge=1.-smoothstep(.44,1.88,abs(d.x));
    float beam=.32+1.34/(.29+dot(d,d));
    float light=beam*edge*(1.-smoothstep(.15,1.44,abs(d.z)));
    c+=light*amber*(.007+.32*sqrt(max(c,vec3(0.))));
  }
  // Grazing light across the gold leaf and its molding, on both returns.
  bool front=abs(p.z+8.4)<.29&&abs(p.x)<5.3;
  bool side=abs(p.x-5.4)<.29&&abs(p.z+1.85)<6.44;
  if((front||side)&&p.y>3.61&&p.y<4.45){
    vec3 pigment=max(c,vec3(.0));
    float band=1.-smoothstep(.18,.407,abs(p.y-4.035));
    c+=band*(.004+sqrt(pigment)*vec3(1.44,.986,.547));
  }
  return c;
}
vec3 streetAir(vec3 c,vec3 p) {
  float outside=pastWall(p);
  if(outside<=.012)return c;
  // Keep the near shop's deep reveals and black window frames through the
  // café glass. Most atmospheric fade belongs on the next block.
  float haze=(.048+.051*cloud+.097*rain)*smoothstep(.2,14.,outside)+.43*smoothstep(14.,37.,outside);
  float onStreet=smoothstep(.012,.28,outside);
  vec3 afternoon=mix(vec3(.71,.71,.68),vec3(.39,.48,.58),cloud);
  vec3 air=mix(afternoon,vec3(.012,.028,.068),night);
  vec3 glow=mix(vec3(1.19,1.19,1.21),vec3(.37,.52,.81),night);
  // Out from under the awning, the pavement and passersby see
  // an unobstructed sky. Preserve the black reveals at each window.
  if(exterior<1.5){
    float sun=(1.-cloud)*(1.-night);
    float clear=sun*smoothstep(.43,3.63,outside);
    glow+=vec3(.53,.53,.609)*clear;
    air+=vec3(.236,.29,.464)*sun;
  }
  vec3 street=mix(c*glow,air,haze);
  if(night>.001&&exterior<1.5)street=mix(street,nightStreet(street,p),night);
  return mix(c,street,onStreet);
}
`

// Run when the room or the camera changes. Restrict haze to the street.
// Reflect the opposite frontage in patches of damp asphalt. Reject taps
// hidden by the window frame or a table and fall back to the overcast sky.
export const streetWeather=outdoorAir+/* glsl */ `
uniform mat4 toScreen;
float puddle(vec2 p){
  vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
  float a=mix(weatherSeed(i).x,weatherSeed(i+vec2(1.,0.)).x,f.x);
  float b=mix(weatherSeed(i+vec2(0.,1.)).x,weatherSeed(i+1.).x,f.x);
  return mix(a,b,f.y);
}
vec3 tarmac(vec3 c,vec3 p) {
  vec3 ray=p-eye;
  float road=step(p.y,-.08);
  float water=puddle(p.xz*vec2(1.12,1.4))*.63+puddle(p.xz*12.)*.29+puddle(p.xz*54.)*.08;
  float gloss=smoothstep(.33,.78,water)*(.57+.43*road);
  float fresnel=pow(clamp(1.+normalize(ray).y,0.,1.),2.);
  float xp=ray.x>.001?(16.7-p.x)/ray.x:99.;
  float zp=ray.z<-.001?(-18.78-p.z)/ray.z:99.;
  vec3 hit=p+vec3(ray.x,-ray.y,ray.z)*clamp(min(xp,zp),0.,9.);
  hit.y+=(.56-.49*gloss)*(water-.5);
  vec4 q=toScreen*vec4(hit,1.);
  vec2 uv=.5+q.xy*(.5/q.w);
  vec3 sky=vec3(.38,.47,.56)*(1.-.96*night);
  vec3 reflected=sky;
  if(max(abs(uv.x-.5),abs(uv.y-.5))<.5){
    vec3 sampleAt=worldAt(uv,texture2D(depth,uv).r);
    float visible=smoothstep(.02,1.8,pastWall(sampleAt))*smoothstep(.06,.44,sampleAt.y);
    reflected=mix(sky,min(vec3(1.3),texture2D(src,uv).rgb)*1.4,.82*visible);
  }
  vec3 wet=mix(c*(.7-.27*gloss),reflected,(.18+.55*gloss)*fresnel);
  return mix(c,wet,rain);
}
vec3 streetLight(vec3 c,vec3 p) {
  if(rain>.0&&p.y<.004&&p.y>-.183&&exterior<1.5&&pastWall(p)>.012)c=tarmac(c,p);
  return streetAir(c,p);
}
`

// The water film belongs to the pane. Coordinates here are measured on the
// glazing, so walking or looking around never drags a drop across a window.
// Small stationary beads catch the sky. Larger ones slowly gather and run.
export const windowRain=outdoorAir+/* glsl */ `
uniform float weatherTime;
uniform sampler2D visibleDepth;
vec3 beading(vec2 p, float footprint, float running) {
  vec2 grid=mix(vec2(27.),vec2(12.,2.35),running);
  vec2 cell=floor(p*grid);
  vec3 rand=weatherSeed(cell+running*384.);
  float t=weatherTime*(.059+.127*rand.z)+rand.y;
  float age=fract(t);
  float drip=smoothstep(.33,.55,age)*.18+.82*smoothstep(.60,.98,age);
  vec2 center=mix(vec2(.16)+rand.xy*.68,vec2(.16+rand.x*.68,.884-.785*drip),running);
  vec2 xy=(fract(p*grid)-center)/grid;
  xy.x+=running*(sin(84.*p.y+rand.x*86.)*.0014+sin(41.*p.y)*.0011);
  float radius=mix(.0016+.0035*rand.z,.0046+.0029*rand.z,running);
  xy.y*=mix(1.,.70,running);
  vec2 n=xy/radius;
  float edge=length(n);
  float aa=clamp(footprint/radius,.15,1.5);
  float mask=(1.-smoothstep(1.-.65*aa,1.+aa,edge));
  mask*=smoothstep(.23,.52,rand.z);
  mask*=mix(.82,smoothstep(0.,.24,age)*(1.-smoothstep(.91,1.,age)),running);
  float trace=running*(1.-smoothstep(.08,.55+.3*aa,abs(n.x)))*smoothstep(.0,1.,n.y)*(1.-smoothstep(1.,13.,n.y));
  float glint=1.-smoothstep(.0,.48+.36*aa,length(n-vec2(-.1,-.5)));
  return vec3(mask,mask*glint+.065*trace,mask*(.5+.5*n.y));
}
vec3 onGlass(vec3 c) {
  float d=texture2D(visibleDepth,vUv).r;
  vec3 p=worldAt(vUv,d);
  if(pastWall(p)<.024||pastWall(eye)>=0.)return c;
  vec3 ray=p-eye;
  float front=exterior<1.5?(-8.048-eye.z)/min(-.00001,ray.z):2.;
  float side=((exterior>1.5?2.704:5.048)-eye.x)/max(.00001,ray.x);
  vec3 hit=eye+ray*min(front,side);
  // No fixed glass below the fanlight while the doors swing open.
  if(front<side&&abs(hit.x)<1.045&&hit.y<2.89)return c;
  vec2 surface=vec2(front<side?hit.x:hit.z,hit.y);
  float z=length(hit-eye);
  float footprint=z*pixel.y;
  float fade=1.-smoothstep(.005,.014,footprint);
  if(fade<=.0)return c;
  vec3 film=beading(surface,footprint,1.);
  if(footprint<.007)film+=beading(surface,footprint,0.)*(1.-smoothstep(.003,.007,footprint));
  float dark=min(1.,.29*film.x+.39*film.z);
  vec3 refraction=texture2D(src,vUv+vec2(.0032,.0105)*film.z).rgb;
  vec3 cool=mix(vec3(.58,.68,.81),vec3(.18,.14,.089),night);
  return mix(c,mix(c,refraction,film.x*.56)*(1.-dark)+cool*film.y,rain*fade);
}
`
