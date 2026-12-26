import {useEffect,useRef,useState} from 'react'
import {Aperture,ChevronDown,Minus,Plus,RotateCcw,ScanLine,CloudRain,Moon,Sunrise,Sun,Sunset} from 'lucide-react'
import type {LightingStudy} from '../world/fitOut'
import type {Game} from '../sim'
import {angles,type Angle} from '../world/designViews'
import type {Shot,PreviewState} from '../world/preview'
import {art} from '../Art'

const studies={
  morning:['Morning',Sunrise],midday:['Midday',Sun],rain:['Rain',CloudRain],
  sunset:['Sunset',Sunset],night:['Night',Moon],
} as const

type Props=Shot&{quality:boolean;game:Game;choose:(view:Angle)=>void;focus:(slot:number)=>void;scale:(zoom:number)=>void}
export function Viewfinder(p:Props){
  const {quality,game,slot,plan,view,zoom,scale,choose}=p
  const [lighting,relight]=useState<LightingStudy>('morning')
  const [lightName,LightIcon]=studies[lighting]
  const [state,status]=useState<PreviewState>('working')
  const host=useRef<HTMLDivElement>(null)
  const current=useRef({...p,lighting})
  current.current={...p,lighting}
  const viewer=useRef<ReturnType<typeof import('../world/preview').preview>|undefined>(undefined)
  useEffect(()=>{
    let dead=false
    void import('../world/preview').then(({preview})=>{
      if(dead)return
      viewer.current=preview(host.current!,game,quality,current.current,status,i=>current.current.focus(i))
    }).catch(err=>{
      if(dead)return
      console.warn('Preview unavailable',err)
      status('unavailable')
    })
    return ()=>{dead=true;viewer.current?.close();viewer.current=undefined}
  },[quality,game])
  useEffect(()=>{viewer.current?.set({plan,view,slot,zoom,lighting})},[plan,view,slot,zoom,lighting])
  function adjust(f:number){scale(Math.min(2.52,Math.max(.72,zoom*f)))}
  return <div className="viewfinder" style={{backgroundImage:'url('+art(game.decor.theme)+')'}}>
    <div ref={host} className="view-canvas" aria-label="Interactive 3D room" data-state={state}
      onWheel={e=>adjust(e.deltaY>0?.91:1.1)}/>
    <div className="finder-frame"/>
    <div className="shot-select">
      <label><Aperture size={19}/><span>{angles[view]}</span><ChevronDown size={14}/>
        <select aria-label="Camera" value={view} onChange={e=>choose(e.target.value as Angle)}>
          {Object.entries(angles).map(([value,name])=><option key={value} value={value}>{name}</option>)}
        </select>
      </label>
      {state!=='unavailable'&&<label className="light-study" title={'Lighting · '+lightName}>
        <LightIcon size={18}/><span>{lightName}</span><ChevronDown size={14}/>
        <select aria-label="Preview lighting" value={lighting} onChange={e=>relight(e.target.value as LightingStudy)}>
          {Object.entries(studies).map(([value,[label]])=><option key={value} value={value}>{label}</option>)}
        </select>
      </label>}
      <button aria-label="Zoom out" onClick={()=>adjust(.85)}><Minus size={17}/></button>
      <button aria-label="Zoom in" onClick={()=>adjust(1.18)}><Plus size={17}/></button>
      <button aria-label="Reset camera" onClick={()=>{scale(1);viewer.current?.reset()}}><RotateCcw size={17}/></button>
    </div>
    <div className="finder-hint">
      {state==='ready'?'Drag to look around · Select a piece to edit':state==='unavailable'?
        'Enable WebGL 2 to preview your changes':<><ScanLine size={16}/> Rendering your café</>}
    </div>
  </div>
}
