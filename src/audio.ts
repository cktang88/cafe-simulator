import {preference,setPreference,volume} from './preferences'
export const playlist = ['First light', 'Ipanema windows', 'Last table']
const url=(name:string)=>import.meta.env.BASE_URL+'audio/'+name+'.mp3'
const tracks=['morning','noon','dusk']
const music=new Audio()
const room=new Audio()
room.loop=true
let index=0
export const sound={
  enabled:preference('sound')!=='off',
  volume:volume('volume',.46),
  ambience:volume('ambient',.32),
  current:()=>index,
  inside:false,
  started:false,
  play(){
    sound.started=true
    if(!sound.enabled||document.hidden){music.pause();room.pause();return}
    if(!music.src) music.src=url(tracks[index])
    music.volume=sound.volume
    if(music.paused) void music.play().catch(()=>{})
    if(sound.inside){
      if(!room.src) room.src=url('room')
      room.volume=sound.ambience*.48
      if(room.paused) void room.play().catch(()=>{})
    } else room.pause()
  },
  effect(name:string,volume=.5){
    if(!sound.enabled||document.hidden||!sound.started)return ()=>{}
    const clip=new Audio(url(name))
    clip.volume=volume*Math.min(1,sound.ambience*2)
    void clip.play().catch(()=>{})
    return ()=>clip.pause()
  },
  next(){
    index=(index+1)%tracks.length
    music.src=url(tracks[index])
    sound.play()
    window.dispatchEvent(new Event('track'))
  },
  save(){
    setPreference('sound',sound.enabled?'on':'off')
    setPreference('volume',String(sound.volume))
    setPreference('ambient',String(sound.ambience))
    sound.play()
  }
}
music.onended=sound.next
document.addEventListener('visibilitychange',()=>{if(sound.started)sound.play()})
document.addEventListener('pointerdown',()=>sound.play(),{once:true})
document.addEventListener('keydown',()=>sound.play(),{once:true})

export type PrepCue='grind'|'sift'|'heat'|'press'|'shot'|'steep'|'pour'|'whisk'|'steam'|'blend'|'ice'|'pack'|'plate'
const recordings={grind:'grind',sift:'sift',heat:'steam',press:'press',shot:'shot',steep:'plate',pour:'pour',whisk:'whisk',steam:'steam',blend:'blend',ice:'ice',pack:'pack',plate:'plate'}
export function prepCue(kind:PrepCue){
 return sound.effect(recordings[kind])
}
