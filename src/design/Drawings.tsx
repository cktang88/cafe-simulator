import {useRef,useState} from 'react'
import {Bookmark,BookOpen,ChevronRight,Download,PenLine,Trash2,Upload} from 'lucide-react'
import {decorCatalog} from '../sim'
import type {Plan} from '../sim/renovation'
import {maxBytes,readDrawing,readShelf,saveShelf,writeDrawing,validTitle,type Drawing} from './patternBook'
import './drawings.css'

function exportFile(d:Drawing){
  const a=document.createElement('a')
  a.download='Café Days — '+d.title.trim().replace(/[^\p{L}\p{N} ._-]/gu,'')+'.json'
  a.href=URL.createObjectURL(new Blob([writeDrawing(d)],{type:'application/json'}))
  a.click()
  window.setTimeout(()=>URL.revokeObjectURL(a.href),4000)
}

function Specimen({drawing:d,preview}:{drawing:Drawing;preview:()=>void}){
  const {layout,design}=d.plan
  const seats=layout.reduce((n,id)=>n+(decorCatalog.find(f=>f.id===id)?.seats??0),0)
  return <button className="saved-interior" onClick={preview} aria-label={'Preview '+d.title}>
    <i aria-hidden>{[design.tile,design.wood,design.metal,design.panels,design.wall].map((fill,i)=>
      <b key={i} style={{backgroundColor:fill}}/>)}</i>
    <span><strong>{d.title}</strong><small>{seats} {seats===1?'seat':'seats'} · {design.floor} · {design.timber}</small></span>
    <ChevronRight size={16}/>
  </button>
}

export function Drawings({plan,edit}:{plan:Plan;edit:(p:Plan)=>void}){
  const [shelf,refresh]=useState(()=>readShelf())
  const [name,write]=useState('')
  const [open,expand]=useState(false)
  const [note,say]=useState('')
  const [remove,discard]=useState<Drawing|null>(null)
  const [incoming,set]=useState<Drawing|null>(null)
  const input=useRef<HTMLInputElement>(null)
  const title=name.trim().replace(/\s+/gu,' ')
  const named=validTitle(name)
  const duplicate=shelf.drawings.some(d=>d.title.toLowerCase()===title.toLowerCase())
  function update(drawings:Drawing[],message:string){
    const next=saveShelf(shelf,drawings)
    if(!next){
      say('Couldn’t save here. Export a file to keep your drawing.')
      refresh(readShelf())
    }else{
      refresh(next)
      say(message)
    }
    discard(null)
  }
  function preview(d:Drawing){
    edit(structuredClone(d.plan))
    write(d.title)
    set(null);discard(null)
    say('Loaded “'+d.title+'”. Review changes before installation.')
  }
  async function importFile(file?:File){
    if(!file)return
    set(null);discard(null)
    try{
      if(file.size<=maxBytes){
        const drawing=readDrawing(await file.text())
        if(drawing){say('Select the drawing to preview it.');set(drawing);return}
      }
    }catch{/* Keep the working plan unchanged. */}
    say('Choose a Café Days interior file up to 64 KB. Your draft is unchanged.')
  }
  return <section className="interior-files" aria-label="My drawings">
    <button className="drawings-tab" aria-expanded={open} onClick={()=>expand(!open)}>
      <BookOpen size={17}/> My drawings <span>{shelf.drawings.length||'Save or import'}</span><ChevronRight size={16}/>
    </button>
    {open&&<div className="drawings-inner">
      <p>Keep this layout and all its finishes. Preview another drawing at any time, even during service.</p>
      <label><PenLine size={17}/><input maxLength={40} value={name} aria-label="Drawing name"
        placeholder="Name this drawing" onChange={e=>{write(e.target.value);say('')}}/></label>
      <div className="drawing-actions">
        <button disabled={!named||duplicate||!shelf.canWrite} onClick={()=>update([{title,plan:structuredClone(plan)},...shelf.drawings],'Saved “'+title+'” on this device.')}>
          <Bookmark size={15}/>Save
        </button>
        <button onClick={()=>exportFile({title:named?title:'My café',plan})}><Download size={15}/>Export</button>
        <button onClick={()=>input.current?.click()}><Upload size={15}/>Import</button>
        <input hidden ref={input} type="file" accept=".json,application/json" aria-label="Café Days interior file"
          onChange={e=>{void importFile(e.target.files?.[0]);e.target.value=''}}/>
      </div>
      <div role="status">
        {!!note&&<p>{note}</p>}
        {!shelf.canWrite?<p>Local drawings are unavailable. Use Export to keep a copy.</p>:
          duplicate&&!note&&<p>That name is in your book. Use a new name for a second version.</p>}
      </div>
      {incoming&&<div className="incoming">
        <Specimen drawing={incoming} preview={()=>preview(incoming)}/>
        <button onClick={()=>{set(null);say('')}}>Cancel import</button>
      </div>}
      {shelf.drawings.map(d=><div key={d.title} className="filed">
        {remove===d?<div className="unfile">
          <strong>Remove “{d.title}” from this book?</strong>
          <button onClick={()=>discard(null)}>Keep</button>
          <button onClick={()=>update(shelf.drawings.filter(x=>x!==d),'Drawing removed. Your room is unchanged.')}>Remove drawing</button>
        </div>:<>
          <Specimen drawing={d} preview={()=>preview(d)}/>
          <button aria-label={'Remove '+d.title} onClick={()=>discard(d)}><Trash2 size={16}/></button>
        </>}
      </div>)}
    </div>}
  </section>
}
