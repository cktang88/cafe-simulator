import type {Game, ProductDesign} from '../sim'
import {resolveDesign} from '../sim/design'
import {edition,printStyles,type Edition,type PrintStyle} from '../sim/merchPrint'
import {Plate} from '../identity/Impression'
import {merchPrint} from '../identity/merchPrint'
import {Choices} from './common'
import './merchPrint.css'

const labels={house:'Logo',symbol:'Mark',letters:'Name',label:'Label'}
const sizes=[{id:'small',name:'Small'},{id:'medium',name:'Classic'},{id:'large',name:'Bold'}] as const

export function MerchPrint({game,recipe,onChange}:{
  game:Game;recipe:ProductDesign;onChange:(next:Edition|undefined)=>void
}){
  const room=resolveDesign(game.decor.theme,game.decor.design)
  const {brand}=game
  const old=recipe.edition
  const style=old?.style??'house'
  const ink=old?.ink??brand.color
  function update(next:PrintStyle,color?:string,size?:Edition['size'],match=false){
    const source=match||style!==next?room:{
      lettering:old?.lettering??room.lettering,motif:old?.motif??room.motif,
    }
    onChange(edition(next,source,color===brand.color?undefined:color,size))
  }
  const palette=[['House ink',brand.color],['Room accent',room.accent],['Paper',room.paper],['Window frame',room.iron]]
  const changed=!!(old?.lettering&&old.lettering!==room.lettering||old?.motif&&old.motif!==room.motif)
  return <div className="merch-print">
    <div className="merch-plates" role="group" aria-label="Print design">
      {printStyles.map(id=>{
        const art=merchPrint({...brand,edition:id===style?old:edition(id,room)},'#f8eddf',true)
        return <button type="button" key={id} aria-label={labels[id]} aria-pressed={id===style} onClick={()=>update(id,old?.ink,old?.size)}>
          <svg viewBox="-108 -108 216 216" aria-hidden><Plate layers={art.layers}/></svg>
          <span>{labels[id]}</span>
        </button>
      })}
    </div>
    <div className="print-line">
      <span className="mg-eyebrow">Size</span>
      <Choices name="Print size" options={[...sizes]} value={old?.size??'medium'}
        onChange={id=>update(style,old?.ink,id==='medium'?undefined:id)}/>
    </div>
    <div className="print-line">
      <span className="mg-eyebrow">Ink</span>
      <div className="print-inks" role="group" aria-label="Print color">
        {palette.map(([title,color],i)=>palette.findIndex(([,c])=>c===color)===i&&
          <button type="button" key={title} style={{background:color}} title={title} aria-label={title}
            aria-pressed={ink===color} onClick={()=>update(style,color,old?.size)}/>)}
        <input type="color" aria-label="Custom ink" title="Custom ink" value={ink} onChange={e=>update(style,e.target.value,old?.size)}/>
      </div>
      {changed&&<button className="mg-link" type="button" onClick={()=>update(style,old?.ink,old?.size,true)}>Match room</button>}
    </div>
  </div>
}
