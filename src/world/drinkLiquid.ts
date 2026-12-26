import * as T from 'three'
import type {ProductDesign} from '../sim'
import {random} from './build'

export type Swatch = [number,number,number]
export type Blend = {
  low:Swatch
  middle:Swatch
  high:Swatch
  top:Swatch
  ice:boolean
  blended:boolean
  tea:boolean
  opacity:number
  milk:boolean
  chocolate:boolean
}
const {lerp, smoothstep} = T.MathUtils
const {floor, abs, sin} = Math

// Bottom, middle, upper liquid and top surface, all in display sRGB.
// Clear infusions absorb more light along the long path through the center.
const colors:Record<string,[number,number,number,number]> = {
  espresso:    [0x361408,0x652506,0xbd6820,0xb76016],
  americano:   [0x361608,0x6b2709,0x883409,0x2a0f05],
  latte:       [0xf9e4c4,0xdba66e,0x8d3f14,0xb3652b],
  cappuccino:  [0xdeac7c,0xc18549,0x9e4f1d,0xab5926],
  'flat-white':[0xe2b47b,0xc88249,0x943c1a,0xc27d3f],
  mocha:       [0x653722,0x8d4c2b,0x713418,0x7b3921],
  cortado:     [0x9f5930,0xb96a2f,0x9c552a,0xb86730],
  filter:      [0x321203,0x5f2509,0x753716,0x261005],
  'cold-brew': [0x301003,0x582206,0x7f3007,0x481602],
  frappe:      [0xcd9365,0xd6a67b,0xdfb68f,0xdab087],
  matcha:      [0xf6ecd8,0xd1dfa0,0x527e1d,0x73972b],
  'matcha-tonic':[0xe4dfb3,0xbcc954,0x416c08,0x5c820f],
  chai:        [0xd9ae7e,0xe5bb88,0xcc8c4d,0xcf9356],
  'black-tea': [0x7a2204,0xb34205,0xde6a11,0x82320a],
  'green-tea': [0x9e9b0b,0xb7bd1e,0xe1cd3a,0xa1a019],
  'herbal-tea':[0xd74d51,0xe35c69,0xef7e86,0xd23e57],
  cocoa:       [0x64331d,0x854c32,0x6c321c,0x75391c],
  lemonade:    [0xefe3a4,0xf7eca8,0xf6df78,0xe6d47b],
  smoothie:    [0x961349,0xbc3067,0xcf4a72,0xba3064],
}
// Transmitted light is stronger in the close-up workstation than in the
// catalog lightbox. Use the amber body of brewed sencha and the muted
// chlorophyll of a whisked matcha under this warm counter lighting.
const counterColors:typeof colors={
  'green-tea':[0x755926,0x907837,0xb4a655,0x817a3c],
  matcha:[0xf6ecd8,0xb7bb80,0x476729,0x607a39],
  'matcha-tonic':[0xe4dfb3,0xacb571,0x375b22,0x546e32],
}
const syrups:Record<string,number> = {
  vanilla:0xe6c693, caramel:0xbf641b, hazelnut:0x854628,
  rose:0xf07581, cinnamon:0x913e16, chocolate:0x4e210f,
  berry:0xcc204e, matcha:0x6c991d, citrus:0xf0bc26,
}
const rgb = (n:number):Swatch => [n>>16, (n>>8)&255, n&255]
const blend = (a:Swatch,b:Swatch,k:number):Swatch =>
  [lerp(a[0],b[0],k),lerp(a[1],b[1],k),lerp(a[2],b[2],k)]
export const hex = (c:Swatch) => (Math.round(c[0])<<16) + (Math.round(c[1])<<8) + Math.round(c[2])

export function drinkBlend(p:ProductDesign,counter=false,modifier=''):Blend {
  const [a,b,c,d] = (counter&&counterColors[p.base])||colors[p.base]
  const tea = p.base.endsWith('-tea')
  const blended = p.base === 'frappe' || p.base === 'smoothie'
  const ice = p.temp === 'iced' && !blended
  const milk = !tea && !['espresso','americano','filter','cold-brew','lemonade','matcha-tonic'].includes(p.base)
  const chocolate = ['mocha','cocoa'].includes(p.base) || p.flavor === 'chocolate'
  const tint = syrups[p.flavor]
  const strength = ['rose','berry','matcha','chocolate'].includes(p.flavor) ? .58 : .23
  // Berry purée and rose syrup are stirred into the milk before the tea
  // is poured. Keep whisked matcha green above the curls of tinted milk.
  const petals=p.base==='matcha'&&(p.flavor==='rose'||p.flavor==='berry')
  const oat = milk && (p.milk === 'oat'||modifier==='Oat milk')
  function adjust(n:number, amount:number) {
    const raw = oat ? blend(rgb(n),rgb(0xd6a86b),.11) : rgb(n)
    const coffee = modifier==='Extra shot' ? blend(raw,rgb(0x3c190a),.145) : raw
    const syrup = modifier==='Half sweet' ? strength*.5 : strength
    return tint ? blend(coffee,rgb(tint),syrup*amount) : coffee
  }
  return {
    low:adjust(a,1.17),
    middle:petals ? adjust(a,.27) : adjust(b,.81),
    high:adjust(c,petals?.025:.46), top:adjust(d,petals?.065:.76),
    tea, blended, ice, chocolate, milk,
    opacity: counter&&tea ? .54 : ice ? milk ? .87 : p.base === 'lemonade' ? .64 : .78 : tea ? .82 : 1,
  }
}

// Periodic noise meets cleanly at the rear seam of a glass.
const seed = random(437)
const table = Float32Array.from({length:4096},()=>seed()-.5)
function noise(u:number,v:number,n:number) {
  const x = u*n, i = floor(x), j = floor(v), r = x-i, s = v-j
  const a = i&(n-1), b = (i+1)&(n-1), c = (j&63)*64, d = ((j+1)&63)*64
  const f = r*r*(3-2*r), g = s*s*(3-2*s)
  return lerp(lerp(table[a+c],table[b+c],f),lerp(table[a+d],table[b+d],f),g)
}

// Model milk dispersing through a darker pour. Warp the upper/lower layers
// independently, add a narrow floating line of foam and let the syrup trail
// down the glass. This is built once, then mapped onto the moving liquid.
export function liquidMap(p:ProductDesign, blend:Blend, detail:boolean) {
  const w = detail ? 432 : 160, h = detail ? 296 : 104
  const pixels = new Uint8ClampedArray(4*w*h), rng = random(3201)
  const {low,middle,high,ice,milk,blended,chocolate} = blend
  const layered = ice && ['latte','matcha','matcha-tonic','flat-white'].includes(p.base)
  const cocoa = p.flavor === 'chocolate' || p.base === 'mocha'
  const pulp = p.base === 'smoothie'
  const cocoaDrips = Float32Array.from({length:16},()=>rng())
  const foam = milk && !blended
  for (let y=0;y<h;y++) {
    const v = y/h
    for (let x=0;x<w;x++) {
      const u = x/w
      const a = noise(u,v*4,8)
      const b = noise(u+.042*a,v*7,16)
      const curl = noise(u+.17*a+.041*b,v*3+2*b,8)
      const ripple = noise(u+.022*curl,v*15+2*a,32)
      const t = v + (layered ? .61 : .18) * (.29*a + .47*b + .97*curl + .18*ripple)
      const mix = smoothstep(t,layered ? .19 : 0,layered ? .69 : .53)
      const mix2 = smoothstep(t,layered ? .54 : .48,layered ? .88 : 1)
      const grain = rng()-.5
      const f = v + .014*ripple + .009*b
      const froth = foam ? smoothstep(f,ice ? .964 : .912,ice ? .997 : .945) : 0
      let syrup = 0
      if (cocoa) {
        const strip = (u + .029*noise(u,2.5,8) + .009*b + .018*curl)*12+.5
        const column = floor(strip)
        const amount = cocoaDrips[column%12]
        const width = .019 + .068*amount + .119*smoothstep(v,.66,.96)
        const edge = abs(strip-column-.5)
        syrup = (1-smoothstep(edge,width,width+.04))*smoothstep(v,1-amount,1.08-amount)
      }
      const grainScale = blended ? 31 : 8
      const speck = blended && rng() < (pulp ? .086 : .036) ? .36*rng() : 0
      const flecks = grain*grainScale + ripple*(blended ? 24 : 11) + sin(v*370+curl*5)*1.6
      const lowLight = 1 - .16*(1-smoothstep(v,0,.071)) - speck
      const dst = 4*(y*w+x)
      for (let k=0;k<3;k++) {
        const layer = lerp(lerp(low[k],middle[k],mix),high[k],mix2)
        const milkFoam = lerp(layer,255-k*26,froth*(chocolate ? .52 : .86))
        const stained = lerp(milkFoam,58-k*22,syrup*.85)
        pixels[dst+k] = stained*lowLight + flecks
      }
      pixels[dst+3] = 255
    }
  }
  const t = new T.DataTexture(new Uint8Array(pixels.buffer),w,h)
  t.colorSpace = T.SRGBColorSpace
  t.generateMipmaps = true
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.anisotropy = 4
  t.wrapS = T.RepeatWrapping
  t.needsUpdate = true
  return t
}
