// The shared café HDR supplies skylight and room color. Add the nearby
// fixtures in model space so moving the camera reveals their reflection
// even when the real bulb or window is just off-screen. No extra render pass.
import { Vector4, type MeshStandardMaterial } from 'three'

const varyings = /* glsl */`
  varying vec3 vBarPoint;
  varying vec3 vBarNormal;
  varying vec3 vBarEye;
`

const windows = /* glsl */`
  // The shell extends 36 cm to either side on the two-group machine.
  // Other fixtures have a negative extent and skip the chamber pass.
  uniform vec4 barFrame;
  float groupDistance(float x) {
    float outer=abs(abs(x)-barFrame.y);
    return barFrame.x>.07?min(abs(x),outer):outer;
  }
  // A row of tall lights reflected across curved metal and glass, convolved
  // along the direction of the brush. Distances are measured in meters.
  float ribbon(float delta, float blur) {
    float x = delta / blur;
    return 1.0 / (1.0 + x*x);
  }
  float shopLight(vec3 P, vec3 R, float blur) {
    float x = R.x + P.x*.38;
    float f = .12 + .88*smoothstep(-.69,-.11,R.y);
    float side = ribbon(x+.76, .057 + blur)*1.1
               + ribbon(x+.49, .012 + blur)*2.3
               + ribbon(x+.18, .028 + blur)*1.6
               + ribbon(x-.43, .079 + blur)*1.3
               + ribbon(x-.63, .017 + blur)*2.8
               + ribbon(x-.84, .011 + blur)*1.2;
    return side * f * (.22 + .78*abs(R.z)) / (1.0 + 45.0*blur);
  }
`
const inspection = /* glsl */`
  vec3 P = vBarPoint;
  vec3 N = normalize(vBarNormal);
  vec3 E = normalize(vBarEye);
  vec3 R = reflect(-E, N);
  float brushVariation = 0.;
  #ifdef USE_ROUGHNESSMAP
    brushVariation = roughnessFactor / roughness - .75;
    R.x += brushVariation * .031;
  #endif
  float blur = roughnessFactor*roughnessFactor;
  float strips = shopLight(P, R, blur*.42);
`

const metalReflection = /* glsl */`
  float warmFalloff = 1.0 - .42*abs(R.y);
  vec3 F = diffuseColor.rgb;
  // Dark vertical mullions break up a broad, nearly uniform ceiling in
  // the environment map. A narrow room accent survives on polished edges.
  float frame = ribbon(R.x + P.x*.44 + .05, .11 + blur);
  outgoingLight *= vec3(.49,.35,.265) * (1.0 - .66*frame);
  outgoingLight += F * vec3(1.,.68,.42) * (.021 + strips*(.29+.7*strips)) * warmFalloff;
  if (abs(P.x)<.36 + barFrame.x && P.z>-.01 && P.z<.3 && P.y>.027 && P.y<.32) {
    // The warm LEDs in the brew chamber reflect in the rear wall
    // and drain cover. The brushed vertical face spreads their highlights.
    float hit = abs(P.x + R.x*(.121-P.z)*.78);
    float dist = min(abs(hit-barFrame.z),abs(hit-barFrame.w));
    float core = ribbon(dist,.008 + .012*blur);
    float glow = ribbon(dist,.032);
    vec3 led = vec3(1.,.48,.16);
    if (P.z<.008 && N.z>.6 && P.y>.078) {
      float band = ribbon(P.y+R.y*.058-.105,.012);
      float edge = ribbon(abs(P.x)-.324-barFrame.x,.015);
      float lamps = (.36 + 1.8*pow(P.y/.32,3.0))*(core+.26*glow);
      float head = ribbon(groupDistance(hit),.059) * smoothstep(.17,.30,P.y);
      float wand = ribbon(hit-.279-barFrame.x,.012) * smoothstep(.14,.20,P.y);
      outgoingLight *= .59 - .27*head - .21*wand;
      outgoingLight += F * led * (lamps + .28*band + .14*edge + .07);
      outgoingLight *= .48 - .11*head - .085*wand;
    } else if (P.y<.09 && P.y>.071 && N.y>.22) {
      outgoingLight *= .49;
      outgoingLight += F * led * (.27*core + .41*glow) * (1.-P.z);
    } else {
      outgoingLight += F*led*(.06+.21*core)*warmFalloff;
    }
  }
  outgoingLight *= 1.0 + brushVariation*.62;
`

const glassReflection = /* glsl */`
  float grazing = pow(clamp(1.0-abs(dot(N,E)),0.0,1.0),2.7);
  float glint = max(0.,strips-.14);
  diffuseColor.a = min(.96,diffuseColor.a + .77*grazing + max3(outgoingLight)*.073 + .143*glint);
  outgoingLight += reflectedLight.indirectSpecular * (1.0 - diffuseColor.a) * 3.1;
  outgoingLight += vec3(1.,.83,.65) * glint * .58;
`

const syrupReflection = /* glsl */`
  // Approximate colored absorption through a cylindrical bottle. The path
  // through the liquid becomes shorter and brighter toward its silhouette.
  float travel = pow(abs(dot(N,E)),.75);
  vec3 tint = pow(max(diffuseColor.rgb,vec3(.001)),vec3(.49+.94*travel));
  vec3 glow = tint * vec3(1.56,.96,.45) * (.34 + ribbon(N.x-.6,.32)*1.3);
  outgoingLight = outgoingLight*.23 + glow + vec3(1.,.79,.53)*.12*strips;
`

const enamelReflection = /* glsl */`
  float edge = 1.0-clamp(abs(dot(N,E)),0.,1.);
  outgoingLight += vec3(1.,.82,.59) * strips*(.012 + .095*edge);
`

const reflections = {steel:metalReflection, glass:glassReflection, syrup:syrupReflection, enamel:enamelReflection}
export function localReflections<T extends MeshStandardMaterial>(material:T,kind:keyof typeof reflections='steel') {
  const reflection = reflections[kind]
  material.onBeforeCompile = shader => {
    shader.uniforms.barFrame = {value:new Vector4(-1,0,0,0)}
    shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vBarPoint = position;
      vBarNormal = normal;
      vBarEye = (cameraPosition - (modelMatrix*vec4(position,1.)).xyz) * mat3(modelMatrix);
    `)
    shader.fragmentShader = varyings + shader.fragmentShader
      .replace('void main() {',windows+'\nvoid main() {')
      .replace('#include <opaque_fragment>',inspection + reflection + '\n#include <opaque_fragment>')
  }
  material.customProgramCacheKey = () => 'bar-'+kind
  return material
}
