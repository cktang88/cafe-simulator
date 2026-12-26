static float ribbon(float x,float width){
  return 1/(1+square(x/width));
}
static float opening(float x,float w,float s){
  return w/((w+s)*(1+square(square(x/(w+s)))));
}
static float shopSky(V3 p,V3 r,float blur){
  float front=maxf(.052f,-r.z),d=(8+p.z)/front;
  float x=__builtin_fabsf(p.x+d*r.x);
  float spread=.072f+d*blur;
  float windows=opening(x,1,spread)+opening(x-2.9f,1.13f,spread);
  float facing=windows*opening(p.y+d*r.y-2.18f,1.38f,spread);
  float side=maxf(.052f,r.x);
  d=(5-p.x)/side;
  float z=p.z+d*r.z;
  float jamb=minf(3,maxf(0,__builtin_floorf((z+6.49f)/3.08f+.5f)))*3.08f-6.49f;
  spread=.093f+d*blur;
  float right=opening(z-jamb,1.21f,spread)*opening(p.y+d*r.y-2.18f,1.38f,spread);
  return facing*smooth(.07f,.48f,front)+right*smooth(.07f,.48f,side);
}
static V3 lamp(int i){
  if(i<6)return (V3){i<3?-2.66f:2.66f,2.63f+.06f*(i%3==1)+env->fixture.x,-2.12f-2.19f*(i%3)};
  return (V3){i==6?-2.52f:i==7?-.61f:1.29f,2.32f+env->fixture.x,-.18f};
}
static float reflections(V3 p,V3 r,float blur){
  float glow=0;
  for(int i=0;i<9;i++){
    V3 delta=sub(lamp(i),p);
    float reach=dot(delta,r);
    if(reach<=0)continue;
    V3 miss=sub(delta,scale(r,reach));
    float radius=(i<6?.155f:.114f)*env->fixture.w;
    float width=radius+.017f+reach*blur;
    float d2=dot(miss,miss)/(width*width);
    glow+=square(radius/width)/(1+square(d2));
  }
  return glow*env->fixture.z;
}
// Mirror the WebGL wax shader on tables and floors. The lower-resolution
// walking pass integrates the sash bars into a uniform transmission term.
static float band(float x,float w,float spread){
  return smooth(-spread,spread,x+w)-smooth(-spread,spread,x-w);
}
static V3 varnish(V3 result,V3 p,V3 v,V3 n,float rough,const Material *m){
  if(n.y<=.52f)return result;
  V3 surface=normal(lerp((V3){0,1,0},n,.425f));
  float facing=sat(dot(v,surface)),edge=1-facing,fresnel=square(square(edge))*edge;
  V3 r=sub(scale(surface,2*facing),v);
  float cone=.018f+.87f*square(rough);
  float front=(8+p.z)/maxf(.001f,-r.z),side=(5-p.x)/maxf(.001f,r.x);
  float d=minf(front,side);
  float glaze=m->radius*smooth(.52f,.935f,n.y)*(1-.84f*smooth(.27f,.994f,rough));
  if(d<15.5f&&r.y>-.035f){
    V3 hit=add(p,scale(r,d));
    float spread=minf(3.75f,.023f+d*cone),door=0,along,span;
    if(front<side){
      float x=__builtin_fabsf(hit.x);
      door=.81f*band(x-.482f,.368f,spread)*band(hit.y-1.48f,1.168f,spread);
      door*=1-.86f*band(hit.y-1.87f,.034f,spread);
      span=1.16f;along=x-2.9f;
    }else{
      float bay=minf(3,maxf(0,__builtin_floorf((hit.z+6.49f)/3.08f+.5f)));
      span=1.23f;along=hit.z-3.08f*bay+6.49f;
    }
    float rise=span*m->pigment.x;
    float top=3.591f-rise*(1-__builtin_sqrtf(maxf(0,1-square(along/span))));
    float aperture=band(along,span-.095f,spread)*band(hit.y-.5f*(.78f+top),.5f*(top-.78f),spread);
    aperture*=1-m->pigment.z*band(hit.y-.78f-.5f*m->level,.5f*m->level,spread);
    aperture*=(1-.01615f*m->pigment.y/span)*(1-.86f*band(hit.y-3.599f+rise,.068f,spread));
    float mask=(door+aperture)*(1-smooth(10.2f,15.5f,d))*smooth(-.035f,.12f,r.y);
    V3 tint=add((V3){.045f,.067f,.104f},scale(env->key,.061f));
    tint=add(tint,scale((V3){.27f,.35f,.48f},smooth(.02f,.66f,env->key.y)));
    result=add(result,scale(tint,glaze*mask*(.094f+.75f*fresnel)));
  }
  return add(result,scale(env->lampTint,glaze*reflections(p,r,cone)*(.60f+.82f*fresnel)));
}
static V3 special(V3 result,V3 color,V3 p,V3 v,V3 n,float rough,u32 flags,float *alpha){
  float facing=sat(dot(v,n));
  if(flags&64){
    float daylight=.17f+.83f*sat(env->key.y*.167f);
    float factor=.75f+.25f*n.y;
    float skyView=smooth(.9f,6.35f,env->key.y)*factor;
    V3 fill=add((V3){.52f,.67f,.88f},scale((V3){1.13f,1.16f,1.22f},skyView));
    V3 sky=add((V3){.013f,.016f,.021f},scale(mul(color,fill),factor));
    return add(result,scale(sky,daylight));
  }
  if(flags&128){
    float through=sat(-dot(n,env->sun));
    return add(result,mul(color,scale(add(white,scale(env->key,through)),.15f)));
  }
  V3 r=sub(scale(n,2*facing),v);
  float edge=1-facing,blur=rough*rough;
  if(flags&32){
    float sky=shopSky(p,r,blur*.71f);
    float grazing=square(square(edge))*edge;
    V3 tint=add((V3){.18f,.20f,.26f},scale(env->key,.142f));
    float glow=reflections(p,r,blur*.95f);
    result=add(result,scale(env->lampTint,glow*(.31f+1.49f*grazing)));
    result=add(result,scale(tint,sky*(.076f+1.08f*grazing)));
    float clear=smooth(.7f,6.75f,env->key.y);
    if(clear>0){
      V3 rising=normal((V3){r.x,r.y*.538f,r.z});
      float broad=shopSky(p,rising,.029f+.354f*blur);
      float glint=(.072f*sky+.185f*broad)*(.338f+1.55f*grazing);
      result=add(result,scale((V3){.694f,.84f,.977f},clear*glint));
    }
    return result;
  }
  if(flags&8){
    float f=square(square(edge));
    *alpha+=.45f*f;
    result=lerp(result,(V3){.73f,.79f,.78f},f*.39f);
    if(r.y>-.035f||p.y>1.56f){
      float evening=1-smooth(0,3.7f,env->key.x);
      float strength=minf(1,smooth(-.035f,.014f,r.y)+smooth(1.56f,1.84f,p.y));
      float glow=reflections(p,r,.014f);
      result=add(result,scale(env->lampTint,glow*strength*(1.18f+4.39f*evening)));
    }
    return result;
  }
  if(flags&3840){
    float local=p.z<2?p.x+1.57f:.14f-p.x;
    float rx=p.z<2?r.x:-r.x;
    float x=rx+local*.38f,b=blur*.42f;
    float a=ribbon(x+.76f,.057f+b)*1.1f+ribbon(x+.49f,.012f+b)*2.3f+
      ribbon(x+.18f,.028f+b)*1.6f+ribbon(x-.43f,.079f+b)*1.3f+
      ribbon(x-.63f,.017f+b)*2.8f+ribbon(x-.84f,.011f+b)*1.2f;
    float strips=a*(.12f+.88f*smooth(-.69f,-.11f,r.y))*(.22f+.78f*__builtin_fabsf(r.z))/(1+45*b);
    if(flags&256){
      float frame=ribbon(rx+local*.44f+.05f,.11f+blur);
      result=scale(mul(result,(V3){.49f,.35f,.265f}),1-.66f*frame);
      float k=(.021f+strips*(.29f+.7f*strips))*(1-.42f*__builtin_fabsf(r.y));
      result=add(result,scale(mul(color,(V3){1,.68f,.42f}),k));
    }
    if(flags&512)result=add(result,scale((V3){1,.82f,.59f},strips*(.012f+.095f*edge)));
    if(flags&1024){
      float glint=maxf(0,strips-.14f);
      *alpha=minf(.96f,*alpha+.77f*edge*edge*edge+maxf(result.x,maxf(result.y,result.z))*.073f+.143f*glint);
      result=add(result,scale((V3){1,.83f,.65f},glint*.58f));
    }
  }
  return result;
}
static V3 emission(V3 base,V3 emission,float facing,float height,u32 flags){
  if(flags&4)return mul(base,emission);
  if(!(flags&16))return emission;
  float core=square(facing);
  float collar=1-.48f*smooth(.47f,.99f,height);
  float opal=collar*(.3f+.4f*facing+.77f*core-.147f*height);
  V3 tint=lerp((V3){1,.73f,.54f},(V3){1,.998f,1.08f},core);
  return scale(mul(tint,emission),opal);
}

// The GLB shares one diffuse atlas between hands, collars, trousers and
// jackets. Apply dye in linear space only to the same cut panels as WebGL.
static V3 garment(const Material *m,V3 color,float panel){
  float ink=dot(color,(V3){.3f,.59f,.11f});
  if(m->flags&4096){
    float fabric=panel*(m->level<.16f?1-smooth(.13f,.37f,ink):1);
    return lerp(color,scale(m->pigment,minf(2.35f,ink/m->level)),.92f*fabric);
  }
  V3 warp=scale(m->pigment,minf(1.45f,ink*8.2f));
  V3 pale=scale((V3){1.07f,1.015f,.91f},ink);
  return lerp(color,lerp(warp,pale,smooth(.17f,.5f,ink)),.82f);
}
static float complexion(V3 *color,float *rough,float panel){
  float r=maxf(.02f,color->x);
  float skin=smooth(.13f,.34f,(color->x-color->y)/r)*smooth(.012f,.067f,color->x)*
             smooth(.09f,.29f,color->y/r)*(1-panel);
  *color=mul(*color,lerp(white,(V3){.81f,.965f,1.32f},skin));
  *rough=.86f+skin*(minf(.67f,maxf(.456f,*rough))-.86f);
  return skin;
}
static V3 softSkin(V3 radiance,V3 tint,V3 n,V3 v,float shade,float strength){
  float x=__builtin_fabsf(dot(n,env->sun));
  V3 radius={.345f,.218f,.157f};
  V3 wrap={__builtin_sqrtf(x*x+square(radius.x))-x,__builtin_sqrtf(x*x+square(radius.y))-x,
    __builtin_sqrtf(x*x+square(radius.z))-x};
  V3 soft=add(radiance,scale(mul(wrap,mul(tint,env->key)),.47f*(1-x*x)*.31831f*shade));
  float light=maxf(0,dot(soft,(V3){.299f,.587f,.114f})),grazing=1-sat(dot(n,v));
  soft=scale(lerp(soft,scale(white,light),.143f),1/(1+.29f*smooth(.24f,1.1f,light)));
  soft=add(soft,scale((V3){.095f,.083f,.076f},__builtin_sqrtf(light)*grazing*grazing*grazing));
  return lerp(radiance,soft,strength);
}

static float lantern(V3 p,float x,float z){
  float d=square(p.x-x)+square(p.z-z),fall=2.98f-p.y,cone=1-smooth(0,7.5f,d);
  return cone*cone*(.26f+.74f*sat(.52f*fall))*smooth(0,.34f,fall);
}
static V3 root(V3 c){
  return (V3){__builtin_sqrtf(maxf(0,c.x)),__builtin_sqrtf(maxf(0,c.y)),__builtin_sqrtf(maxf(0,c.z))};
}
// Match the local pools in pendantLight.ts and liveLight.ts. The depth
// buffer is not needed here because samples already have a surface normal.
static float diningLight(V3 p,V3 n){
  float row=minf(2,maxf(0,(-p.z-2.12f)/2.19f));
  float weight=smooth(.24f,.76f,frac(row));
  float k=__builtin_floorf(row)+weight;
  V3 v={(p.x<0?-2.66f:2.66f)-p.x,2.69f-.06f*__builtin_fabsf(k-1)+env->fixture.x-p.y,
        -2.12f-2.19f*k-p.z};
  float lateral=square(v.x)+square(v.z)+square(2.19f)*weight*(1-weight);
  float opal=smooth(.74f,1.26f,env->fixture.y);
  float radius=minf(2.56f,maxf(.26f,.18f*env->fixture.w+.68f*v.y*env->fixture.y+.55f*opal));
  if(lateral>=square(radius)||v.y<=.035f)return 0;
  float d2=lateral+square(v.y),incidence=dot(v,n)/__builtin_sqrtf(d2);
  float facing=maxf(0,.13f*opal+(1-.13f*opal)*incidence);
  float beam=1-smooth(.04f,square(radius),lateral);
  float clearance=.34f+.66f*smooth(.035f,.68f,p.y);
  return beam*facing*clearance*smooth(.035f,.51f,v.y)/(1+.32f*d2);
}
static float barLight(V3 p,V3 n,int moving){
  float x=p.x< -1.565f?-2.52f:p.x<.34f?-.61f:1.29f;
  float extra=0,radius;
  if(moving){
    float first=p.x<-.61f?-2.52f:-.61f,pitch=p.x<-.61f?1.91f:1.90f;
    float weight=smooth(.29f,.71f,(p.x-first)/pitch);
    x=first+pitch*weight;
    extra=2.8f*weight*(1-weight);
  }
  V3 v={x-p.x,2.32f+env->fixture.x-p.y,-.18f-p.z};
  if(v.y<=.02f)return 0;
  if(moving)radius=minf(1.78f,.38f+.35f*env->fixture.w+
    .95f*env->fixture.y*minf(1.12f,maxf(.66f,.5f+.51f*v.y)));
  else radius=minf(.945f,.16f*env->fixture.w+.473f*v.y*env->fixture.y);
  float radial=square(v.x)+square(v.z)+extra;
  if(radial>=square(radius))return 0;
  float d2=dot(v,v),incidence=dot(v,n)/__builtin_sqrtf(d2);
  if(moving)return (1-smooth(.12f,square(radius),radial))*maxf(0,.23f+.77f*incidence)
        *smooth(.02f,.48f,v.y)/(.54f+d2+extra);
  return .92f*(1-smooth(.014f,1,radial/square(radius)))*maxf(0,incidence)
        *smooth(.08f,.55f,v.y)/(1+.32f*d2);
}
static float stripWash(float level,float depth,float first,float pitch,float tiers){
  float i=minf(tiers-1,maxf(0,__builtin_ceilf((level-first)/pitch)));
  float below=first+i*pitch-level,reach=maxf(.08f,depth);
  float profile=reach/(.18f+square(reach)+square(below));
  float under=smooth(.006f,.115f,below)*(1-smooth(.36f,i<.5f?.823f:.61f,below));
  return under*profile*(1-smooth(.25f,.56f,__builtin_fabsf(depth)));
}
static float taskWash(V3 p,V3 n,V3 c){
  float wash=0,x=__builtin_fabsf(p.x),up=maxf(0,n.y);
  if(p.z>3.365f){
    float shelf=1-smooth(1.02f,1.32f,__builtin_fabsf(x-2.94f));
    wash=1.21f*shelf*stripWash(p.y,p.z-3.976f,1.553f,.49f,3);
    float sink=1-smooth(.032f,.23f,__builtin_fabsf(p.y-.948f));
    wash+=.45f*shelf*sink*up*(1-smooth(.2f,.48f,__builtin_fabsf(p.z-3.976f)));
    float board=(1-smooth(1.08f,1.59f,x))*smooth(4.02f,4.142f,p.z);
    float beam=smooth(1.12f,1.82f,p.y)*(1-smooth(2.83f,3.128f,p.y));
    float spot=1-smooth(.18f,.71f,__builtin_fabsf(x-.634f));
    float pigment=dot(c,(V3){.5f,.4f,.1f});
    float reflectance=.34f+1.41f*smooth(.014f,.104f,pigment);
    wash+=reflectance*board*beam*(.68f+.38f*spot*smooth(1.46f,2.72f,p.y));
    float work=(1-smooth(.9f,1.72f,x))*(1-smooth(.24f,.5f,__builtin_fabsf(p.z-3.83f)));
    wash+=work*(1-smooth(.96f,1.59f,p.y))*(.12f+.31f*up);
  }else if(__builtin_fabsf(p.z+.022f)<.59f&&__builtin_fabsf(p.x-1.755f)<.93f){
    float tray=1-smooth(.48f,.74f,__builtin_fabsf(p.x-1.755f));
    float front=1-smooth(.27f,.53f,__builtin_fabsf(p.z+.022f));
    float tiers=smooth(.97f,1.19f,p.y)*(1-smooth(1.55f,1.68f,p.y));
    wash+=.94f*tray*front*tiers*(.73f+.27f*up);
  }else if(p.x< -4.03f&&__builtin_fabsf(p.z-.19f)<1.95f){
    float shelf=1-smooth(1.45f,1.8f,__builtin_fabsf(p.z-.19f));
    wash+=1.21f*shelf*stripWash(p.y,-4.546f-p.x,1.248f,.536f,4);
  }
  return wash*(.31f+.69f*smooth(-.76f,.12f,n.y))*env->taskLight;
}
static float worktop(V3 p,V3 n){
  float side=p.z>2?1:-1,depth=p.z>2?3.83f:.17f;
  float band=1-smooth(.53f,1.64f,__builtin_fabsf(p.z-depth));
  float width=1-smooth(2.32f,3.72f,__builtin_fabsf(p.x));
  float face=maxf(0,.33f+.67f*(-.47f*n.y+.88f*side*n.z));
  float height=smooth(.86f,1.15f,p.y)*(1-smooth(1.58f,2.04f,p.y));
  return .86f*env->taskLight*width*band*height*face*smooth(.12f,.53f,p.z);
}
static V3 roomLight(V3 c,V3 p,V3 n,int moving){
  if(p.z< -8.03f||p.z>4.31f||__builtin_fabsf(p.x)>5||p.y>3.24f||env->fixture.z<=0)return c;
  float strength=moving?.372f*maxf(env->night,.31f*env->cloud):.43f*(.25f+.33f*env->cloud+1.85f*env->night);
  if(strength<=0)return c;
  float flux=0;
  if(p.z<.46f&&p.y<2.84f)flux+=(moving?3.28f:1.71f)*diningLight(p,n);
  if(p.z> -1.96f&&p.z<1.6f&&p.y<2.84f)flux+=barLight(p,n,moving);
  if(moving&&p.z>.12f)flux+=worktop(p,n);
  flux*=env->fixture.z;
  if(!moving&&p.y>.764f&&env->taskLight>0)flux+=taskWash(p,n,c)*(.42f+env->night*.21f);
  if(flux<=0)return c;
  float limit=moving?.74f:.76f;
  V3 bounded={minf(limit,c.x),minf(limit,c.y),minf(limit,c.z)};
  return add(c,scale(mul(root(bounded),env->lampTint),flux*strength));
}
// Same curb posts and door lights as weather.ts, sampled only at night.
static V3 nightLights(V3 c,V3 p){
  V3 amber={1,.519f,.218f},lighting=c;
  if(p.y<3.3f){
    float glow=lantern(p,-1.64f,-16.52f)+lantern(p,14.55f,-5.76f)+lantern(p,7.45f,-.68f)+lantern(p,5.437f,-10.37f);
    if(glow>0){
      V3 bounded={sat(c.x),sat(c.y),sat(c.z)};
      lighting=add(c,mul(amber,scale(add(scale(white,.029f),scale(root(bounded),.39f)),glow)));
    }
  }
  if(p.z>-10.2f&&p.z<-8.04f&&__builtin_fabsf(p.x)<3.23f&&p.y<3.5f){
    V3 d={__builtin_fabsf(p.x)-1.38f,p.y-2.161f,p.z+8.621f};
    float beam=.32f+1.34f/(.29f+dot(d,d));
    float glow=beam*(1-smooth(.44f,1.88f,__builtin_fabsf(d.x)))*(1-smooth(.15f,1.44f,__builtin_fabsf(d.z)));
    lighting=add(lighting,mul(amber,scale(add(scale(white,.007f),scale(root(lighting),.32f)),glow)));
  }
  if(p.y>3.61f&&p.y<4.45f&&((__builtin_fabsf(p.z+8.4f)<.29f&&__builtin_fabsf(p.x)<5.3f)
      ||(__builtin_fabsf(p.x-5.4f)<.29f&&__builtin_fabsf(p.z+1.85f)<6.44f))){
    float band=1-smooth(.18f,.407f,__builtin_fabsf(p.y-4.035f));
    lighting=add(lighting,scale(add(scale(white,.004f),mul(root(lighting),(V3){1.44f,.986f,.547f})),band));
  }
  return lerp(c,lighting,env->night);
}

static float backBulb(V3 p,V3 r,V3 at,float size,float rough){
  V3 delta=sub(at,p);
  float t=dot(delta,r);
  if(t<=0)return 0;
  float w=size+rough*__builtin_sqrtf(dot(delta,delta));
  V3 miss=sub(delta,scale(r,t));
  return smooth(0,.35f,t)*size*w/(dot(miss,miss)+w*w);
}
static float span(float x,float a,float b,float blur){
  return smooth(a-blur,a+blur,x)*(1-smooth(b-blur,b+blur,x));
}
// Window jambs and the two workroom lights provide the missing near
// reflections on cooler glass, glazed bowls and brushed stainless steel.
static V3 workroom(V3 result,V3 color,V3 p,V3 v,V3 n,float rough,float metal,const Material *m,float *alpha){
  const u32 flag=m->flags>>17,kind=flag&7;
  const float eye=sat(dot(n,v)),edge=square(1-eye)*(1-eye);
  const V3 r=sub(scale(n,2*eye),v);
  float blur=maxf(.012f,rough*rough),glass=0;
  if(r.x>.07f){
    float distance=(2.54f-p.x)/r.x,w=.017f+distance*blur;
    float z=p.z+distance*r.z,y=p.y+distance*r.y;
    float arch=2.56f+.72f*__builtin_sqrtf(sat(1-square((z+1.03f)/1.27f)));
    float rear=span(z,-2.3f,.24f,w)*span(y,1.04f,arch,w);
    float prep=span(z,.887f,2.399f,w)*span(y,1.04f,3.146f,w);
    float frame=minf(__builtin_fabsf(frac((z+2.3f)/.3175f+.5f)-.5f),__builtin_fabsf(frac((y-1.04f)/.38f+.5f)-.5f));
    glass=sat(rear+prep)*smooth(.07f,.38f,r.x)*(1-.77f*ribbon(frame,.048f)/(1+6*w));
  }
  float bulb=flag&8?
    backBulb(p,r,(V3){-1.108f,m->level,-1.007f},m->radius,blur)+backBulb(p,r,(V3){1.108f,m->level,-1.007f},m->radius,blur):
    backBulb(p,r,(V3){0,m->level,-.775f},m->radius,blur)+backBulb(p,r,(V3){0,2.607f,-1.874f},m->radius,blur);
  V3 warm=add(scale((V3){1,.772f,.523f},glass*1.58f),scale(m->pigment,bulb*2.52f));
  if(kind==2){
    *alpha=minf(.824f,*alpha+.624f*edge+.093f*maxf(maxf(warm.x,warm.y),warm.z));
    return add(add(scale(result,.465f),scale(warm,.552f)),scale((V3){.245f,.193f,.164f},edge));
  }
  if(kind==3)return add(result,scale(warm,.058f+.166f*edge));
  if(kind==4)return add(mul(result,lerp((V3){.56f,.412f,.335f},(V3){1,1,1.16f},smooth(.01f,.975f,eye))),scale(warm,.421f));
  float s=r.x+.172f*p.x,band=ribbon(s+.756f,.047f+blur)+ribbon(s+.571f,.018f+blur)
    +ribbon(s+.154f,.026f+blur)+ribbon(s-.382f,.049f+blur)+ribbon(s-.611f,.012f+blur)+ribbon(s-.864f,.034f+blur);
  float frame=ribbon(s+.309f,.058f+blur)+ribbon(s-.118f,.034f+blur);
  V3 local=add(scale(warm,.728f),scale((V3){1,.7f,.444f},band*__builtin_fabsf(r.z)*.613f/(1+13*blur)));
  result=scale(mul(result,(V3){.855f,.791f,.738f}),1-.39f*frame);
  result=add(result,add(scale(mul(color,local),.116f+.885f*sat(metal)),scale(warm,edge*.24f)));
  if((flag&8)&&p.x>1.46f&&p.z>-.742f&&p.z<.473f&&p.y<2.42f){
    float tube=ribbon(__builtin_fabsf(p.y-1.284f)-.53f,.21f);
    result=add(result,scale((V3){.346f,.117f,.024f},tube*maxf(0,n.z+.38f)*(.15f+band)));
  }
  return result;
}
