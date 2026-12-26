import type { Batch } from '../sim/types'
import type { Lens } from './lens'
import { railY } from './backTrayPlan'

export const stockBays = {
  baking: ['flour','sugar','chips','nuts','cocoa'],
  roastery: ['beans','decaf','tea','matcha'],
  supplies: ['cups','syrup'],
  dairy: ['milk','oat','cream','cold','chai','tonic'],
  produce: ['egg','butter','berries','lemon'],
} as const
export type StockBay = keyof typeof stockBays
export type BackBay = StockBay | 'desk' | 'oven' | 'rack'
export interface BackFocus {
  bay: BackBay
  item?: string
  /** A dry run until the player confirms the quantity and supplier cost. */
  load?: number
  pull?: Batch
  /** Ephemeral interaction only. Never stored on the game or batch. */
  grip?: (x:number,y:number)=>void
  drag?: number
}

export function trayExtension(focus?:BackFocus) {
  const fraction=Math.max(0,Math.min(1,focus?.drag??0))
  return focus?.pull ? .389+.104*fraction : .389*(1-fraction)
}

export const chilledSide = (id: string) => ['cold','chai','tonic','berries'].includes(id) ? 1 : -1

type Position = [number,number,number]
type View = [Position,Position,number]
const shots: Record<BackBay,View> = {
  baking: [[-.22,1.25,.16],[-1.54,.92,.07],47],
  roastery: [[-.19,1.64,-.71],[-1.68,1.29,-1.41],61],
  supplies: [[-.21,1.52,.13],[-1.64,1.38,-.03],48],
  dairy: [[.16,1.62,-.19],[1.86,1.77,-.17],46],
  produce: [[.12,1.36,-.26],[1.93,.91,-.17],49],
  desk: [[.27,1.62,-.78],[.27,1.042,-2.102],54],
  oven: [[.184,1.53,-.38],[1.962,1.35,-.09],69],
  rack: [[-1.1,1.73,.59],[-1.844,1.465,-1.067],61],
}

/** Called just after aim(), including on resize and when leaving a bay.
 * Keep the working surface in view beside the order pad or above it on
 * narrow screens. Door motion is independent of the simulation clock. */
export function focusBack(l: Pick<Lens,'staticRoot'|'camera'|'config'|'software'>, view: string, active: BackFocus | null) {
  if (view !== 'kitchen' && view !== 'stock') return
  const root = l.staticRoot.getObjectByName(view)
  if (!root) return
  const kitchen = active?.bay === 'oven' || active?.bay === 'rack'
  const focus = kitchen === (view === 'kitchen') ? active : null
  root.userData.backFocus = focus
  root.userData.animateBack = !l.software && typeof matchMedia !== 'undefined' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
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
  const camera = l.camera
  const narrow = camera.aspect <= 10/11
  const width = typeof window === 'undefined' ? 1300 : window.innerWidth
  const paper = Math.min(.48,Math.min(444,Math.max(324,width*.35))/width)
  const usable = narrow ? Math.min(.435,camera.aspect*.89) : Math.min(.84,(1-paper)*camera.aspect)
  camera.fov = Math.atan(Math.tan(fov*Math.PI/360)*.81/usable)*360/Math.PI
  camera.position.set(...eye)
  camera.lookAt(...target)
  l.config.focus.value = Math.hypot(target[0]-eye[0],target[1]-eye[1],target[2]-eye[2])
  l.config.aperture.value = .9
  const w = 1000*camera.aspect
  camera.setViewOffset(w,1000,narrow ? 0 : w*paper*.5,narrow ? 215 : -32,w,1000)
  camera.updateProjectionMatrix()
  if(rail>=0 && focus.grip){
    camera.updateMatrixWorld()
    const point=camera.position.clone().set(1.748-trayExtension(focus),railY(rail)+.018,-.042).project(camera)
    focus.grip((1+point.x)/2,(1-point.y)/2)
  }
}
