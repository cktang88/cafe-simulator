// The optional CPU walking pass consumes the live Three.js camera and
// indexed buffers. Rows run bottom to top, matching WebGL's texture origin.
// Rebuild with tools/graphics/build.sh.
typedef unsigned int u32;
typedef unsigned char u8;
typedef struct {float x,y,z;} V3;
typedef struct {float x,y,z,w;} V4;
// Layout shared with src/world/clip/frame.ts. Vertices are transformed
// once per change to their model matrix, draws have one record per mesh.
typedef struct {V3 p;} Vertex;
typedef struct {float x,y,w;u32 clip;} Screen;
typedef struct {float z;} Sample;
typedef struct {float f[16];} Matrix;
typedef struct {
  Vertex *vertices;
  u32 *indices;
  u32 count,size;
  u32 side;
  u32 transparent;
  u32 *visible;
  u32 enabled;
} Draw;

#define api(name) __attribute__((export_name(#name)))
static float minf(float a,float b){return a<b?a:b;}
static float maxf(float a,float b){return a>b?a:b;}
static float edge(float ax,float ay,float bx,float by){return ax*by-ay*bx;}
static V4 apply(const Matrix *m,V3 v) {
  const float *p=m->f;
  return (V4){v.x*p[0]+v.y*p[4]+v.z*p[8]+p[12],
              v.x*p[1]+v.y*p[5]+v.z*p[9]+p[13],
              v.x*p[2]+v.y*p[6]+v.z*p[10]+p[14],
              v.x*p[3]+v.y*p[7]+v.z*p[11]+p[15]};
}

#define NEAR .014f
typedef struct {u32 w,h; Sample *samples; const Matrix *camera;} Target;
static Screen project(V4 a,const Target *frame){
  u32 code=(a.x<-a.w)|((a.y<-a.w)<<1)|((a.x>a.w)<<2)|((a.y>a.w)<<3)|((a.w<NEAR)<<4);
  float iw=1/maxf(NEAR,a.w);
  return (Screen){(.5f+.5f*a.x*iw)*frame->w,(.5f+.5f*a.y*iw)*frame->h,iw,code};
}

// An edge test needs to tolerate the subpixel quantization used by
// different WebGL backends. Any sample on the uncertain strip leaves
// coverage to the driver. Only the strict interior is an occluder.
// Orthographic light cameras have constant homogeneous w. Check
// coverage only and leave depth comparisons to the shadow map.
enum { OCCLUDER=0, VISIBLE=1, SHADOW=2 };
static const float slack=.059f;
static int passes(Target *target,Screen a,Screen b,Screen c,u32 side,int query){
  // For subpixel triangles the WebGL setup stage can quantize a few
  // fragments differently. Keep near-degenerate faces in the query.
  float x0=b.x-a.x,x1=c.x-a.x,y0=b.y-a.y,y1=c.y-a.y;
  float area=edge(x0,y0,x1,y1);
  // Subpixel rounding at long edges can reverse a sliver's winding.
  // Defer those borderline cases to the real rasterizer in either pass.
  float boundary=.043f*(__builtin_fabsf(x0)+__builtin_fabsf(x1)+__builtin_fabsf(y0)+__builtin_fabsf(y1))+.0012f;
  int uncertain=__builtin_fabsf(area)<boundary;
  if(!uncertain&&side<2&&((area<0)!=(side==1)))return 0;
  int w=target->w,h=target->h;
  float pad=query?slack:-slack;
  int xlo=(int)maxf(0,minf(a.x,minf(b.x,c.x))+.499999f-pad);
  int xhi=(int)minf(w-1,maxf(a.x,maxf(b.x,c.x))-.5f+pad);
  int ylo=(int)maxf(0,minf(a.y,minf(b.y,c.y))+.499999f-pad);
  int yhi=(int)minf(h-1,maxf(a.y,maxf(b.y,c.y))-.5f+pad);
  if(xlo>xhi||ylo>yhi)return 0;
  if(uncertain)return query;
  float inv=1/area;
  float db=y1*inv,dc=-y0*inv;
  float dz=db*(b.w-a.w)+dc*(c.w-a.w);
  float bias=-pad*__builtin_fabsf(inv);
  float ub=bias*(__builtin_fabsf(y1)+__builtin_fabsf(x1));
  float vb=bias*(__builtin_fabsf(y0)+__builtin_fabsf(x0));
  float ab=1-bias*(__builtin_fabsf(y1-y0)+__builtin_fabsf(x1-x0));
  float nearest=maxf(a.w,maxf(b.w,c.w));
  for(int y=ylo;y<=yhi;y++){
    float u=edge(xlo+.5f-a.x,y+.5f-a.y,x1,y1)*inv;
    float v=edge(x0,y0,xlo+.5f-a.x,y+.5f-a.y)*inv;
    float z=a.w+u*(b.w-a.w)+v*(c.w-a.w);
    Sample *p=query==SHADOW?0:target->samples+y*w+xlo;
    for(int x=xlo;x<=xhi;x++,u+=db,v+=dc,z+=dz){
      if(u<ub||v<vb||u+v>ab)continue;
      if(query==SHADOW)return 1;
      if(query) {
        if(p[x-xlo].z<nearest*1.002f+.00008f)return 1;
      } else p[x-xlo].z=maxf(z,p[x-xlo].z);
    }
  }
  return 0;
}

static void filter(Target *target,const Draw *list,u32 n,Screen *cache,int shadow){
  if(!shadow)__builtin_memset(target->samples,0,target->w*target->h*sizeof(Sample));
  for(int query=shadow?SHADOW:OCCLUDER;query<=(shadow?SHADOW:VISIBLE);query++)for(u32 k=0;k<n;k++){
    const Draw *draw=list+k;
    if(!draw->enabled||(!query&&draw->transparent))continue;
    const Vertex *v=draw->vertices;
    for(u32 i=0;i<draw->count;i++)cache[i]=project(apply(target->camera,v[i].p),target);
    const u32 *idx=draw->indices;
    u8 *mask=(u8*)draw->visible;
    for(u32 j=0;j<draw->size;j+=3){
      Screen a=cache[idx[j]],b=cache[idx[j+1]],c=cache[idx[j+2]];
      if(query)mask[j/3]=0;
      if(a.clip&b.clip&c.clip)continue;
      if((a.clip|b.clip|c.clip)&16){
        if(query)mask[j/3]=1;
        continue;
      }
      if(passes(target,a,b,c,draw->side,query))mask[j/3]=1;
    }
  }
}
api(raster)
void raster(Target *target,const Draw *list,u32 n,Screen *cache){
  filter(target,list,n,cache,0);
}
api(silhouette)
void silhouette(Target *target,const Draw *list,u32 n,Screen *cache){
  filter(target,list,n,cache,1);
}
api(select)
u32 select_visible(const Draw *list,u32 n){
  u32 total=0;
  for(u32 j=0;j<n;j++){
    const Draw *d=list+j;
    if(!d->enabled)continue;
    u32 count=0;
    // Traverse from the back and gather to the end of the buffer so the
    // one-byte visibility marks never overlap a list still being read.
    for(int i=d->size-3;i>=0;i-=3){
      if(((u8*)d->visible)[i/3]){
        count+=3;
        __builtin_memcpy(d->visible+d->size-count,d->indices+i,12);
      }
    }
    d->visible[-1]=count;
    total+=count;
  }
  return total;
}
