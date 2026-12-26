import {atmosphere} from './sim/house'
import type {Game} from './sim/types'

export const layers=['closed','room','conversation','typing'] as const
export type Layer=typeof layers[number]
export type Levels=Record<Layer,number>

export function levelsFor(g:Game,place:string):Levels{
  const {seated,voices,laptops,prep,queue,noise}=atmosphere(g)
  const service=g.phase==='open'||g.phase==='closing'
  const distance=place==='kitchen'||place==='stock'?.17:place==='floor'?1:.68
  const patrons=service?seated+queue:0
  return {
    closed:patrons?.38:.77,
    room:patrons&&voices>0?distance*Math.min(.91,.13+.13*prep+.07*patrons+.22*noise):0,
    conversation:service?distance*Math.min(.97,.32*voices+.08*Math.min(1,voices)):0,
    typing:laptops&&service?distance*Math.min(.95,.45+laptops*.2):0,
  }
}

// Long ambience takes stream only while needed. Ease changes across the
// entry bell, a party leaving, or a door closing behind the barista.
export function makeAmbience(url:(s:string)=>string,stream:(e:HTMLAudioElement)=>void){
  const playing=new Map<Layer,HTMLAudioElement>()
  let frame=0
  const pause=()=>{
    cancelAnimationFrame(frame)
    frame=0
    for(const audio of playing.values())audio.pause()
  }
  function mix(levels:Levels,master:number){
    if(!master){pause();return}
    const volumes=new Map<HTMLAudioElement,[number,number]>()
    for(const key of layers){
      const target=levels[key]*master
      let track=playing.get(key)
      if(target>0&&!track){
        track=new Audio(url(key))
        track.loop=true
        track.volume=0
        playing.set(key,track)
      }
      if(!track)continue
      if(target>0){
        if(track.paused)track.volume=0
        if(!track.error)stream(track)
      }
      if(!track.paused||target>0)volumes.set(track,[track.volume,target])
    }
    cancelAnimationFrame(frame)
    const start=performance.now()
    const fade=()=>{
      const fraction=Math.min(1,(performance.now()-start)/820)
      const k=fraction*fraction*(3-2*fraction)
      for(const [track,[from,to]] of volumes){
        track.volume=from+(to-from)*k
        if(fraction>=1&&!to)track.pause()
      }
      frame=fraction<1?requestAnimationFrame(fade):0
    }
    fade()
  }
  return {mix,pause}
}
