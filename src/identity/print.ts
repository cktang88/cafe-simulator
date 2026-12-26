import {canPaint,printingSurface} from '../paint'
import type {Brand} from '../sim'
import {monogram,visibleName} from '../sim/print'
import {cuts} from './marks'

// All positions are on the same 200-unit plate, centred at the origin.
// Both renderers take their paths, text runs and transforms from this plan.
interface Path {d:string; x:number; y:number; scale:number; stroke?:number}
interface Type {
  text:string; x:number; y:number; scale:number; angle:number
  family:string; weight:number; size:number
}
export type Impression = Path | Type
const sans = '"DM Sans Variable", sans-serif'
const serif = '"Fraunces Variable", Georgia, serif'
const capitals = '"Cormorant Garamond Variable", Georgia, serif'

function path(d:string,stroke?:number,x=0,y=0,scale=1):Path {
  return {d,x,y,scale,stroke}
}
function circle(r:number,width:number) {
  return path(`M0 -${r} A${r} ${r} 0 1 1 0 ${r} A${r} ${r} 0 1 1 0 -${r}Z`,width)
}

let ruler:CanvasRenderingContext2D|null
function width(text:string,family:string,weight:number,size:number) {
  if(canPaint())ruler??=printingSurface().getContext('2d')
  if(!ruler)return text.length*size*.65
  ruler.font=weight+' '+size+'px '+family
  return ruler.measureText(text).width
}

// The field can narrow as far as a phone viewport or a side-by-side tablet.
export function nameWidth(name:string) {
  return Math.max(1,width(name,capitals,550,32)/32)
}

// Use whole runs for shaped writing. Names need to keep ligatures, diacritics
// and reading direction even on the top of a curved seal.
const simple=/^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}0-9 '&.,–’\-]+$/u
export function printLine(text:string,x:number,y:number,w:number,max:number,family=capitals,weight=700):Type {
  const fit=Math.min(1,w/Math.max(1,width(text,family,weight,max)))
  const size=max*Math.max(fit,.47)
  return {text,x,y:y+size*.32,scale:fit*max/size,angle:0,family,weight,size}
}

function arc(text:string,r:number,size:number,tracking:number):Type[] {
  const letters=Array.from(text)
  const widths=letters.map(ch=>width(ch,sans,800,size)+tracking)
  const length=widths.reduce((a,b)=>a+b,0)
  const fit=Math.min(1,Math.abs(r)*2.92/length)
  const height=Math.max(.7,fit)
  let end=-length/2
  return letters.map((text,i)=>{
    const angle=(end+widths[i]/2)*fit/r
    end+=widths[i]
    return {text,x:r*Math.sin(angle),y:-r*Math.cos(angle),angle,scale:fit/height,
      family:sans,weight:800,size:size*height}
  })
}

// Smooth through the midpoints without overshooting a pen turn. A tap is a dot.
export function penPath(points:number[]) {
  const n=points.length
  let d='M'+points[0]+' '+points[1]
  if(n===2)return d+'l.01 0'
  for(let i=2;i<n-2;i+=2){
    d+='Q'+points[i]+' '+points[i+1]+' '+(points[i]+points[i+2])/2+' '+(points[i+1]+points[i+3])/2
  }
  return d+'L'+points[n-2]+' '+points[n-1]
}

export function emblem(b:Brand,y=0,size=100):Impression {
  if(b.logo==='monogram'){
    const run=printLine(monogram(b),0,y,size*.96,size*.95,serif)
    if(!ruler)return run
    // Centre the actual ink. Accents can sit well above the cap height.
    ruler.font=run.weight+' '+run.size+'px '+run.family
    const {actualBoundingBoxAscent:a,actualBoundingBoxDescent:d}=ruler.measureText(run.text)
    const fit=Math.min(1,size*.8/Math.max(1,a+d))
    return {...run,size:run.size*fit,y:y+(a-d)*fit/2}
  }
  if(b.logo==='drawing'){
    if(!b.strokes?.length)return path('M0 0')
    const s=size*.9
    return path(b.strokes.map(penPath).join(''),6,-s/2,y-s/2,s/100)
  }
  return path(cuts[b.logo as keyof typeof cuts]??cuts.sun,undefined,-size/2,y-size/2,size/100)
}

// Balance the two lines at a natural break. Keep a short name on one line.
export function nameBlock(text:string,y:number,w:number,max:number,family:string) {
  const measure=(s:string)=>width(s,family,700,max)
  if(measure(text)>w*(family===serif?1.95:1.46)){
    const options=Array.from(text.matchAll(/ /g),m=>[text.slice(0,m.index),text.slice(m.index+1)])
    if(!options.length&&measure(text)>w*2.5&&simple.test(text)){
      const mid=Math.ceil(text.length/2)
      options.push([text.slice(0,mid),text.slice(mid)])
    }
    const widest=(pair:string[])=>Math.max(...pair.map(measure))
    const pair=options.sort((a,b)=>widest(a)-widest(b))[0]
    if(pair&&widest(pair)<measure(text)*.78){
      const size=Math.min(max*.68,max*w/widest(pair))
      return pair.map((s,i)=>printLine(s,0,y+(i-.5)*size*1.05,w,size,family))
    }
  }
  return [printLine(text,0,y,w,max,family)]
}

const star='M0 -7Q1 -1 6 0Q1 1 0 7Q-1 1 -6 0Q-1 -1 0 -7'
const flourish='M-57 0 Q-42 -5 -13 0 Q-42 4 -57 0 M57 0 Q42 -5 13 0 Q42 4 57 0'
const arch='M-71 60V-20 A71 71 0 0 1 71 -20V60H-71Z'

export function imprint(b:Brand,small=false):Impression[] {
  const name=visibleName(b.name)?b.name.normalize().trim().replace(/\s+/g,' '):'Your Café'
  if(b.layout==='wordmark') {
    if(small)return [emblem(b,-10,146),path(flourish,undefined,0,73),path(star,undefined,0,73)]
    return [
      emblem(b,-53,62),...nameBlock(name,15,173,42,serif),
      path(flourish,undefined,0,60),path(star,undefined,0,60),
    ]
  }
  if(b.layout==='arch') {
    if(small)return [path(arch,8,0,9),emblem(b,-5,122)]
    return [
      path(arch,4,0,4),path(arch,1.6,0,3,.91),
      emblem(b,-33,78),...nameBlock(name.toUpperCase(),30,115,29,capitals),
      path('M-38 73H-11M11 73H38',2.5),path(star,undefined,0,73),
    ]
  }
  if(small)return [circle(93,6),circle(81,2.5),emblem(b,0,126)]
  const top=name.toUpperCase()
  const curved=simple.test(top)
  return [
    circle(95,3.6),circle(88,1.4),
    ...(curved?arc(top,64,21,2):[printLine(name,0,-48,106,23,sans)]),
    ...arc('COFFEE HOUSE',-78,14,2.6),
    path(star,undefined,-72,8),path(star,undefined,72,8),
    emblem(b,curved?1:10,curved?92:77),
  ]
}
