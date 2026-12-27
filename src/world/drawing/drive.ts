import type {Lens} from '../lens'
import {warmGuest} from '../people'
import {receiptKey,registerTicket} from '../register'
import type {venue} from '../venue'
import type {walk} from '../walk'
import type {Game} from '../../sim'
import type {Frame} from './state'
import type {sound as audio} from '../../audio'
import type {ShowMovement} from '../walkRender/view'
import {aim,type View} from '../room'
import {conversationView} from '../conversationView'
import {serviceView,watchService} from '../serviceView'
import {awaitGloves} from '../ownerTools'
import {serviceMove} from '../serviceMove'
import {minutesPerSecond} from '../../sim/hourClock'
import {lookAlongPass,passLens,passEyeX,pickupMark,pickupSide} from '../orderView'
import {makePicker,type Spot} from '../places'
import {focusBack} from '../backView'
import {visit as walkingVisit} from '../walkRender/visit'

type Room=Awaited<ReturnType<ReturnType<typeof venue>['visit']>>
export interface DrawingHost {
  frame:()=>Frame
  width:()=>number
  height:()=>number
  dpr:()=>number
  reduced:()=>boolean
  hidden:()=>boolean
  blocked:()=>boolean
  borrowed:()=>boolean
  sound:Pick<typeof audio,'watchDoor'|'listen'|'actors'|'enabled'|'ambience'|'started'>
  controls:(l:Lens,view:View,boxes:Room['room']['colliders'],active:()=>boolean)=>ReturnType<typeof walk>
  spot:(target:Spot|null)=>void
  // Capture identity at submission, before either fence has signaled.
  request?:()=>number
  reveal:(view:View,speaker:string,bay:string,request:number,guest:string|undefined,station:string,receipt:string,pickedUp?:string)=>void
  failure:(err:unknown)=>void
  film?:ShowMovement
}

// Both the normal canvas and the background canvas use this loop. It owns
// the Three scene only while the player is in this room.
export function drive(l:Lens,g:Game,view:View,{room:r,stage,simpler}:Room,host:DrawingHost){
  const {sound}=host
  l.select(stage)
  const gl=l.renderer.getContext() as WebGL2RenderingContext
  let fence:WebGLSync|null=null
  const onFoot=()=>host.frame().explore&&!host.frame().speaker&&!host.hidden()&&!host.blocked()
  const controls=host.controls(l,view,r.colliders,onFoot)
  const conversation=conversationView(l)
  const loadingGrips=awaitGloves()
  const move=serviceMove(l)
  const entrance=l.actors.getObjectByName('arrivals')
  sound.watchDoor(entrance?.rotation.y)
  const picker=makePicker(view,g)
  const heading=l.camera.position.clone()
  let previousSpot:Spot|null=null
  let resized=true,dead=false,shown=false,raf=0
  let warmed:number|undefined
  let last=0,rainDraw=0,voiceSample=0,refresh=true,lastView='',lit='',w=0,h=0
  let shadows=true,walking=false,settle=0
  let swap=false,pendingActors=false
  let firstPaint:(()=>void)|undefined
  let receiptPaint:(()=>void)|undefined
  let pickupPose=''
  let requested=-1,presented=-1,presentedView='',presentedSpeaker='',presentedBay='',presentedStation='',lastReceipt=''
  const travel=walkingVisit(l,()=>{refresh=true},()=>!dead&&!host.borrowed()&&onFoot(),undefined,host.film)
  const tick=(ms:number)=>{
    if(dead)return
    raf=requestAnimationFrame(draw)
    const {speed,paused,ticket:o,view:v,explore:free,watch,speaker,lastPickup}=host.frame()
    if(w!==host.width()||h!==host.height())resized=true
    const active=onFoot()
    if(!free||host.hidden())travel.leave()
    else if(!active||host.borrowed()||resized)travel.hide()
    if(host.borrowed()||host.hidden())return
    // Start this only after the cold room GPU work is complete, so
    // prefetching an optional person never delays the first paint.
    const hint=host.frame().morningGuest
    if(shown&&g.phase==='planning'&&v==='floor'&&hint!==undefined&&hint!==warmed){
      warmed=hint
      warmGuest(hint)
    }
    const request=host.request?.()??0
    const fast=active&&travel.ready
    if(fence){
      if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){
        if(firstPaint||!fast||resized)return
      }else{
        gl.deleteSync(fence);fence=null
        if(receiptPaint){receiptPaint();receiptPaint=undefined}
        if(firstPaint){
          const present=firstPaint
          firstPaint=undefined
          present()
          return
        }
        if(swap){travel.hide();swap=false}
      }
    }
    if(ms-last<(l.software?(fast?32:160):l.quality?1000/45:1000/24))return
    const dt=Math.min(.19,(ms-last)/1000);last=ms
    if(resized){
      move.reset()
      conversation.restore()
      walking=false;settle=0
      w=host.width();h=host.height()
      l.resize(w,h,l.software?.87:1,undefined,host.dpr())
      resized=false;refresh=true
      if(!free)lastView=''
      else {l.camera.fov=l.camera.aspect<1?79:65;l.camera.updateProjectionMatrix()}
    }
    // Sync the assignment before choosing the shot. Only a station change
    // needs new background depth. Cup and guest changes stay in the live pass.
    r.sync(o)
    const counter=!free&&v==='floor'
    const station=counter&&watch&&!speaker?serviceView(g,o,r.duty):''
    if(loadingGrips(station,ms))return
    // Preserve fixed, cached views on slower renderers and compressed shifts.
    const travelBar=!!station&&!paused&&!l.software&&l.quality&&!host.reduced()&&speed*minutesPerSecond(g)<=.5
    const aside=counter&&!station&&!!o&&pickupSide(l.actors,o.customer)
    const pass=counter&&!station&&o&&lookAlongPass(l.actors,o)
    // Keep the register or pickup camera while the last guest lifts
    // the tray. Dropping the ticket must not pan to an empty shop or
    // evict the floor's light and depth cache on that same frame.
    const keepShot=lastPickup&&counter&&!station&&lastView.startsWith('floor,')
    const atCounter=!free&&!!(o||lastPickup)
    const newView=keepShot?lastView:station?'watch/'+station:[v,atCounter,aside,pass&&o?.id,free,JSON.stringify(host.frame().backFocus)].join()
    if(lastView!==newView){
      conversation.restore()
      move.change(station,ms,travelBar,()=>{
        aim(l,v,atCounter,w,h)
        if(station)watchService(l,station,w,h,g.equipment.espresso.level)
      })
      if(aside)l.camera.position.x+=pickupMark.x
      if(pass){
        const eye=l.camera.position
        eye.set(passEyeX(pass),passLens.y,passLens.z)
        l.camera.lookAt(pass.x,1.486,pass.z)
        l.config.focus.value=Math.hypot(eye.x-pass.x,eye.z-pass.z)
        if(h>w)l.camera.fov=61
        l.camera.updateProjectionMatrix()
      }
      if(free){
        l.camera.position.y=1.615
        l.camera.fov=l.camera.aspect<1?79:65
        l.camera.updateProjectionMatrix()
        l.config.focus.value=2.45
        l.config.aperture.value=.54
      }
      focusBack(l,v,host.frame().backFocus,w,host.reduced())
      lastView=newView;refresh=true
    }
    if(move.advance(ms,travelBar))refresh=true
    // Use a fixed light position per half hour so returning to the bar
    // cannot change the direction of an existing shadow in the same room.
    const bucket=g.day+'/'+g.weather+'/'+Math.floor(g.time/30)
    if(bucket!==lit){
      if(stage.scene.userData.sunBucket!==bucket){
        l.forgetRoom()
        stage.scene.userData.sunBucket=bucket
      }
      r.setSun(Math.floor(g.time/30)*.5)
      simpler?.update()
      travel.relight()
      lit=bucket;refresh=shadows=true
    }
    if(conversation.frame(speaker,w,h,free))refresh=true
    const moved=controls.step()
    if(moved){refresh=true;settle=ms+(fast?450:260)}
    if(!active)settle=0
    const quick=active&&(moved||ms<settle)
    if(r.syncDisplays()){l.forgetRoom();travel.leave();refresh=shadows=true}
    if(active)travel.enter()
    // Receipt-only changes (including paused till selections) do not
    // require motion, shadow invalidation or rebuilding the room.
    const receipt=v==='floor'?receiptKey(g,registerTicket(g,o?.id)):''
    const repainted=receipt!==lastReceipt
    // A CPU renderer may only present one frame before the report.
    // Walk the cast through the reach in small substeps so that first
    // draw shows the lift. The simulation clock stays at the sale.
    const lift=l.software&&lastPickup&&pickupPose!==lastPickup
    pickupPose=lastPickup??''
    const moving=r.animate(lift ? .79 : dt,!paused,speed,speaker,refresh,station)||pendingActors||repainted
    if(entrance)sound.watchDoor(entrance.rotation.y,!paused&&speed<=2)
    // Pan around the actual view, including the angle used for a table
    // visit. No renderer or game state is retained by the audio system.
    if(refresh)sound.listen(v,l.camera.position,l.camera.getWorldDirection(heading))
    if(ms-voiceSample>=85&&sound.enabled&&sound.ambience&&sound.started){
      sound.actors(l.actors.children,l.quality&&!paused)
      voiceSample=ms
    }
    if(!speaker&&(free||previousSpot)){
      const currentSpot=free?picker(l.camera.position,l.camera.getWorldDirection(heading),l.actors.children):null
      if(currentSpot!==previousSpot){
        previousSpot=currentSpot
        host.spot(currentSpot)
      }
    }
    // The background pass keeps the WebGL targets intact and follows
    // the same camera, props, poses and picking, even while GL is busy.
    if(quick&&travel.step(w,h)){
      swap=false;refresh=true
      return
    }
    // Picking and actors continue while WebGL completes its last frame.
    // Remember a one-off change (e.g. a table cleared while paused)
    // even if the room is still and no later animation requests a draw.
    if(fence){pendingActors=moving;return}
    pendingActors=false
    if(quick!==walking){
      walking=quick
      l.resize(w,h,l.software?(quick?.53:.87):quick?.78:1,undefined,host.dpr())
      if(quick)l.config.quality.value=0
      refresh=true
    }
    const rain=!paused&&g.weather==='Rain'
    if(rain)l.config.weatherTime.value+=dt
    const drops=rain&&ms-rainDraw>(l.software?325:65)
    // A→B→A can coalesce to the original camera while the GPU is busy.
    // Present its cached frame to acknowledge the latest request as well.
    const bay=host.frame().backFocus?.bay??''
    const speaking=conversation.speaker
    const transition=!shown||request!==presented||v!==presentedView||speaking!==presentedSpeaker||bay!==presentedBay||station!==presentedStation
    if(refresh||moving||drops||request!==requested){
      requested=request
      lastReceipt=receipt
      // On a CPU renderer presenting a long command queue can stall
      // the whole page. Keep the first frame in the existing targets
      // until a fence signals. This leaves the UI and audio responsive.
      const defer=transition&&l.software&&(refresh||moving)
      // Never keep the moving walk camera, special close-ups and workroom
      // mechanisms in the cache. Fresh cast and receipt draws still use
      // the cached view's exact depth for occlusion and moving shadows.
      const fixed=!free&&!speaker&&!bay&&!move.moving&&v!=='kitchen'&&v!=='stock'
      const keep=refresh&&fixed?[lastView,w,h].join('/'):''
      if(refresh||moving)l.render(refresh,shadows,quick&&l.software,!defer,keep)
      else l.present()
      rainDraw=ms
      fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush()
      // Keep the last moving frame until the full-resolution room
      // has finished. A new step in the meantime cancels this swap.
      swap=!!fence
      if(!swap)travel.hide()
      // Capture the actual actor at submission. A network response or a
      // ticket change between this and the fence cannot ready another guest.
      const guest=o&&l.actors.children.some(a=>a.visible&&a.userData.customer===o.customer&&
        a.userData.member===0)?o.id:undefined
      // The report can replace the floor once the last cup is clear
      // of the shelf. Use the same submission and fence as the guest.
      const pickedUp=lastPickup&&l.actors.children.some(a=>{
        const item=a.userData.carry
        return a.visible&&item?.name==='carrying-'+lastPickup&&
          (!item.userData.collect||item.userData.collect.age>=.62)
      })?lastPickup:undefined
      const reveal=()=>{
        host.reveal(v,speaking,bay,request,guest,station,receipt,pickedUp)
        shown=true
        presented=request;presentedView=v;presentedSpeaker=speaking;presentedBay=bay;presentedStation=station
      }
      if(defer){
        const present=()=>{
          l.present()
          // OffscreenCanvas commits at the end of the drawing turn. Do
          // not remove the still while the final shader is compiling.
          fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush()
          if(fence)firstPaint=reveal
          else reveal()
        }
        if(fence)firstPaint=present
        else present()
      }else if(fence&&transition)firstPaint=reveal
      // The receipt quad was submitted with the moving actors. Report
      // that change only once it has drawn, without holding up the next pose.
      else if(fence&&(repainted||pickedUp))receiptPaint=reveal
      else reveal()
      refresh=shadows=false
    }
  }
  const draw=(ms:number)=>{
    try{tick(ms)}
    catch(error){cancelAnimationFrame(raf);host.failure(error)}
  }
  const resume=()=>{
    if(dead)return
    l.render(false,false)
    last=performance.now()
  }
  const dispose=()=>{
    dead=true
    cancelAnimationFrame(raf)
    travel.leave()
    conversation.restore()
    host.spot(null)
    sound.listen()
    sound.watchDoor()
    if(fence)gl.deleteSync(fence)
    controls.dispose()
  }
  raf=requestAnimationFrame(draw)
  return {dispose,resume}
}
