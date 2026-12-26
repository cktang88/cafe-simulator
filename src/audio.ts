import {makeAmbience,sameRoom} from './soundscape'
import {roomMix,quietRoom,type Focus} from './acoustics'
import type {Game} from './sim/types'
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
type Clip=typeof recordings[PrepCue]|'door'|'serve'
type Group='prep'|'staff'|'door'|'service'
const url=(name:string)=>import.meta.env.BASE_URL+'audio/'+name+'.mp3'
const active=()=>sound.enabled&&sound.started&&!document.hidden
const idle=()=>{}
let index=0,failed=0
let music:HTMLAudioElement|undefined, fading:HTMLAudioElement|undefined
let fadeFrame=0
let context:AudioContext|undefined, fx:GainNode|undefined
const loaded=new Map<Clip,Promise<AudioBuffer>>()
const voices=new Map<Group,()=>void>()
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
function effect(name:Clip,level=1,group:Group='service'){
  voices.get(group)?.()
  if(!active()||!sound.ambience)return idle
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
  void buffer(name).then(audio=>{
    if(stopped||!active()||performance.now()-start>1200){stop();return}
    clip=ctx.createBufferSource()
    clip.buffer=audio
    volume=ctx.createGain()
    volume.gain.value=level
    clip.connect(volume)
    volume.connect(bus)
    clip.onended=()=>{
      clip?.disconnect()
      volume?.disconnect()
      if(voices.get(group)===stop)voices.delete(group)
    }
    clip.start()
  }).catch(stop)
  return stop
}
export function prepCue(kind:PrepCue){
  return effect(recordings[kind],kind==='steep'?.56:kind==='heat'?.68:.95,'prep')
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
  el.volume=sound.volume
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
      out.volume=Math.min(sound.volume,level)*remaining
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
export const sound={
  listen:ambience.listen,
  room(g:Game,place:string,focus:Focus='floor'){
    const next=roomMix(g,place,focus)
    if(sameRoom(next,room))return
    room=next
    if(active()&&sound.inside)ambience.mix(room,sound.ambience,context)
  },
  enabled:preference('sound')!=='off',
  volume:volume('volume',.46),
  ambience:volume('ambient',.32),
  current:()=>index,
  inside:false,
  started:false,
  play(){
    sound.started=true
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
    if(sound.volume>0&&failed<tracks.length){
      const main=music??selectSong()
      main.volume=sound.volume
      stream(main)
    }else{fadeEnd();music?.pause()}
    if(sound.inside&&sound.ambience){
      if(!warmed&&context){
        warmed=true
        for(const clip of ['door','plate','serve','shot','pour'] as const)void buffer(clip)
      }
      ambience.mix(room,sound.ambience,context)
    }
  },
  effect,
  stopPrep(){voices.get('prep')?.()},
  next(){failed=0;step()},
  save(){
    setPreference('sound',sound.enabled?'on':'off')
    setPreference('volume',String(sound.volume))
    setPreference('ambient',String(sound.ambience))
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
