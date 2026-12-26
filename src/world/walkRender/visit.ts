import type {Lens} from '../lens'
import type {WalkView,walkView,ShowMovement} from './view'

// Do not allocate a duplicate scene on hardware WebGL or constrained
// devices. A failed optional worker simply leaves WebGL in charge.
export function visit(l:Lens,refresh:()=>void,visible:()=>boolean,
  loader=async():Promise<typeof walkView>=>(await import('./view')).walkView,show?:ShowMovement){
  let view:WalkView|undefined
  let disabled=!l.software||((navigator as Navigator&{deviceMemory?:number}).deviceMemory??8)<4
  let token=0,loading=false
  function leave(){
    if(!view&&!loading)return
    ++token
    view?.stop()
    view=undefined
    loading=false
  }
  function enter(){
    if(view&&!view.active){disabled=true;leave()}
    if(loading||disabled||view)return
    loading=true
    const serial=++token
    void loader().then(build=>{
      if(serial!==token)return
      loading=false
      if(!visible())return
      view=build(l,refresh,visible,show)
    }).catch(()=>{
      if(serial!==token)return
      disabled=true
      loading=false
    })
  }
  return {
    enter,leave,
    get ready(){return !!view?.ready},
    get showing(){return !!view?.showing},
    hide:()=>view?.hide(),
    relight:()=>view?.relight(),
    step(width:number,height:number){
      if(!view?.ready)return false
      // Reclaim retired rigs in long shifts before reaching the heap limit.
      if(!view.busy&&view.stats.heap>190*1024*1024){leave();return false}
      return view.busy||view.request(width,height)
    },
  }
}
