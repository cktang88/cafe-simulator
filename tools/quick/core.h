// The optional CPU walking pass consumes the live Three.js camera and
// indexed buffers. Rows run bottom to top, matching WebGL's texture origin.
// Rebuild with tools/quick/build.sh.
typedef unsigned int u32;
typedef unsigned char u8;
typedef struct {float x,y;} V2;
typedef struct {float x,y,z;} V3;
typedef struct {float x,y,z,w;} V4;
typedef struct {V3 p,n,color; V2 uv;} Vertex;
// Vertex positions and normals are in local bind space. Transforms are
// world-space skinning palettes from the same Three.js scene as the lens.
typedef struct {u32 joints[4];float weights[4];} Binding;
typedef struct {u8 r,g,b,a;} RGBA;
typedef struct {
   RGBA *data; u32 w,h,flags;
   float u,v,m00,m10,m01,m11;
} Texture;
typedef struct {
   V3 color;
   float metal;
   V3 emit;
   float rough;
   float opacity,cut;
   u32 flags;
   float nx,ny,bias;
   Texture *map,*normal,*surface,*metalmap;
   // A woven pigment and diffuse midtone, or the fixture light and profile.
   V3 pigment;float level,radius;
} Material;

typedef struct {float x,y,w;u32 clip;} Screen;
typedef struct {float z;u32 tri; float a,b;} Sample;
typedef struct {float f[16];} Matrix;
typedef struct {
  Vertex *vertices;
  u32 *indices;
  u32 count,size;
  u32 side;
  const Material *material;
  u32 features;
  u32 enabled;
} Draw;

#define api(name) __attribute__((export_name(#name)))
static float minf(float a,float b){return a<b?a:b;}
static float maxf(float a,float b){return a>b?a:b;}
static float sat(float x){return minf(1,maxf(0,x));}
static float dot(V3 a,V3 b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static V3 add(V3 a,V3 b){return (V3){a.x+b.x,a.y+b.y,a.z+b.z};}
static V3 sub(V3 a,V3 b){return (V3){a.x-b.x,a.y-b.y,a.z-b.z};}
static V3 scale(V3 v,float k){return (V3){v.x*k,v.y*k,v.z*k};}
static V3 mul(V3 a,V3 b){return (V3){a.x*b.x,a.y*b.y,a.z*b.z};}
static V3 lerp(V3 a,V3 b,float k){return add(a,scale(sub(b,a),k));}
static V3 normal(V3 v){return scale(v,1/__builtin_sqrtf(maxf(.000000000001f,dot(v,v))));}
static float edge(float ax,float ay,float bx,float by){return ax*by-ay*bx;}
static V4 apply(const Matrix *m,V3 v) {
  const float *p=m->f;
  return (V4){v.x*p[0]+v.y*p[4]+v.z*p[8]+p[12],
              v.x*p[1]+v.y*p[5]+v.z*p[9]+p[13],
              v.x*p[2]+v.y*p[6]+v.z*p[10]+p[14],
              v.x*p[3]+v.y*p[7]+v.z*p[11]+p[15]};
}

#define NEAR .014f
#define NONE 0xffffffffu
#define PRIMITIVE 1048575u
typedef struct {Screen p; V3 b;} Corner;
typedef struct {u32 w,h; Sample *samples; const Matrix *camera; RGBA *output; float *shadow; u32 size;} Target;
static float frac(float x){return x-__builtin_floorf(x);}
static V2 sampleUV(const Texture *t,V2 uv){
  const float x=uv.x*t->m00+uv.y*t->m01+t->u;
  const float y=uv.x*t->m10+uv.y*t->m11+t->v;
  return (V2){(t->flags&1?frac(x):sat(x))*t->w,(t->flags&2?frac(y):sat(y))*t->h};
}
static V2 interpolateUV(const Vertex *a,const Vertex *b,const Vertex *c,float x,float y){
  return (V2){a->uv.x*x+b->uv.x*y+c->uv.x*(1-x-y),a->uv.y*x+b->uv.y*y+c->uv.y*(1-x-y)};
}
static int cut(const Draw *draw,u32 id,float a,float b){
  const u32 *i=draw->indices+(id&PRIMITIVE);
  const Vertex *v=draw->vertices;
  const Texture *m=draw->material->map;
  if(!m)return 0;
  const V2 uv=sampleUV(m,interpolateUV(v+i[0],v+i[1],v+i[2],a,b));
  return m->data[(u32)minf(m->w-1,uv.x)+m->w*(u32)minf(m->h-1,uv.y)].a<255*draw->material->cut;
}
static const Draw *drawList;
static int transparent;
static void overlay(Target *target,int index,Sample sample);

static Screen project(V4 a,const Target *frame){
  u32 code=(a.x<-a.w)|((a.y<-a.w)<<1)|((a.x>a.w)<<2)|((a.y>a.w)<<3)|((a.w<NEAR)<<4);
  float iw=1/maxf(NEAR,a.w);
  return (Screen){(.5f+.5f*a.x*iw)*frame->w,(.5f+.5f*a.y*iw)*frame->h,iw,code};
}

// Inverse-distance depth is affine in screen coordinates. Retain perspective
// barycentrics for the closest opaque sample and shade only that surface.
static void triangle(Target *target,Screen a,Screen b,Screen c,u32 id,u32 side,const V3 *remap){
  float x0=b.x-a.x,x1=c.x-a.x,y0=b.y-a.y,y1=c.y-a.y;
  float area=edge(x0,y0,x1,y1);
  if(area==0||(side<2&&((area<0)!=(side==1))))return;
  int w=target->w,h=target->h;
  int xlo=(int)maxf(0,minf(a.x,minf(b.x,c.x))+.499999f);
  int xhi=(int)minf(w-1,maxf(a.x,maxf(b.x,c.x))-.5f);
  int ylo=(int)maxf(0,minf(a.y,minf(b.y,c.y))+.499999f);
  int yhi=(int)minf(h-1,maxf(a.y,maxf(b.y,c.y))-.5f);
  if(xlo>xhi||ylo>yhi)return;
  float inv=1/area;
  float db=y1*inv,dc=-y0*inv;
  float dz=db*(b.w-a.w)+dc*(c.w-a.w);
  for(int y=ylo;y<=yhi;y++){
    float u=edge(xlo+.5f-a.x,y+.5f-a.y,x1,y1)*inv;
    float v=edge(x0,y0,xlo+.5f-a.x,y+.5f-a.y)*inv;
    float z=a.w+u*(b.w-a.w)+v*(c.w-a.w);
    Sample *p=target->samples+y*w+xlo;
    for(int x=xlo;x<=xhi;x++,p++,u+=db,v+=dc,z+=dz){
      if(u<-.000003f||v<-.000003f||u+v>1.000003f||z<=p->z)continue;
      float rb=b.w*u/z,rc=c.w*v/z;
      float a0=1-rb-rc,a1=rb;
      if(remap){
        V3 q=add(scale(remap[0],a0),add(scale(remap[1],a1),scale(remap[2],rc)));
        a0=q.x;a1=q.y;
      }
      const Draw *d=drawList+(id>>20);
      if(d->material->cut>0&&cut(d,id,a0,a1))continue;
      if(transparent)overlay(target,p-target->samples,(Sample){z,id,a0,a1});
      else *p=(Sample){z,id,a0,a1};
    }
  }
}

static void clip(Target *target,const Draw *draw,u32 first,u32 id){
  const u32 *idx=draw->indices+first;
  V4 p[3];
  V3 aux[3]={{1,0,0},{0,1,0},{0,0,1}};
  for(int i=0;i<3;i++)p[i]=apply(target->camera,draw->vertices[idx[i]].p);
  Corner q[4];
  int count=0;
  for(int i=0;i<3;i++){
    int j=(i+1)%3;
    int front=p[i].w>=NEAR;
    if(front)q[count++]=(Corner){project(p[i],target),aux[i]};
    if(front!=(p[j].w>=NEAR)){
      float t=(NEAR-p[i].w)/(p[j].w-p[i].w);
      V4 s={p[i].x+t*(p[j].x-p[i].x),p[i].y+t*(p[j].y-p[i].y),0,NEAR};
      q[count++]=(Corner){project(s,target),lerp(aux[i],aux[j],t)};
    }
  }
  for(int i=2;i<count;i++){
    V3 b[]={q[0].b,q[i-1].b,q[i].b};
    triangle(target,q[0].p,q[i-1].p,q[i].p,id,draw->side,b);
  }
}
static void raster(Target *target,const Draw *list,u32 n,Screen *cache,int blend){
  drawList=list;
  transparent=blend;
  if(!blend)for(int i=0;i<target->w*target->h;i++)target->samples[i]=(Sample){0,NONE,0,0};
  for(u32 k=0;k<n;k++){
    const Draw *draw=list+k;
    if(!draw->enabled||+!!(draw->material->flags&1)!=blend)continue;
    const Vertex *v=draw->vertices;
    for(u32 i=0;i<draw->count;i++)cache[i]=project(apply(target->camera,v[i].p),target);
    const u32 *idx=draw->indices;
    for(u32 j=0;j<draw->size;j+=3){
      Screen a=cache[idx[j]],b=cache[idx[j+1]],c=cache[idx[j+2]];
      if(a.clip&b.clip&c.clip)continue;
      u32 id=(k<<20)|j;
      if((a.clip|b.clip|c.clip)&16)clip(target,draw,j,id);
      else triangle(target,a,b,c,id,draw->side,0);
    }
  }
}


api(align)
void position_mesh(Vertex *out,const Vertex *src,u32 count,const Binding *skin,const Matrix *matrices,u32 bones){
  for(int i=0;i<count;i++){
    V3 p={0,0,0},n={0,0,0};
    for(int j=0;j<(skin?4:1);j++){
      float w=skin?skin[i].weights[j]:1;
      if(w<=0)continue;
      u32 k=skin?skin[i].joints[j]:0;
      if(k>=bones)continue;
      const Matrix *m=matrices+k;
      V4 point=apply(m,src[i].p);
      p.x+=point.x*w;
      p.y+=point.y*w;
      p.z+=point.z*w;
      V3 b=src[i].n;
      const float *t=m->f;
      n.x+=(t[0]*b.x+t[4]*b.y+t[8]*b.z)*w;
      n.y+=(t[1]*b.x+t[5]*b.y+t[9]*b.z)*w;
      n.z+=(t[2]*b.x+t[6]*b.y+t[10]*b.z)*w;
    }
    out[i]=(Vertex){p,normal(n),src[i].color,src[i].uv};
  }
}
