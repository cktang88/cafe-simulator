import type {Game} from '../sim'
import {dispose} from './build'
import {softwareVisibility} from './visibility'
import {fast} from './fast'
import {Lens,Stage} from './lens'
import {ready} from './readiness'
import {backroom,room,type View} from './room'

type Interior=Awaited<ReturnType<typeof assemble>>
type Key='shop'|'stock'|'kitchen'

async function assemble(lens:Lens,g:Game,view:View){
  const {camera,quality,software}=lens
  const stage=Object.assign(new Stage(),{camera,quality,software})
  let cast:Awaited<ReturnType<typeof room>>|undefined
  try {
    // Fetch the optional visibility pass in parallel with the scans and
    // furniture. It discovers meshes lazily on the first camera draw.
    if(software)stage.visibility=softwareVisibility(stage.staticRoot)
    cast=await room(stage,g,view,software)
    await ready()
    const simpler=software?fast(stage.scene):null
    return {
      stage,room:cast,simpler,
      dispose(){
        lens.forgetRoom(stage.scene.uuid)
        stage.visibility?.dispose()
        simpler?.dispose()
        cast?.dispose()
        dispose(stage.scene)
      },
    }
  }catch(error){
    stage.visibility?.dispose()
    cast?.dispose()
    dispose(stage.scene)
    throw error
  }
}

// One camera, one depth buffer set, at most one scene per room. A second
// visit during loading reuses the same work. Only the requesting view may
// install the completed scene, even if a different load finishes later.
export function rooms<A extends {dispose():void}>(build:(view:View)=>Promise<A>){
  const entries=new Map<Key,{stamp:string;promise:Promise<A>}>()
  function release(promise:Promise<A>){
    void promise.then(scene=>scene.dispose(),()=>{})
  }
  function visit(view:View,stamp:string){
    const key=backroom(view)?view as 'stock'|'kitchen':'shop'
    const old=entries.get(key)
    if(old?.stamp===stamp)return old.promise
    if(old)release(old.promise)
    const promise=build(view)
    entries.set(key,{stamp,promise})
    void promise.catch(()=>{
      if(entries.get(key)?.promise===promise)entries.delete(key)
    })
    return promise
  }
  return {visit,close(){
    entries.forEach(e=>release(e.promise))
    entries.clear()
  }}
}

export function venue(canvas:HTMLCanvasElement,quality:boolean,g:Game){
  const lens=new Lens(canvas,quality)
  const cache=rooms<Interior>(view=>assemble(lens,g,view))
  let closed=false
  return {
    lens,
    visit:cache.visit,
    close(){
      if(closed)return
      closed=true
      cache.close()
      lens.dispose()
    },
  }
}
