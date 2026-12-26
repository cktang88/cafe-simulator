import { useState } from 'react'
import {ArrowRight, Check, Dices, Pencil, Palette} from 'lucide-react'
import type {Brand} from './sim'
import {Mark} from './Art'
import {emblems} from './sim/print'
import {CupPreview} from './World'
export const colors=['#285441','#9c4529','#553527','#254568','#7d3747','#6c567e','#242120']
const names=['Clover Club','Little Finch','Honey & Oak','Sunday Roast','The Daily Grind','Casa Luna','Cedar & Steam','Morning Tide','Meadow','Good Neighbour','Wild Fig','Fika']
export function BrandEditor({initial,save,edit=false}:{initial:Brand,save:(b:Brand)=>void,edit?:boolean}){
 const [b,set]=useState({...initial})
 const custom=!colors.includes(b.color)
 return <div className="identity">
 <CupPreview brand={b}/>
 <div className="scrim"/>
 <form className="brand-form" onSubmit={e=>{e.preventDefault();if(b.name.trim())save({...b,name:b.name.trim()})}}>
 <div className="opening-kicker"><i/>{edit?'DESIGN STUDIO':'OPENING DAY'}<i/></div>
 <h1>{edit?'Refresh':'Create'} your <em>café</em></h1>
 <label className="formlabel" htmlFor="shop">Café name</label>
 <div className="namefield"><input autoComplete="off" id="shop" maxLength={22} value={b.name} onFocus={e=>e.currentTarget.select()} placeholder="Your café name" onChange={e=>set({...b,name:e.target.value})}/>
 <button type="button" title="Generate another name" aria-label="Generate another name" onClick={()=>{const pool=names.filter(n=>n!==b.name);set({...b,name:pool[Math.floor(Math.random()*pool.length)]})}}><Dices size={21}/></button></div>
 <div className="formlabel">House emblem</div>
 <div className="options stamps">{emblems.map(id=><button title={id} aria-label={id+' logo'} key={id} type="button" aria-pressed={b.logo===id} onClick={()=>set({...b,logo:id})}><Mark brand={{...b,logo:id}}/></button>)}</div>
 <div className="formlabel">Ink color</div>
 <div className="options swatches">{colors.map(color=><button key={color} type="button" title={color} aria-label={'Brand color '+color} style={{background:color}} aria-pressed={b.color===color} onClick={()=>set({...b,color})}>{b.color===color&&<Check size={17} strokeWidth={3}/>}</button>)}<label className={custom?'picked':''} title="Custom color" style={{background:custom?b.color:undefined}}>{custom?<Pencil size={16}/>:<Palette size={20}/>}<input type="color" aria-label="Custom color" value={b.color} onChange={e=>set({...b,color:e.target.value})}/></label></div>
 <button className="hero-button engraved" disabled={!b.name.trim()}>{edit?'Save branding':'Set up menu'} <ArrowRight size={21}/></button>
 </form>
 </div>
}
