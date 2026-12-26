import {canPaint} from '../paint'
import type {ProductDesign} from '../sim'
import {housePour,type Pour} from '../sim/pours'
import {canvasTex, random} from './build'
import {tau} from './merchSurface'
import {type Blend, type Swatch} from './drinkLiquid'

const {cos, sin, sqrt} = Math
type Brush = CanvasRenderingContext2D
const white = '#fff4dd'
function tone(c:Swatch,scale:number) {
  return 'rgb('+c.map(v=>Math.min(255,Math.round(v*scale))).join(',')+')'
}

function disc(c:Brush,x:number,y:number,r:number,color:string) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x,y,r,0,tau)
  c.fill()
}

// Each pour spreads out from the middle of the cup. Thin outer crescents
// from earlier passes fold around the fuller inner lobes. A final narrow
// stream pulls through the middle of the pattern.
function pour(c:Brush,pattern:Pour,rng:()=>number) {
  const heart = pattern==='heart'
  const fern = pattern==='rosetta'
  c.save()
  c.rotate((rng()-.5)*.26)
  const sweep = (x:number,y:number,breadth:number,height:number,opacity:number) => {
    c.globalAlpha = opacity
    c.beginPath()
    c.moveTo(0,y)
    c.bezierCurveTo(.27*x,y-height*.16,x*.83,y-height*1.21,x*.97,y-height)
    c.bezierCurveTo(x*1.19,y-height*.69,x*.82,y-height*.13,.54*x,y+breadth*.34)
    c.bezierCurveTo(.29*x,y+breadth*.62,.065*x,y+breadth*.61,0,y+breadth)
    c.fillStyle = white
    c.fill()
  }
  for (const side of [-1,1]) {
    c.save()
    c.scale(side,1)
    for (let k=0;k<7;k++) {
      const x = .904 - .033*k, y = .77-.041*k, h = .93-.031*k
      c.beginPath()
      c.moveTo(.008,y)
      c.bezierCurveTo(x*.67,y-.04,x*1.22,y-.62,x*.79,y-h)
      c.bezierCurveTo(x*1.069,y-.54,x*.55,y-.086,0,y-.053)
      c.fillStyle = white
      c.globalAlpha = .23+.056*k+rng()*.08
      c.fill()
    }
    if (!heart) {
      const count = fern ? 5 : 3
      for (let i=0;i<count;i++) {
        const t = i/(count-1)
        const x = .53-.28*t+rng()*.022
        const y = .415-.586*t
        const breadth = fern ? .052 : .118
        sweep(x+.042,y+.029,breadth,fern ? .149 : .245,.21)
        sweep(x,y,breadth,(fern ? .129 : .193) + rng()*.031,.94)
      }
    }
    c.restore()
  }
  c.globalAlpha = .99
  const w = heart ? .638 : .258, y = heart ? .455 : -.189, h = heart ? 1 : .512
  c.beginPath()
  c.moveTo(0,y)
  for (const s of [-1,1]) {
    c.moveTo(0,y)
    c.bezierCurveTo(.33*w*s,y-.29*h,1.35*w*s,y-.62*h,.76*w*s,y-.954*h)
    c.bezierCurveTo(.4*w*s,y-1.139*h,.054*w*s,y-.875*h,0,y-.784*h)
  }
  c.fillStyle = white
  c.fill()
  c.beginPath()
  const stem = heart ? -.29 : -.575
  c.moveTo(-.018,stem)
  c.bezierCurveTo(-.003,-.23,-.071,.21,.024,.84)
  c.bezierCurveTo(.065,.52,-.016,-.098,.019,stem)
  c.fill()
  c.restore()
}

function dust(c:Brush, rng:()=>number, cocoa:boolean) {
  for (let i=0;i<730;i++) {
    const a = rng()*tau, r = rng()**.76*.66
    const size = .002 + .024*rng()**4
    const x = r*cos(a) + .075, y = r*sin(a)*.71-.035
    c.globalAlpha = .34+.64*rng()
    disc(c,x,y,size,cocoa ? '#502409' : '#793505')
  }
  c.globalAlpha = 1
}

export function surfaceMap(p:ProductDesign, blend:Blend, detail:boolean, finish:boolean) {
  if (!canPaint()) return null
  const id = p.base, iced = p.temp==='iced', c0 = blend.top
  const pattern = finish ? housePour(p) : undefined
  const art = pattern && pattern !== 'plain'
  const powder = finish && !iced && ['chai','cocoa','cappuccino'].includes(id)
  const foam = finish && (p.topping === 'foam' || id==='cappuccino')
  const dark = !iced && (id==='americano' || id==='filter')
  const crema = id === 'espresso'
  const n = detail ? art || powder ? 448 : 320 : 160
  const rng = random(501 + id.length)
  return canvasTex(n,n,c=>{
    c.save()
    c.translate(n/2,n/2)
    c.scale(n/2,n/2)
    const base = c.createRadialGradient(.06,-.03,.02,0,0,1)
    base.addColorStop(0,foam ? '#fff8eb' : tone(c0,1.17))
    base.addColorStop(.73,foam ? '#fceede' : tone(c0,1.08))
    base.addColorStop(.93,foam ? '#efd8bc' : tone(c0,.93))
    base.addColorStop(1,tone(c0,.63))
    c.fillStyle = base
    c.fillRect(-1,-1,2,2)
    if (art || crema || (finish && id==='chai')) {
      for (let i=0;i<108;i++) {
        const a = rng()*tau, r = .16+.74*rng()**.51
        c.beginPath()
        c.ellipse((rng()-.5)*.19,(rng()-.5)*.16,r,r*(.83+.17*rng()),.46,a,a+rng()*3)
        c.strokeStyle = rng()>.47 ? '#fff1d6' : '#542806'
        c.globalAlpha = .026+rng()*.078
        c.lineWidth = .004+rng()*.031
        c.stroke()
      }
      c.globalAlpha = 1
    }
    if (art) pour(c,pattern,rng)
    if (powder) dust(c,rng,id!=='chai')
    if (dark || crema || !blend.tea && !blend.ice) {
      const start = .89+(dark ? -.041 : .031)
      for (let i=0;i<(dark ? 810 : 341);i++) {
        const a = rng()*tau
        const radius = start + .113*rng() + .047*sin(a+.52)
        const size = (dark ? .026 : .008) * rng()**2+.002
        const x = radius*cos(a), y = radius*sin(a)
        disc(c,x,y,size*1.56,dark ? '#c98a48' : '#eed9ad88')
        disc(c,x,y,size,dark ? '#3e1f0c' : '#8d4d1061')
        disc(c,x-size*.38,y-size*.38,size*.34,'#fff3bf78')
      }
    }
    if (blend.ice || blend.blended) {
      for (let i=0;i<305;i++) {
        const r = sqrt(rng()), a = rng()*tau
        disc(c,r*cos(a),r*sin(a),.001+.013*rng(),i%2 ? '#ffeed346' : '#45170959')
      }
    }
    c.restore()
    // Break up vector boundaries into tiny crema and microfoam variations.
    const image = c.getImageData(0,0,n,n), data = image.data
    const source = data.slice()
    const jitter = Float32Array.from({length:n},(_,i)=>.66*sin(i*.09)+.43*sin(i*.32))
    const grain = dark ? 5 : crema || blend.blended ? 32 : 19
    for (let y=1;y<n-1;y++) for (let x=1;x<n-1;x++) {
      const j = (y*n+x)*4
      const k = art ? j + 4*Math.round(jitter[y]+.41*rng()-.2) : j
      const d = (rng()-.5)*grain
      for (let m=0;m<3;m++) data[j+m] = source[k+m]+d
    }
    c.putImageData(image,0,0)
  })
}
