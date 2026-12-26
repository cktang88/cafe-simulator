import type { Batch } from '../sim/types'
import type { Lens } from './lens'
import { railY } from './backTrayPlan'

export const stockBays = {
  baking: ['flour','sugar','chips','nuts','cocoa','breadMix','sesame'],
  roastery: ['beans','decaf','tea','matcha'],
  supplies: ['cups','syrup'],
  dairy: ['milk','oat','cream','cold','chai','tonic'],
  produce: ['egg','butter','berries','lemon'],
} as const
export type StockBay = keyof typeof stockBays
export interface ShelfCard {id:string;position:[number,number,number];width:number}
interface ShelfRect {x:number;y:number;width:number;height:number}
export interface ShelfZone extends ShelfRect {id:string;tag?:ShelfRect}
export type BackBay = StockBay | 'desk' | 'oven' | 'rack' | 'bench'
export interface BackFocus {
  bay: BackBay
  item?: string
  /** A dry run until the player confirms the quantity and supplier cost. */
  load?: number
  pull?: Batch
  shaped?: boolean
  /** Ephemeral interaction only. Never stored on the game or batch. */
  grip?: (x:number,y:number,w?:number,h?:number)=>void
  drag?: number
  shelves?: (zones:ShelfZone[])=>void
}

export function stockFocus(item:string):BackFocus|undefined {
  const bay=(Object.keys(stockBays) as StockBay[]).find(k=>(stockBays[k] as readonly string[]).includes(item))
  return bay?{bay,item}:undefined
}

export function trayExtension(focus?:BackFocus) {
  const fraction=Math.max(0,Math.min(1,focus?.drag??0))
  return focus?.pull ? .389+.104*fraction : .389*(1-fraction)
}

export const chilledSide = (id: string) => ['cold','chai','tonic','berries'].includes(id) ? 1 : -1

type Position = [number,number,number]
type View = [Position,Position,number]
const shots: Record<BackBay,View> = {
  baking: [[.158,1.206,.08],[-1.54,.925,.04],47],
  roastery: [[-.19,1.64,-.71],[-1.68,1.29,-1.41],61],
  supplies: [[-.21,1.52,.13],[-1.64,1.38,-.03],48],
  dairy: [[.16,1.62,-.19],[1.86,1.77,-.17],46],
  produce: [[.12,1.36,-.26],[1.93,1.17,-.17],59],
  desk: [[.27,1.62,-.78],[.27,1.042,-2.102],54],
  bench: [[-.04,1.657,1.168],[-.04,1.021,.67],39],
  oven: [[.184,1.53,-.38],[1.962,1.35,-.09],69],
  rack: [[-1.1,1.73,.59],[-1.844,1.465,-1.067],61],
}

// The tags sit on the leading edge of the shelf. The actual goods can sit
// 30 cm deeper or occupy an entire run of shelf past their label.
type Face = [x:number,z:number,span:number,base:number,top:number]
const drinks:Record<string,[number,number]>={
  milk:[0,4],oat:[4,2],cream:[6,1],cold:[7,3],chai:[10,2],tonic:[12,2],
}
function shelfFace({id,position:[x,y,z]}:ShelfCard):Face{
  if(id in drinks){
    const [first,count]=drinks[id]
    return [1.84,-.167+(first+count/2-7)*.113,.113*count,1.83,2.131]
  }
  switch(id){
    case 'egg':return [1.84,-.783,.354,1.465,1.615]
    case 'butter':return [1.84,-.374,.32,1.465,1.59]
    case 'lemon':return [1.84,-.562,.76,1.097,1.34]
    case 'berries':return [1.84,.228,.76,.729,.972]
    case 'tea':case 'matcha':case 'decaf':return [-1.739,z,.39,1.203,1.48]
    case 'cups':return [-1.56,.379,1.132,1.203,1.59]
    case 'syrup':return [-1.635,-.632,.44,1.2,1.593]
    case 'sesame':return [-1.508,-.253,.195,1.2,1.415]
    case 'beans':return [-1.672,.195,1.55,1.687,2.02]
  }
  return [x,z,.289,.655,1.109]
}

/** Called just after aim(), including on resize and when leaving a bay.
 * Keep the working surface in view beside the order pad or above it on
 * narrow screens. Door motion is independent of the simulation clock. */
export function focusBack(l: Pick<Lens,'staticRoot'|'camera'|'config'|'software'>, view: string, active: BackFocus | null, viewportWidth?:number,reduced?:boolean) {
  if (view !== 'kitchen' && view !== 'stock') return
  const root = l.staticRoot.getObjectByName(view)
  if (!root) return
  const kitchen = active?.bay === 'oven' || active?.bay === 'rack' || active?.bay === 'bench'
  const focus = kitchen === (view === 'kitchen') ? active : null
  root.userData.backFocus = focus
  root.userData.animateBack = !l.software && !(reduced??(typeof matchMedia==='undefined'||
    matchMedia('(prefers-reduced-motion: reduce)').matches))
  if (!focus) return
  let [eye,target,fov] = shots[focus.bay]
  const rail:number = focus.bay === 'oven' ? root.userData.trayRail?.(focus) ?? -1 : -1
  if (rail>=0) {
    const height=railY(rail)
    // Keep the eye in the aisle, including when looking into the lower
    // chamber below the height of the prep bench.
    eye = [.44,height+.386,height<1.22 ? -.365 : -.54]
    target = [1.654,height+.015,-.065]
    fov = 54
  }
  if(focus.bay==='baking' && focus.item==='sesame'){
    eye=[-.21,1.52,.13]
    target=[-1.64,1.38,-.03]
  }
  if(focus.bay==='roastery' && focus.item==='beans'){
    eye=[-.045,1.65,.032]
    target=[-1.63,1.514,.03]
    fov=59
  }
  const camera = l.camera
  const narrow = camera.aspect <= 10/11
  const width = viewportWidth ?? (typeof window === 'undefined' ? 1300 : window.innerWidth)
  const paper = Math.min(.48,Math.min(444,Math.max(324,width*.35))/width)
  const usable = narrow ? Math.min(.435,camera.aspect*.89) : Math.min(.84,(1-paper)*camera.aspect)
  camera.fov = Math.atan(Math.tan(fov*Math.PI/360)*.81/usable)*360/Math.PI
  if(focus.bay==='bench'){
    // The near edge of the worktop is the widest point in camera
    // space. Leave the entire sheet clear of the clipboard and clock.
    const portion=narrow?1:1-paper-.06
    const fit=Math.max(.535/(camera.aspect*portion),narrow?.919:.391)
    camera.fov=Math.atan(fit)*360/Math.PI
  }
  if(focus.bay==='baking' || focus.bay==='supplies' || focus.bay==='dairy' || focus.bay==='produce'){
    const distance=Math.abs(target[0]-eye[0])
    const portion=narrow ? .916 : 1-paper-.105
    const fit=Math.atan(1.01/(distance*portion*camera.aspect))*360/Math.PI
    camera.fov=Math.max(camera.fov,Math.min(105,fit))
  }
  camera.position.set(...eye)
  camera.lookAt(...target)
  l.config.focus.value = Math.hypot(target[0]-eye[0],target[1]-eye[1],target[2]-eye[2])
  l.config.aperture.value = .9
  const w = 1000*camera.aspect
  camera.setViewOffset(w,1000,narrow ? 0 : w*paper*.5,narrow ? 215 : -32,w,1000)
  camera.updateProjectionMatrix()
  const cards:ShelfCard[]|undefined=root.userData.backCards
  if(focus.shelves && cards){
    camera.updateMatrixWorld()
    const height=width/camera.aspect
    const zones:ShelfZone[]=[]
    const point=camera.position.clone()
    const project=([depth,center,span,base,rim]:Face):ShelfRect|undefined=>{
      let left=1,right=0,top=1,bottom=0
      for(const edge of [center-span/2,center+span/2])for(const level of [base,rim]){
        point.set(depth,level,edge).project(camera)
        if(point.z>=1||point.z<0)continue
        const u=(1+point.x)/2,v=(1-point.y)/2
        left=Math.min(left,u)
        right=Math.max(right,u)
        top=Math.min(top,v)
        bottom=Math.max(bottom,v)
      }
      left=Math.max(left,.002)
      right=Math.min(right,narrow?.998:1-paper-.04)
      top=Math.max(top,narrow?.118:.15)
      bottom=Math.min(bottom,narrow?.446:.94)
      if((right-left)*width<5||(bottom-top)*height<3)return
      return {x:(left+right)/2,y:(top+bottom)/2,width:right-left,height:bottom-top}
    }
    for(const card of cards){
      const {id,position:[x,y,z],width:w}=card
      const {bay}=focus
      if(id==='beans' && bay!=='roastery' && bay!=='supplies')continue
      if((x>0)!==(bay==='dairy'||bay==='produce'))continue
      // Keep these as separate rectangles on the same control. Viewed at
      // an angle, one jar can be directly above its neighbour's price tag.
      const face=project(shelfFace(card))
      const tag=project([x,z,w,y-w*44/256,y+w*44/256])
      if(face)zones.push({id,...face,tag})
      else if(tag)zones.push({id,...tag})
    }
    focus.shelves(zones)
  }
  if(focus.bay==='bench' && focus.grip){
    camera.updateMatrixWorld()
    const point=camera.position.clone().set(-.04,1.021,.67).project(camera)
    const corner=camera.position.clone().set(.257,1.006,.86).project(camera)
    focus.grip((1+point.x)/2,(1-point.y)/2,corner.x-point.x,point.y-corner.y)
  }
  if(rail>=0 && focus.grip){
    camera.updateMatrixWorld()
    const point=camera.position.clone().set(1.748-trayExtension(focus),railY(rail)+.018,-.042).project(camera)
    focus.grip((1+point.x)/2,(1-point.y)/2)
  }
}
