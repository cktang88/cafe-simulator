import * as T from 'three'

// The opaque head includes the hair beneath the transparent cards. Locate
// the mass around the cranium once in the rig's neutral pose. The vertex
// weights then follow the skin with no lookup texture or new draw.
export function scalpWeight(head:T.SkinnedMesh,origin:T.Vector3,key:string){
  const p=head.geometry.getAttribute('position')
  const weights=new Uint8Array(p.count)
  const smooth=T.MathUtils.smoothstep
  if(key!=='guest3')for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)-origin.x)
    const y=p.getY(i)-origin.y
    const z=p.getZ(i)-origin.z
    const side=smooth(x,.042,.085)
    const nape=smooth(-z,.059,.122)
    const upper=smooth(y+side*.054+nape*.202,.017,.099)
    // Keep the ear and its shadow free of the specular hair lobe.
    const ear=(1-smooth(y,-.016,.02))*smooth(x,.053,.067)*(1-smooth(x,.079,.094))*
      smooth(-z,.027,.05)*(1-smooth(-z,.097,.116))
    weights[i]=Math.round(255*upper*(1-ear))
  }
  head.geometry.setAttribute('scalp',new T.Uint8BufferAttribute(weights,1,true))
}

// Approximate the two broad lobes along a bundle of hair. Modulate the
// reflection with local strand pigment, preserving the light and dark
// streaks in both the head texture and the fine strands along its edge.
export const hairLight=/* glsl */`
vec3 fiberLight(vec3 base,vec3 diffuse,vec3 spec,vec3 N,vec3 V,vec3 up){
  float tone=dot(base,vec3(.30,.57,.13));
  float pale=smoothstep(.032,.33,tone);
  float streak=clamp(sqrt(tone)*6.,.17,1.33);
  // The direction of a lock follows the scalp. Break up the glint at
  // changes of tone without introducing screen-space noise when walking.
  vec3 strand=up-N*dot(up,N);
  strand*=inversesqrt(max(.012,dot(strand,strand)));
  float delta=dot(strand,V)+.16*(streak-.46);
  float mainLobe=exp(-11.*(delta-.18)*(delta-.18));
  float secondary=exp(-7.*(delta+.34)*(delta+.34));
  float grazing=1.-clamp(dot(N,V),0.,1.);
  float shine=.23+.76*mainLobe+.38*secondary+.14*grazing;
  vec3 reflection=spec*mix(.45,.64,pale)*shine*(.23+1.24*streak);
  reflection*=vec3(.83,1.,1.23);
  float value=dot(diffuse,vec3(.30,.57,.13));
  vec3 fiber=diffuse*mix(1.5,.92,pale)/(1.+.26*value);
  fiber+=.064*sqrt(max(diffuse,vec3(0.)))*shine*vec3(.88,1.,1.27)*(1.-pale);
  return fiber+reflection/(1.+4.2*reflection);
}
`

