import {useLayoutEffect,useRef,useState} from 'react'
import {Check,Eraser,Maximize2,Undo2} from 'lucide-react'
import {maxPoints,maxStrokes} from '../sim/print'
import {readable} from '../design/contrast'
import {penPath} from './print'

const bound=(x:number)=>Math.max(0,Math.min(100,Math.round(x)))
function addPoint(line:number[],x:number,y:number) {
  const n=line.length
  if(n>0&&Math.hypot(line[n-2]-x,line[n-1]-y)<1.6)return line
  // Resample a long line instead of dropping its tail or ending the stroke.
  if(n>=maxPoints*2)line=line.filter((_,i)=>i%4<2)
  return [...line,x,y]
}

export function Pen({ink,strokes=[],set,undo,restore}:{
  ink:string;strokes?:number[][];set:(lines?:number[][])=>void;undo:()=>void;restore:boolean
}){
  const pad=useRef<SVGSVGElement>(null)
  const dialog=useRef<HTMLDialogElement>(null)
  const enlarge=useRef<HTMLButtonElement>(null)
  const [expanded,expand]=useState(false)
  useLayoutEffect(()=>{
    if(expanded)dialog.current?.showModal()
  },[expanded])
  function done(){
    dialog.current?.close()
    expand(false)
    requestAnimationFrame(()=>enlarge.current?.focus({preventScroll:true}))
  }
  const active=useRef<number|null>(null)
  const [line,trace]=useState<number[]>([])
  const [cursor,move]=useState([50,50])
  const full=strokes.length>=maxStrokes
  function sample(e:React.PointerEvent<SVGSVGElement>,points:number[]) {
    const box=e.currentTarget.getBoundingClientRect()
    return addPoint(points,bound((e.clientX-box.x)*100/box.width),bound((e.clientY-box.y)*100/box.height))
  }
  function finish(points:number[]){
    if(points.length&&!full)set([...strokes,points])
    active.current=null
    trace([])
  }
  const contents=<>
    <div className="pen-paper" style={{backgroundColor:readable(ink,'#fff4de')}}>
      <svg ref={pad} tabIndex={0} role="application" aria-label="Draw your emblem" aria-describedby="pen-hint"
        viewBox="0 0 100 100" fill="none" strokeWidth="6" stroke={ink}
        strokeLinecap="round" strokeLinejoin="round"
        onPointerDown={e=>{
          if(full||active.current!==null||e.button!==0)return
          active.current=e.pointerId
          e.currentTarget.setPointerCapture(e.pointerId)
          trace(sample(e,[]))
        }}
        onPointerMove={e=>{
          if(active.current!==e.pointerId)return
          trace(sample(e,line))
        }}
        onPointerUp={e=>{if(active.current===e.pointerId)finish(sample(e,line))}}
        onLostPointerCapture={e=>{if(active.current===e.pointerId)finish([])}}
        onBlur={()=>{if(line.length&&active.current===null)finish(line)}}
        onKeyDown={e=>{
          if(full||active.current!==null)return
          const [x,y]=cursor,step=e.shiftKey?10:3
          if(e.key===' '||e.key==='Enter'){
            e.preventDefault()
            if(!e.repeat){if(line.length)finish(line);else trace(cursor)}
          }else if(e.key==='Escape'&&line.length){e.preventDefault();e.stopPropagation();trace([])}
          else if(e.key.startsWith('Arrow')){
            e.preventDefault()
            const u=bound(x+(e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0))
            const v=bound(y+(e.key==='ArrowUp'?step*-1:e.key==='ArrowDown'?step:0))
            move([u,v])
            if(line.length)trace(addPoint(line,u,v))
          }
        }}>
        <path d="M50 0V100 M0 50H100" strokeDasharray="1 3" strokeWidth=".6" opacity=".28"/>
        {strokes.map((s,i)=><path key={i} d={penPath(s)}/>)}
        {line.length>0&&<path d={penPath(line)}/>}
        <circle cx={cursor[0]} cy={cursor[1]} r={line.length?3:4} strokeWidth="1.3"/>
      </svg>
    </div>
    <div className="pen-tools">
      <p id="pen-hint" aria-live="polite">{full?'No strokes left. Undo one to keep drawing.':<>
        <span className="by-hand">Draw on the paper to sign your cup.</span>
        <span className="by-key">Arrows move the pen. Space starts or ends a line.</span>
      </>}</p>
      <button type="button" disabled={!strokes.length&&!restore} onClick={()=>{undo();pad.current?.focus({preventScroll:true})}}>
        <Undo2 size={17}/>{restore?'Restore':'Undo'}
      </button>
      <button type="button" disabled={!strokes.length} onClick={()=>{set(undefined);pad.current?.focus({preventScroll:true})}}>
        <Eraser size={17}/>Clear
      </button>
      {expanded?<button className="expand" type="button" onClick={done}><Check size={17}/>Done</button>:
       <button ref={enlarge} className="expand" type="button" aria-label="Expand drawing pad"
         aria-haspopup="dialog" onClick={()=>expand(true)}><Maximize2 size={16}/>Expand</button>}
    </div>
  </>
  if(!expanded)return <div className="pen">{contents}</div>
  return <dialog className="pen enlarged" ref={dialog} aria-label="Drawing pad"
    onCancel={e=>{e.preventDefault();done()}}
    onKeyDown={e=>{if(e.key==='Escape')e.stopPropagation()}}>
    {contents}
  </dialog>
}
