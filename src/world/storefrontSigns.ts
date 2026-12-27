import {sign,type OnPrint} from './liveSigns'
import {readable,printColors,contrast} from '../design/contrast'
import * as T from 'three'
import {formatTime,money,type Brand,type Game,type Product} from '../sim'
import type {InteriorDesign} from '../sim/design'
import {stamp} from './brand'
import {canvasTex,random} from './build'
import {lettering} from './retailCards'

type Context=CanvasRenderingContext2D
type Design=InteriorDesign
const sans='"DM Sans Variable",sans-serif'

export function boardCopy(game:Pick<Game,'products'|'openHour'|'closeHour'>) {
  const menu=game.products.filter(p=>p.enabled)
  const specials=menu.filter(p=>p.special)
  const hour=(n:number)=>formatTime(n*60).replace(':00','')
  return {
    hours:hour(game.openHour)+'  –  '+hour(game.closeHour),
    heading:specials.length ? specials.length===1 ? 'Today’s special' : 'Today’s specials' : menu.length ? 'Menu' : 'Hours',
    lines:(specials.length ? specials : menu.slice(0,3)).map(p=>({name:p.name,price:money(p.price)})),
  }
}

export {readable} from '../design/contrast'

function ornament(c:Context,d:Design,x:number,y:number,color:string,scale:number) {
  c.save()
  c.translate(x,y);c.scale(scale,scale)
  c.strokeStyle=c.fillStyle=color;c.lineWidth=3.1;c.lineCap='round'
  c.beginPath();c.moveTo(-122,0);c.lineTo(-30,0);c.moveTo(30,0);c.lineTo(122,0);c.stroke()
  if(d.motif==='check'){
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if((i+j)%2===0)c.fillRect(i*13-6,j*13-6,12,12)
  }else if(d.motif==='line'){
    c.rotate(Math.PI/4);c.strokeRect(-10,-10,20,20);c.fillRect(-4,-4,8,8)
  }else{
    const grain=d.motif==='grain'
    c.beginPath();c.moveTo(0,22);c.lineTo(0,-15);c.stroke()
    for(const side of [-1,1])for(let i=0;i<(grain?3:2);i++){
      c.beginPath()
      c.ellipse(side*(i+1)*3.3,-17+i*12,grain?3.6:6.2,grain?9:14,-side*.82,0,Math.PI*2)
      c.fill()
    }
  }
  c.restore()
}

function nameplate(game:Game,d:Design) {
  return canvasTex(2048,192,c=>{
    const script=d.lettering==='script'
    const name=game.brand.name.trim()||'Café'
    const text=script ? name : name.toUpperCase()
    c.fillStyle='#ffffff'
    c.textAlign='center';c.textBaseline='middle'
    c.font='700 '+(script ? 167 : d.lettering==='serif'?151:128)+'px '+lettering(d)
    const w=Math.min(1444,c.measureText(text).width)
    c.fillText(text,1024,script?101:106,1444)
    for(const sign of [-1,1])ornament(c,d,1024+sign*(w*.5+151),96,'#ffffff',.92)
  })
}

export function sketch(c:Context,brand:Brand,p:Product|undefined,ink:string) {
  if(!p || !p.temp){
    stamp(c,{...brand,color:ink},256,288,93)
    return
  }
  c.save()
  c.translate(256,305);c.rotate(-.085)
  c.strokeStyle=ink;c.lineCap=c.lineJoin='round';c.lineWidth=5
  const path=p.temp==='iced' ?
    'M-58-56H58L42 74Q0 84-42 74Z M-53-33Q-17-21 11-30T54-31 M-4-11L24-96L76-115 M-25-8L-4 5L-16 25L-36 11Z M16 8L36 3L40 22L22 27Z M-47 48Q0 37 45 48' :
    'M-88-13Q-78 60-30 60H15Q61 59 71-13Z M64 18Q113 6 98 32Q85 56 38 51 M-110 72Q0 88 102 72 M-52-38Q-72-53-51-76 M-12-37C-43-64 22-72-7-103 M31-35Q13-53 35-78'
  c.stroke(new Path2D(path))
  c.restore()
}

function board(game:Game,d:Design,watch?:OnPrint) {
  return sign(512,768,c=>{
    const copy=boardCopy(game)
    const chalk=d.board==='chalk'
    const {ground:bg,ink,accent}=printColors(d)
    // Fine dark strokes disappear against sunlit paper after tone mapping
    // and mip filtering. Set the numbers in the same ink as the names and
    // give those strokes a little extra weight, leaving chalk prices in foil.
    const darkInk=contrast(ink,'#ffffff')>contrast(bg,'#ffffff')
    const foilInk='#'+new T.Color(accent).lerp(new T.Color(ink),.43).getHexString()
    function numbers(text:string,y:number,maxWidth:number,price=false){
      c.font='800 44px '+sans
      c.fillStyle=price&&!darkInk?foilInk:ink
      if(darkInk){
        c.lineWidth=2;c.strokeStyle=ink;c.strokeText(text,256,y,maxWidth)
      }
      c.fillText(text,256,y,maxWidth)
    }
    c.fillStyle=bg;c.fillRect(0,0,512,768)
    if(d.board==='slats') {
      for(let i=0;i<768;i+=32) {
        c.fillStyle='#120d0c59';c.fillRect(0,i,512,3)
        c.fillStyle='#fff3c822';c.fillRect(0,i+3,512,1)
      }
    }else{
      const randomDot=random(345)
      c.fillStyle=chalk?'#ffffff19':'#2b1c0f15'
      for(let j=0;j<4800;j++)c.fillRect(512*randomDot(),768*randomDot(),chalk?1+randomDot()*2:1,1)
    }
    c.strokeStyle=accent;c.lineWidth=2;c.strokeRect(15,15,482,738)
    c.textAlign='center'
    c.fillStyle=ink
    c.font='bold 56px '+lettering(d)
    c.fillText(copy.heading,256,96,443)
    ornament(c,d,256,141,accent,.78)
    const count=copy.lines.length
    if(count===1)sketch(c,game.brand,game.products.find(p=>p.enabled&&p.special)??game.products.find(p=>p.enabled),accent)
    if(count===0)stamp(c,{...game.brand,color:ink},256,383,169)
    copy.lines.forEach(({name,price},j)=>{
      const y=count===1 ? 494 : 382+(j-(count-1)*.5)*142
      c.fillStyle=ink
      c.font='bold '+(count===1 ? 58:46)+'px '+lettering(d)
      c.fillText(name,256,y-9,420)
      numbers(price,y+48,291,true)
    })
    ornament(c,d,256,634,accent,.69)
    numbers(copy.hours,707,403)
  },watch)
}

function foil(map:T.Texture,color:string) {
  return new T.MeshStandardMaterial({map,color,alphaTest:.39,roughness:.39,metalness:.19})
}

export function printSigns(game:Game,d:Design,watch?:OnPrint) {
  const logo=canvasTex(512,512,c=>stamp(c,{...game.brand,color:'#ffffff'},256,256,252))
  const brand=game.brand.color
  const gold=readable(d.panels,d.paper)
  // Matte stock controls noon glare. A small picture light tucked below
  // the brass hinge keeps the price and hours readable in the evening.
  const print=new T.MeshStandardMaterial({name:'Sidewalk menu',map:board(game,d,watch),roughness:1,color:0xbebebe})
  print.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      #if defined(CAFE_SUN) || NUM_DIR_LIGHTS > 0
        float nightPrint=1.-smoothstep(.1,1.67,directionalLights[0].color.g);
        outgoingLight+=nightPrint*diffuseColor.rgb*vec3(1.25,1.08,.72);
      #endif
      #include <opaque_fragment>
    `)
  }
  return {
    fascia:foil(nameplate(game,d),gold),
    blade:foil(logo,brand),
    ground:readable(brand,d.paper),
    decal:foil(logo,'#edc780'),
    board:print,
  }
}
