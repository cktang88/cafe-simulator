import {useState} from 'react'
import {ArrowLeft,Check} from 'lucide-react'
import type {Brand} from '../sim'
import {emblems,layouts,letters,monogram} from '../sim/print'
import {Logo,Mark} from '../Art'
import {Pen} from './Pen'

const titles={seal:'Seal',wordmark:'Wordmark',arch:'Arch'}
const modes={preset:'Emblems',monogram:'Initials',drawing:'Draw'} as const
export function Motifs({brand:b,pick}:{brand:Brand;pick:(logo:typeof emblems[number])=>void}) {
  return <div className="options stamps" role="group" aria-label="House emblem">
    {emblems.map(id=><button key={id} title={id} aria-label={id+' logo'} type="button"
      aria-pressed={b.logo===id} onClick={()=>pick(id)}><Mark brand={{...b,logo:id}}/></button>)}
  </div>
}

export function PrintOptions({brand:b,set,close}:{
  brand:Brand;set:(b:Brand)=>void;close:(apply:boolean)=>void
}) {
  const [preset,remember]=useState(()=>emblems.find(id=>id===b.logo)??'sun')
  const mode=b.logo==='monogram'||b.logo==='drawing'?b.logo:'preset'
  const auto=monogram({...b,initials:undefined})
  const blank=mode==='drawing'&&!b.strokes?.length
  return <form className="brand-form print-form" aria-label="Customize logo"
    onSubmit={e=>{e.preventDefault();if(!blank)close(true)}}
    onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close(false)}}}>
    <button type="button" className="print-link back" autoFocus onClick={()=>close(false)}>
      <ArrowLeft size={17}/>Back
    </button>
    <h1>Design your <em>logo</em></h1>
    <div className="formlabel">Print layout</div>
    <div className="proofs" role="group" aria-label="Print layout">
      {layouts.map(layout=><button key={layout} type="button" aria-label={titles[layout]}
        aria-pressed={(b.layout??'seal')===layout}
        onClick={()=>set({...b,layout})}>
        <span className="proof-paper"><Logo brand={{...b,layout}} size={100} paper="#fff4de"/></span>
        <span>{titles[layout]}</span>
      </button>)}
    </div>
    <div className="print-modes" role="group" aria-label="Artwork">
      {Object.entries(modes).map(([id,label])=><button key={id} type="button"
        aria-pressed={mode===id} onClick={()=>set({...b,logo:id==='preset'?preset:id})}>{label}</button>)}
    </div>
    <div className={'print-options '+mode}>
      {mode==='drawing'?<Pen strokes={b.strokes} ink={b.color} set={strokes=>set({...b,strokes})}/>:
       mode==='monogram'?<>
        <label className="formlabel" htmlFor="initials">One to three letters</label>
        <div className="namefield"><input autoComplete="off" id="initials" autoCapitalize="characters"
          placeholder={auto} value={b.initials??''} aria-describedby="auto-initials"
          onChange={e=>set({...b,initials:letters(e.target.value.toUpperCase())||undefined})}/></div>
        <p id="auto-initials">Leave blank to use {auto}.</p>
       </>:<Motifs brand={b} pick={logo=>{remember(logo);set({...b,logo})}}/>}
    </div>
    <button className="hero-button engraved" disabled={blank}>Use this logo <Check size={21}/></button>
  </form>
}
