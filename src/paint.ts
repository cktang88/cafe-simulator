// The same printing code runs in the shop, the studio and a dedicated
// renderer. Offline geometry tools can omit 2D paint and image requests.
export const canPaint=()=>typeof document!=='undefined'||typeof OffscreenCanvas!=='undefined'
export function printingSurface(width=1,height=1){
  if(typeof document==='undefined'){
    // All consumers use the 2D subset shared by both canvas APIs.
    return new OffscreenCanvas(width,height) as unknown as HTMLCanvasElement
  }
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  return canvas
}

let workerRoot=''
export function imageRoot(base:string){
  workerRoot=base
}
export const liveAssets=()=>typeof window!=='undefined'||!!workerRoot
export const asset=(file:string)=>(workerRoot||import.meta.env?.BASE_URL||'public/')+file
