import {useEffect,useRef,useState,type CSSProperties} from 'react'
import {ArrowRight,Check,Dices,Palette,Pencil,PenTool,Undo2} from 'lucide-react'
import type {Brand} from './sim'
import {readable} from './design/contrast'
import {visibleName} from './sim/print'
import {nameWidth} from './identity/print'
import {keepSketch,recoverSketch} from './identity/sketch'
import {Mark} from './Art'
import {CupPreview} from './World'
import {Motifs,PrintOptions} from './identity/PrintOptions'
import './identity/print.css'

export const colors=['#285441','#9c4529','#553527','#254568','#7d3747','#6c567e','#242120']
const pigments=['Spruce','Cinnamon','Walnut','Indigo','Mulberry','Heather','Soft black']
const names=[
  'Little Finch','Honey & Oak','Sunday Roast','Clover Club','Tall Pines','The Blue Hour',
  'Cedar & Steam','Morning Tide','Meadow','Good Neighbour','Wild Fig','Fika','Buttercup',
  'The Reading Room','Early Light','Flour & Field','Highwater','Late August','Milk Glass',
  'Under the Elm','Plum Street','Linden','Soft Rain','Old Mill Coffee','First Bloom',
]
function suggestions(previous:string){
  const batch=names.filter(name=>name!==previous)
  for(let i=batch.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[batch[i],batch[j]]=[batch[j],batch[i]]
  }
  return batch
}

export function BrandEditor({initial,seed,save,edit=false}:{initial:Brand,seed:number,save:(b:Brand)=>void,edit?:boolean}){
  const [sketch]=useState(()=>recoverSketch(seed,initial))
  const [b,set]=useState(sketch?.brand??initial)
  const [draft,preview]=useState<Brand|null>(sketch?.editing?sketch.artwork:null)
  // Keep the print draft and stroke history here while switching tools or
  // returning to the café name. Only approval updates the brand or its undo.
  const [paused,pause]=useState<Brand|null>(sketch?.artwork??null)
  const [drawings,record]=useState<Brand['strokes'][]>(sketch?.erased?[sketch.erased]:[])
  const [history,remember]=useState<Brand[]>(()=>JSON.stringify(b)===JSON.stringify(initial)?[]:[initial])
  const group=useRef('')
  const deck=useRef<string[]>([])
  const screen=useRef<HTMLDivElement>(null)
  const customize=useRef<HTMLButtonElement>(null)
  const custom=!colors.includes(b.color)
  const own=b.logo==='drawing'||b.logo==='monogram'
  const artwork=draft??paused
  const erased=artwork&&!artwork.strokes?drawings.at(-1):undefined

  useEffect(()=>{
    keepSketch(seed,initial,{brand:b,artwork,editing:!!draft,erased})
  },[seed,initial,b,artwork,draft,erased])

  // Replace fallback text metrics if a display face arrives mid-preview.
  useEffect(()=>{
    const refresh=()=>{
      set(old=>({...old}))
      preview(old=>old?{...old}:null)
    }
    document.fonts.addEventListener('loadingdone',refresh)
    return ()=>document.fonts.removeEventListener('loadingdone',refresh)
  },[])

  function change(next:Brand,action=''){
    if(JSON.stringify(b)===JSON.stringify(next))return
    if(!action||group.current!==action)remember([...history.slice(-29),b])
    group.current=action
    set(next)
  }
  function undo(){
    if(!history.length)return
    group.current=''
    set(history.at(-1)!)
    remember(history.slice(0,-1))
  }
  function suggest(){
    if(deck.current.at(-1)===b.name)deck.current.pop()
    if(!deck.current.length)deck.current=suggestions(b.name)
    change({...b,name:deck.current.pop()!})
  }
  function close(apply:boolean){
    if(apply&&draft){
      change(draft)
      pause(null)
      record([])
    }else pause(draft&&JSON.stringify(b)!==JSON.stringify(draft)?draft:null)
    preview(null)
    requestAnimationFrame(()=>customize.current?.focus({preventScroll:true}))
  }

  return <div ref={screen} className="identity" onKeyDown={e=>{
    if(!draft&&!(e.target instanceof HTMLInputElement)&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
      e.preventDefault();undo()
    }
  }}>
    <CupPreview brand={draft??b}/>
    <div className="scrim"/>
    {draft?<PrintOptions brand={draft} set={preview} drawings={drawings} record={record} close={close}/>:
    <form className="brand-form" onSubmit={e=>{
      e.preventDefault()
      if(!visibleName(b.name))return
      const approved={...b,name:b.name.trim()}
      // Returning from menu setup can still resume a set-aside drawing.
      keepSketch(seed,approved,{brand:approved,artwork:paused,editing:false,erased})
      save(approved)
    }}>
      <div className="opening-kicker"><i/>{edit?'DESIGN STUDIO':'OPENING DAY'}<i/>
        {history.length>0&&<button className="print-link undo-brand" type="button" onClick={undo}>
          <Undo2 size={16}/>Undo
        </button>}
      </div>
      <h1>{edit?'Refresh':'Create'} your <em>café</em></h1>
      <label className="formlabel" htmlFor="shop">Café name</label>
      <div className="namefield">
        <input autoComplete="off" id="shop" maxLength={22} value={b.name} dir="auto"
          style={{'--units':nameWidth(b.name)} as CSSProperties}
          onFocus={e=>{e.currentTarget.select();group.current=''}} placeholder="Your café name"
          onChange={e=>change({...b,name:e.target.value},'name')}/>
        <button type="button" title="Generate another name" aria-label="Generate another name"
          onClick={suggest}><Dices size={21}/></button>
      </div>
      <div className="formlabel emblem-label">House emblem
        <button ref={customize} className="print-link" type="button"
          title={paused?'Resume your logo draft':undefined}
          onClick={()=>{
            preview(paused?{...paused,name:b.name,color:b.color}:b)
            screen.current?.scrollTo(0,0)
          }}>
          {paused?<Mark brand={paused} size={23}/>:own?<Mark brand={b} size={23}/>:<PenTool size={16}/>}
          {paused?'Resume logo':'Customize logo'}
        </button>
      </div>
      <Motifs brand={b} pick={logo=>change({...b,logo})}/>
      <div className="formlabel ink-label">Ink color
        <span aria-live="polite">{custom?b.color.toUpperCase():pigments[colors.indexOf(b.color)]}</span>
      </div>
      <div className="options swatches" role="group" aria-label="Ink color">
        {colors.map((color,i)=><button key={color} type="button" title={pigments[i]}
          aria-label={'Brand color '+color} aria-description={pigments[i]}
          aria-pressed={b.color===color} onClick={()=>change({...b,color})}>
          <span style={{background:color}}>{b.color===color&&<Check size={17} strokeWidth={3}/>}</span>
        </button>)}
        <label className={custom?'picked':''} title="Custom color">
          <span style={custom?{background:b.color,color:readable(b.color,'#fff6e5')}:undefined}>
            {custom?<Pencil size={16}/>:<Palette size={21}/>}
          </span>
          <input type="color" aria-label="Custom color" value={b.color} onFocus={()=>{group.current=''}}
            onChange={e=>change({...b,color:e.target.value},'ink')}/>
        </label>
      </div>
      <button className="hero-button engraved" disabled={!visibleName(b.name)}>
        {edit?'Save branding':'Set up menu'} <ArrowRight size={21}/>
      </button>
    </form>}
  </div>
}
