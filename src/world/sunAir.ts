import * as T from 'three'

// Only the stationary room needs a new light integral. The architectural
// depth comparison already includes the window frames, trees and fittings.
export function sunlightInAir(){
  const target=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  target.texture.name='Sun through the windows'
  const airShadows={value:null as T.DepthTexture|null}
  const airTransform={value:new T.Matrix4()}
  const sunRay={value:new T.Vector3()}
  const sunScatter={value:new T.Color(0)}
  const airDensity={value:1}
  const sunPaths={value:target.texture}
  function update(width:number,height:number,sun?:T.DirectionalLight){
    const walls=sun?.shadow.map?.depthTexture
    if(!sun||!walls?.compareFunction||sun.intensity<.1){
      sunScatter.value.set(0)
      airShadows.value=null
      return false
    }
    target.setSize(Math.ceil(width/4),Math.ceil(height/4))
    airShadows.value=walls
    airTransform.value.copy(sun.shadow.matrix)
    sunRay.value.subVectors(sun.position,sun.target.position).normalize()
    sunScatter.value.copy(sun.color).multiplyScalar(sun.intensity*.0046)
    return true
  }
  return {update,target,uniforms:{airShadows,airTransform,sunRay,sunScatter,airDensity,sunPaths}}
}

const airRange=/* glsl */`
float pathLimit(vec3 ray){
  // Only integrate fog to the two shopfront planes. Street air already
  // has its own atmospheric model. Floor and ceiling end shorter rays.
  vec3 nearWall=vec3(-5.04,0.,-8.04);
  vec3 farWall=vec3(5.04,4.2,4.62);
  vec3 t=max((farWall-eye)*sign(ray),(nearWall-eye)*sign(ray))/max(abs(ray),vec3(.0001));
  vec3 distanceToWall=mix(vec3(18.),t,step(vec3(.0001),abs(ray)));
  return clamp(min(distanceToWall.x,min(distanceToWall.y,distanceToWall.z)),.005,18.);
}
`

// Each RGBA channel stores one fourth of the light integral, starting
// at the eye. Do not downsample camera depth. Partial integration at the
// final pixel keeps lettering and silhouettes crisp against bright air.
export const airSlices=airRange+/* glsl */`
uniform highp sampler2DShadow airShadows;
uniform mat4 airTransform;
void main(){
  vec3 ray=normalize(worldAt(vUv,.9)-eye);
  vec3 start=(airTransform*vec4(eye,1.)).xyz;
  vec3 span=(airTransform*vec4(ray*pathLimit(ray),0.)).xyz;
  #ifdef SOFTWARE_OPTICS
    const int samples=10;
  #else
    const int samples=16;
  #endif
  float offset=noise(gl_FragCoord.yx);
  vec4 lit=vec4(0.);
  for(int i=0;i<samples;i++){
    vec3 p=start+span*((float(i)+offset)*(.25/float(samples)));
    lit+=vec4(texture(airShadows,p),texture(airShadows,p+span*.25),
              texture(airShadows,p+span*.5),texture(airShadows,p+span*.75));
  }
  gl_FragColor=lit/float(samples);
}
`

export const sunAir=airRange+/* glsl */`
uniform sampler2D sunPaths;
uniform vec3 sunRay;
uniform vec3 sunScatter;
uniform float airDensity;

vec3 throughAir(vec3 color,vec3 point,vec2 uv){
  if(sunScatter.r<.001||airDensity<.001||pastWall(eye)>.0)return color;
  vec3 v=point-eye;
  float range=length(v);
  vec3 ray=v/max(.001,range);
  float limit=pathLimit(ray);
  float distanceIn=min(range,limit);
  float path=distanceIn*airDensity;
  vec4 weight=clamp(vec4(4.*distanceIn/limit)-vec4(0.,1.,2.,3.),0.,1.);
  vec2 halfStep=.53/vec2(textureSize(sunPaths,0));
  vec4 integral=texture2D(sunPaths,uv+halfStep)+texture2D(sunPaths,uv-halfStep)
               +texture2D(sunPaths,uv+vec2(halfStep.x,-halfStep.y))
               +texture2D(sunPaths,uv-vec2(halfStep.x,-halfStep.y));
  float lit=dot(weight,integral)*.0625*limit;
  // Henyey-Greenstein for mild forward scattering. Units are metres.
  const float g=.39;
  float h=1.+g*g-2.*g*dot(ray,sunRay);
  float phase=.07957747*(1.-g*g)/(h*sqrt(h));
  vec3 scattered=sunScatter*(phase*lit*airDensity);
  return color*exp(-.0048*path)+scattered;
}
`
