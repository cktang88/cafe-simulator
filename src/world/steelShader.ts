// PMREM mips 1 through 4 of the two espresso station captures. The room
// uses the actual station orientation, with the barista facing down -Z.
export const steelShader=/* glsl */`
uniform samplerCube counterLight;
uniform samplerCube groupLight;
uniform float counterNight;
uniform float counterMix;
uniform vec4 shotCup;
uniform vec4 shotShape;
uniform vec4 shotDetail;
uniform vec3 shotGlaze;
vec3 projectBar(vec3 p,vec3 ray,vec3 lo,vec3 hi,float bias){
  vec3 signRay=step(vec3(0.),ray);
  vec3 inv=(2.*signRay-1.)/max(abs(ray),vec3(.0001));
  vec3 d=(mix(lo,hi,signRay)-p)*inv;
  return p+ray*max(bias,min(d.x,min(d.y,d.z)));
}
vec3 localMetal(vec3 p,vec3 n,vec3 ray,float roughness,vec3 tint,vec3 original){
  float edge=.343+barFrame.x;
  float inner=(1.-smoothstep(edge-.013,edge+.005,abs(p.x)))*smoothstep(-.009,.003,p.z)
             *(1.-smoothstep(.292,.328,p.y))*smoothstep(.054,.078,p.y);
  vec3 hit=projectBar(p,ray,vec3(-3.43,.003,-8.),vec3(6.57,2.83,4.17),.03);
  vec3 lookup=hit-vec3(0.,.276,.278);
  float lod=clamp(5.*roughness*(2.-roughness)-1.,.0,3.);
  vec3 room=textureLod(counterLight,lookup,lod).rgb;
  vec3 light=room;
  // The splash panel sits 4 mm behind the machine axis. Reproject from
  // the chamber origin for rays that hit the basin, hood or end plates.
  if(inner>.0){
    vec3 nearHit=projectBar(p,ray,vec3(-edge,.079,-.004),vec3(edge,.319,.43),.014);
    vec3 chamber=textureLod(groupLight,nearHit-vec3(0.,.191,.115),lod).rgb;
    float open=smoothstep(.21,.39,nearHit.z)*(1.-smoothstep(.292,.32,nearHit.y));
    light=mix(room,mix(chamber,room,open),inner);
  }
  light*=mix(vec3(.99,1.,1.014),vec3(.46,.319,.217),counterNight);
  float back=step(-.01,p.z)*step(p.z,.008)*step(.081,p.y)*step(p.y,.315)*step(.5,n.z)
            *step(abs(p.x),edge-.007);
  // Look along the reflected ray for the vessel under the active group.
  // A widening footprint gives the brushed panel a soft silhouette.
  if(shotCup.w>0.&&abs(p.x)<edge+.05&&p.y<.38){
    vec3 v=shotCup.xyz-p;
    float t=dot(v.xz,ray.xz)/max(.0001,dot(ray.xz,ray.xz));
    vec3 q=ray*t-v;
    float h=clamp(q.y/shotCup.w,0.,1.);
    float r=mix(shotShape.x,shotShape.y,h*(1.+shotShape.z*(1.-h)));
    float blur=.0018+max(.0,t)*(.026+roughness*roughness*.49);
    float sdf=max(length(q.xz)-r,max(-q.y,q.y-shotCup.w));
    float cup=(1.-smoothstep(-blur,blur,sdf))*smoothstep(.003,.018,t);
    float shade=.115+.34*h+.212*(1.-smoothstep(.0,r,length(q.xz)));
    if(shotDetail.y>.0){
      // Project onto the handle's local plane, using the serving rotation.
      vec2 side=vec2(-shotDetail.w,shotDetail.z);
      float along=dot(ray.xz,side);
      float arm=dot(v.xz,side)/(abs(along)<.004?.004:along);
      vec3 reach=arm*ray-v;
      vec2 hC=vec2(shotShape.y+.275*shotDetail.y,.593*shotCup.w);
      vec2 radii=vec2(.68*shotDetail.y,.236*shotCup.w);
      vec2 delta=(vec2(dot(reach.xz,shotDetail.zw),reach.y)-hC)/radii;
      float hoop=abs(length(delta)-1.)*radii.x;
      float band=.004+.057*(shotDetail.y-.013);
      float armBlur=.0019+roughness*roughness*max(arm,.0)*.49;
      float handle=(1.-smoothstep(band-armBlur,band+armBlur,hoop))*smoothstep(.001,.025,arm);
      float opacity=clamp(band/armBlur,.0,1.);
      cup=max(cup,handle*opacity);
    }
    if(shotDetail.x>.0){
      float dish=shotDetail.x;
      // A thin rolled lip at the outer edge widens the reflection.
      float foot=abs(q.y-dish*.172)-.067*dish;
      float edge=max(foot,length(q.xz)-dish);
      float rim=(1.-smoothstep(-blur,blur,edge))*smoothstep(.003,.02,t);
      shade=mix(shade,.42,rim*(1.-cup));
      cup=max(cup,rim);
    }
    float lip=smoothstep(.87,1.,h);
    light=mix(light,shotGlaze*(shade+.16*lip),cup*shotShape.w);
  }
  // Keep the narrow chamber LEDs, brushing and direct highlights.
  float shine=smoothstep(.21,.78,dot(original,vec3(.36,.54,.1)));
  float blend=mix(.44+.22*smoothstep(.12,.38,roughness),.47,back)*(1.-.74*shine);
  vec3 film=light/(1.+.31*light);
  vec3 reflected=tint*vec3(.85,1.05,1.23)*(film*1.74+min(light,vec3(5.))*.16);
  vec3 steel=mix(original,reflected,blend);
  // The downlights are under the hood. Let their overlapping pools
  // reach the actual slats and bevels, with the saucer blocking the light.
  if(inner>.01&&p.y<.083&&p.z<.272&&n.y>.02){
    vec2 d=vec2(abs(p.x),p.z-.121);
    vec2 left=vec2(d.x-barFrame.z,d.y);
    vec2 right=vec2(d.x-barFrame.w,d.y);
    float pool=exp(-85.*dot(left,left));
    if(barFrame.z!=barFrame.w)pool+=exp(-85.*dot(right,right));
    float direct=n.y*n.y;
    float shine=pow(max(0.,dot(ray,normalize(vec3(.03,-.2,-1.)))),16.);
    float brush=clamp(1.23-roughness*1.9,.57,1.18);
    if(shotCup.w>.0){
      float radius=max(shotDetail.x,.84*shotShape.x);
      float gap=distance(p.xz,shotCup.xz)-radius;
      pool*=smoothstep(-.003,.024,gap);
      steel*=.55+.45*smoothstep(-.007,.04,gap);
    }
    steel+=inner*tint*vec3(1.,.87,.66)*pool*(.035+.8*direct+.21*shine)*brush;
  }else if(back>.0){
    float shelf=exp(-27.*(p.y-.08));
    steel+=tint*vec3(.68,.51,.33)*shelf*smoothstep(.0,.12,edge-abs(p.x));
  }else if(inner>.5&&groupDistance(p.x)<.04&&p.y>.205&&p.y<.26&&p.z>.106&&p.z<.15){
    // Thin silver rim on the underside of the split spout.
    float lip=smoothstep(.39,.98,-n.y);
    float stripe=exp(-84.*pow(abs(abs(ray.x)-.83),2.));
    steel+=tint*vec3(1.,.93,.81)*(.06+.94*stripe+.28*lip);
  }
  return mix(original,steel,counterMix);
}
`
