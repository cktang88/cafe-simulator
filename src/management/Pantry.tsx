import { Boxes, ChevronDown, ChevronUp, PackagePlus, Search, ShoppingBasket } from 'lucide-react'
import { useState } from 'react'
import {
  BATCH_SIZE, buyStock, freeQty, ingredients, restock, restockQuote, setAutoRestock, setPar,
  type Game, type Ingredient,
} from '../sim'
import { Choices, Meter, money, Stepper, type PanelProps } from './common'
import './pantry.css'

function stockInfo(game: Game, item: Ingredient) {
  const stock = game.inventory[item.id]
  const due = stock.lots[0]?.expires || 0
  const expiring = !!due && due <= game.day + 2
  const free = freeQty(game,item.id)
  const reserved = stock.qty - free
  // Turning off automatic orders does not turn off shortage warnings.
  const low = (stock.par > 0 && free <= stock.par * .25) || game.products.some(product => {
    if (!product.enabled) return false
    if (item.id === 'cups') return !!product.temp && free < 1
    return (product.ingredients[item.id] || 0) * (product.temp ? 1 : BATCH_SIZE) > free
  })
  const short = Math.max(0, Math.ceil((stock.par - stock.qty) / item.pack))
  return {stock, due, expiring, reserved, free, low, short}
}

const qtyLabel = (value: number, item: Ingredient) => `${Math.round(value * 100) / 100} ${item.unit}`

function IngredientCard({game, item, change}: Pick<PanelProps, 'game'|'change'> & {item: Ingredient}) {
  const {stock, due, expiring, reserved, free, low, short} = stockInfo(game, item)
  const [packs, setPacks] = useState(1)
  const [expanded, setExpanded] = useState(false)
  const needed = game.products.filter(p => p.enabled && p.ingredients[item.id])
  const cost = Math.round(item.cost * packs * 100) / 100
  return <div className="mg-pantry-item">
    <div className="mg-pantry-row">
      <button type="button" className="mg-pantry-detail" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>
        {expanded ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
        <span className="mg-grow">
          <strong>{item.name}</strong>
          <small>{qtyLabel(item.pack, item)} per pack · {money(item.cost)}</small>
        </span>
      </button>
      <div className="mg-stack mg-tight mg-supply">
        <div className="mg-between">
          <strong className={low ? 'mg-warn' : ''}>{qtyLabel(stock.qty, item)}</strong>
          {low && <span className="mg-badge mg-warn">{!stock.qty ? 'Empty' : !free ? 'Reserved' : 'Low'}</span>}
        </div>
        <Meter value={stock.qty / (stock.par || item.pack)} name={item.name + ' to target'} warn={low}/>
        <small className={expiring ? 'mg-warn' : ''}>{expiring ? `Use by day ${due - 1}` : stock.par ? `Target ${qtyLabel(stock.par, item)}` : 'No target'}</small>
      </div>
      <div className="mg-row mg-pack-order">
        <Stepper min={1} max={100} value={packs} onChange={setPacks} name={item.name + ' packs'}/>
        <button type="button" className="mg-button" disabled={cost > game.money}
          onClick={() => change(() => buyStock(game, item.id, packs))}
          aria-label={`Buy ${packs} pack${packs === 1 ? '' : 's'} of ${item.name} for ${money(cost)}`}>
          <PackagePlus size={16}/> {money(cost)}
        </button>
      </div>
    </div>
    {expanded && <div className="mg-stack mg-stock-details">
      <div className="mg-between">
        <div className="mg-stack mg-tight">
          <strong>Target quantity</strong>
          <small>{short ? `${short} pack${short === 1 ? '' : 's'} to refill` : 'No refill needed'} · Set to zero to skip</small>
        </div>
        <div className="mg-row">
          <Stepper name={item.name + ' target'} value={stock.par} step={item.pack} max={item.pack * 10}
            onChange={value => change(() => setPar(game, item.id, value))}/>
          <strong>{item.unit}</strong>
        </div>
      </div>
      {item.shelfLife > 0 && <div className="mg-stack mg-tight">
        <span className="mg-eyebrow">{item.shelfLife} days of freshness</span>
        {stock.lots.map(lot => <div className="mg-between mg-copy" key={lot.expires}>
          <span>{qtyLabel(lot.qty,item)}</span>
          <span>Use by day {lot.expires - 1}</span>
        </div>)}
      </div>}
      {reserved > 0 && <p className="mg-small">{qtyLabel(reserved, item)} reserved for guests in line. {qtyLabel(free,item)} available.</p>}
      {item.id === 'cups' && <p className="mg-small">Each takeaway drink uses one cup and lid.</p>}
      {needed.length > 0 && <p className="mg-small">Used in {needed.map(p => p.name).join(', ')}.</p>}
    </div>}
  </div>
}

export default function Pantry({game, change, go, setup}: PanelProps) {
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const quote = restockQuote(game)
  const low = ingredients.filter(i => stockInfo(game,i).low)
  const manual = low.filter(i => !game.inventory[i.id].par)
  const expiring = ingredients.filter(i => stockInfo(game,i).expiring)
  const short = ingredients.filter(i => stockInfo(game,i).short)
  const shown = (filter === 'low' ? low : filter === 'soon' ? expiring : filter === 'short' ? short : ingredients)
    .filter(i => i.name.toLowerCase().includes(search.toLowerCase().trim()))
  return <div className="mg-stack">
    <div className="mg-card mg-between mg-pantry-summary">
      <div className="mg-stack mg-tight">
        <h3>{low.length ? `${low.length} running low` : 'Pantry supplies'}</h3>
        <p className="mg-copy">Order whole packs to reach each target.</p>
        {!setup&&<button className="visit-workroom" onClick={()=>go('visit:stock')}><Boxes size={16}/> Visit stockroom →</button>}
      </div>
      <div className="mg-stack mg-tight">
        <button type="button" className="mg-primary" disabled={!quote || quote > game.money}
          onClick={() => change(() => restock(game))}><ShoppingBasket size={17}/> {quote ? `Refill all · ${money(quote)}` : 'All at target'}</button>
        <label className="mg-check">
          <input type="checkbox" checked={game.autoRestock} onChange={() => change(() => setAutoRestock(game, !game.autoRestock))}/>
          Refill automatically overnight
        </label>
      </div>
    </div>
    {quote > game.money && <p className="mg-callout mg-warn">Cash is short for a full refill. Order individual packs below.</p>}
    {manual.length > 0 && <p className="mg-callout mg-warn">
      {manual.map(i => i.name).join(', ')} · Low with no refill target. Buy packs below or set a target.
    </p>}
    <div className="mg-between mg-stock-tools">
      <Choices name="Pantry filter" value={filter} options={[
        {id:'all', name:'All'}, {id:'low', name:'Low · ' + low.length},
        {id:'soon', name:'Expiring · ' + expiring.length}, {id:'short', name:'Below target · ' + short.length},
      ]} onChange={setFilter}/>
      <label className="mg-field">
        <Search size={16} aria-hidden/>
        <input type="search" placeholder="Find supplies" aria-label="Search supplies" value={search} onChange={e => setSearch(e.target.value)}/>
      </label>
    </div>
    <p className="mg-copy">Tap a supply for its target, shelf life and recipes. The oldest stock goes first.</p>
    <div className="mg-card mg-pantry-list">
      {shown.map(item => <IngredientCard key={item.id} game={game} item={item} change={change}/>)}
      {!shown.length && <div className="mg-row"><Boxes size={19}/> No matching supplies.</div>}
    </div>
  </div>
}
