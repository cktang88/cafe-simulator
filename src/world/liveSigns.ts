import type {Game,Product} from '../sim'
import {canvasTex} from './build'

export type OnPrint=(refresh:()=>void)=>void

// Hold onto the canvas referenced by both the baked and original materials.
// Printing a new special should not disturb people, chairs or other textures.
export function sign(width:number,height:number,paint:(c:CanvasRenderingContext2D)=>void,watch?:OnPrint){
  const draw=(c:CanvasRenderingContext2D)=>{
    c.save()
    c.clearRect(0,0,width,height)
    paint(c)
    c.restore()
  }
  const tex=canvasTex(width,height,draw)
  watch?.(()=>{
    draw((tex.image as HTMLCanvasElement).getContext('2d')!)
    tex.needsUpdate=true
  })
  return tex
}

export function liveSigns(g:Game){
  let open=g.openHour,close=g.closeHour,returns=g.house?.clearing==='return'
  const readers:(()=>void)[]=[]
  const watch:OnPrint=callback=>readers.push(callback)
  const sample=(p:Product)=>({p,enabled:p.enabled,name:p.name,price:p.price,special:p.special,temp:p.temp})
  let lines=g.products.map(sample)
  const changed=()=>{
    if(returns!==(g.house?.clearing==='return')||open!==g.openHour||close!==g.closeHour||lines.length!==g.products.length)return true
    for(let i=0;i<lines.length;i++){
      const old=lines[i],p=g.products[i]
      if(p!==old.p||p.enabled!==old.enabled||p.enabled&&
        (p.name!==old.name||p.price!==old.price||p.special!==old.special||p.temp!==old.temp))return true
    }
    return false
  }
  function sync(){
    if(!changed())return false
    open=g.openHour;close=g.closeHour;returns=g.house?.clearing==='return'
    lines=g.products.map(sample)
    for(const print of readers)print()
    return true
  }
  return {watch,sync}
}
