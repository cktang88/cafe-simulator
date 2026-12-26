import type {WebGLRenderTarget} from 'three'

// A fixed counter or machine view can be revisited many times in one
// half-hour of service. Keep its linear color and original depth together.
// A ticket, doorway, moving sun shadow or guest is always drawn again.
export type Surface={raw:WebGLRenderTarget;cached:WebGLRenderTarget}
type Entry=Surface & {key:string;room:string}
function release({raw,cached}:Surface){
  raw.dispose()
  cached.dispose()
}

export function roomFrames(budget=44*1024*1024){
  const previous:Entry[]=[]
  let current='',owner='',bytes=0
  function remove(i:number){
    const [old]=previous.splice(i,1)
    if(old)release(old)
  }
  function clear(){
    for(const entry of previous)release(entry)
    previous.length=0
    owner=current=''
  }
  return {
    get size(){return previous.length},
    clear,
    // Forget every view when a pastry, printed sign or material changes.
    invalidate(room:string){
      if(owner===room)owner=current=''
      for(let i=previous.length-1;i>=0;--i)if(previous[i].room===room)remove(i)
    },
    // Return the old active targets on a miss unless they now hold an
    // idle view. At most three extra pairs, independent of shift length.
    select(pair:Surface,room:string,key:string,make:()=>Surface){
      // RGBA16F twice, one unsigned depth texture, with four bytes of
      // headroom per pixel. The counter never uses a mip chain or MSAA.
      const size=24*pair.raw.width*pair.raw.height
      if(size!==bytes){clear();bytes=size}
      const limit=Math.max(0,Math.min(3,Math.floor(budget/size)))
      if(!limit){clear();return {...pair,hit:false}}
      if(key&&key===current&&owner===room)return {...pair,hit:true}
      const index=key?previous.findIndex(e=>e.room===room&&e.key===key):-1
      const found=index===-1?undefined:previous.splice(index,1)[0]
      const save=!!current
      if(save)previous.unshift({...pair,room:owner,key:current})
      current=key;owner=room
      if(found){
        if(!save)release(pair)
        return {...found,hit:true}
      }
      const next=!save?pair:previous.length>limit?previous.pop()!:make()
      return {...next,hit:false}
    },
  }
}
