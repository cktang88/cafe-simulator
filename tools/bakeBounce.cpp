// Offline indirect light for the back rooms. Input meshes, normals and linear
// albedos arrive in world space, in the order used by bakeAO.ts. Direct sunlight
// stays dynamic in the renderer. This pass samples broad window illumination,
// soft indoor light, contact occlusion and diffuse reflections.
#include <embree4/rtcore.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>

#include <vector>
#include <numeric>

struct V {
  float x, y, z;
  V operator+(V a) const {return {x+a.x,y+a.y,z+a.z};}
  V operator-(V a) const {return {x-a.x,y-a.y,z-a.z};}
  V operator*(V a) const {return {x*a.x,y*a.y,z*a.z};}
  V operator*(float a) const {return {x*a,y*a,z*a};}
  float dot(V a) const {return x*a.x+y*a.y+z*a.z;}
  V unit() const {return *this * (1.f/std::sqrt(std::max(1.e-17f,dot(*this))));}
  V cross(V a) const {return {y*a.z-z*a.y,z*a.x-x*a.z,x*a.y-y*a.x};}
};
struct Vertex { V point, normal; };
struct Triangle { uint32_t a,b,c; };
struct Lamp {V center, u, v, energy; float radius;};
struct Sample { V dir, source, energy, normal; bool window; bool sun=false; };
constexpr float pi=3.141592654f;
const V white{1,1,1};

static RTCRay ray(V p,V d,float limit) {
  RTCRay r{};
  r.org_x=p.x; r.org_y=p.y; r.org_z=p.z;
  r.dir_x=d.x; r.dir_y=d.y; r.dir_z=d.z;
  r.tnear=.00043f; r.tfar=limit; r.mask=~0u;
  return r;
}

static V irradiance(RTCScene scene,V p,V n,const Sample& s) {
  // A directional source subtends the same solid angle at every
  // point. Its energy already integrates the solar disk.
  if(s.sun) {
    const float c=n.dot(s.source);
    if(c<=0)return {};
    auto shadow=ray(p,s.source,50.f);
    rtcOccluded1(scene,&shadow);
    return shadow.tfar<0 ? V{} : s.energy*(c/pi);
  }
  const V q=s.source-p;
  const float d2=q.dot(q), length=std::sqrt(d2);
  const V dir=q*(1.f/std::max(length,1.e-6f));
  float c=n.dot(dir);
  if (c<=0) return {};
  if (s.window) c*=std::abs(dir.dot(s.normal));
  auto shadow=ray(p,dir,length-.001f);
  rtcOccluded1(scene,&shadow);
  // A 20 cm luminous globe has finite energy even extremely close to the shade.
  return shadow.tfar<0 ? V{} : s.energy * (c/(pi*(d2+.04f)));
}

static std::vector<Sample> sequences(int count,const std::vector<Lamp>& lights) {
  std::vector<Sample> samples;
  const int n=int(lights.size());
  for(int i=0;i<count;i++) {
    const float t=(i+.5f)/count,a=i*2.39996323f;
    const V dir={std::cos(a)*std::sqrt(t),std::sin(a)*std::sqrt(t),std::sqrt(1-t)};
    // Equal sample counts per emitter produce low-noise direct shadows.
    const int slot=i%n;
    const float u=std::fmod(.351f+(i/n)*.75487767f,1.f);
    const float v=std::fmod(.736f+(i/n)*.56984029f,1.f);
    const auto& light=lights[slot];
    const float weight=float(count)/((count-1-slot)/n+1);
    if(light.radius==-2) {
      samples.push_back({dir,light.center.unit(),light.energy*weight,{},false,true});
    } else if(light.radius<0) {
      const V source=light.center + light.u*(u-.5f) + light.v*(v-.5f);
      const V normal=light.u.cross(light.v);
      const float area=std::sqrt(normal.dot(normal));
      samples.push_back({dir,source,light.energy*(area*weight),normal.unit(),true});
    } else {
      const float rad=light.radius*std::sqrt(u);
      const V disk={rad*std::cos(v*2*pi),0,rad*std::sin(v*2*pi)};
      samples.push_back({dir,light.center+disk,light.energy*weight,{},false});
    }
  }
  return samples;
}

int main(int argc,char** argv) {
  if(argc<4 || argc>6) return 1;
  const uint32_t first=argc==6 ? std::strtoul(argv[5],nullptr,10) : 0;
  const int depth=argc>=5 ? std::atoi(argv[4]) : 1;
  const int count=std::atoi(argv[1]);
  const float radius=std::atof(argv[2]),strength=std::atof(argv[3]);
  uint32_t n,nt;
  if(!std::fread(&n,4,1,stdin)||!std::fread(&nt,4,1,stdin)) return 2;
  if (first>=n) return 9;
  std::vector<Vertex> verts(n);
  std::vector<Triangle> faces(nt);
  std::vector<V> colors(n);
  if(std::fread(verts.data(),sizeof(Vertex),n,stdin)!=n ||
    std::fread(faces.data(),sizeof(Triangle),nt,stdin)!=nt ||
    std::fread(colors.data(),sizeof(V),n,stdin)!=n) return 3;
  uint32_t lampCount;
  float base,direct,indirect;
  if (!std::fread(&lampCount,4,1,stdin)||!std::fread(&base,4,1,stdin)||
      !std::fread(&direct,4,1,stdin)||!std::fread(&indirect,4,1,stdin)||
      !lampCount||lampCount>uint32_t(count)) return 7;
  std::vector<Lamp> lights(lampCount);
  if(std::fread(lights.data(),sizeof(Lamp),lampCount,stdin)!=lampCount) return 8;
  auto device=rtcNewDevice("threads=3");
  if(!device) return 4;
  auto scene=rtcNewScene(device);
  auto geo=rtcNewGeometry(device,RTC_GEOMETRY_TYPE_TRIANGLE);
  rtcSetSharedGeometryBuffer(geo,RTC_BUFFER_TYPE_VERTEX,0,RTC_FORMAT_FLOAT3,verts.data(),0,sizeof(Vertex),n);
  rtcSetSharedGeometryBuffer(geo,RTC_BUFFER_TYPE_INDEX,0,RTC_FORMAT_UINT3,faces.data(),0,sizeof(Triangle),nt);
  rtcCommitGeometry(geo);
  rtcAttachGeometry(scene,geo);
  rtcReleaseGeometry(geo);
  rtcCommitScene(scene);
  if(rtcGetDeviceError(device)!=RTC_ERROR_NONE) return 5;
  const auto samples=sequences(count,lights);
  int stride=19;
  while(std::gcd(stride,count)!=1) stride+=2;
  std::vector<uint8_t> result((n-first)*3);
  #pragma omp parallel for schedule(dynamic,192)
  for(uint32_t i=first;i<n;i++) {
    const V normal=verts[i].normal.unit(),p=verts[i].point+normal*.00058f;
    const V x=normal.cross(std::abs(normal.y)>.95f ? V{1,0,0}:V{0,1,0}).unit(),y=normal.cross(x);
    V sky{},bounce{};
    float contact=0;
    for(int j=0;j<count;j++) {
      const auto& s=samples[j];
      if(direct!=0)sky=sky+irradiance(scene,p,normal,s);
      V origin=p,d=x*s.dir.x+y*s.dir.y+normal*s.dir.z,throughput=white;
      int k=j;
      for(int level=0;level<std::max(1,depth);level++) {
        RTCRayHit rh{};
        rh.ray=ray(origin,d,32.f);
        rh.hit.geomID=RTC_INVALID_GEOMETRY_ID;
        rtcIntersect1(scene,&rh);
        if(rh.hit.geomID==RTC_INVALID_GEOMETRY_ID) break;
        const float distance=rh.ray.tfar;
        if(!level) {
          const float w=std::max(0.f,1-distance/radius);
          contact+=w*w;
        }
        if(!depth) break;
        V hit=V{rh.hit.Ng_x,rh.hit.Ng_y,rh.hit.Ng_z}.unit();
        if(hit.dot(d)>0) hit=hit*(-1.f);
        origin=origin+d*distance+hit*.00065f;
        const auto tri=faces[rh.hit.primID];
        const float u=rh.hit.u,v=rh.hit.v;
        const V rho=colors[tri.a]*(1-u-v)+colors[tri.b]*u+colors[tri.c]*v;
        // The cosine-weighted hemisphere PDF cancels the Lambertian cosine/pi.
        throughput=throughput*rho;
        k=(k*stride+7+level)%count;
        bounce=bounce+irradiance(scene,origin,hit,samples[k])*throughput;
        if(level+1>=depth || throughput.dot(throughput)<.0001f) break;
        k=(k*stride+13+level)%count;
        const auto q=samples[k].dir;
        const auto tangent=hit.cross(std::abs(hit.y)>.95f ? V{1,0,0}:V{0,1,0}).unit();
        d=tangent*q.x+hit.cross(tangent)*q.y+hit*q.z;
      }
    }
    const float ao=std::max(.07f,1-strength*contact/count);
    const V energy=(white*base + sky*(direct/count)+bounce*(indirect/count))*ao;
    const auto pack=[](float f){return uint8_t(std::clamp(f*128.f+.5f,0.f,255.f));};
    result[(i-first)*3]=pack(energy.x);
    result[(i-first)*3+1]=pack(energy.y);
    result[(i-first)*3+2]=pack(energy.z);
  }
  rtcReleaseScene(scene);
  rtcReleaseDevice(device);
  return std::fwrite(result.data(),1,result.size(),stdout)==result.size()?0:6;
}
