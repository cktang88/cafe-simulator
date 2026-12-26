import {canPaint} from '../paint'
import * as T from 'three'
import type {Activity,Game,Guest,Product,Visit} from '../sim/types'
import {bases} from '../sim/catalog'
import {designProduct} from '../sim/products'
import {designForPiece,resolveDesign} from '../sim/design'
import {box,dispose,glass,lathe,mat,shade} from './build'
import {platedPastry,type Snack} from './snack'
import {makePastry} from './pastry'
import {tableDrink,tablePlace} from './tableware'
import {local,type Seat} from './seating'

// Menu edits can retire a recipe before its guests go home. A recorded base
// survives removal and preserves the shape of the cup or pastry on the table.
export function servedProduct(g:Game,visit?:Pick<Visit,'favorite'|'itemName'|'base'|'temp'>):Product|undefined{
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
  return {...local(seat,side,item==='stool'?.398:working?.437:.469),y:item==='stool'?1:.753}
}

// A half-full tumbler on a folded napkin sits between existing dishes.
// Coordinates account for paired place settings and shallow oval tabletops.
export function waterPlace(item:string,seat:Seat) {
  const index=Number(seat.id.split('-')[1])
  if(item==='bench'||item==='sofa'){
    const bench=item==='bench'
    const offset=bench?(index-1)*.51:index?.307:-.307
    const [x,z]=(bench?[[-.254,0],[-.05,-.06],[.254,0]]:[[0,-.18],[0,.175]])[index]
    return {...local(seat,x-offset,.635+z),y:.753}
  }
  const [side,reach]=item==='stool'?[-.407,.442]:item==='communal'?[-.063,.55]:[.124,.561]
  return {...local(seat,side,reach),y:item==='stool'?1:.753}
}
function water(item:string,seat:Seat) {
  const {x,y,z}=waterPlace(item,seat)
  const root=new T.Group()
  root.name='water-and-napkin'
  root.position.set(x,y,z)
  root.rotation.y=seat.yaw+.087
  const paper=mat(0xf0e9d8,.884)
  box(root,paper,0,.002,0,.079,.0038,.08,.0017)
  // A heavier base, a separate meniscus and a fine reflective rolled lip.
  const clear=glass(.33)
  lathe(root,clear,[[0,.004],[.027,.004],[.03,.007],[.034,.112],[.033,.114],
    [.0315,.112],[.027,.016],[.024,.013],[0,.013]],20)
  const liquid=glass(.43)
  liquid.color.setHex(0xc0d9d9)
  const fill=lathe(root,liquid,[[0,.014],[.026,.014],[.029,.078],[.027,.077],[0,.077]],20)
  fill.castShadow=false
  if(canPaint())shade(root,0,.0001,0,.145,.137,.61)
  return root
}

export function placeSetting(g:Game,seat:Seat,guest:Guest,member:number,activity:Activity|undefined,invalidate:()=>void){
  const root=new T.Group()
  root.name='place-'+seat.id
  const visit=g.visits[guest.customer]
  const cup=member?visit?.round?.[member-1]??visit:visit
  const product=servedProduct(g,cup)
  const drink=product?.temp?tableDrink(g.decor,seat,product,activity,cup?.modifier):undefined
  if(drink)root.add(drink)
  if(guest.attention?.kind==='water')root.add(water(g.decor.layout[seat.slot]!,seat))
  const pastry=product?.category==='bakery'?product:
    member<(guest.portions??0)?g.products.find(p=>p.id===guest.pastry&&p.category==='bakery'):undefined
  let snack:Snack|undefined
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
    let contact:T.Mesh|undefined
    if(canPaint()){
      shade(plate,0,.0001,0,.197,.199,.68)
      contact=shade(plate,0,.0066,0,.15,.126,.49)
    }
    void makePastry(pastry,false,g.brand).then(model=>{
      if(!root.parent){dispose(model);return}
      const extent=new T.Box3().setFromObject(model).getSize(new T.Vector3())
      const scale=Math.min(1.1,.136/Math.max(extent.x,extent.z))
      model.scale.setScalar(scale)
      model.position.y=.007
      plate.add(model)
      snack=platedPastry(plate,model,pastry,drink?-1:1,contact)
      invalidate()
    }).catch(error=>console.warn('Could not plate the pastry',error))
  }
  return {root,drink,get snack(){return snack}}
}
