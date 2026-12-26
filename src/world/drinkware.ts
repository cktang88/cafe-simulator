import * as T from 'three'
import type {ProductDesign} from '../sim'
import {mat, shape} from './build'
import {panel, tau} from './merchSurface'

// Millimeters inside a drink model. The game-facing root is in meters.
export type Vessel = {
  floor:number
  rim:number
  level:number
  clear:boolean
  radius:(fraction:number) => number
  facets:number
  glaze:number
  handled:boolean
  saucer:number
  takeaway?:boolean
}

export function vessel(p:ProductDesign,takeaway=false):Vessel {
  const id = p.base
  // Floor height, lip height, inner radii at floor and lip, fill fraction.
  const tall = p.temp === 'iced'
  const tea = id.endsWith('-tea')
  const short = id === 'cortado'
  const shot = id === 'espresso'
  const flat = id === 'flat-white'
  const chocolate = id === 'mocha'
  if(takeaway){
    // Uncoated paper in three sizes, or a taller clear cup with a thin
    // wall. Leave space for foam and the underside of the snap-on lid.
    const [floor,rim,a,b]=tall?[5,149,29.6,39.8]:shot?[5,62,21,29.5]:
      flat||short?[6,87,26,37.4]:[6,109,29,42.3]
    const radius=(t:number)=>a+(b-a)*t
    const headroom=id==='cappuccino'?21:p.topping==='foam'?15:shot?14:tall?13:10
    return {floor,rim,radius,level:rim-headroom,clear:tall,facets:0,handled:false,
      saucer:0,glaze:0xfff1d7,takeaway}
  }
  const clear = tall || tea || short || chocolate
  const [floor, rim, base, mouth, limit] = tall ? [9,149,29.4,38.8,.919]
    : shot ? [12,57,13.8,26.2,.746]
    : tea ? [12,79,24,46,.852]
    : short ? [8,85,23,34,.928]
    : chocolate ? [9,112,29,40,.949]
    : flat ? [13,72,22,44,.941]
    : id === 'cappuccino' ? [13,71,21,45,.95]
    : id === 'americano' || id === 'filter' ? [14,88,22,42,.847]
    : [14,79,24,50,.955]
  const curvature = tall || short || chocolate ? 0 : shot ? .38 : .68
  const radius = (t:number) => base + (mouth-base) * t * (1 + curvature*(1-t))
  return {
    floor, rim, radius, clear,
    level: floor + (rim-floor) * limit,
    facets: short ? 10 : 0,
    glaze: flat ? 0x577059 : id === 'filter' ? 0xa35438 : 0xfff7ea,
    handled: !tall && !short,
    saucer: tall || short || chocolate ? 0 : shot ? 55 : flat ? 69 : 76,
  }
}

type Profile = [r:number, h:number, occlusion?:number]

function vesselWall(g:T.Group, m:T.Material, n:number, profile:Profile[], facets=0) {
  return panel(g, m, n, profile.length-1, (u,v) => {
    const [r,h,ao] = profile[Math.round(v*(profile.length-1))]
    const a = u*tau
    const rib = facets ? .89 * T.MathUtils.smoothstep(h,4,10) * (1-T.MathUtils.smoothstep(h,51,65)) : 0
    const f = r + rib*Math.cos(a*facets)
    return [f*Math.sin(a),h,f*Math.cos(a),ao]
  }, {closed:true})
}

// The room uses a cached background and a separate dynamic pass. Use the
// environment probe plus Fresnel edges instead of a second full-screen
// transmission pass for every glass. The opaque liquid supplies its tint.
function crystal(cup:Vessel) {
  const m = new T.MeshPhysicalMaterial({
    color:0xc4dbd7, transparent:true, depthWrite:false, opacity:.115,
    roughness:.079, metalness:0, specularIntensity:1.65, ior:1.51,
  })
  m.onBeforeCompile = shader => {
    shader.uniforms.drinkDimensions = {value:new T.Vector3(cup.floor,cup.rim,cup.saucer ? 5.6 : 0)}
    shader.vertexShader = 'varying float glassY;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n glassY = position.y;')
    shader.fragmentShader = 'varying float glassY; uniform vec3 drinkDimensions;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 glassView = normalize(vViewPosition);
      vec3 glintDir = reflect(-glassView,normal);
      float incidence = abs(dot(glassView,normal));
      float reflection = pow(1.0 - incidence,2.7);
      float floorY = drinkDimensions.x, rimY = drinkDimensions.y;
      float h = (glassY-drinkDimensions.z)/(floorY-drinkDimensions.z);
      float foot = 1. - smoothstep(.92,1.2,h);
      float rim = smoothstep(rimY-2.1,rimY-.6,glassY);
      // Long, soft pane reflections with narrow mullions and a brighter
      // lipped edge. The viewing angle moves each reflection separately.
      float x = normal.x + .17*glintDir.x + .039*glintDir.y;
      float panes = .41*(1.-smoothstep(.017,.072,abs(x-.66)))
                  + .57*(1.-smoothstep(.004,.018,abs(x-.78)))
                  + .89*(1.-smoothstep(.007,.032,abs(x+.97)))
                  + .49*(1.-smoothstep(.023,.12,abs(x+.83)))
                  + .14*(1.-smoothstep(.04,.13,abs(x+.17)));
      float daylight = smoothstep(.02,.9,glassY/rimY);
      float line = panes * (.41+.67*daylight);
      float lens = .19+.14*sin(14.*x+6.*h)+.22*sin(9.*x-7.*h)+.13*sin(22.*x+h);
      float pool = (1.-smoothstep(.02,.17,abs(h-.28-.04*sin(x*8.))))*foot;
      vec3 spec = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
      float shine = dot(spec,vec3(.27,.58,.15));
      float light = line*.78 + (foot+rim)*(.07 + .45*lens + .94*line) + pool*.49;
      outgoingLight = max(vec3(.009),mix(vec3(.013,.008,.004),outgoingLight,.127)
        + spec*1.24 + vec3(1.,.975,.92)*light);
      diffuseColor.a = clamp(.047 + .53*reflection + .44*shine + .32*line
        + .43*foot + .29*rim + .25*pool,.045,.96);
      #include <opaque_fragment>
    `)
  }
  return m
}

function handle(g:T.Group, cup:Vessel, surface:T.Material, detail:boolean) {
  const r = cup.radius(1)
  const shot = r < 30, glass = cup.clear
  const h = cup.rim - cup.floor, top = cup.rim - (shot ? 11 : 13)
  const end = cup.floor + h*(glass ? .18 : .24)
  const x = cup.radius(1 - (cup.rim-top)/h) + (glass ? 1 : 2.1)
  const width = shot ? 23 : 29
  const y = (top + end)/2
  const path = new T.CatmullRomCurve3([
    [x-1,top],[x+width*.37,top+4.3],[x+width*.77,top+3.3],
    [x+width,top-4],[x+width,y],[x+.79*width,y-(y-end)*.61],
    [x+.3*width,end+1.3],[cup.radius(.21)+1,end],
  ].map(([x,y])=>new T.Vector3(x,y,0)))
  const mesh = panel(g, surface, detail ? 20 : 9, detail ? 42 : 19, (u,v) => {
    const p = path.getPoint(v), t = path.getTangent(v)
    const joint = Math.exp(-Math.min(v,1-v)*24)
    const size = (shot ? 4.2 : glass ? 4.3 : 5.5) * (1 + .32*joint)
    const a = u*tau, w = size*Math.sin(a)
    return [p.x-t.y*w,p.y+t.x*w,size*1.28*Math.cos(a),1-.23*joint]
  }, {closed:true,flip:true})
  if (glass) mesh.renderOrder = 4
}

function saucer(g:T.Group, cup:Vessel, n:number) {
  const edge = cup.saucer, foot = cup.radius(0)
  const m = mat(cup.clear ? 0xfff8ed : cup.glaze,.222)
  const high = edge*.27
  vesselWall(g, m, n, [
    [0,2],[foot+2,2],[foot+4,0,.78],[foot+7,0,.84],[foot+8,1.6],
    [edge*.68,5],[edge*.94,high-6],[edge-1.29,high-4.1],[edge-.34,high-3.1],[edge,high-2.1],
    [edge-.27,high-.9],[edge-1.37,high-.13],[edge-2.72,high],[edge-4.3,high-.53],
    [edge*.87,high-3.32],[edge*.69,9.3,.8],[foot+9,7.22,.64],[foot+7,7.34,.56],
    [foot+5.66,7.03,.5],[foot+4.7,6.08,.44],[foot+2.7,5.69,.41],[foot,5.67,.29],[0,5.64,.28],
  ])
  if (!cup.clear && cup.glaze !== 0xfff7ea) {
    const trim = shape(g,new T.TorusGeometry(edge-1.62,.65,6,n),mat(0xb89a6f,.42),0,high-.25,0)
    trim.rotation.x = Math.PI/2
  }
}

export function makeVessel(g:T.Group, cup:Vessel, detail:boolean) {
  const {floor, rim, radius, clear} = cup
  const n = detail ? (cup.facets ? 120 : 96) : cup.facets ? 40 : 36
  if (cup.saucer) saucer(g,cup,n)
  if(cup.takeaway&&!clear){
    const a=radius(0),b=radius(1)
    const kraft=mat(cup.glaze,.83)
    const wall=vesselWall(g,kraft,n,[
      [0,3.2,.46],[a-1,3,.48],[a-.8,.34,.63],[a-.5,0,.73],[a+.1,0,.87],[a+.37,.62,.76],
      [a+.43,2,.89],[a+.48,4,.95],[a+.64,floor],[b+.37,rim-4,.94],[b+.55,rim-2,.68],
      [b+2.1,rim-2,.79],[b+2.45,rim-.72,.88],[b+1.8,rim+.3],[b+.66,rim+.19],
      [b,rim-.35],[b,rim-3,.92],[radius(.56),floor+(rim-floor)*.56,.7],[a,floor,.31],[0,floor,.45],
    ])
    wall.name='paper-cup'
    return
  }
  const thickness = cup.takeaway ? .86 : clear ? 2.04 : 4.18
  const m = clear ? crystal(cup) : mat(cup.glaze,.209)
  const bottom = cup.saucer ? 5.6 : 0, a = radius(0), r = radius(1)
  const profile:Profile[] = cup.takeaway ? [
    [0,2,.62],[a-4,2,.79],[a-1,0,.64],[a+.18,0,.72],[a+.5,.72,.8],[a+.6,3,.79],
  ] : clear ? [
    [0,bottom+1.2,.52],[a-3,bottom+.85,.7],[a-.8,bottom,.57],[a+1,bottom,.63],
    [a+1.94,bottom+1.16,.81],[a+2.1,bottom+3],
  ] : [
    [0,bottom+2,.56],[a-3,bottom+2,.59],[a-2,bottom+.3,.68],[a,bottom,.7],
    [a+1,bottom+.42,.74],[a+1.5,bottom+2.2,.75],[a+1.52,bottom+3.9,.77],[a+2,floor-3,.8],[a+4,floor-1,.84],
  ]
  const steps = detail ? 22 : 9
  for (let i=0;i<steps;i++) {
    const t = i/steps
    profile.push([radius(t)+thickness,floor+(rim-floor)*t,.88+.12*Math.min(1,t*4)])
  }
  const h = thickness*.5
  for (let i=0;i<=8;i++) {
    const phi = Math.PI*i/8
    profile.push([r+h*(1+Math.cos(phi)),rim-h+h*Math.sin(phi)])
  }
  for (let i=steps-1;i>=0;i--) {
    const t = i/steps
    profile.push([radius(t),floor+(rim-floor)*t,clear ? .9 : .39+.6*t])
  }
  profile.push([a-3,floor-.52,.48],[0,floor-.62,.64])
  const wall = vesselWall(g,m,n,profile,cup.facets)
  if (clear) {
    wall.renderOrder = 5
    const edge = new T.MeshStandardMaterial({color:0x52483c,roughness:.124,metalness:.56,
      transparent:true,opacity:.37,depthWrite:false})
    if(cup.takeaway){
      // Snap beads at the lip and base catch narrow reflections on PET.
      for(const [height,rad,width] of [[rim-.34,r+1.22,1.14],[rim-4,r+.93,.52],
        [rim-6.4,r+.79,.43],[floor,a+.88,.6],[floor+2,a+1,.42]]){
        const band=shape(g,new T.TorusGeometry(rad,width,6,n),edge,0,height,0)
        band.rotation.x=Math.PI/2
        band.renderOrder=6
      }
      wall.name='cold-cup'
      return
    }
    // The thick foot and rolled upper bead catch the long window reflections.
    for (const [height,rad,width] of [[rim-.62,r+1.19,.43],[bottom+1.25,a+1.38,.58],[floor-.32,a,.38]]) {
      const rim = shape(g,new T.TorusGeometry(rad,width,6,n),edge,0,height,0)
      rim.rotation.x = Math.PI/2
      rim.renderOrder = 6
    }
  } else if (cup.glaze !== 0xfff7ea) {
    vesselWall(g,mat(0xc6996a,.34),n,[[r+4.22,rim-3.34],[r+4.34,rim-2.1],[r+4.1,rim-.77],[r+3.3,rim-.07],[r+2.2,rim+.25],[r+.75,rim-.27]])
  }
  if (cup.handled) handle(g,cup,m,detail)
}
