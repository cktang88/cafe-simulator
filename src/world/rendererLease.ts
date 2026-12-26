import type * as T from 'three'
import type {Lens} from './lens'

type Offer={
  owner:Lens
  resume:()=>void
  revoke?:()=>void
}

export interface RendererLease {
  readonly renderer:T.WebGLRenderer
  readonly canvas:HTMLCanvasElement
  readonly signal:AbortSignal
  readonly active:boolean
  release():void
}

let current:Offer|undefined

/** Offer one initialized world context to temporary, exclusive views. */
export function offerRenderer(owner:Lens,resume:()=>void) {
  current?.revoke?.()
  const offer:Offer={owner,resume}
  current=offer
  return {
    get borrowed(){return !!offer.revoke},
    withdraw(){
      if(current===offer)current=undefined
      offer.revoke?.()
    },
  }
}

/** Borrow the shop canvas for an overlay. Call release in cleanup after
 * disposing the overlay's own resources. A scene teardown aborts signal
 * synchronously, so stop drawing and release resources on abort too. */
export function borrowRenderer(host?:HTMLElement):RendererLease|null {
  const offer=current
  if(!offer||offer.revoke)return null
  const {renderer}=offer.owner
  if(renderer.getContext().isContextLost())return null
  const canvas=renderer.domElement
  const parent=canvas.parentNode,before=canvas.nextSibling
  const {width,height}=canvas
  const {autoClear,toneMapping,toneMappingExposure,outputColorSpace}=renderer
  const {enabled,type,autoUpdate}=renderer.shadowMap
  const controller=new AbortController()
  let active=true
  if(host)host.appendChild(canvas)
  const finish=(lost:boolean)=>{
    if(!active)return
    active=false
    try {
      if(lost)controller.abort()
    } finally {
      if(host&&canvas.parentNode===host){
        if(parent)parent.insertBefore(canvas,before?.parentNode===parent?before:null)
        else canvas.remove()
      }
      offer.revoke=undefined
      if(!lost&&current===offer&&!renderer.getContext().isContextLost()){
        renderer.setRenderTarget(null)
        renderer.setScissorTest(false)
        renderer.setPixelRatio(1)
        renderer.setSize(width,height,false)
        Object.assign(renderer,{autoClear,toneMapping,toneMappingExposure,outputColorSpace})
        Object.assign(renderer.shadowMap,{enabled,type,autoUpdate})
        offer.resume()
      }
    }
  }
  offer.revoke=()=>finish(true)
  return {
    renderer,canvas,signal:controller.signal,
    get active(){return active},
    release:()=>finish(false),
  }
}
