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
}

export function vessel(p:ProductDesign):Vessel {
  const id = p.base
  // Floor height, lip height, inner radii at floor and lip, fill fraction.
  const tall = p.temp === 'iced'
  const tea = id.endsWith('-tea')
  const short = id === 'cortado'
  const shot = id === 'espresso'
  const flat = id === 'flat-white'
  const chocolate = id === 'mocha'
  const clear = tall || tea || short || chocolate
  const [floor, rim, base, mouth, limit] = tall ? [9,149,29.4,38.8,.919]
    : shot ? [12,60,14.2,27.3,.602]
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
export function crystal() {
  const m = new T.MeshPhysicalMaterial({
    color:0xc4dbd7, transparent:true, depthWrite:false, opacity:.115,
    roughness:.079, metalness:0, specularIntensity:1.65, ior:1.51,
  })
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 glassView = normalize(vViewPosition);
      vec3 glintDir = reflect(-glassView, normal);
      float incidence = abs(dot(glassView, normal));
      float reflection = pow(1.0 - incidence, 3.0);
      vec3 spec = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
      float shine = dot(spec, vec3(.27,.58,.15));
      vec2 key = abs(glintDir.xy - vec2(.65,.16));
      vec2 fill = abs(glintDir.xy - vec2(-.84,.19));
      float panes = (1.-smoothstep(.016,.064,key.x)) * (1.-smoothstep(.46,.86,key.y))
                  + .6 * (1.-smoothstep(.012,.046,fill.x)) * (1.-smoothstep(.61,.79,fill.y));
      panes *= smoothstep(.24,.52,glintDir.z);
      outgoingLight = mix(vec3(.021,.014,.011),outgoingLight,.25) + spec*1.24 + vec3(.94,.92,.86)*panes;
      diffuseColor.a = clamp(.057 + .34*reflection + .413*shine + .24*panes,.05,.87);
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
  const high = edge*.245
  vesselWall(g, m, n, [
    [0,2],[foot+2,2],[foot+4,0,.78],[foot+7,0,.84],[foot+8,1.6],
    [edge*.68,5],[edge*.94,high-6],[edge-1.29,high-4.1],[edge-.34,high-3.1],[edge,high-2.1],
    [edge-.27,high-.9],[edge-1.37,high-.13],[edge-2.72,high],[edge-4.3,high-.53],
    [edge*.87,high-3.32],[edge*.69,9.3,.96],[foot+9,7.22,.92],[foot+7,7.34,.83],
    [foot+5.66,7.03,.72],[foot+4.7,6.08,.59],[foot+2.7,5.69,.41],[foot,5.67,.29],[0,5.64,.28],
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
  const thickness = clear ? 2.04 : 4.18
  const m = clear ? crystal() : mat(cup.glaze,.209)
  const bottom = cup.saucer ? 5.6 : 0, a = radius(0), r = radius(1)
  const profile:Profile[] = clear ? [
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
    // The thick foot and rolled upper bead catch the long window reflections.
    const edge = new T.MeshStandardMaterial({color:0x52483c,roughness:.124,metalness:.56,
      transparent:true,opacity:.37,depthWrite:false})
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
