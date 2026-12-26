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

// Run when the room or the camera changes. Restrict haze to the street.
// Reflect the opposite frontage in patches of damp asphalt. Reject taps
// hidden by the window frame or a table and fall back to the overcast sky.
export const streetWeather=/* glsl */ `
uniform mat4 toScreen;
uniform float cloud;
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
  float outside=pastWall(p);
  if(outside<=.012)return c;
  float haze=(.125+.095*cloud+.13*rain)*smoothstep(.2,14.,outside);
  float onStreet=smoothstep(.012,.28,outside);
  if(rain>.0&&p.y<.004&&p.y>-.183&&exterior<1.5)c=tarmac(c,p);
  vec3 afternoon=mix(vec3(.71,.71,.68),vec3(.39,.48,.58),cloud);
  vec3 air=mix(afternoon,vec3(.012,.028,.068),night);
  vec3 glow=mix(vec3(1.19,1.19,1.21),vec3(.37,.52,.81),night);
  return mix(c,mix(c*glow,air,haze),onStreet);
}
`

