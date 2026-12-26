#include "core.h"
typedef struct { V3 pos; float range; V3 rgb; float decay; } Point;
typedef struct {
  Matrix sunMap;
  V3 sun, key, fill, bounce, sky, floor, fog;
  float density;
  V3 eye;
  float exposure;
  V3 clear;
  float cubeStrength;
  V3 cubeX,cubeY,cubeZ;
  const V3 *cube;
  float normalBias,bias;
  float night,cloud,rain,back;
  Point lights[3];
  u32 lightCount;
  V3 lampTint;
  V4 fixture;
  float taskLight;
} Lighting;
static const Lighting *env;
static float linear[256];
static u8 display[3][16384];
static const V3 white={1,1,1},black={0,0,0};
static V3 cross(V3 a,V3 b){
  return (V3){a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};
}
static V3 mix3(V3 a,V3 b,V3 c,float x,float y){
  return add(add(scale(a,x),scale(b,y)),scale(c,1-x-y));
}
static float square(float x){return x*x;}
static float smooth(float a,float b,float c){
  float u=sat((c-a)/(b-a));
  return u*u*(3-2*u);
}
static float negativeExp(float x){
   float t=1/(1+x/32);
   return square(square(square(square(square(t)))));
}
static V3 rgb(RGBA c,u32 flags){
  if(flags&4)return (V3){linear[c.r],linear[c.g],linear[c.b]};
  return (V3){c.r/255.f,c.g/255.f,c.b/255.f};
}
// A compact mip pyramid cuts flicker on labels, flooring and thin trim.
api(minify)
void minify(Texture *m,RGBA *levels){
  if(!m->data||m->w<4||m->h<4)return;
  u32 w=m->w,h=m->h;
  const RGBA *src=m->data;
  m->flags=(m->flags&7)|((u32)levels<<1);
  while(w>=4&&h>=4){
    int nw=w/2,nh=h/2;
    for(int j=0;j<nh;j++)for(int i=0;i<nw;i++){
      const RGBA *a=src+2*(j*w+i),*b=a+w;
      levels[j*nw+i]=(RGBA){
        (a->r+a[1].r+b->r+b[1].r+2)>>2,
        (a->g+a[1].g+b->g+b[1].g+2)>>2,
        (a->b+a[1].b+b->b+b[1].b+2)>>2,
        (a->a+a[1].a+b->a+b[1].a+2)>>2
      };
    }
    src=levels;levels+=nw*nh;
    w=nw;h=nh;
  }
}
static V3 lookup(const Texture *t,V2 uv,float *alpha,float footprint){
  V2 p=sampleUV(t,uv);
  int w=t->w,h=t->h;
  const RGBA *sample=t->data;
  if(t->flags>7){
    float size=footprint*w*h*__builtin_fabsf(t->m00*t->m11-t->m01*t->m10);
    const RGBA *level=(const RGBA *)((t->flags&~7)>>1);
    while(size>2.65f&&w>=4&&h>=4){
      sample=level;
      w>>=1;h>>=1;
      p.x*=.5f;p.y*=.5f;
      level+=w*h;size*=.25f;
    }
  }
  float x=minf(w-1,maxf(0,p.x-.5f)),y=minf(h-1,maxf(0,p.y-.5f));
  int i=(int)x,j=(int)y;
  int nx=(i+1<w),ny=(j+1<h)?w:0;
  const RGBA *a=sample+j*w+i,*b=a+nx,*c=a+ny,*d=c+nx;
  x-=i;y-=j;
  if(alpha)*alpha=(a->a*(1-x)*(1-y)+b->a*x*(1-y)+c->a*(1-x)*y+d->a*x*y)/255;
  return lerp(lerp(rgb(*a,t->flags),rgb(*b,t->flags),x),lerp(rgb(*c,t->flags),rgb(*d,t->flags),x),y);
}
static V3 probe(V3 d,int level){
  if(!env->cube)return (V3){.256f,.258f,.265f};
  V3 q={dot(d,env->cubeX),dot(d,env->cubeY),dot(d,env->cubeZ)};
  float x=__builtin_fabsf(q.x),y=__builtin_fabsf(q.y),z=__builtin_fabsf(q.z),s,t;
  int face;
  if(x>=y&&x>=z){face=q.x>0?0:1;s=(q.x>0?-q.z:q.z)/x;t=-q.y/x;}
  else if(y>=z){face=q.y>0?2:3;s=q.x/y;t=(q.y>0?q.z:-q.z)/y;}
  else{face=q.z>0?4:5;s=(q.z>0?q.x:-q.x)/z;t=-q.y/z;}
  int size=256>>level;
  int k=(65536-size*size)*4/3;
  float u=maxf(0,(s*.5f+.5f)*size-.5f),v=maxf(0,(t*.5f+.5f)*size-.5f);
  int i=(int)u,j=(int)v;
  const V3 *a=env->cube+face*87360+k+i+j*size;
  const V3 *b=a+(i+1<size),*c=a+(j+1<size?size:0),*e=c+(i+1<size);
  return scale(lerp(lerp(*a,*b,u-i),lerp(*c,*e,u-i),v-j),env->cubeStrength);
}

// Orthographic directional map. Keep alpha-tested leaves and back-face
// casting consistent with the sun camera in WebGL.
api(sunlight)
void sunlight(Target *target,const Draw *list,u32 n,Screen *cache,const Lighting *lights){
  env=lights;
  int w=target->size;
  for(int i=0;i<w*w;i++)target->shadow[i]=1;
  for(u32 k=0;k<n;k++){
    const Draw *draw=list+k;
    if(!(draw->features&1))continue;
    for(u32 i=0;i<draw->count;i++){
      V4 p=apply(&lights->sunMap,draw->vertices[i].p);
      cache[i]=(Screen){w*p.x,w*p.y,p.z,0};
    }
    const u32 *idx=draw->indices;
    for(u32 j=0;j<draw->size;j+=3){
      Screen a=cache[idx[j]],b=cache[idx[j+1]],c=cache[idx[j+2]];
      float x0=b.x-a.x,x1=c.x-a.x,y0=b.y-a.y,y1=c.y-a.y;
      float area=edge(x0,y0,x1,y1);
      if(!area||(draw->side<2&&((area>0)!=(draw->side==1))))continue;
      int lo=(int)maxf(0,minf(a.x,minf(b.x,c.x))+.5f),hi=(int)minf(w-1,maxf(a.x,maxf(b.x,c.x))-.5f);
      int low=(int)maxf(0,minf(a.y,minf(b.y,c.y))+.5f),high=(int)minf(w-1,maxf(a.y,maxf(b.y,c.y))-.5f);
      if(lo>hi||low>high)continue;
      float inv=1/area,db=y1*inv,dc=-y0*inv,dz=db*(b.w-a.w)+dc*(c.w-a.w);
      for(int y=low;y<=high;y++){
        float u=edge(lo+.5f-a.x,y+.5f-a.y,x1,y1)*inv,v=edge(x0,y0,lo+.5f-a.x,y+.5f-a.y)*inv;
        float z=a.w+u*(b.w-a.w)+v*(c.w-a.w);
        float *p=target->shadow+y*w+lo;
        for(int x=lo;x<=hi;x++,p++,u+=db,v+=dc,z+=dz){
          if(u<0||v<0||u+v>1||z>=*p||z<0)continue;
          if(draw->material->cut>0&&cut(draw,j,1-u-v,u))continue;
          *p=z;
        }
      }
    }
  }
}
static float visibility(const Target *t,V3 p,V3 n){
  V4 s=apply(&env->sunMap,add(p,scale(n,env->normalBias)));
  int w=t->size;
  int i=(int)(s.x*w),j=(int)(s.y*w);
  if(i<1||j<1||i>=w-1||j>=w-1||s.z<=0||s.z>1)return 1;
  float z=s.z+env->bias;
  const float *a=t->shadow+j*w+i;
  return ((a[-1]>=z)+(a[1]>=z)+(a[w]>=z)+(a[-w]>=z))*.25f;
}
static V3 direct(V3 tint,V3 n,V3 view,V3 light,V3 f0,float nv,float rough,V3 energy){
  float nl=sat(dot(n,light));
  if(nl<.00001f)return black;
  V3 h=normal(add(view,light));
  float nh=sat(dot(n,h)),f=1-sat(dot(h,view));
  V3 fresnel=lerp(f0,white,square(square(f))*f);
  float a=square(square(rough)),d=1+(a-1)*nh*nh;
  float vis=nl*__builtin_sqrtf(a+(1-a)*nv*nv)+nv*__builtin_sqrtf(a+(1-a)*nl*nl);
  float spec=.15915494f*a/maxf(1.e-13f,d*d*vis);
  return mul(energy,add(scale(mul(tint,sub(white,fresnel)),.318309886f*nl),scale(fresnel,nl*spec)));
}

#include "surfaces.h"
static V3 surface(const Target *t,Sample s,float *alpha){
  const Draw *d=drawList+(s.tri>>20);
  const Material *m=d->material;
  const u32 *i=d->indices+(s.tri&PRIMITIVE);
  const Vertex *a=d->vertices+i[0],*b=d->vertices+i[1],*c=d->vertices+i[2];
  const V3 p=mix3(a->p,b->p,c->p,s.a,s.b);
  V3 n=normal(mix3(a->n,b->n,c->n,s.a,s.b));
  V3 v=normal(sub(env->eye,p));
  if((d->side==2&&dot(n,v)<0)||d->side==1)n=scale(n,-1);
  V3 paint=mix3(a->color,b->color,c->color,s.a,s.b);
  float panel=(m->flags&65536)?paint.x:0;
  V3 color=(m->flags&65536)?m->color:mul(m->color,paint);
  V2 uv=interpolateUV(a,b,c,s.a,s.b);
  V3 base=white;
  float footprint=0;
  if(m->map||m->surface||m->normal){
    float uvArea=edge(a->uv.x-c->uv.x,a->uv.y-c->uv.y,b->uv.x-c->uv.x,b->uv.y-c->uv.y);
    V3 outward=cross(sub(a->p,c->p),sub(b->p,c->p));
    float distance=__builtin_fabsf(dot(outward,sub(env->eye,c->p)));
    footprint=__builtin_fabsf(uvArea)/maxf(1e-10f,distance*s.z*s.z*s.z*t->h*t->h*.616f);
  }
  if(m->map){
    base=lookup(m->map,uv,alpha,footprint);
    color=mul(color,base);
  }
  if(m->flags&(4096|8192))color=garment(m,color,panel);
  *alpha*=m->opacity;
  V3 result=color;
  if(!(m->flags&2)){
    float metal=m->metal,rough=m->rough;
    if(m->surface)rough*=lookup(m->surface,uv,0,footprint).y;
    if(m->metalmap)metal*=lookup(m->metalmap,uv,0,footprint).z;
    float skin=(m->flags&(16384|32768))?complexion(&color,&rough,panel):0;
    rough=minf(1,maxf(.068f,rough));
    float shade=(d->features&2)?visibility(t,p,n):1;
    if(m->normal){
      V3 detail=sub(scale(lookup(m->normal,uv,0,footprint),2),white);
      const Texture *map=m->normal;
      V3 q=cross(sub(b->p,c->p),n),r=cross(n,sub(a->p,c->p));
      float ax=a->uv.x-c->uv.x,ay=a->uv.y-c->uv.y;
      float bx=b->uv.x-c->uv.x,by=b->uv.y-c->uv.y;
      V3 U=add(scale(q,ax*map->m00+ay*map->m01),scale(r,bx*map->m00+by*map->m01));
      V3 V=add(scale(q,ax*map->m10+ay*map->m11),scale(r,bx*map->m10+by*map->m11));
      float mult=1/__builtin_sqrtf(maxf(1e-20f,maxf(dot(U,U),dot(V,V))));
      float side=map->m11>0?1:-1;
      V3 delta=add(scale(U,mult*detail.x*m->nx),scale(V,side*mult*detail.y*m->ny));
      n=normal(add(scale(n,detail.z),delta));
    }
    float nv=maxf(.001f,dot(n,v));
    V3 f0=lerp((V3){.04f,.04f,.04f},color,metal);
    if(panel>0)f0=scale(f0,1-.68f*panel);
    V3 tint=scale(color,1-metal);
    const V3 hemi=lerp(env->floor,env->sky,.5f*n.y+.5f);
    V3 irradiant=probe(n,5);
    V3 R=normal(lerp(sub(scale(n,2*nv),v),n,square(square(rough))));
    float lod=5*rough*(2-rough);
    V3 rad=probe(R,(int)(lod+.5f));
    float k=minf(square(1-rough),negativeExp(6.432f*nv))*(1-rough)+.0425f-.0275f*rough;
    float brdfX=-1.04f*k+1.04f-.572f*rough,brdfY=1.04f*k-.04f+.022f*rough;
    V3 refl=add(scale(f0,brdfX),scale(white,brdfY));
    result=add(mul(tint,mul(add(hemi,irradiant),sub(white,refl))),mul(refl,rad));
    if(dot(n,env->sun)>0){
      float amount=shade;
      if(amount)result=add(result,direct(tint,n,v,env->sun,f0,nv,rough,scale(env->key,amount)));
    }
    result=add(result,direct(tint,n,v,env->fill,f0,nv,rough,env->bounce));
    for(int j=0;j<env->lightCount;j++){
      const Point *l=env->lights+j;
      V3 to=sub(l->pos,p);
      float length2=dot(to,to),range=square(1-sat(square(length2*l->range)));
      if(range>0){
        float inv=1/maxf(.01f,length2);
        if(l->decay<1.8f)inv=(.37f*__builtin_sqrtf(length2)+.63f)*inv;
        result=add(result,direct(tint,n,v,normal(to),f0,nv,rough,scale(l->rgb,range*inv)));
      }
    }
    result=add(result,emission(base,m->emit,nv,n.y,m->flags));
    if(skin>0)result=softSkin(result,tint,n,v,shade,skin);
    if(m->flags&(1u<<21))result=varnish(result,p,v,n,rough,m);
    else if(m->flags>>17)result=workroom(result,color,p,v,n,rough,metal,m,alpha);
    if(m->flags&4088u)result=special(result,color,p,v,n,rough,m->flags,alpha);
  }
  result=lerp(env->fog,result,negativeExp(square(env->density/s.z)));
  if(env->back==1&&!(m->flags&1))result=roomLight(result,p,n,d->features&4);
  float exterior=env->back>1.5f?p.x-2.704f:maxf(-8.048f-p.z,p.x-5.048f);
  if(exterior>.012f){
    float haze=(.048f+.051f*env->cloud+.097f*env->rain)*smooth(.2f,14,exterior)+.43f*smooth(14,37,exterior);
    V3 air=lerp(lerp((V3){.71f,.71f,.68f},(V3){.39f,.48f,.58f},env->cloud),(V3){.012f,.028f,.068f},env->night);
    V3 glow=lerp((V3){1.19f,1.19f,1.21f},(V3){.37f,.52f,.81f},env->night);
    if(env->back<1.5f){
      float sun=(1-env->cloud)*(1-env->night);
      float clear=sun*smooth(.43f,3.63f,exterior);
      glow=add(glow,scale((V3){.53f,.53f,.609f},clear));
      air=add(air,scale((V3){.236f,.29f,.464f},sun));
    }
    V3 outside=lerp(mul(result,glow),air,haze);
    if(env->night>.001f&&env->back<1.5f)outside=nightLights(outside,p);
    result=lerp(result,outside,smooth(.012f,.28f,exterior));
  }
  return result;
}
static V3 *hdr;
static void overlay(Target *target,int index,Sample sample){
  float alpha=1;
  V3 layer=surface(target,sample,&alpha);
  hdr[index]=lerp(hdr[index],layer,alpha);
}
static float film(float x){
  x=maxf(0,x);
  return x*(2.51f*x+.03f)/(x*(2.43f*x+.59f)+.14f);
}
static u8 encode(float x,int channel){
  return display[channel][(int)(sat(x)*16383+.5f)];
}
api(tables)
void tables(const float *srgb,const u8 *output){
  __builtin_memcpy(linear,srgb,sizeof(linear));
  __builtin_memcpy(display,output,sizeof(display));
}
api(paint)
void paint(Target *target,const Draw *list,u32 n,Screen *cache,const Lighting *lights,V3 *linearRGB){
  env=lights;hdr=linearRGB;
  raster(target,list,n,cache,0);
  const int w=target->w,h=target->h;
  // Evaluate a checkerboard of fully textured, lit samples. Fill an
  // intermediate pixel only across a matching pair of triangle IDs.
  // A silhouette, leaf or narrow piece of type always gets its own sample.
  for(int y=0;y<h;y++)for(int x=y&1;x<w;x+=2){
    int k=y*w+x;
    Sample sample=target->samples[k];
    float alpha=1;
    hdr[k]=sample.tri==NONE?env->clear:surface(target,sample,&alpha);
  }
  for(int y=0;y<h;y++)for(int x=(y&1)^1;x<w;x+=2){
    int k=y*w+x;
    Sample sample=target->samples[k];
    u32 tri=sample.tri;
    float alpha=1;
    if(tri==NONE){hdr[k]=env->clear;continue;}
    int horizontal=x&&x<w-1&&target->samples[k-1].tri==tri&&target->samples[k+1].tri==tri;
    int vertical=y&&y<h-1&&target->samples[k-w].tri==tri&&target->samples[k+w].tri==tri;
    if(horizontal&&vertical)hdr[k]=scale(add(add(hdr[k-1],hdr[k+1]),add(hdr[k-w],hdr[k+w])),.25f);
    else if(horizontal)hdr[k]=scale(add(hdr[k-1],hdr[k+1]),.5f);
    else if(vertical)hdr[k]=scale(add(hdr[k-w],hdr[k+w]),.5f);
    else hdr[k]=surface(target,sample,&alpha);
  }
  raster(target,list,n,cache,1);
  for(int j=0;j<h;j++)for(int i=0;i<w;i++){
    int k=j*w+i;
    float vg=maxf(.48f,1.06f-.89f*(square((i+.5f)/w-.5f)+square((j+.5f)/h-.5f)));
    V3 c=scale(hdr[k],env->exposure*vg);
    V3 f={film(c.x),film(c.y),film(c.z)};
    float gray=dot(f,(V3){.2126f,.7152f,.0722f});
    V3 mixed=lerp(scale(white,gray),f,1.07f);
    target->output[(h-1-j)*w+i]=(RGBA){encode(mixed.x,0),encode(mixed.y,1),encode(mixed.z,2),255};
  }
}
