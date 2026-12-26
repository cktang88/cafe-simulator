import * as T from 'three'
import type {Activity,Game,Guest,Product,Visit} from '../sim/types'
import {bases} from '../sim/catalog'
import {designProduct} from '../sim/products'
import {designForPiece,resolveDesign} from '../sim/design'
import {dispose,lathe,mat,shade} from './build'
import {makePastry} from './pastry'
import {tableDrink,tablePlace} from './tableware'
import {local,type Seat} from './seating'

// Menu edits can retire a recipe before its guests go home. A recorded base
// survives removal and preserves the shape of the cup or pastry on the table.
export function servedProduct(g:Game,visit?:Visit):Product|undefined{
  if(!visit)return
  const listed=g.products.find(p=>p.id===visit.favorite)
  if(listed)return listed
  const base=bases.find(p=>p.id===visit.base)
  if(!base||visit.temp===undefined||!base.temps.includes(visit.temp))return
  return {...designProduct({name:visit.itemName??base.name,base:base.id,temp:visit.temp,
    price:base.price,color:'#efe4ce',topping:'',flavor:''}),id:visit.favorite}
}

export function platePlace(item:string,seat:Seat,activity?:Activity){
  const index=Number(seat.id.split('-')[1])
  const working=activity==='read'||activity==='laptop'
  const side=working?-.23:-.171
  if(item==='bench'||item==='sofa'){
    const bench=item==='bench'
    const dx=bench?(index-1)*.51:index?.307:-.307
    const offsets=bench?[[-.172,-.099],[.172,-.099],[0,.199]]:[[-.14,-.122],[.14,-.122]]
    const [x,z]=offsets[index]
    return {...local(seat,x-dx,z+.635),y:.753}
  }
  return {...local(seat,side,item==='stool'?.455:.493),y:item==='stool'?1:.753}
}

export function placeSetting(g:Game,seat:Seat,guest:Guest,member:number,activity:Activity|undefined,invalidate:()=>void){
  const root=new T.Group()
  root.name='place-'+seat.id
  const product=servedProduct(g,g.visits[guest.customer])
  const drink=product?.temp?tableDrink(g.decor,seat,product,activity):undefined
  if(drink)root.add(drink)
  const pastry=product?.category==='bakery'?product:
    member<(guest.portions??0)?g.products.find(p=>p.id===guest.pastry&&p.category==='bakery'):undefined
  if(pastry){
    const item=g.decor.layout[seat.slot]!
    const {x,y,z}=drink?platePlace(item,seat,activity):tablePlace(item,seat,activity)
    const style=designForPiece(resolveDesign(g.decor.theme,g.decor.design),g.decor.pieces?.[seat.slot])
    const plate=new T.Group()
    root.add(plate)
    plate.position.set(x,y,z)
    plate.rotation.y=seat.yaw
    plate.name='plate-'+pastry.id
    lathe(plate,mat(style.ceramic,.23),[[0,0],[.049,0],[.077,.009],[.077,.013],[.061,.009],[.048,.006],[0,.006]],28)
    if(typeof document!=='undefined'){
      shade(plate,0,.0001,0,.197,.199,.68)
      shade(plate,0,.0066,0,.15,.126,.49)
    }
    void makePastry(pastry,false).then(model=>{
      if(!root.parent){dispose(model);return}
      const extent=new T.Box3().setFromObject(model).getSize(new T.Vector3())
      const scale=Math.min(1.1,.136/Math.max(extent.x,extent.z))
      model.scale.setScalar(scale)
      model.position.y=.007
      plate.add(model)
      invalidate()
    }).catch(error=>console.warn('Could not plate the pastry',error))
  }
  return {root,drink}
}
