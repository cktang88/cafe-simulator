import {
  defaultListener, direction, fieldFor, layers, listenFrom, quietRoom,tableGains,
  type Field,type Layer,type Listener,type RoomMix,
} from './acoustics'
import type {Point} from './world/seating'

type Circuit={
  source:MediaElementAudioSourceNode
  tone:BiquadFilterNode
  pan:StereoPannerNode
  gain:GainNode
}
type Bed={
  track:HTMLAudioElement
  field?:Circuit
  timer?:number
  target:number
  starts:number
  fallback:number
}

// Each long recording remains a stream. AudioParam ramps run on the audio
// thread, even while a low-powered GPU is busy filling the first frame.
function attach(track:HTMLAudioElement,ctx:AudioContext):Circuit|undefined{
  if(!ctx.createMediaElementSource||!ctx.createStereoPanner)return
  try{
    const tone=ctx.createBiquadFilter(),pan=ctx.createStereoPanner(),gain=ctx.createGain()
    tone.type='lowpass'
    tone.Q.value=-2.8
    gain.gain.value=0
    const source=ctx.createMediaElementSource(track)
    source.connect(tone).connect(pan).connect(gain).connect(ctx.destination)
    return {source,tone,pan,gain}
  }catch{
    // A browser may allow playback but disable Web Audio for a media stream.
    return
  }
}

function project(bed:Bed,level:number,{gain,pan,cutoff}:Field,duration:number){
  const target=level*gain
  const c=bed.field
  if(c){
    const now=c.gain.context.currentTime
    c.tone.frequency.setTargetAtTime(Math.min(c.gain.context.sampleRate*.45,cutoff),now,.11)
    c.pan.pan.setTargetAtTime(pan,now,.061)
    c.gain.gain.setTargetAtTime(target,now,duration)
  }else{
    // Plain HTML media fallback on devices without a stereo panner.
    const from=bed.track.volume,start=performance.now()
    cancelAnimationFrame(bed.fallback)
    const fade=()=>{
      const fraction=Math.min(1,(performance.now()-start)/(duration*4000))
      bed.track.volume=from+(Math.min(1,target)-from)*fraction*(2-fraction)
      if(fraction<1)bed.fallback=requestAnimationFrame(fade)
    }
    fade()
  }
}

export function sameRoom(a:RoomMix,b:RoomMix){
  if(a.place!==b.place||layers.some(key=>a.levels[key]!==b.levels[key]))return false
  for(const k of ['call','typing','conversation'] as const){
    const next=b.sources[k]
    if(a.sources[k].length!==next.length||
      a.sources[k].some((s,i)=>s.x!==next[i].x||s.z!==next[i].z||s.weight!==next[i].weight||
        s.customer!==next[i].customer))return false
  }
  return true
}

export function makeAmbience(url:(s:string)=>string,stream:(e:HTMLAudioElement)=>void){
  const playing=new Map<Layer,Bed>()
  let room=quietRoom(),listener:Listener|undefined,gains:Map<string,number>|undefined
  function pause(){
    for(const bed of playing.values()){
      clearTimeout(bed.timer)
      cancelAnimationFrame(bed.fallback)
      bed.timer=undefined
      bed.target=0
      bed.track.pause()
      if(bed.field)bed.field.gain.gain.setValueAtTime(0,bed.field.gain.context.currentTime)
    }
  }
  function mix(next:RoomMix,master:number,ctx?:AudioContext){
    room=next
    if(!master){pause();return}
    for(const key of layers){
      const target=room.levels[key]*master
      let bed=playing.get(key)
      if(target>0&&!bed){
        const track=new Audio(url(key))
        track.loop=true
        const field=ctx&&attach(track,ctx)
        track.volume=field?1:0
        bed={track,field,target:0,starts:0,fallback:0}
        playing.set(key,bed)
      }
      if(!bed||bed.track.error||!target&&!bed.target)continue
      const {track}=bed
      if(target>0){
        clearTimeout(bed.timer)
        bed.timer=undefined
        if(track.paused){
          // Resume at the previous playhead. Vary individual bouts a little
          // so successive brief calls never begin with the same syllables.
          if(key==='call'||key==='typing'){
            track.preservesPitch=false
            track.playbackRate=[1,.948,1.063,.977,1.022][bed.starts++%5]
          }
          stream(track)
        }
      }else{
        bed.timer=window.setTimeout(()=>{
          if(!bed.target){
            track.pause()
            cancelAnimationFrame(bed.fallback)
            if(!bed.field)track.volume=0
          }
        },696)
      }
      bed.target=target
      project(bed,target,fieldFor(room,key,listener,gains),target?.15:.084)
    }
  }
  function actors(...pose:Parameters<typeof tableGains>){
    // Remember the queue too. A just-paid guest must stay silent on the
    // first room update, even before the next animation sample arrives.
    const previous=gains,next=tableGains(...pose)
    gains=next
    for(const key of ['call','typing','conversation'] as const){
      const bed=playing.get(key)
      if(!bed?.target)continue
      if(room.sources[key].some(({customer})=>next.get(customer)!==previous?.get(customer))){
        project(bed,bed.target,fieldFor(room,key,listener,gains),.077)
      }
    }
  }
  function listen(place?:string,eye?:Point,front?:Point){
    const next=place&&eye&&front?listenFrom(place,eye,front):undefined
    if(listener&&next&&listener.place===next.place&&Math.abs(listener.eye.x-next.eye.x)<.017&&
      Math.abs(listener.eye.z-next.eye.z)<.017&&Math.abs(listener.front.x-next.front.x)<.008&&
      Math.abs(listener.front.z-next.front.z)<.008)return
    listener=next
    if(!listener)gains=undefined
    for(const [key,bed] of playing){
      if(bed.target&&key!=='closed'&&key!=='room')project(bed,bed.target,fieldFor(room,key,listener,gains),.09)
    }
  }
  function at(point:Point):Field{
    if(room.place==='stock'||room.place==='kitchen')return {gain:.23,pan:0,cutoff:1600}
    const head=listener?.place===room.place?listener:defaultListener(room.place)
    return direction(head,point)
  }
  return {mix,pause,listen,actors,at}
}
