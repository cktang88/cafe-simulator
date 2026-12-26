export const playlist = ['First light', 'Ipanema windows', 'Last table']
const url=(name:string)=>import.meta.env.BASE_URL+'audio/'+name+'.mp3'
const tracks=['morning','noon','dusk']
const music=new Audio()
const room=new Audio()
room.loop=true
let index=0
export const sound={
  enabled:localStorage.getItem('cd.sound')!=='off',
  volume:Number(localStorage.getItem('cd.volume')??.46),
  ambience:Number(localStorage.getItem('cd.ambient')??.32),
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
    if(!sound.enabled||document.hidden||!sound.started)return
    const clip=new Audio(url(name))
    clip.volume=volume*Math.min(1,sound.ambience*2)
    void clip.play().catch(()=>{})
  },
  next(){
    index=(index+1)%tracks.length
    music.src=url(tracks[index])
    sound.play()
    window.dispatchEvent(new Event('track'))
  },
  save(){
    localStorage.setItem('cd.sound',sound.enabled?'on':'off')
    localStorage.setItem('cd.volume',String(sound.volume))
    localStorage.setItem('cd.ambient',String(sound.ambience))
    sound.play()
  }
}
music.onended=sound.next
document.addEventListener('visibilitychange',()=>{if(sound.started)sound.play()})
document.addEventListener('pointerdown',()=>sound.play(),{once:true})
document.addEventListener('keydown',()=>sound.play(),{once:true})
