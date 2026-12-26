// Estimate the edge tangent from the four bilinear half-texel samples.
// Apply this to the static HDR plate before bloom and contact shading.
// The cache keeps this work out of every subsequent cast-only frame.
export const edgeLight=/* glsl */`
uniform float edgeMix;
float edgeLuma(vec3 c){
  float l=dot(c,vec3(.26,.65,.09));
  return l/(l+.29);
}
vec3 resolveEdge(vec3 center,vec2 p,vec2 stride,float blur){
  float intensity=edgeMix*(1.-smoothstep(.88,2.4,blur));
  if(intensity<=.0)return center;
  vec2 halfStep=.63*stride;
  float a=edgeLuma(textureLod(src,p-halfStep,0.).rgb);
  float b=edgeLuma(textureLod(src,p+vec2(halfStep.x,-halfStep.y),0.).rgb);
  float c=edgeLuma(textureLod(src,p+vec2(-halfStep.x,halfStep.y),0.).rgb);
  float d=edgeLuma(textureLod(src,p+halfStep,0.).rgb);
  float l=edgeLuma(center);
  float lo=min(min(a,b),min(c,d)),hi=max(max(a,b),max(c,d));
  float contrast=max(l,hi)-min(l,lo);
  if(contrast<.056)return center;
  vec2 tangent=vec2(c+d-a-b,a+c-b-d);
  float magnitude=length(tangent);
  float strength=smoothstep(.064,.258,contrast);
  float turn=abs(l-(a+b+c+d)*.25);
  float directionalWeight=smoothstep(.12,.82,magnitude/contrast);
  tangent/=max(.035,magnitude);
  // Shorter tangent steps retain ink and the fine inner edges of a rim.
  // Pull the samples apart for long diagonals on the floor.
  float slant=abs(tangent.x*tangent.y);
  vec2 stepPx=stride*(.48+smoothstep(.18,1.,magnitude)*(.63+.23*slant))*tangent;
  vec3 back=textureLod(src,p-stepPx,0.).rgb;
  vec3 front=textureLod(src,p+stepPx,0.).rgb;
  vec3 across=.5*(front+back);
  float drift=abs(edgeLuma(across)-l)/contrast;
  float span=1.-smoothstep(.26,1.,drift);
  float alias=smoothstep(.035,.335,turn/contrast);
  float amount=intensity*strength*directionalWeight*(.355+.605*alias)*(.42+.58*span);
  // Subpixel specular glints can be much brighter than the wall behind.
  // Bound their influence using the perceived contrast across this edge.
  vec3 limited=min(across,(center+.19)*2.8);
  return mix(center,limited,amount);
}
`

