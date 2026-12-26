// Offline CPU baker. Build with a C++17 compiler, OpenMP and Embree 4.
#include <embree4/rtcore.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>

struct Vec {
  float x, y, z;
  Vec operator+(Vec a) const {return {x+a.x, y+a.y, z+a.z};}
  Vec operator*(float k) const {return {x*k,y*k,z*k};}
  Vec unit() const {return *this * (1.f/std::sqrt(std::max(1.e-20f,x*x+y*y+z*z)));}
  Vec cross(Vec a) const {return {y*a.z-z*a.y, z*a.x-x*a.z, x*a.y-y*a.x};}
};
struct Vertex { Vec point, normal; };
struct Triangle { uint32_t a,b,c; };

int main(int argc, char** argv) {
  if (argc != 4) return 1;
  const int samples = std::atoi(argv[1]);
  const float radius = std::atof(argv[2]), strength = std::atof(argv[3]);
  uint32_t n, nFaces;
  if (!std::fread(&n,4,1,stdin) || !std::fread(&nFaces,4,1,stdin)) return 2;
  std::vector<Vertex> verts(n);
  std::vector<Triangle> faces(nFaces);
  if (std::fread(verts.data(),sizeof(Vertex),n,stdin) != n ||
      std::fread(faces.data(),sizeof(Triangle),nFaces,stdin) != nFaces) return 3;
  auto device = rtcNewDevice("threads=3");
  auto scene = rtcNewScene(device);
  auto geometry = rtcNewGeometry(device,RTC_GEOMETRY_TYPE_TRIANGLE);
  rtcSetSharedGeometryBuffer(geometry,RTC_BUFFER_TYPE_VERTEX,0,RTC_FORMAT_FLOAT3,verts.data(),0,sizeof(Vertex),n);
  rtcSetSharedGeometryBuffer(geometry,RTC_BUFFER_TYPE_INDEX,0,RTC_FORMAT_UINT3,faces.data(),0,sizeof(Triangle),nFaces);
  rtcCommitGeometry(geometry);
  rtcAttachGeometry(scene,geometry);
  rtcReleaseGeometry(geometry);
  rtcCommitScene(scene);
  if (rtcGetDeviceError(device) != RTC_ERROR_NONE) return 4;

  // A golden-angle disk projected onto a hemisphere gives a cosine-weighted
  // sample distribution, with no random seams between duplicate vertices.
  std::vector<Vec> disk;
  for(int i=0;i<samples;i++) {
    const float p = (i+.5f)/samples, angle = i*2.39996323f;
    disk.push_back({std::cos(angle)*std::sqrt(p),std::sin(angle)*std::sqrt(p),std::sqrt(1-p)});
  }
  std::vector<uint8_t> result(n);
  #pragma omp parallel for schedule(dynamic,256)
  for (uint32_t i=0;i<n;i++) {
    const Vec normal = verts[i].normal.unit();
    const Vec p = verts[i].point + normal*.00055f;
    const Vec x = normal.cross(std::abs(normal.y)>.95f ? Vec{1,0,0} : Vec{0,1,0}).unit();
    const Vec y = normal.cross(x);
    float sum = 0;
    for (auto point:disk) {
      const Vec d = x*point.x + y*point.y + normal*point.z;
      RTCRayHit rh{};
      auto &r = rh.ray;
      r.org_x=p.x; r.org_y=p.y; r.org_z=p.z;
      r.dir_x=d.x; r.dir_y=d.y; r.dir_z=d.z;
      r.tnear=.0005f; r.tfar=radius; r.mask=~0u;
      rh.hit.geomID=RTC_INVALID_GEOMETRY_ID;
      rtcIntersect1(scene,&rh);
      if (rh.hit.geomID != RTC_INVALID_GEOMETRY_ID) {
        const float w = 1-r.tfar/radius;
        sum += w*w;
      }
    }
    result[i] = uint8_t(std::clamp(1-strength*sum/samples,0.f,1.f)*255+.5f);
  }
  rtcReleaseScene(scene);
  rtcReleaseDevice(device);
  return std::fwrite(result.data(),1,n,stdout)==n ? 0 : 5;
}
