import {skinLight} from './skinLight'

// Matrices and the perspective eye are supplied by Three. All irradiance
// entering or leaving this pass is linear. The main lens applies its optics
// and tone curve afterwards. Direct canvas previews use the output branch.
export const fastVertex=/* glsl */`
in vec3 position;
in vec3 normal;
in vec2 uv;
in vec2 uv1;
in vec3 color;
#ifdef USE_SKINNING
  in vec4 skinIndex;
  in vec4 skinWeight;
  #include <skinning_pars_vertex>
#endif
#ifdef USE_MORPHTARGETS
  precision highp sampler2DArray;
  #include <morphtarget_pars_vertex>
#endif
#ifdef INSTANCES
in mat4 instanceMatrix;
#ifdef INSTANCE_TINT
in vec3 instanceColor;
#endif
#endif
uniform mat4 modelMatrix;
uniform mat4 modelViewMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform mat3 normalMatrix;
uniform vec3 cameraPosition;
uniform mat3 uMapTransform;
uniform mat3 uNormalTransform;
uniform mat3 uSurfaceTransform;
uniform mat4 uShadowMatrix;
uniform vec4 uShadowSettings;
uniform vec4 uUV;
out vec2 vMapUv;
out vec2 vNormalUv;
out vec2 vSurfaceUv;
out vec3 vTint;
out vec3 vWorld;
out vec3 vN;
out vec3 vViewPosition;
out vec3 vShadow;
void main(){
  #include <begin_vertex>
  vec3 transformed=position,objectNormal=normal;
  #include <morphtarget_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec4 p=vec4(transformed,1.);
  vec3 n=objectNormal;
  #ifdef INSTANCES
    p=instanceMatrix*p;
    mat3 r=mat3(instanceMatrix);
    n=r*(normal/vec3(dot(r[0],r[0]),dot(r[1],r[1]),dot(r[2],r[2])));
  #endif
  vWorld=(modelMatrix*p).xyz;
  vN=normalize((normalMatrix*n)*mat3(viewMatrix))*uUV.w;
  vShadow=(uShadowMatrix*vec4(vWorld+vN*uShadowSettings.x,1.)).xyz;
  vShadow.z+=uShadowSettings.y;
  vMapUv=(uMapTransform*vec3(mix(uv,uv1,uUV.x),1.)).xy;
  vNormalUv=(uNormalTransform*vec3(mix(uv,uv1,uUV.y),1.)).xy;
  vSurfaceUv=(uSurfaceTransform*vec3(mix(uv,uv1,uUV.z),1.)).xy;
  vTint=color;
  #ifdef INSTANCE_TINT
    vTint*=instanceColor;
  #endif
  vec4 eye=modelViewMatrix*p;
  vViewPosition=-eye.xyz;
  gl_Position=projectionMatrix*eye;
}
`

export const fastFragment=/* glsl */`
#define CAFE_SUN 1
in vec2 vMapUv;
in vec2 vNormalUv;
in vec2 vSurfaceUv;
in vec3 vTint;
in vec3 vWorld;
in vec3 vN;
in vec3 vViewPosition;
in vec3 vShadow;
out vec4 outputColor;
uniform mat4 viewMatrix;
uniform vec3 cameraPosition;
#ifdef USE_SKINNING
${skinLight}
#endif
uniform mat3 uOrientation;
uniform vec3 uProbe[10];
uniform float uEnvPower;
uniform vec3 uSun,uSunLight,uFill,uFillLight,uSky,uBounce;
uniform vec4 uFog;
uniform vec2 uOutput;
uniform int uPointCount;
uniform vec4 uLightPoints[3],uLightColors[3],uShadowSettings;
uniform vec4 uBase,uFlags,uParams,uExtra;
uniform vec3 uGlow;
uniform float uReceive;
uniform sampler2D uEnv,uMap,uSurface,uNormal,uMetal,bumpMap;
uniform highp sampler2DShadow uShadowTex;
struct Reflections {vec3 directSpecular; vec3 indirectSpecular;};
struct Direction {vec3 direction;vec3 color;};
float max3(vec3 v){return max(v.r,max(v.g,v.b));}
vec3 inverseTransformDirection(vec3 n,mat4 v){return normalize(n*mat3(v));}
float saturate(float x){return clamp(x,0.,1.);}
float square(float x){return x*x;}
#ifdef FILTERED_CUBE
uniform samplerCube uCube;
uniform float uCubeLod;
vec3 probe(vec3 n){return textureLod(uCube,n,uCubeLod).rgb;}
vec3 reflectionMap(vec3 d,float rough){
  return textureLod(uCube,d,uCubeLod*rough*(2.-rough)).rgb;
}
#else
vec3 probe(vec3 n){
  return max(vec3(.0),uProbe[0]
   +n.x*(uProbe[1]+uProbe[4]*n.x+uProbe[7]*n.y+uProbe[8]*n.z)
   +n.y*(uProbe[2]+uProbe[5]*n.y+uProbe[9]*n.z)
   +n.z*(uProbe[3]+uProbe[6]*n.z));
}
vec3 reflectionMap(vec3 d,float rough){
  vec2 coord=vec2(atan(d.z,d.x)*.15915494,asin(clamp(d.y,-1.,1.))*.31830989)+.5;
  return textureLod(uEnv,coord,log2(1.+square(rough)*317.)).rgb;
}
#endif
float visibility(){
  if(uReceive==0. || any(lessThan(vShadow,vec3(0.))) || any(greaterThan(vShadow,vec3(1.))))return 1.;
  vec2 a=uShadowSettings.zw*vec2(.47,.17);
  vec2 b=vec2(-a.y,a.x);
  float light=texture(uShadowTex,vShadow+vec3(a,0.))+texture(uShadowTex,vShadow-vec3(a,0.))
             +texture(uShadowTex,vShadow+vec3(b,0.))+texture(uShadowTex,vShadow-vec3(b,0.));
  return mix(1.,.25*light,uReceive);
}
vec3 perturbed(vec3 n){
  vec3 sampleNormal=texture(uNormal,vNormalUv).xyz;
  vec3 dp0=dFdx(vWorld),dp1=dFdy(vWorld);
  if(uFlags.z<0.){
    float h=sampleNormal.x*uExtra.y;
    vec3 dx=normalize(dp0),dy=normalize(dp1);
    vec3 x=cross(dy,n),y=cross(n,dx);
    float det=dot(dx,x)*(gl_FrontFacing?1.:-1.);
    return normalize(max(.000001,abs(det))*n-sign(det)*(dFdx(h)*x+dFdy(h)*y));
  }
  vec3 tangent=sampleNormal*2.-1.;
  tangent.xy*=uExtra.yz*(gl_FrontFacing?1.:-1.);
  vec2 t0=dFdx(vNormalUv),t1=dFdy(vNormalUv);
  vec3 a=cross(dp1,n),b=cross(n,dp0);
  vec3 T=a*t0.x+b*t1.x,B=a*t0.y+b*t1.y;
  float gain=inversesqrt(max(1.e-24,max(dot(T,T),dot(B,B))));
  return normalize(n*tangent.z+gain*(T*tangent.x+B*tangent.y));
}
// Isotropic GGX with correlated Smith visibility.
vec3 direct(vec3 n,vec3 V,vec3 L,vec3 f0,float NV,float NL,float rough,
            vec3 energy,inout vec3 diffuseLight){
  vec3 h=normalize(V+L);
  float NH=saturate(dot(n,h));
  float f=1.-saturate(dot(h,V));
  vec3 F=mix(f0,vec3(1.),square(square(f))*f);
  diffuseLight+=energy*(1.-F);
  float a2=square(square(rough));
  float d=(1.-NH*NH)+a2*NH*NH;
  float vis=NL*sqrt(a2+(1.-a2)*NV*NV)+NV*sqrt(a2+(1.-a2)*NL*NL);
  return energy*F*(.15915494*a2/(max(1.e-13,d*d*vis)));
}
vec3 encode(vec3 rgb){
  if(uOutput.y>0.){
    rgb*=uOutput.y;
    rgb=clamp((rgb*(2.51*rgb+.03))/(rgb*(2.43*rgb+.59)+.14),0.,1.);
  }
  if(uOutput.x>0.)rgb=mix(12.92*rgb,pow(max(rgb,vec3(0.)),vec3(.41666667))*1.055-.055,step(.0031308,rgb));
  return rgb;
}
void main() {
  vec4 diffuseColor=uBase;
  vec4 baseMap=uFlags.x>.5?texture(uMap,vMapUv):vec4(1.);
  diffuseColor*=baseMap;
  #include <map_fragment>
  #ifdef CUTOUT
    if(diffuseColor.a<uParams.z)discard;
  #endif
  if(uFlags.w>.5)diffuseColor.rgb*=vTint;
  vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.);
  // Wider highlights on tightly curved rims prevent single-pixel sparkle.
  float curvature=max3(max(abs(dFdx(n)),abs(dFdy(n))));
  if(uFlags.z!=0.)n=perturbed(n);
  vec3 normal=mat3(viewMatrix)*n;
  vec3 v=normalize(cameraPosition-vWorld);
  float NV=max(.001,dot(n,v));
  float roughness=uParams.x;
  float roughnessFactor=clamp(roughness*(uFlags.y>.5?texture(uSurface,vSurfaceUv).g:1.),.0525,1.);
  #ifdef USE_SKINNING
    // people.ts writes the complexion mask at the roughness slot below.
    float faceSkin=0.;
  #endif
  #include <roughnessmap_fragment>
  float microRough=min(1.,roughnessFactor+curvature);
  float metalnessFactor=uParams.y*(uExtra.x>.5?texture(uMetal,vSurfaceUv).b:1.);
  vec3 f0=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
  vec3 diffuse=diffuseColor.rgb*(1.-metalnessFactor);
  vec3 totalEmissiveRadiance=uGlow*mix(vec3(1.),baseMap.rgb,uExtra.w);
  #include <emissivemap_fragment>
  Direction directionalLights[1];
  directionalLights[0]=Direction(mat3(viewMatrix)*uSun,uSunLight);
  Reflections reflectedLight=Reflections(vec3(0.),vec3(0.));
  vec3 outgoingLight=diffuseColor.rgb;
  if(uParams.w<.5){
    float NL=saturate(dot(n,uSun));
    #ifdef USE_SKINNING
      float sunMask=visibility();
    #else
      float sunMask=NL>0.?visibility():0.;
    #endif
    vec3 key=uSunLight*NL*sunMask;
    vec3 irradiance=vec3(0.);
    if(max3(key)>.001)reflectedLight.directSpecular+=direct(n,v,uSun,f0,NV,NL,microRough,key,irradiance);
    float NF=saturate(dot(n,uFill));
    #ifdef USE_SKINNING
      vec3 warmSun=skinWrap(dot(n,uSun));
      vec3 warmFill=skinWrap(dot(n,uFill));
      irradiance+=faceSkin*(warmSun*uSunLight*sunMask+warmFill*uFillLight);
    #endif
    if(NF>.001)reflectedLight.directSpecular+=direct(n,v,uFill,f0,NV,NF,microRough,uFillLight*NF,irradiance);
    for(int i=0;i<uPointCount;i++){
      vec3 toLight=uLightPoints[i].xyz-vWorld;
      float distance2=max(dot(toLight,toLight),.000001);
      float range=square(1.-saturate(square(distance2*uLightPoints[i].w)));
      vec3 L=toLight*inversesqrt(distance2);
      float cosine=saturate(dot(n,L));
      if(cosine*range>0.){
        float decay=uLightColors[i].w;
        float inv=1./max(.01,decay==2.?distance2:pow(distance2,.5*decay));
        vec3 power=uLightColors[i].rgb*(cosine*range*inv);
        reflectedLight.directSpecular+=direct(n,v,L,f0,NV,cosine,microRough,power,irradiance);
      }
    }
    vec3 hemi=mix(uBounce,uSky,n.y*.5+.5);
    vec3 ambient=vec3(0.);
    if(uEnvPower>0.){
      vec3 irradiant=probe(uOrientation*n)*uEnvPower;
      vec3 R=normalize(mix(reflect(-v,n),n,square(square(microRough))));
      vec3 rad=reflectionMap(uOrientation*R,microRough)*uEnvPower;
      #ifndef FILTERED_CUBE
        rad=mix(rad,irradiant,smoothstep(.31,1.,microRough));
      #endif
      vec4 fit=vec4(-1.,-.0275,-.572,.022)*microRough+vec4(1.,.0425,1.04,-.04);
      float t=min(square(fit.x),exp2(-9.28*NV))*fit.x+fit.y;
      vec2 brdf=vec2(-1.04,1.04)*t+fit.zw;
      vec3 single=f0*brdf.x+brdf.y;
      vec3 average=f0+(1.-f0)*.047619;
      float miss=1.-brdf.x-brdf.y;
      vec3 multi=single*average/(1.-miss*average)*miss;
      reflectedLight.indirectSpecular=single*rad+multi*irradiant;
      ambient=irradiant-(irradiant+hemi)*(single+multi);
    }
    vec3 ambientLight=hemi+ambient;
    #include <aomap_fragment>
    outgoingLight=diffuse*(ambientLight+irradiance*.318309886)+totalEmissiveRadiance
                  +reflectedLight.directSpecular+reflectedLight.indirectSpecular;
  }
  vec3 totalSpecular=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
  #include <opaque_fragment>
  float haze=vViewPosition.z*uFog.w;
  outgoingLight=mix(uFog.rgb,outgoingLight,exp(-haze*haze));
  outputColor=vec4(encode(max(outgoingLight,vec3(0.))),diffuseColor.a);
}
`
