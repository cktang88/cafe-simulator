import {makeCalls} from './calls'
import {makeAmbience,sameRoom} from './soundscape'
import {roomMix,quietRoom,type Focus} from './acoustics'
import type {Game,Order} from './sim/types'
import type {Point} from './world/seating'
import {preference,setPreference,volume} from './preferences'

const tracks=[
  ['morning','First light'],
  ['apricot','Apricot preserves'],
  ['noon','Ipanema windows'],
  ['rain','The window seat'],
  ['dusk','Last table'],
  ['quiet','Keys in the lock'],
] as const
export const playlist=tracks.map(t=>t[1])
export type PrepCue='grind'|'sift'|'heat'|'press'|'shot'|'steep'|'pour'|'whisk'|'steam'|'blend'|'ice'|'pack'|'plate'
const recordings={grind:'grind',sift:'sift',heat:'steam',press:'press',shot:'shot',steep:'plate',pour:'pour',whisk:'whisk',steam:'steam',blend:'blend',ice:'ice',pack:'pack',plate:'plate'} as const
type Clip=typeof recordings[PrepCue]|'door'|'serve'|'lid'|'lid2'|'paper'|'paper2'|'saucer'|'saucer2'|'water'
type Group='prep'|'staff'|'door'|'service'
const entry={x:-.334,z:-8},pickup={x:.624,z:-.91}
const url=(name:string)=>import.meta.env.BASE_URL+'audio/'+name+'.mp3'
const active=()=>sound.enabled&&sound.started&&!document.hidden
const idle=()=>{}
let index=0,failed=0
let speakers=1
const songLevel=()=>Math.min(1,sound.volume*(sound.inside?speakers:1))
let music:HTMLAudioElement|undefined, fading:HTMLAudioElement|undefined
let fadeFrame=0
let context:AudioContext|undefined, fx:GainNode|undefined
const loaded=new Map<Clip,Promise<AudioBuffer>>()
const voices=new Map<Group,()=>void>()
const takes=new Map<Clip,number>()
const rates=[1,.969,1.021,.986,1.035,.955,1.009]
let retry=false

// Long tracks stream directly from the server. Short close-miked sounds share
// decoded buffers and a gain bus so muting affects every outstanding action.
function unlock(){
  if(!active()||!window.AudioContext)return
  try{
    if(!context){
      context=new AudioContext({latencyHint:'interactive'})
      fx=context.createGain()
      fx.gain.value=sound.ambience
      fx.connect(context.destination)
    }
    if(context.state==='suspended')void context.resume().catch(idle)
  }catch{/* A browser can disable Web Audio independently of music playback. */}
}
function buffer(name:Clip){
  let data=loaded.get(name)
  if(!data){
    data=fetch(url(name)).then(r=>{
      if(!r.ok)throw Error('Unable to load '+name)
      return r.arrayBuffer()
    }).then(b=>context!.decodeAudioData(b))
    loaded.set(name,data)
    void data.catch(()=>loaded.delete(name))
  }
  return data
}
function effect(name:Clip,level=1,group:Group='service',point?:Point,alternate?:Clip){
  voices.get(group)?.()
  if(!active()||!sound.inside||!sound.ambience)return idle
  unlock()
  if(!context||!fx)return idle
  const ctx=context,bus=fx
  let clip:AudioBufferSourceNode|undefined,volume:GainNode|undefined,stopped=false
  const stop=()=>{
    if(stopped)return
    stopped=true
    if(voices.get(group)===stop)voices.delete(group)
    if(!clip||!volume)return
    const t=ctx.currentTime
    volume.gain.setTargetAtTime(0,t,.009)
    clip.stop(t+.048)
  }
  voices.set(group,stop)
  const start=performance.now()
  // Cycle independent takes and slight motor speed / impact differences
  // without drawing from the simulation's random sequence.
  const take=takes.get(name)??0
  takes.set(name,take+1)
  void buffer(alternate&&take%2?alternate:name).then(audio=>{
    if(stopped||!active()||performance.now()-start>1200){stop();return}
    clip=ctx.createBufferSource()
    clip.buffer=audio
    clip.playbackRate.value=rates[take%rates.length]
    volume=ctx.createGain()
    const field=point&&ambience.at(point)
    volume.gain.value=level*(field?Math.min(1.08,field.gain):1)
    clip.connect(volume)
    let tone:BiquadFilterNode|undefined,pan:StereoPannerNode|undefined
    if(field&&ctx.createStereoPanner){
      tone=ctx.createBiquadFilter()
      tone.Q.value=-2.8
      tone.frequency.value=Math.min(ctx.sampleRate*.45,field.cutoff)
      pan=ctx.createStereoPanner()
      pan.pan.value=field.pan
      volume.connect(tone).connect(pan).connect(bus)
    }else volume.connect(bus)
    clip.onended=()=>{
      clip?.disconnect()
      volume?.disconnect()
      tone?.disconnect()
      pan?.disconnect()
      if(voices.get(group)===stop)voices.delete(group)
    }
    clip.start()
  }).catch(stop)
  return stop
}
export function prepCue(kind:PrepCue){
  const level:Partial<Record<PrepCue,number>>={steep:.56,heat:.63,steam:.74,whisk:.78,blend:.76,pour:1.12}
  return effect(recordings[kind],level[kind]??.95,'prep')
}
function fadeEnd(){
  cancelAnimationFrame(fadeFrame)
  fading?.pause()
  fading=undefined
}
function stream(el:HTMLAudioElement){
  if(!el.paused||!active())return
  void el.play().catch(e=>{
    if(e.name==='NotAllowedError')retry=true
    // Media network and decode failures go through onerror, not a retry loop.
  })
}
function selectSong(){
  const el=new Audio()
  music=el
  el.volume=songLevel()
  el.onended=()=>{if(music===el)sound.next()}
  el.onplaying=()=>{if(music===el)failed=0}
  el.onerror=()=>{
    if(music!==el)return
    el.pause()
    music=undefined
    if(++failed<tracks.length&&active())step()
  }
  el.src=url(tracks[index][0])
  return el
}
function step(){
  fadeEnd()
  if(music&&!music.paused&&active()){
    fading=music
    const start=performance.now(),out=fading,level=out.volume
    const fade=()=>{
      const remaining=1-(performance.now()-start)/550
      if(remaining<=0){fadeEnd();return}
      out.volume=Math.min(songLevel(),level)*remaining
      fadeFrame=requestAnimationFrame(fade)
    }
    fade()
  }else music?.pause()
  music=undefined
  index=(index+1)%tracks.length
  sound.play()
  window.dispatchEvent(new Event('track'))
}
const ambience=makeAmbience(url,stream)
let room=quietRoom()
let warmed=false
let trackingDoor=false,doorOpen=false
const calls=makeCalls(()=>{
  if(!active()||!sound.inside||!sound.ambience||!sound.callNames||!context||!fx)return
  const field=ambience.at(pickup)
  return {context,bus:fx,gain:Math.min(1.25,field.gain*1.24),pan:field.pan,cutoff:field.cutoff}
})
export const sound={
  listen:ambience.listen,
  actors:ambience.actors,
  room(g:Game,place:string,focus:Focus='floor'){
    const mix=g.house?.music==='off'?0:g.house?.music==='lively'?1.13:1
    if(mix!==speakers){
      speakers=mix
      if(sound.started&&sound.inside)sound.play()
    }
    if(g.phase==='planning'||g.phase==='report')calls.stop()
    else if(sound.callNames&&active())calls.warm(g.orders)
    const next=roomMix(g,place,focus)
    if(sameRoom(next,room))return
    room=next
    if(active()&&sound.inside)ambience.mix(room,sound.ambience,context)
  },
  enabled:preference('sound')!=='off',
  callNames:preference('pickup')!=='off',
  volume:volume('volume',.46),
  ambience:volume('ambient',.32),
  current:()=>index,
  inside:false,
  started:false,
  play(){
    sound.started=true
    if(!active()||!sound.inside||!sound.ambience||!sound.callNames)calls.stop()
    if(!active()||!sound.inside||!sound.ambience){
      ambience.pause()
      for(const stop of [...voices.values()])stop()
    }
    if(!active()){
      fadeEnd()
      music?.pause()
      return
    }
    unlock()
    if(fx&&context)fx.gain.setTargetAtTime(sound.ambience,context.currentTime,.015)
    if(songLevel()>0&&failed<tracks.length){
      const main=music??selectSong()
      main.volume=songLevel()
      stream(main)
    }else{fadeEnd();music?.pause()}
    if(sound.inside&&sound.ambience){
      if(!warmed&&context){
        warmed=true
        for(const clip of ['door','plate','serve','shot','pour','lid','saucer','paper'] as const)void buffer(clip)
      }
      ambience.mix(room,sound.ambience,context)
    }
  },
  effect,
  door(){effect('door',.92,'door',entry)},
  // The cast crosses the threshold several seconds before placing an order.
  // A held-open door admits the rest of a party without ringing again.
  watchDoor(angle?:number,audible=false){
    trackingDoor=angle!==undefined
    if(angle===undefined||angle<.04)doorOpen=false
    else if(angle>.18&&!doorOpen){
      doorOpen=true
      if(audible)sound.door()
    }
  },
  arrival(){if(!trackingDoor)sound.door()},
  call(order:Order,stillReady?:()=>boolean){
    if(sound.callNames)calls.announce(order,stillReady)
  },
  ready(order:Order,stillReady?:()=>boolean,spoken=true){
    if(spoken)sound.call(order,stillReady)
    // A pastry or merchandise order was plated or bagged during prep.
    if(!Object.keys(order.ingredients).length)return
    if(order.takeaway)effect('lid',.95,'service',pickup,'lid2')
    else effect('saucer',.88,'service',pickup,'saucer2')
  },
  handoff(takeaway:boolean,staff=false){
    const group=staff?'staff':'service',level=staff?.62:.88
    if(takeaway)effect('paper',level,group,pickup,'paper2')
    else effect('serve',level,group,pickup)
  },
  stopPrep(){voices.get('prep')?.()},
  next(){failed=0;step()},
  save(){
    setPreference('sound',sound.enabled?'on':'off')
    setPreference('volume',String(sound.volume))
    setPreference('ambient',String(sound.ambience))
    setPreference('pickup',sound.callNames?'on':'off')
    sound.play()
  }
}
document.addEventListener('visibilitychange',()=>{if(sound.started)sound.play()})
// Bubble after React handles the mute button, and retry on an actual gesture
// if the browser refused an earlier media request.
function activate(e:Event){
  if(e.type==='keydown'&&e.target instanceof HTMLButtonElement)return
  if(!sound.started||retry){
    retry=false
    sound.play()
  }else if(sound.enabled&&context?.state==='suspended')unlock()
}
document.addEventListener('click',activate)
document.addEventListener('keydown',activate)
