import {sign,type OnPrint} from './liveSigns'
import {readable,printColors} from '../design/contrast'
import * as T from 'three'
import type {Game} from '../sim'
import {batch,box,canvasTex,group,plane,rod,texture} from './build'
import {tilework} from './tile'
import {stamp} from './brand'
import {lettering} from './retailCards'
import type {Palette} from './interior'

export function menuTexture(m:Palette,g:Game,watch?:OnPrint){
  const d=m.design
  return sign(1536,864,c=>{
    const slats=d.board==='slats'
    const {ground,ink:color,accent}=printColors(d)
    c.fillStyle=ground;c.fillRect(0,0,1536,864)
    c.strokeStyle=slats?d.wood:d.metal
    c.lineWidth=slats?15:4
    c.strokeRect(22,22,1492,820)
    c.lineWidth=1.6
    c.strokeRect(35,35,1466,794)
    c.fillStyle=color;c.font='bold 72px '+lettering(d);c.textAlign='center'
    c.fillText(g.brand.name,768,119,1150)
    c.fillRect(120,145,1296,2)
    if(slats){
      c.fillStyle=d.wood
      for(let i=1;i<=9;i++)c.fillRect(38,155+71*i,1460,8)
    }else{
      c.fillRect(767,187,2,583)
    }
    const menu=g.products.filter(p=>p.enabled&&p.category!=='merch')
      .sort((a,b)=>+b.special-+a.special).slice(0,18)
    menu.forEach((p,i)=>{
      const x=96+728*(i%2),y=211+71*Math.floor(i/2)
      c.fillStyle=color
      const prefix=p.special?'★  ':''
      c.font='600 40px '+lettering(d)
      c.textAlign='left'
      c.fillText(prefix+p.name,x,y,470)
      c.textAlign='right'
      c.fillText(p.price.toFixed(2),x+598,y,112)
      if(p.special){
        c.strokeStyle=accent
        c.lineWidth=2;c.strokeRect(x-15,y-42,634,55)
      }
    })
  },watch)
}
function runner(g:T.Group,m:Palette,state:Game){
  const d=m.design
  if(d.rug==='none')return
  const rug=canvasTex(1024,640,c=>{
    c.fillStyle=d.ink;c.fillRect(0,0,1024,640)
    const colors=[d.accent,d.metal,d.wood,d.paper,d.panels]
    for(let j=0;j<(d.rug==='kilim'?7:2);j++){
      c.strokeStyle=colors[j%5];c.lineWidth=9;c.strokeRect(9+11*j,9+11*j,1006-22*j,622-22*j)
    }
    if(d.rug==='monogram'){
      stamp(c,{...state.brand,color:readable(d.ink,d.paper)},512,320,253)
    }else if(d.rug==='woven'){
      for(let i=0;i<20;i++){
        c.fillStyle=colors[i%2?2:1]
        c.fillRect(63+i*47,28,9,584)
      }
      c.fillStyle=d.paper
      for(const i of [47,58,580,591])c.fillRect(29,i,966,6)
    }else for(let i=0;i<11;i++)for(let j=0;j<6;j++){
      c.save();c.translate(123+78*i,122+79*j);c.rotate(Math.PI/4)
      for(let l=0;l<4;l++){
        c.fillStyle=colors[(i+j+l)%5];c.fillRect(-25+l*6,-25+l*6,50-12*l,50-12*l)
      }
      c.restore()
    }
  })
  const mat=new T.MeshStandardMaterial({map:rug,normalMap:texture('linen-n',2.4,1.24),roughness:.97})
  plane(g,mat,0,.003,-7.23,2.43,1.374,-Math.PI/2,0).rotation.z=Math.PI
}

export function casework(m:Palette,state:Game){
  const d=m.design, g=new T.Group(), front=group(g,-1.26,0,-.409,Math.PI)
  if(d.facing==='fluted'){
    for(let j=-39;j<=39;j++)box(front,m.trim,j*.09,.507,.014,.058,.868,.068,.011)
  }else if(d.facing==='frame'||d.facing==='paneled'){
    const n=d.facing==='frame'?8:20, step=7.2/n
    for(let i=0;i<n;i++){
      const x=(i-(n-1)/2)*step
      if(d.facing==='frame'){
        for(const y of [.133,.866])box(front,m.trim,x,y,.018,step-.04,.039,.054,.006)
        for(const sign of [-1,1])box(front,m.trim,x+sign*(step/2-.041),.5,.018,.043,.698,.054,.006)
      }else box(front,m.wood,x,.507,.011,step-.005,.86,.054,.009)
    }
  }else{
    const tiles=tilework(d,d.facing,7.2,.871,d.panels,d.contrast)
    plane(front,tiles,0,.502,.004,7.2,.871)
    for(const side of [-1,1])box(front,m.trim,side*3.563,.5,.016,.068,.876,.054,.008)
  }
  box(front,m.brass,0,.039,.018,7.19,.078,.035,.004)
  box(front,m.brass,0,.929,.023,7.19,.023,.063,.006)
  rod(front,m.brass,[-3.45,.159,.143],[3.45,.159,.143],.021,.021,16)
  for(let j=-3;j<=3;j++){
    rod(front,m.brass,[j*1.117,.111,0],[j*1.117,.156,.135],.014)
    rod(front,m.brass,[j*1.117,0,.145],[j*1.117,.156,.145],.016)
  }
  if(d.backsplash!=='plain'){
    const field=d.backsplash==='petal'?d.panels:d.ceramic
    const inlay=d.backsplash==='petal'?d.ceramic:d.panels
    const splash=tilework(d,d.backsplash,9.92,1.83,field,inlay)
    plane(g,splash,0,1.801,4.282,9.92,1.83,0,Math.PI)
    box(g,m.brass,0,2.72,4.269,9.958,.026,.029)
  }
  runner(g,m,state)
  batch(g)
  g.traverse(o=>o.userData.noBake=true)
  return g
}
