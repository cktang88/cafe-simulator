import { floorNotes, placeFeatures } from '../sim/tables'
import {symbolAngle} from '../world/seating'
import { Check, Move, Plus, PlugZap, SwatchBook, ChevronRight, X } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  comfort, decorCatalog, furnitureQuote, LAYOUT_COLUMNS, occupied, placeFurniture,
  seats, setComfort, comfortQuote, swapFurniture, themes, type Game,
} from '../sim'
import { cash, Choices, Metric, type PanelProps } from './common'
import { overBudget } from './shiftPlan'
import './decor.css'

const furnishing = (id: string | null) => decorCatalog.find(d => d.id === id)
export const slotLabel = (slot: number) => String.fromCharCode(65 + Math.floor(slot / LAYOUT_COLUMNS)) + (slot % LAYOUT_COLUMNS + 1)

export function PowerMark({decor,i}:{decor:Game['decor'];i:number}){
  if(!placeFeatures(decor,i).power)return null
  return <PlugZap className="powered-table" size={14} strokeWidth={2.5} aria-hidden="true"/>
}

function Chair({x, y, rotate = 0}: {x: number; y: number; rotate?: number}) {
  return <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
    <rect x="-10" y="-8" width="20" height="18" rx="5" fill="#b06a3f"/>
    <path d="M-10 -2q1-6 4-6H6q3 0 4 6v8q-9 2-20 0Z" fill="#e3b881"/>
    <path d="M-10-5q10-6 20 0" strokeWidth="3" fill="none"/>
  </g>
}

export function FurnitureArt({id,slot,turns}: {id:string;slot?:number;turns?:number}) {
  const angle=slot===undefined?0:symbolAngle(id,slot,turns)

  return <svg aria-hidden className="mg-furniture-art"
    style={slot===undefined?undefined:{transform:'rotate('+angle+'deg) scale(.85)'}} viewBox="0 0 100 82" stroke="#65462e" strokeWidth="1.35" strokeLinejoin="round">
    {id === 'bistro' && <>
      <Chair x={21} y={41} rotate={-90}/><Chair x={79} y={41} rotate={90}/>
      <circle cx="50" cy="42" r="24" fill="#89542e"/>
      <circle cx="50" cy="40" r="23" fill="#e8be82"/>
      <circle cx="50" cy="40" r="20" fill="none" stroke="#b58052"/>
      <path d="M37 27h26M30 39h40M35 53h30" stroke="#bd8957" opacity=".7"/>
      <circle cx="42" cy="36" r="6" fill="#fff6e4"/>
      <circle cx="42" cy="36" r="3" fill="#85573e"/>
      <path d="M52 44l11-2 1 9-11 2z" fill="#f8f0d9"/>
    </>}
    {id === 'stool' && <>
      <circle cx="50" cy="45" r="18" fill="none" strokeWidth="3"/>
      <circle cx="50" cy="39" r="18" fill="#976441"/>
      <circle cx="50" cy="37" r="16" fill="#ba7753"/>
      <circle cx="50" cy="37" r="12" stroke="#db9c6e" strokeDasharray="2 2" fill="none"/>
      <circle cx="50" cy="37" r="2" fill="#b46d42"/>
    </>}
    {id === 'bench' && <>
      <rect x="8" y="25" width="84" height="34" rx="5" fill="#9a6236"/>
      {[14,39,64].map(x => <rect key={x} x={x} y="30" width="22" height="23" rx="5" fill="#c68b56"/>)}
      <rect x="8" y="22" width="84" height="8" rx="4" fill="#eab983"/>
      <path d="M8 48h84" strokeDasharray="3 2" opacity=".5"/>
    </>}
    {id === 'communal' && <>
      {[29,71].map(x => <g key={x}><Chair x={x} y={19}/><Chair x={x} y={63} rotate={180}/></g>)}
      <rect x="11" y="25" width="78" height="34" rx="7" fill="#a66d43"/>
      <rect x="11" y="23" width="78" height="33" rx="7" fill="#deb378"/>
      <path d="M11 34h78M11 45h78M27 23v11m36 11v11" stroke="#b88956"/>
      <circle cx="29" cy="39" r="6" fill="#fff5d8"/>
      <circle cx="29" cy="39" r="3" fill="#85573e"/>
      <path d="M62 32l15 1-1 13-15-1z" fill="#f8f0d9"/>
    </>}
    {id === 'sofa' && <>
      <rect x="9" y="21" width="82" height="42" rx="10" fill="#40624c"/>
      <rect x="17" y="28" width="33" height="31" rx="6" fill="#8da17c"/>
      <rect x="50" y="28" width="33" height="31" rx="6" fill="#8da17c"/>
      <rect x="10" y="20" width="80" height="13" rx="7" fill="#6f8968"/>
      {[8,80].map(x => <rect key={x} x={x} y="25" width="12" height="36" rx="6" fill="#7d9673"/>)}
      <path d="M25 28l16 4-5 15-15-4z" fill="#e9b97c"/>
      <path d="M61 31l15-4 5 14-15 5z" fill="#e4d1aa"/>
    </>}
    {id === 'plant' && <>
      <circle cx="50" cy="41" r="22" fill="#bc7049"/><circle cx="50" cy="41" r="18" fill="#70472d"/>
      {[0,45,90,135,180,225,270,315].map((a,i) => <g key={a} transform={`rotate(${a} 50 41)`}>
        <path d={i%2 ? 'M50 41Q30 20 47 5Q62 15 50 41Z' : 'M50 41Q39 22 54 13Q64 28 50 41Z'}
          fill={i%2 ? '#719159' : '#486940'} stroke="#345432"/>
        <path d={i%2 ? 'M50 41L47 12' : 'M50 41L54 19'} stroke="#b3b87a"/>
      </g>)}
      <circle cx="50" cy="41" r="4" fill="#a5aa71"/>
    </>}
    {id === 'lamp' && <>
      <circle cx="49" cy="48" r="16" fill="#966541"/>
      <circle cx="50" cy="38" r="24" fill="#e4ae5e"/>
      <circle cx="50" cy="38" r="14" fill="#ffda89"/>
      {Array.from({length: 16}, (_,i) => <path key={i} transform={`rotate(${22.5*i} 50 38)`} d="M50 15v9" stroke="#be823e"/>)}
      <circle cx="50" cy="38" r="8" fill="#fff5c9" stroke="#efcc85"/>
    </>}
    {id === 'shelf' && <>
      <rect x="9" y="21" width="82" height="41" rx="3" fill="#8c5935"/>
      <rect x="9" y="18" width="82" height="9" rx="2" fill="#c18b54"/>
      {[0,1].map(y => <g key={y} transform={`translate(0 ${y*16})`}>
        {['#9fa774','#b57652','#e4ba7c','#718c74','#ecdfbe','#dc8854','#738d84','#c58a6c','#d8b57b'].map((color,i) =>
          <rect key={i} x={15 + i*8} y={29 + i%3} width="7" height={12-i%3} fill={color} rx="1"/>)}
      </g>)}
    </>}
  </svg>
}

function Installations({game, change}: PanelProps) {
  const [id, select] = useState(game.decor.theme)
  const selected = themes.find(t => t.id === id)!
  const active = id === game.decor.theme
  const charge = comfortQuote(game,id)
  const excess = overBudget(game,charge)
  const after = comfort({...game,decor:{...game.decor,theme:id}})
  return <div className="mg-stack">
    <h3>Comfort upgrades</h3>
    <p className="mg-copy">The work goes behind the walls. Your furniture and finishes stay as designed. Choose colors and materials in the studio.</p>
    <div className="installation-list">
      {themes.map(t => {
        const cost=comfortQuote(game,t.id)
        return <button type="button" key={t.id} aria-pressed={t.id===id} onClick={()=>select(t.id)}>
          <span><strong>{t.installation}</strong><small>{t.description}</small></span>
          <span>{t.comfort?'+'+t.comfort:'Base'}<small>{game.decor.theme===t.id?'In use':cost?cash(cost):'Owned'}</small></span>
        </button>
      })}
    </div>
    <div className="mg-between">
      <div><strong>Comfort {comfort(game)} → {after}</strong>
        {charge>0&&charge<selected.cost&&<p className="mg-copy">{cash(selected.cost-charge)} credit for existing work.</p>}
      </div>
      <button type="button" className="mg-primary" data-purchase disabled={active || game.phase !== 'planning' || charge>Math.max(0,game.money)}
        onClick={() => change(() => setComfort(game, id))}>
        {active ? <><Check size={15}/> In use</> : !charge ? 'Use installation' : 'Buy & apply · ' + cash(charge)}
      </button>
    </div>
    {charge>Math.max(0,game.money)?<p className="mg-copy">You need {cash(charge-game.money)} more for this work.</p>:
      excess>0&&game.phase==='planning'&&<small className="mg-warn">{cash(excess)} over today's budget</small>}
  </div>
}

function Layout({game, change}: PanelProps) {
  const {layout} = game.decor
  const [slot, setSlot] = useState(Math.max(0, layout.indexOf(null)))
  const [candidate, choose] = useState<string | null>(layout[slot])
  const [moving, move] = useState(false)
  const plan = useRef<HTMLDivElement>(null)
  const quote = useRef<HTMLDivElement>(null)
  const preview = (id:string|null) => {
    choose(id)
    requestAnimationFrame(()=>{
      // Keep the proposed piece in view with the quote. Small landscape
      // windows may only have room for the quote and place/cancel buttons.
      const area = plan.current
      const book = area?.closest('.mg')
      const bill = quote.current
      if (!bill || !book || !area) return
      const piece = area.querySelector<HTMLButtonElement>('.mg-tiles [aria-pressed=true]')
      const fits = (el:Element) => bill.getBoundingClientRect().bottom - el.getBoundingClientRect().top <= book.clientHeight
      const target = fits(area) ? area : piece && fits(piece) ? piece : bill
      bill.scrollIntoView({block:'nearest'})
      target.scrollIntoView({block:'nearest'})
    })
  }
  const current = layout[slot]
  const changed = candidate !== current
  const cost = furnitureQuote(game, slot, candidate)
  const excess = overBudget(game,cost)
  const draft: Game = {...game, decor: {...game.decor, layout: layout.map((id,i) => i === slot ? candidate : id)}}
  const select = (i: number) => {
    if (moving) {
      change(() => swapFurniture(game, slot, i))
      move(false)
      choose(current)
    } else choose(layout[i])
    setSlot(i)
  }
  return <div className="mg-floor">
    <div className="mg-stack" ref={plan}>
      <div className="mg-plan">
        <div className="mg-counter-label">Entrance</div>
        <div className="mg-tiles" style={{gridTemplateColumns:`repeat(${LAYOUT_COLUMNS},minmax(0,1fr))`}}>
          {draft.decor.layout.map((id, i) => <button type="button" key={i} aria-pressed={slot === i}
            title={slotLabel(i) + ' · ' + (furnishing(id)?.name ?? 'Empty') + (placeFeatures(draft.decor,i).power?' · By outlet':'')}
            aria-label={`Space ${slotLabel(i)}, ${furnishing(id)?.name ?? 'empty'}`} aria-description={placeFeatures(draft.decor,i).power?'Near a power outlet':undefined} onClick={() => select(i)}>
            {id ? <FurnitureArt id={id} slot={i} turns={i===slot&&changed?0:game.decor.pieces?.[i]?.turns}/> : <Plus size={18}/>}
            <small>{slotLabel(i)}</small><PowerMark decor={draft.decor} i={i}/>
          </button>)}
        </div>
        <div className="mg-door-label">Service counter</div>
      </div>
      <div className="outlet-key"><PlugZap size={14}/> {floorNotes(draft.decor).powered} seats by outlets</div>
      <div ref={quote} className="mg-stack mg-tight">
        <div className="mg-between">
          <strong aria-live="polite">{slotLabel(slot)} · {furnishing(candidate)?.name ?? 'Open space'}</strong>
          {changed && <span className="mg-eyebrow">Preview</span>}
          {!changed && current && game.phase === 'planning' && <button type="button" className="mg-button"
            onClick={() => move(!moving)}>
            {moving ? <><X size={15}/> Cancel move</> : <><Move size={15}/> Move</>}
          </button>}
        </div>
        {moving ? <p className="mg-callout">Select a destination to move or swap furniture for free.</p>
          : changed ? <div className="mg-stack mg-tight">
            <p className="mg-copy">{seats(draft)} seats · {comfort(draft)} comfort after change{current ? ' · 50% trade-in on ' + furnishing(current)?.name : ''}</p>
            {game.phase==='planning'&&(cost>Math.max(0,game.money)?
              <small className="mg-warn">Need {cash(cost-game.money)} more cash</small>:
              excess>0&&<small className="mg-warn">{cash(excess)} over today's budget</small>)}
            <div className="mg-row">
              <button type="button" className="mg-button" onClick={() => choose(current)}>Cancel</button>
              <button type="button" className="mg-primary mg-grow" data-purchase disabled={game.phase !== 'planning' || (cost > 0 && cost > game.money)}
                onClick={() => change(() => placeFurniture(game, slot, candidate))}>
                {!candidate ? 'Remove' : current ? 'Replace' : 'Place'} · {cost < 0 ? 'Get ' + cash(-cost) : cash(cost)}
              </button>
            </div>
          </div> : <p className="mg-copy">Select a space, then preview a furnishing. Trade-ins return half of the original price.</p>}
      </div>
    </div>
    <div className="mg-furnishings" role="group" aria-label="Furnishings">
      {decorCatalog.map(f => <button type="button" key={f.id} aria-pressed={candidate === f.id} disabled={moving}
        onClick={() => preview(f.id)} title={`${f.seats} seats · +${f.comfort} comfort`}>
        <FurnitureArt id={f.id}/>
        <strong>{f.name}</strong>
        <small>{cash(f.cost)} · {f.seats ? f.seats + (f.seats === 1 ? ' seat' : ' seats') : '+' + f.comfort + ' comfort'}</small>
      </button>)}
      <button type="button" aria-pressed={!candidate} disabled={moving} onClick={() => preview(null)}>
        <X size={22}/><strong>Empty</strong><small>Clear space</small>
      </button>
    </div>
  </div>
}

export default function Decor(props: PanelProps) {
  const [mode, setMode] = useState('layout')
  const {game} = props
  return <div className="mg-stack mg-space">
    <button type="button" className="design-index" onClick={()=>props.go('studio')}>
      <SwatchBook size={28} strokeWidth={1.4}/>
      <span>Design studio<small>Style your café in 3D · Surfaces, lighting, signage and individual pieces</small></span>
      <ChevronRight size={20}/>
    </button>
    <div className="mg-between">
      <Choices name="Décor section"  value={mode} onChange={setMode} options={[
        {id:'layout', name:'Floor plan'}, {id:'comfort',name:'Comfort'},
      ]}/>
      <div className="mg-metrics">
        <Metric name="Occupied">{occupied(game)} / {seats(game)}</Metric>
        <Metric name="Comfort">{comfort(game)} / 100</Metric>
      </div>
    </div>
    {game.phase !== 'planning' && <p className="mg-callout">Preview your ideas now and make changes before opening.</p>}
    {mode === 'layout' ? <Layout {...props}/> : <Installations {...props}/>}
    {seats(game) > 18 && <p className="mg-callout mg-warn">More than 18 seats crowds the floor and reduces comfort.</p>}
  </div>
}
