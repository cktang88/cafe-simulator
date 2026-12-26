import * as T from 'three'
import type {Brand} from '../sim'
import {ball, batch, line, mat, shape, type Point} from './build'
import {decorate, finishGrain, panel, tau, type Sample, type Surface} from './merchSurface'

const {sin, cos, exp, abs} = Math
const mix = T.MathUtils.lerp
const pulse = (d:number) => exp(-d*d)

function fabric(color:string, brand:Brand, detail:boolean) {
  const colorant = new T.Color(color)
  const cloth = detail ? new T.MeshPhysicalMaterial({
    color, roughness: .89, sheen: .38, sheenRoughness: .86,
    sheenColor: colorant.clone().lerp(new T.Color(0xfff6e8), .28),
  }) : mat(color, .91)
  cloth.side = T.DoubleSide
  decorate(cloth, color, brand, detail)
  if (detail) finishGrain(cloth, 'cotton')
  const cord = mat(colorant.clone().multiplyScalar(.73), .92)
  const thread = mat(colorant.clone().multiplyScalar(1.13), .84)
  return {cloth, cord, thread}
}

// Piping and rows of topstitching follow the actual folded panels.
function seam(g:T.Group, m:T.Material, path:(t:number)=>Sample, radius:number, steps:number) {
  const points:Point[] = []
  for (let i = 0; i <= steps; i++) {
    const [x,y,z] = path(i/steps)
    points.push([x,y,z])
  }
  line(g, m, points, radius, 5, steps)
}

export function hat(g:T.Group, color:string, brand:Brand, detail:boolean) {
  const {cloth, cord, thread} = fabric(color, brand, detail)
  const front = (u:number) => tau * (u - .5)
  const crown:Surface = (u, v) => {
    const a = front(u), elevation = v * tau / 4
    const seam = cos(a) > .76 ? 0 : pulse(10 * sin(3*a))
    const b = cos(a), c = sin(a), stiff = Math.max(0, b)
    const tension = (1 - v)**2 * (1 - .8 * stiff)
    const rumple = 1.4 * sin(16*a + 6*v) + 1.8 * cos(9*a - 5*v) + .66 * sin(23*a)
    const band = 2.8 * pulse((v - .087) * 29)
    const r = Math.max(0, cos(elevation)) ** (.83 - .14*stiff)
    const fit = 1 + (.012*rumple - .003*band)*tension - .013*seam
    const x = c * 94 * r * fit
    const y0 = 23 + 16 * stiff**4 - 20 * Math.max(0,-b) - 2.6 * c*c
    const y = mix(y0,124,sin(elevation)) + tension * .59 * rumple
    const z = b * 99 * r * fit - 5*v
    return [x,y,z,.985 - .17*seam - .06*band*tension - .12*pulse(v*30)]
  }
  panel(g, cloth, detail ? 168 : 48, detail ? 39 : 14, crown, {
    closed: true,
    print: (u, _, p) => [.5 + front(u) * 81 / 69, .5 + (p[1] - 76) / 62],
    texture: (u,v) => [27*u,7*v],
  })
  seam(g, cord, t => crown(t,.004),1.28,detail ? 96 : 32)
  if (detail) {
    seam(g, thread, t => crown(t,.026),.36,108)
    for (let k = 0; k < 6; k++) {
      if (k !== 3) for (const side of [-1,1]) {
        const a = k/6 + .0053 * side
        seam(g, cord, t => crown(a,.04+.92*t),.336,27)
      }
      const u = (k + .5)/6
      const [x,y,z] = crown(u,.592)
      const normal = new T.Vector3(sin(front(u)), .92, cos(front(u))).normalize()
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),normal)
      const ring = shape(g, new T.TorusGeometry(2.5,.77,6,18), thread, x,y,z)
      ring.quaternion.copy(q)
      const hole = ball(g,cord,x,y,z,2.18,12)
      hole.scale.z = .25
      hole.quaternion.copy(q)
      hole.position.addScaledVector(normal,.21)
    }
  }
  const button = ball(g, thread, 0,124,-5,7,detail ? 24 : 10)
  button.scale.y = .565

  // The bill fans out from the sweatband. The outer edge curves across
  // the forehead, dipping along the sides like a pressed baseball cap.
  const brim:Surface = (u,v) => {
    const a = (u - .5)*Math.PI
    const s = sin(a), edge = cos(a)
    const join = .5 + Math.asin(.89*(2*u-1))/tau
    const [x0,y0,z0] = crown(join, .004)
    const x = mix(x0,91*s,v)
    const y = mix(y0,31 - 28.3*s*s,v) - 2.1*sin(v*Math.PI)
    const z = mix(z0,46 + 128*edge**.78,v)
    return [x,y,z,1 - .46*exp(-12*v)]
  }
  const nx = detail ? 68 : 24, ny = detail ? 18 : 5
  panel(g, cloth, nx, ny, brim, {flip:true,texture:(u,v)=>[u*8,v*4]})
  panel(g, cloth, nx, ny, (u,v) => {
    const [x,y,z] = brim(u,v)
    return [x,y-2.5,z,.71]
  }, {texture:(u,v)=>[u*8,v*4]})
  panel(g, cloth, nx, 2, (u,v) => {
    const [x,y,z] = brim(u,1)
    return [x,y-2.5*(1-v),z,.76]
  })
  if (detail) {
    for (let k = 0; k < 6; k++) {
      seam(g, k%2 === 0 ? thread : cord, u => {
        const [x,y,z] = brim(u, .966 - k*.044)
        return [x,y+.08,z]
      },.32,68)
    }
  }
  batch(g)
  g.rotation.y = -.19
  g.position.set(.0068,0,-.037)
}

export function tote(g:T.Group, color:string, brand:Brand, detail:boolean) {
  const {cloth, cord, thread} = fabric(color,brand,detail)
  // Quarter perimeter of a 386 x 98 mm canvas tote with 16 mm corners.
  const quarter = 177 + 8*Math.PI + 33
  const wall:Surface = (u,v) => {
    const d = abs(u-.5) * 4 * quarter
    const h = Math.min(d, 2*quarter - d)
    const turn = T.MathUtils.clamp((h-177)/16, 0, Math.PI/2)
    const x0 = Math.sign(u-.5) * (Math.min(h,177) + 16*sin(turn))
    const face = d > quarter ? -1 : 1
    const z0 = face * (33 + 16*cos(turn) - Math.max(0,h-177-8*Math.PI))
    const lateral = abs(x0)/193, rim = v**4, floor = (1-v)**3
    const gusset = (1-abs(z0)/49)**2
    const gather = pulse((abs(x0)-86)/16)
    const corner = pulse((abs(x0)+85*v - 184)/8) + pulse((abs(x0)-70*v - 156)/9)
    const warp = .061*x0 + 2.6*v + .86*sin(5*v+x0*.023)
    const drape = 3.8*sin(x0*.023+1.8*v) + 3.7*cos(7.5*v + .015*x0) + 1.6*sin(warp)
    const fold = (.75 + 1.1*lateral)*sin(1.67*warp) + .35*sin(x0*.228+v*7)
    const compression = (8*corner + 2.2*cos(49*v+x0*.056))*floor*lateral
    const x = x0 * (.936 + .089*v - gusset*(.026+.179*rim)) + drape*.43*v
    const y = 1.4 + 367*v + (2*sin(x0*.057)+3*cos(x0*.019)+6*gather)*rim + 5*lateral**4*floor
    const z = z0 * (.984 - .49*rim) + face*(drape + fold*lateral - compression + 5.4*gather*rim)
    return [x,y,z,.974 - .26*gusset - .28*floor*corner - .14*floor - .12*gather*rim]
  }
  const n = detail ? 192 : 60
  panel(g, cloth, n, detail ? 54 : 16, wall, {
    closed:true,
    print:(u,_,p) => [.5 + (u-.5)*4*quarter/204,.5 + (p[1]-185)/204],
    texture:(u,v) => [u*34,v*13],
  })
  // Pinch the rounded bottom inwards to close the bag.
  panel(g, cloth, n, 3, (u,v) => {
    const [x,y,z] = wall(u,0)
    return [x*v,y*v,z*v,.63]
  }, {closed:true})
  for (const h of [0.003, .924, .998]) {
    seam(g,cord,t=>wall(t,h),h === .924 ? .84 : 1.43,detail ? 160 : 54)
  }
  if (detail) {
    for (const u of [.307,.693,.193,.807]) seam(g,cord,t=>wall(u,t),.83,57)
    for (const v of [.932,.986]) seam(g,thread,u=>wall(u,v),.52,160)
  }

  // Two separate straps lie flat against the canvas, then bend over the
  // opening. A slight asymmetry keeps the rear loop visible.
  for (const side of [-1,1]) {
    const arc = new T.CatmullRomCurve3([
      [-86,341,33],[-87,385,31],[-86,461,25],[-72,536,14],
      [-42,578,1],[0,590,0],[41,578,2],[73,533,11],[86,462,22],[87,385,28],[86,341,31],
    ].map(([x,y,z],i) => {
      const gap = sin(i*Math.PI/10)
      return new T.Vector3(x + (side<0 ? -11*gap : 2*gap), y - (side<0 ? 19*gap : 0),
        side * (z + 15 + 4*sin(i*.58)))
    }))
    const strap:Surface = (u,v) => {
      const p = arc.getPoint(v), t = arc.getTangent(v)
      const w = u-.5
      const fold = .65*cos(12*w) + .9*cos(6*w)
      const x = p.x + t.y*w*31, y = p.y - t.x*w*31
      const z = p.z + side*(fold + w*4*sin(9.3*v))
      // Anchor the tabs to the folded hem even on the rippled rear face.
      const end = Math.min(v, 1-v)
      if (end < .14) {
        const localX = x / (4*quarter)
        const [hx,hy,hz] = wall(side > 0 ? .5+localX : (x<0 ? -localX : 1-localX),
          .925 + Math.min(.074,end*1.19))
        const f = T.MathUtils.smoothstep(end,.055,.14)
        return [mix(hx,x,f),mix(hy,y,f),mix(hz + 2*side,z,f),.91]
      }
      return [x,y,z,.97 - .18*abs(w)]
    }
    panel(g,cloth, detail ? 12 : 4, detail ? 67 : 18,strap,{texture:(u,v)=>[u,22*v]})
    if (detail) {
      for (const u of [.079,.921]) seam(g,thread,t=>strap(u,t),.56,66)
      for (const end of [0,1]) for (const s of [0,1]) {
        seam(g,cord,t=>strap(s ? t : 1-t,end ? 1-.062*t : .062*t),.69,8)
      }
    }
  }
  batch(g)
}
