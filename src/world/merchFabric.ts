import * as T from 'three'
import type {PrintBrand} from '../identity/merchPrint'
import {ball, batch, box, cyl, line, mat, shape, type Point} from './build'
import {decorate, finishGrain, panel, tau, type Sample, type Surface} from './merchSurface'

const {sin, cos, exp, abs} = Math
const mix = T.MathUtils.lerp
const pulse = (d:number) => exp(-d*d)

function fabric(color:string, brand:PrintBrand, detail:boolean) {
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

export function hat(g:T.Group, color:string, brand:PrintBrand, detail:boolean) {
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

export function tote(g:T.Group, color:string, brand:PrintBrand, detail:boolean) {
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
    const tension=pulse((abs(x0)-86*(.7+.3*v))/18)
    const wrinkle=pulse((abs(x0)-86*v)/22)-pulse((abs(x0)-96*v)/38)
    const y = 2 + 367*v + (2*sin(x0*.057)+3*cos(x0*.019)+9*gather-6*lateral**3)*rim + 5*lateral**4*floor
    const z = z0 * (.984 - .49*rim) + face*(drape + fold*lateral - compression + 5.4*gather*rim
      + 26*wrinkle*v + 4.1*tension + 3*sin(12*v+x0*.017)*lateral)
    return [x,y,z,.974 - .26*gusset - .28*floor*corner - .14*floor - .17*gather*rim
      -.065*tension-.09*pulse(25*(v-.92))-.15*pulse((abs(x0)-169)/12)]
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
      return new T.Vector3(x + (side<0 ? -11*gap : 2*gap), y - (side<0 ? 12*gap*(1-gap) : 0),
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
    if (detail)for (const u of [.079,.921]) seam(g,thread,t=>strap(u,t),.56,66)
    if(detail||side>0){
      for (const end of [0,1]) for (const s of [0,1]) {
        seam(g,thread,t=>strap(s ? t : 1-t,end ? 1-.062*t : .062*t),detail?.69:.86,detail?8:4)
      }
    }
  }
  batch(g)
}

export function shirt(g:T.Group, color:string, brand:PrintBrand, detail:boolean) {
  const {cloth, cord, thread} = fabric(color,brand,detail)
  const pit = .64, opening = .39
  // Front and back share the same cut at the hem, side seams and shoulders.
  // The crew neck dips lower in front, exposing the hanger through the collar.
  const body = (side:number):Surface => (u,v) => {
    const s = 2*u-1, lateral = abs(s)
    const atNeck = Math.sqrt(Math.max(0,1-(s/opening)**2))
    const shoulder = 655 - 47*s*s - (side > 0 ? 77 : 23)*atNeck
    const hem = 6 + 4.3*sin(4*s+.3) + 3.6*s*s + 2.7*sin(13*s-v*2) + 1.7*cos(18*s+v*.37)
    const y = mix(hem, shoulder, v)
    const width = 227 + 19*(1-v) - 6.5*sin(v*Math.PI)**2
    const arm = Math.max(0,(v-pit)/(1-pit))
    const armpit = pulse(11*(v-pit))*lateral**4
    const x = s*(width - 13*sin(arm*Math.PI)**2) + 1.3*sin(v*12.7)
      + (2.9*cos(14*v)+2.8*sin(27*v))*lateral**3*(1-v) - 9.5*(1-v)**2
    const t = T.MathUtils.smoothstep(v,.85,1)
    const round = Math.max(0, 1-s*s)**.42
    const back = 3.8*sin(3*v+5*s)*(1-v)
    const sleeve = 47*Math.max(0,1-(arm*2-1)**2)**.67
    // Gravity puts broad vertical folds below the chest. Narrower diagonal
    // wrinkles run from the sleeve seam as the hanger pulls on each shoulder.
    const folds = 3.1*sin(s*8+2.7*v) + 3.3*cos(s*15 + sin(3*v) + v*2)
      + 1.7*sin(s*24 + 2*v + .86*cos(11*v+s*5))
    const gather = (2.7*sin(32*s + 9*v) + 5.4*cos(s*22 + v*13))*lateral**2
    const drape = (3.4*sin(47*v + lateral*9) - 5.6*cos(26*v + lateral*16)) * pulse((v-.65)*4.7)
    const hemTurn = 2.2*pulse((v-.012)*58) - .85*pulse((v-.039)*111)
    const crease = s-.21*sin(3.5*v+s*2.3)+.04*sin(6.5*v)
    const ripples = 8.5*sin(13*crease)+4.7*cos(20*s+6*v+1.1*sin(s*4+v*6))
    const ridges = pulse(23*(s-.56-.1*v))-pulse(16*(s+.55-.094*v))
    const chest = 35 + 10*sin(3*v) + folds*(1.4-.71*v) + gather + lateral*drape + hemTurn
      + (ripples+11*ridges)*(1-v*.8)*(1-.53*pulse(s*4)*pulse((v-.61)*6))
    const z = back + side*(mix(round*chest, atNeck*(side>0 ? 41 : 26),t) + sleeve*lateral**5)
    const shade = .97 - .32*armpit - .26*pulse(v*60) - .19*pulse((1-v)*45)*atNeck
      - .13*pulse((v-.041)*69) - .105*pulse(ripples*.22+1.4)*(1-v) - .08*abs(ridges)*(1-v)
      - .32*lateral**5*(1-arm) - (side===-1?.4*pulse((v-.968)*14)*atNeck:0)
    return [x,y,z,shade]
  }
  for (const side of [1,-1]) {
    const cut = body(side)
    panel(g,cloth,detail ? 90 : 36,detail ? 75 : 27,cut,{
      flip: side < 0,
      print: side === 1 ? (_,__,p) => [.5+p[0]/213,.5+(p[1]-401)/213] : undefined,
      texture: (u,v,p) => [15*u,p[1]/29],
    })
    seam(g,cord,t=>cut(t,0),1.8,detail ? 76 : 24)
    if (detail) {
      for (const v of [.034,.041]) seam(g,thread,t=>cut(t,v),.7,80)
      for (const s of [0,1]) seam(g,cord,t=>cut(s,t*pit),1.15,48)
    }

    const neck:Surface = (u,v) => {
      const a = Math.PI*u
      const [x,y,z] = cut(.5-.5*opening*cos(a),1)
      const rib = .7*sin(112*a)+1.2*sin(Math.PI*v)
      return [x*(1-.16*v),mix(y,660,.2*v)+5*v,
        z*(1-.14*v) + side*(1.65+rib)*sin(a),.95 - .18*pulse(7*v)]
    }
    panel(g,cloth,detail ? 84 : 24,detail ? 8 : 3,neck,{
      flip: side < 0,
      texture:(u,v)=>[u*8,v*.66],
    })
    seam(g,cord,t=>neck(t,0),1.28,detail ? 64 : 21)
    seam(g,thread,t=>neck(t,1),1.74,detail ? 64 : 21)
  }

  for (const side of [1,-1]) {
    // Fit a closed tube to the exact armhole boundary. The outer edge of
    // each cuff hangs a little higher than the inner edge, even from behind.
    const front = body(1), back = body(-1)
    const sleeve:Surface = (u,v) => {
      const a = tau*u, s = .5-.5*cos(a)
      const [x0,y0,z0] = (u <= .5 ? front : back)(side > 0 ? 1 : 0,pit+(1-pit)*s)
      const seam = pulse(34*(v-.878))
      const x = side*(286 + 59*(2*s-1) + 3.1*sin(4*a))
      const y = 357 + 58*(2*s-1) + 4.7*cos(3*a) + side*5.6
      const depth = sin(a) * (47 + 5*sin(4*a+v) + 1.9*cos(8*a-2*v))
      const belly = sin(Math.PI*v)
      return [mix(x0,x,v) + side*belly*(24*s-8), mix(y0,y,v) + belly*9*s,
        mix(z0,depth,v) + sin(a)*(belly*(8 + 9*sin(6*a+v)) - 2.1*seam+5*cos(a*7-4*v)),
        .975 - .41*(1-s)**3 - .28*pulse(22*v) - .21*seam - .15*pulse((v-.97)*41)]
    }
    panel(g,cloth,detail ? 72 : 24,detail ? 33 : 9,sleeve,{
      closed:true,flip:side>0,
      texture:(u,v)=>[u*13,v*6],
    })
    seam(g,cord,t=>sleeve(t,1),1.55,detail ? 68 : 24)
    if (detail) {
      seam(g,cord,t=>sleeve(t,0),1.41,68)
      for (const v of [.869,.9]) seam(g,thread,t=>sleeve(t,v),.72,68)
    }
  }

  // Folded neck tape sits behind the collar. On the shop hanger the
  // hangtag is threaded through the shoulder, clear of the paid artwork.
  const tape=mat(0xefe4cf,.91)
  const yarn=mat(0x453729,.88)
  box(g,tape,0,608,-20,32,43,1.2)
  for(let i=0;i<3;i++)box(g,yarn,0,617-i*5,-19.3,20-3*i,1,.3)
  if(!detail){
    line(g,yarn,[[202,605,5],[194,594,28],[186,567,49],[179,519,58],[178,506,57]],1.28,5,9)
    const card=new T.Group()
    g.add(card)
    card.position.set(172,471,57)
    card.rotation.z=-.164
    box(card,tape,0,0,0,45,84,1.6)
    box(card,yarn,0,-31,0,45,12,1.8)
    for(let i=0;i<3;i++)box(card,yarn,0,13-i*7,1,30-i*3,i?1.6:2.5,.45)
    const eye=cyl(card,yarn,0,34,0,3.4,2,3.4,10)
    eye.rotation.x=Math.PI/2
  }
  const hanger = mat(0xb1794a,.4)
  const brushed = mat(0xcfcbbe,.28,.85)
  line(g,hanger,[[-147,540,0],[-100,588,0],[-72,611,0],[-45,639,0],[0,646,0],[45,639,0],[72,611,0],[100,588,0],[147,540,0]],
    8.2,detail ? 14 : 7,detail ? 37 : 14)
  line(g,brushed,[[0,651,0],[0,679,0],[1,693,0],[14,706,0],[29,722,0],[32,744,0],
    [24,761,0],[8,772,0],[-13,772,0],[-29,760,0],[-34,741,0]],
    3.5,detail ? 12 : 6,detail ? 42 : 16)
  ball(g,brushed,-34,741,0,3.53,detail ? 10 : 7)
  batch(g)
}
