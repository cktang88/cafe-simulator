import {seasonalPhotos} from './sim/seasons'
import {housePour} from './sim/pours'
import {merchPrint} from './identity/merchPrint'
import {productBrand} from './sim/merchPrint'
import {Turntable} from './Turntable'
import {underprint} from './identity/paper'
import {emblem,imprint} from './identity/print'
import {Plate} from './identity/Impression'
import type {Brand,ProductDesign} from './sim'
export const art=(name:string)=>import.meta.env.BASE_URL+'art/'+name+'.webp'
export const sceneUrl=art

export function Mark({brand,size=26,x=0,y=0}:{brand:Brand,size?:number,x?:number,y?:number}){
 return <svg x={x} y={y} width={size} height={size} viewBox="-50 -50 100 100" aria-hidden>
  <Plate layers={[emblem(brand)]}/>
 </svg>
}
export function Logo({brand,size=44,paper}:{brand:Brand,size?:number,paper?:string}){
 const backing=underprint(paper,brand.color)
 return <svg width={size} height={size} viewBox="-100 -100 200 200" aria-label={brand.name+' emblem'}
   role="img" style={{display:'block',color:brand.color,flexShrink:0}}>
  {backing&&<circle r="100" fill={backing}/>}
  <Plate layers={imprint(brand,size<70)}/>
 </svg>
}

const catalogue=new Map<string,string>()
const goods=new Set(['cup','mug','bottle','shirt','hat','tote'])
const placements:Record<string,number[]>={
 cup:[50,51,27],mug:[43,52,36],bottle:[50,52,19],shirt:[50,49,25],hat:[51,49,30],tote:[50,64,31],
}
export function productImage(p:ProductDesign){
 const suffix=p.base==='bagel'&&p.topping!=='sesame'?'-plain':
   p.base==='bread'&&p.topping==='sesame'?'-sesame':p.temp?'-'+p.temp:''
 const pattern=housePour(p)
 const design=pattern&&pattern!==housePour({...p,pour:undefined})?'-'+pattern:''
 const id=p.base+suffix+design
 const seasonal=p.flavor&&!p.topping&&p.milk!=='oat'&&seasonalPhotos.has(id+'-'+p.flavor)
 return import.meta.env.BASE_URL+'catalog/'+id+(seasonal?'-'+p.flavor:'')+'.webp'
}
function remember(signature:string,url:string){
 if(catalogue.size>=90)catalogue.delete(catalogue.keys().next().value!)
 catalogue.set(signature,url)
}
export function ProductArt({product:p,brand:shop,size=56}:{product:ProductDesign,brand:Brand,size?:number}){
 const merch=goods.has(p.base)
 const brand=merch?productBrand(p,shop):shop
 const signature=JSON.stringify([p.base,p.temp,p.milk,p.flavor,p.topping,p.pour,merch&&p.color,p.edition,(merch||p.base==='bread')&&brand])
 const cached=catalogue.get(signature)
 const src=cached??productImage(p)
 const [x,y,d]=placements[p.base]??[0,0,0]
 const live=size>=150
 const print=merch&&!cached?merchPrint({...brand,edition:p.edition},p.color,size<90):null
 return <span className="product-art" style={{width:size,height:size}} role={live?'group':'img'} aria-label={p.name}>
  <span className="product-photo">
   <img draggable="false" src={src} alt=""/>
   {p.base==='bread'&&!cached&&<svg viewBox="0 0 100 100" style={{position:'absolute',inset:0,color:'#fff4da',opacity:.89}} aria-hidden>
    <g transform="translate(50 34) rotate(-11) scale(1 .72)"><Plate layers={[emblem(brand,0,26)]}/></g>
   </svg>}
   {print&&<>
    <span className="tint" style={{background:p.color,maskImage:'url('+src+')'}}/>
    <svg className="printed" viewBox="-106 -106 212 212" aria-hidden
      style={{left:x+'%',top:y+'%',width:d*print.scale+'%',color:print.ink,background:print.backing??'transparent',
        borderRadius:print.rect?'8%':'50%',boxShadow:'none'}}>
      <Plate layers={print.layers}/>
    </svg>
   </>}
  </span>
  {live&&<Turntable design={p} brand={brand} signature={signature} onPreview={src=>remember(signature,src)}/>}
 </span>
}
