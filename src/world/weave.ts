import type { Brand } from '../sim'
import type { InteriorDesign } from '../sim/design'
import { readable } from '../design/contrast'
import { canvasTex } from './build'
import { stamp } from './brand'

// The stockroom mat faces the service door. Rotate the woven bands, leaving
// the café emblem legible from the aisle as well as from the front entrance.
export function weave(d:InteriorDesign,brand:Brand,vertical=false){
  return canvasTex(vertical?640:1024,vertical?1024:640,c=>{
    if(vertical){
      c.translate(320,512)
      c.rotate(-Math.PI/2)
      c.translate(-512,-320)
    }
    c.fillStyle=d.ink;c.fillRect(0,0,1024,640)
    const colors=[d.accent,d.metal,d.wood,d.paper,d.panels]
    for(let j=0;j<(d.rug==='kilim'?7:2);j++){
      c.strokeStyle=colors[j%5];c.lineWidth=9;c.strokeRect(9+11*j,9+11*j,1006-22*j,622-22*j)
    }
    if(d.rug==='monogram'){
      c.translate(512,320)
      if(vertical)c.rotate(Math.PI/2)
      stamp(c,{...brand,color:readable(d.ink,d.paper)},0,0,253)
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
}
