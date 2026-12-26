import * as T from 'three'
import type {ProductDesign} from '../sim'
import {group, mat, random, vec} from './build'
import {Details} from './drinkDetails'
import {panel, tau} from './merchSurface'

// Model the pith, peel, pulp segments and fine juice vesicles on both
// sides. The slice leans back against the inside edge of the glass.
function lemon(parent:T.Group, r:number, detail:boolean) {
  const wheel = group(parent,r*.305,-r*.132,r*.667,.428)
  wheel.rotation.order = 'YXZ'
  wheel.rotation.x = .109
  const fruit = new Details()
  const rind = new T.CylinderGeometry(1,1,1,detail ? 57 : 24)
  const angle = new T.Euler(Math.PI/2,0,0)
  const radius = r*.522
  const disk = (size:number,h:number,c:number) =>
    fruit.add(rind,c,vec(0,0,0),vec(size,h,size),angle)
  disk(radius,4.53,0xf5af0d)
  disk(radius*.909,4.82,0xfff6cf)
  const seeds = new T.SphereGeometry(1,7,4), rng = random(3)
  for (let i=0;i<10;i++) {
    const start = i*tau/10
    const pulp = new T.CylinderGeometry(1,1,1,detail ? 8 : 4,1,false,start+.044,tau/10-.063)
    const size = radius*(.78+.045*rng())
    fruit.add(pulp,i%3 ? 0xffd643 : 0xffdd62,vec(0,0,0),vec(size,5.02,size),angle)
    pulp.dispose()
    if (detail) for (let j=0;j<13;j++) {
      const a = start+.094+rng()*.456
      const s = radius*(.22+.45*rng())
      const x = s*Math.sin(a), y = -s*Math.cos(a)
      const rotation = new T.Euler(0,0,a)
      fruit.add(seeds,j%2 ? 0xffec91 : 0xfbc732,vec(x,y,2.5),
        vec(.17,.58+1.05*rng(),.164),rotation)
    }
  }
  disk(radius*.115,5.25,0xfff6cc)
  rind.dispose()
  seeds.dispose()
  fruit.mesh(wheel,mat(0xffffff,.29)).castShadow = false
}

function berries(parent:T.Group, r:number, rise:number, detail:boolean) {
  const fruit = new Details(), berry = new T.SphereGeometry(1,detail ? 18 : 10,detail ? 12 : 7)
  const bump = new T.SphereGeometry(1,detail ? 8 : 5,detail ? 6 : 4)
  const size = T.MathUtils.clamp(r/37,.61,1.04)
  const rng = random(483)
  function blueberry(x:number,z:number,a:number,b:number,dark:boolean) {
    const y = rise + 2.8*size
    const center = vec(x*size,y,z*size)
    const angle = new T.Euler(a,0,b)
    fruit.add(berry,dark ? 0x241d34 : 0x414058,center,vec(6.9,6.2,6.9).multiplyScalar(size),angle)
    const star = vec(0,6.05*size,0).applyEuler(angle).add(center)
    fruit.add(bump,0x12101b,star,vec(2.19,.39,2.19).multiplyScalar(size),angle)
    for (let i=0;i<5;i++) {
      const t = tau*i/5
      const p = vec(1.72*Math.sin(t),.29,1.72*Math.cos(t)).multiplyScalar(size).applyEuler(angle).add(star)
      fruit.add(bump,0x343343,p,vec(.64,.61,1.18).multiplyScalar(size),new T.Euler(a,t,b))
    }
  }
  function raspberry(x:number,z:number,dark:boolean) {
    const center = vec(x*size,rise+2.91*size,z*size)
    fruit.add(berry,dark ? 0x341122 : 0x9f081b,center,vec(6.9,7.65,6.9).multiplyScalar(size),new T.Euler())
    for (let ring=0;ring<4;ring++) {
      const count = [11,10,8,4][ring]
      for (let i=0;i<count;i++) {
        const angle = (i+.35*ring)*tau/count
        const distance = [6.59,6.24,4.9,2.1][ring]
        const p = vec(distance*Math.cos(angle),ring*3.4-2.7,distance*Math.sin(angle))
          .multiplyScalar(size).add(center)
        const color = (dark ? [0x301020,0x451026,0x250f1e] : [0xbd0a21,0xe61738,0xa60827])[i%3]
        fruit.add(bump,color,p,vec(2.59,2.63,2.39).multiplyScalar((.87+rng()*.22)*size),new T.Euler())
      }
    }
  }
  blueberry(-14,8,.37,.39,true)
  blueberry(.14,11,.68,.24,false)
  blueberry(-16,-6,.19,-.91,false)
  raspberry(-2,-7,true)
  raspberry(14,1,false)
  berry.dispose()
  bump.dispose()
  fruit.mesh(parent,mat(0xffffff,.342))
}

function petals(parent:T.Group, r:number, detail:boolean) {
  const flowers = new Details(), rng = random(717)
  const petal = new T.SphereGeometry(1,detail ? 8 : 5,detail ? 5 : 3)
  const pos = petal.getAttribute('position')
  for (let i=0;i<pos.count;i++) {
    const x = pos.getX(i), z = pos.getZ(i)
    pos.setY(i,pos.getY(i)+x*x+1.64*z*z+.51*Math.cos(4*x))
  }
  petal.computeVertexNormals()
  for (let i=0;i<10;i++) {
    const d = r*(.04+Math.sqrt(rng())*.68), a = i*tau/10+.29*rng()
    const x = d*Math.sin(a), z = d*Math.cos(a)
    const tint = [0x9e0c34,0xb91a4a,0xdd5161,0x740529]
    for (let j=0;j<6;j++) {
      const turn = j*tau/6+.57*rng()
      const center = vec(x+2.4*Math.sin(turn),.7*rng(),z+2.4*Math.cos(turn))
      flowers.add(petal,tint[(i+j)%4],center,vec(1.84,.57,2.49+1.49*rng()),new T.Euler(rng()*.31,turn,.21))
    }
    flowers.add(petal,0xcf8327,vec(x,.72,z),vec(1.53,.71,1.53),new T.Euler())
  }
  petal.dispose()
  flowers.mesh(parent,mat(0xffffff,.49)).castShadow = false
}

// Cinnamon bark rolls inward from one side, leaving the ends visibly open.
function spices(g:T.Group, detail:boolean) {
  const bark = mat(0x954221,.855)
  bark.side = T.DoubleSide
  for (let j=0;j<2;j++) {
    const stick = group(g,-8,13.68+j*2.6,41.7+j*10.1,-.23)
    panel(stick,bark,detail ? 41 : 16,detail ? 12 : 3,(u,v)=>{
      const roll = 1.61*tau*u
      const d = .63+u*4.65+.11*Math.sin(12*v)
      const y = Math.sin(roll)*d
      return [(v-.5)*(j ? 49 : 55)+.83*Math.sin(roll*3.8),y,
        Math.cos(roll)*d,.59+.31*u+.084*Math.sin(94*u)+y*.024]
    })
  }
  const star = new Details(), seed = new T.SphereGeometry(1,9,5)
  for (let i=0;i<8;i++) {
    const t = i*tau/8
    const at = vec(27+5.5*Math.sin(t),13.9,48+5.5*Math.cos(t))
    star.add(seed,0x6f260d,at,vec(2.97,2.3,5.2),new T.Euler(.3,t,.07))
    star.add(seed,0x39200d,at.add(vec(0,2,0)),vec(1.26,.9,2.95),new T.Euler(.3,t,.07))
  }
  seed.dispose()
  star.mesh(g,mat(0xffffff,.57))
}

export function hasLemon({base,temp,flavor}:ProductDesign) {
  return temp==='iced' && (['lemonade','matcha-tonic','black-tea'].includes(base) || flavor==='citrus')
}

export function fruitAndSpice(staticRoot:T.Group, finish:T.Group, recipe:ProductDesign,
                              radius:number, rise:number, detail:boolean) {
  const {base,topping,flavor,temp} = recipe
  if (base==='smoothie' || topping==='berries') berries(finish,radius,rise,detail)
  if (hasLemon(recipe)) {
    lemon(finish,radius,detail)
  }
  if ((base==='herbal-tea' || flavor==='rose') && !['cream','foam'].includes(topping)) {
    petals(finish,radius,detail)
  }
  if (temp==='hot' && base==='chai') {
    const garnish = group(staticRoot)
    spices(garnish,detail)
    return garnish
  }
}
