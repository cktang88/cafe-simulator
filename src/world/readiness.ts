import * as T from 'three'

// Static plates are long-lived. Wait for their scans and bounce light before
// the first draw so no fixed-delay second shadow pass is needed.
const pending=new Set<Promise<unknown>>()
export function loading<A>(task:Promise<A>){
  pending.add(task)
  const done=()=>pending.delete(task)
  task.then(done,done)
  return task
}
export function scan(loader:T.TextureLoader,url:string) {
  let done!:()=>void
  loading(new Promise<void>(resolve=>{done=resolve}))
  return loader.load(url,done,undefined,done)
}

export async function ready(){
  if(!pending.size)return
  const tasks=[...pending]
  let timer=0
  await Promise.race([Promise.allSettled(tasks),new Promise<void>(resolve=>{
    timer=window.setTimeout(resolve,6000)
  })])
  window.clearTimeout(timer)
}
