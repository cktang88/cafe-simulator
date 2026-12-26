// Smooth the diffuse terminator with a wider red lobe for thin skin.
// A linear wrap produces a hard, saturated red band in strong backlight.
// Use the same correction for physical lights and the lean WebGL path.
export const skinLight = /* glsl */`
vec3 skinWrap(float nDotL){
  float x=abs(nDotL);
  vec3 radius=vec3(.345,.218,.157);
  return .47*(sqrt(x*x+radius*radius)-x)*(1.-x*x);
}
`
