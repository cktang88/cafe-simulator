import * as T from 'three'
import type {Brand} from '../sim'
import type {InteriorDesign} from '../sim/design'
import {stamp} from './brand'
import {canvasTex,random} from './build'
import {lettering} from './retailCards'

type C=CanvasRenderingContext2D
type Design=InteriorDesign
const {PI,sin,cos}=Math
const blue='#243e44',sky='#82a7a1',green='#425c41',cream='#f7e5be',gold='#e1aa4a',ink='#252926'
const brown='#542f24',rust='#bb5134',peach='#de9366'
const sans='"DM Sans Variable", sans-serif'
const serif='"Cormorant Garamond Variable", Georgia, serif'

function fill(c:C,color:string,path:string) {
  c.fillStyle=color;c.fill(new Path2D(path))
}
function line(c:C,color:string,w:number,path:string) {
  c.strokeStyle=color;c.lineWidth=w;c.stroke(new Path2D(path))
}
function spot(c:C,color:string,x:number,y:number,w:number,h=w,a=0) {
  c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,a,0,2*PI);c.fill()
}
function rect(c:C,color:string,x:number,y:number,w:number,h:number) {
  c.fillStyle=color;c.fillRect(x,y,w,h)
}
function label(c:C,color:string,text:string,x:number,y:number,font:string,max=442) {
  c.font=font;c.textAlign='center';c.fillStyle=color;c.fillText(text,x,y,max)
}

// Six independent compositions share a small set of printing inks. The
// player-chosen accent is the spot color in each plate.
function landscape(c:C,index:number,d:Design) {
  rect(c,cream,0,0,512,688)
  const accent=d.accent
  if(index===0){
    rect(c,sky,0,0,512,360)
    spot(c,cream,366,127,74)
    fill(c,blue,'M0 208 Q94 251 155 221 T339 251 T512 211V523H0Z')
    fill(c,peach,'M0 84 L156 205L190 348 Q141 412 263 408L512 505V688H0Z')
    fill(c,cream,'M0 191L81 258V376H0Z M28 288L106 250L165 296V365H28Z')
    fill(c,rust,'M0 271L107 208L182 300L114 267L23 304Z')
    rect(c,brown,84,298,29,67)
    for(let i=0;i<10;i++)rect(c,sky,224+i*13,279+i*14,178-i*7,3+i%2*2)
    fill(c,accent,'M0 363C252 305 191 479 512 461V688H0Z')
    fill(c,green,'M0 444Q139 373 312 688H0Z')
    for(let i=0;i<13;i++)line(c,gold,2,'M'+(i*19)+' 688 Q57 520 0 '+(449+i*14))
  }else if(index===1){
    rect(c,accent,0,0,512,688)
    rect(c,cream,44,65,277,413)
    fill(c,blue,'M0 355L512 282V688H0Z')
    fill(c,ink,'M148 353L512 309V453L174 525Z')
    spot(c,peach,213,414,188,63,-.078)
    spot(c,cream,199,402,174,58,-.078)
    line(c,cream,25,'M311 259C442 218 430 336 294 365')
    fill(c,cream,'M56 252Q73 421 178 427H224Q297 419 324 236Z')
    spot(c,peach,190,247,135,53,-.077)
    spot(c,brown,190,249,126,43,-.077)
    fill(c,gold,'M119 244Q207 194 285 242Q219 225 119 244Z')
    fill(c,peach,'M219 308Q289 298 314 271Q280 432 195 430Z')
    line(c,cream,5,'M148 187C187 137 116 138 173 87 M205 164C227 117 183 123 211 101')
    for(let i=0;i<6;i++)spot(c,gold,112+i*53,526+48*sin(i*2),13,26,i*.7)
  }else if(index===2){
    spot(c,rust,155,157,90)
    const colors=[gold,peach,accent,blue]
    colors.forEach((color,j)=>{
      const y=204+j*105
      const a=((index+j)%2)*242+68
      fill(c,color,'M0 '+(y+40)+' Q'+a+' '+(y-156)+' 324 '+(y+12)+'T512 '+(y-11)+' V688H0Z')
      for(let k=0;k<8;k++) {
        const h=y+18+k*8
        line(c,j===1 ? brown:cream,1.6,'M0 '+(h+45)+' Q'+a+' '+(h-156)+' 324 '+(h+11)+'T512 '+(h-11))
      }
    })
  }else if(index===3){
    rect(c,blue,0,0,512,688)
    rect(c,sky,178,42,286,402)
    fill(c,cream,'M0 401L512 383V688H0Z')
    fill(c,gold,'M152 516L512 463V569L152 573Z')
    line(c,green,12,'M206 312Q228 126 381 58 M202 323Q175 142 93 116')
    for(const [x,y,w,h,a,color] of [[129,158,34,84,-.85,peach],[216,185,36,94,-.08,gold],
      [324,161,35,101,1.032,green],[337,96,25,78,.93,cream]] as const)spot(c,color,x,y,w,h,a)
    fill(c,accent,'M154 263H253L248 315C366 392 307 570 216 570H170Q54 549 103 379L159 319Z')
    for(let i=0;i<7;i++)line(c,cream,2.6,'M'+(170+i*5)+' 337 Q'+(43+i*21)+' 435 '+(165+i*7)+' 555')
    spot(c,rust,365,512,54,45);spot(c,gold,413,559,71,62)
  }else if(index===5){
    rect(c,blue,0,0,512,688)
    spot(c,cream,156,139,68)
    fill(c,sky,'M0 157L141 367L316 246L512 397V688H0Z')
    fill(c,ink,'M0 425L313 347L512 404V688H0Z')
    fill(c,accent,'M0 511C93 442 197 545 512 380V688H0Z')
    fill(c,gold,'M0 601Q307 577 512 466V688H0Z')
    for(const [x,y,h] of [[350,386,267],[403,411,354],[89,537,193],[144,518,264]]){
      line(c,ink,7,'M'+x+' '+y+'v-'+h)
      spot(c,green,x,y-h*.68,h*.107,h*.52,-.032)
      spot(c,ink,x+9,y-h*.591,h*.094,h*.409,-.029)
    }
  }else{
    rect(c,peach,0,0,512,688)
    fill(c,brown,'M64 585V240A187 187 0 0 1 438 240V585Z')
    fill(c,accent,'M146 600V289A145 145 0 0 1 435 289V600Z')
    fill(c,cream,'M194 574V282A122 122 0 0 1 438 282V574Z')
    fill(c,blue,'M224 453L438 345V571H198Z')
    fill(c,gold,'M0 609L197 491H448L512 517V688H0Z')
    for(let i=0;i<6;i++)rect(c,rust,165-32*i,494+27*i,277+21*i,13)
    spot(c,rust,323,272,48)
  }
}

const plates=[
  ['Coffee','Coffea arabica'],['Tea','Camellia sinensis'],['Wheat','Triticum aestivum'],
  ['Sweet orange','Citrus sinensis'],['Cacao','Theobroma cacao'],['Olive','Olea europaea'],
]
function specimen(c:C,index:number) {
  const r=random(27+index)
  c.save()
  c.translate(252,536)
  c.scale(.934,.934)
  c.rotate(index%2?.157:-.14)
  if(index===2) {
    for(let j=-1;j<=1;j++) {
      c.save();c.rotate(j*.28)
      const length=305+54*r()
      line(c,brown,3,'M0 0L0 -'+length)
      for(let i=0;i<9;i++)for(const s of [-1,1]){
        const y=-length+111-i*17
        spot(c,i%2?gold:peach,10*s,y,8,23,s*.53)
        line(c,brown,1.4,'M'+(12*s)+' '+y+'l'+(23*s)+' -69')
      }
      c.restore()
    }
    c.restore()
    return
  }
  line(c,brown,6,'M0 0 Q-39 -175 25 -424')
  for(let i=0;i<11;i++){
    const s=i%2?1:-1
    const t=.15+i*.075,x=-78*t*(1-t)+25*t*t,y=-350*t*(1-t)-424*t*t
    c.save();c.translate(x,y);c.rotate((.96+r()*.33)*s)
    const scale=index===5?.52:1
    c.scale(scale*(.89+r()*.23),.82+r()*.32)
    const shade=[green,'#59683c','#324f36','#6f7842'][i%4]
    fill(c,shade,'M0 0C-58-46-34-100 0-149C8-127 75-74 0 0Z')
    fill(c,'#f0ca7733','M0 0L0-149C8-127 75-74 0 0Z')
    line(c,'#ddce94',2,'M0-2L0-141')
    for(let j=0;j<7;j++){
      const h=16+j*14,w=26*Math.sin(.42+j*.343)
      line(c,'#e2db927d',1.15,'M0 -'+h+'l'+w+' -19 M0 -'+h+'l-'+w+' -19')
    }
    c.restore()
  }
  for(let j=0;j<(index===3||index===4?2:6);j++) {
    const side=j%2?1:-1
    const x=side*(14+r()*46),y=index===3||index===4 ? -126-j*139 : -87-52*j
    if(index===1){
      for(let i=0;i<6;i++)spot(c,'#fffef5',x+17*cos(i*PI/3),y+17*sin(i*PI/3),15,13,i*PI/3)
      spot(c,gold,x,y,11)
    }else if(index===4){
      spot(c,brown,x,y,41,75)
      for(let i=-4;i<=4;i++)line(c,peach,3.3,'M'+x+' '+(y-73)+'q'+(i*19)+' 83 0 145')
    }else{
      const w=index===3 ? 52 : index===5?15:18
      spot(c,index===3?rust:index===5?blue:brown,x,y,w,w*1.13)
      spot(c,index===3?gold:index===5?green:rust,x-w*.14,y-w*.13,w*.83,w)
      spot(c,cream,x-w*.33,y-w*.57,w*.19,w*.09,-.36)
    }
  }
  c.restore()
}

function botanical(c:C,index:number) {
  rect(c,'#f3e8ce',0,0,512,688)
  c.strokeStyle='#a48955';c.lineWidth=1.4;c.strokeRect(19,19,474,650)
  label(c,brown,'P L A T E    '+(index+1),256,58,'600 15px '+sans)
  specimen(c,index)
  label(c,brown,plates[index][0],256,591,'bold 49px '+serif)
  label(c,green,plates[index][1],256,627,'italic 26px '+serif)
}

function letterpress(c:C,index:number,d:Design,brand:Brand) {
  const light=index%2===0
  const paper=light ? '#f2e0be' : index===1?blue:brown
  const dark=light?ink:cream
  const spotInk=light ? rust:gold
  const [title,above,below]=[
    ['Espresso','COFFEE HOUSE','18 g in   /   36 g out'],
    ['Tea leaves','CAMELLIA SINENSIS','Leaves, buds & blossoms'],
    ['First light','MORNING EDITION','A study of the sunrise'],
    ['Café press','THE HOUSE SEAL','Coffee, tea & pastry'],
    ['The harvest','FROM THE ORCHARD','Sweet orange'],
    ['Cocoa','THEOBROMA CACAO','From pod to cup'],
  ][index]
  rect(c,paper,0,0,512,688)
  c.strokeStyle=spotInk;c.lineWidth=4;c.strokeRect(22,22,468,644)
  c.lineWidth=1.3;c.strokeRect(30,30,452,628)
  for(const y of [96,527,594])rect(c,spotInk,48,y,416,2)
  label(c,dark,above,256,76,'800 24px '+sans,397)
  label(c,spotInk,title,256,185,'bold 101px '+lettering(d),411)
  if(index===3){
    stamp(c,{...brand,color:dark},256,357,146)
  }else{
    c.save();c.translate(103,211);c.scale(.60,.55)
    if(index===0 || index===2){
      c.beginPath();c.rect(0,0,512,542);c.clip()
      landscape(c,index===0 ? 1 : 2,d)
    }else specimen(c,index===1?1:index-1)
    c.restore()
  }
  label(c,dark,below,256,573,'bold 36px '+serif,402)
  label(c,spotInk,brand.name.trim().toUpperCase()||'COFFEE HOUSE',256,639,'bold 27px '+sans,411)
}

// One texture and one draw call for all of the paper prints in a room.
export function artAtlas(d:Design,brand:Brand,count:number) {
  const columns=Math.ceil(count/2)
  const map=canvasTex(512*columns,1376,c=>{
    for(let i=0;i<count;i++){
      c.save()
      c.translate(i%columns*512,Math.floor(i/columns)*688)
      c.beginPath();c.rect(0,0,512,688);c.clip()
      if(d.art==='botanical')botanical(c,i)
      else if(d.art==='type')letterpress(c,i,d,brand)
      else landscape(c,i,d)
      // Open grain in the ink on rough stock.
      const r=random(i+31)
      for(const color of ['#4f260d15','#fff4dc21']){
        c.fillStyle=color
        for(let j=0;j<580;j++)c.fillRect(r()*512,r()*688,1+r()*2.5,1+r())
      }
      c.restore()
    }
  })
  const material=new T.MeshStandardMaterial({map,roughness:.87})
  const crop=(mesh:T.Mesh,index:number)=>{
    const uv=mesh.geometry.getAttribute('uv')
    for(let i=0;i<uv.count;i++)uv.setXY(i,
      (index%columns+.006+.988*uv.getX(i))/columns,
      (1-Math.floor(index/columns)+.006+.988*uv.getY(i))/2)
  }
  return {material,crop}
}
