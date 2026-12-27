import { Check, Settings2, Wrench, ZoomIn, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { art } from '../Art'
import {
  equipmentCatalog, serviceEquipment, setAutoService, timeFactor, upgradeEquipment,
  type EquipmentSpec,
} from '../sim'
import { capacity } from '../sim/equipment'
import { cash, Meter, percent, type PanelProps } from './common'
import { overBudget } from './shiftPlan'
import './equipment.css'

const rooms = {espresso:'bar', prep:'tea', oven:'oven'}
function photo(id:EquipmentSpec['id'],level:number,worn=false){
  return art('gear/'+rooms[id]+'-'+(level+1)+(worn?'-service':''))
}
function fittings(id:EquipmentSpec['id'],level:number){
  const count=(n:number,item:string)=>n+' '+item+(n===1?'':'s')
  if(id==='espresso')return count(capacity.groups(level),'group')+' · '+count(capacity.wands(level),'steam wand')
  if(id==='prep')return count(capacity.infusions(level),'infuser')+' · '+count(capacity.mixing(level),'mixing spot')
  const trays=capacity.trays(level)
  return trays+' trays · '+trays/2+' per chamber'
}

function StationCard({station, game, change}: Pick<PanelProps,'game'|'change'> & {station: EquipmentSpec}) {
  const [confirm, setConfirm] = useState(false)
  const [preview, setPreview] = useState(false)
  const {id, name, levels, serviceCost} = station
  const {level, condition} = game.equipment[id]
  const current = levels[level]
  const next = levels[level + 1]
  const time = timeFactor(game, id)
  const worn = condition < 50
  // A 99.55% drink station can be serviced, and 49.8% is already slow.
  // Rounding those values to 100 or 50 contradicts the service controls.
  const shown = Math.floor(condition)
  const compare = !!next && (preview || confirm)
  const changeInTime = worn ? time/(1-current.speed)-1 : Math.abs(1-time)
  const rate = changeInTime < .005 ? '<1%' : percent(changeInTime)
  const serviceExcess = overBudget(game,serviceCost)
  const canUpgrade = game.phase === 'planning' && next && game.money >= next.cost
  const excess=overBudget(game,next?.cost ?? 0)
  const install = () => change(() => {
    const error = upgradeEquipment(game, id)
    if (!error) { setConfirm(false); setPreview(false) }
    return error
  })
  return <article className="mg-card mg-gear" aria-label={name}>
    <div className="mg-gear-photo">
      <img src={photo(id,level+Number(compare),worn&&!compare)}
        alt={compare?'Upgrade preview, '+next.name:'Installed, '+current.name+(worn?', service due':'')}/>
      <span aria-live="polite">{compare?'Preview · '+next.name:'Level '+(level+1)+' / '+levels.length}</span>
      <h3>{name}</h3>
    </div>
    <div className="mg-stack mg-gear-body">
      <div className="mg-stack mg-tight">
        <h4>{current.name}</h4>
        <p className="mg-copy">{fittings(id,level)}</p>
      </div>
      <div className="mg-stack mg-tight">
        <div className="mg-between">
          <span className="mg-small">Condition</span>
          <strong className={worn ? 'mg-warn' : 'mg-green'}>{shown}%</strong>
        </div>
        <Meter name={name + ' condition'} value={shown / 100} warn={worn}/>
        <small className={worn ? 'mg-warn' : ''}>
          {id==='oven'&&condition===0?'Service needed to bake':worn ? rate+' extra time from wear' :
            time === 1 ? 'Standard prep time' : rate+' less time than starter gear'}
        </small>
      </div>
      <div className="mg-stack mg-tight">
        <button type="button" className="mg-button" data-purchase disabled={condition === 100 || serviceCost > game.money}
          onClick={() => change(() => serviceEquipment(game, id))}>
          {condition === 100 ? <><Check size={16}/> Fully serviced</> : <><Wrench size={16}/> Service · {cash(serviceCost)}</>}
        </button>
        {condition<100 && (serviceCost>game.money ?
          <small className="mg-warn">Need {cash(serviceCost-game.money)} more cash</small> :
          serviceExcess>0&&<small className="mg-warn">Service puts you {cash(serviceExcess)} over budget</small>)}
      </div>
      <hr className="mg-rule"/>
      {next ? <>
        <div className="mg-stack mg-tight mg-gear-next">
          <div className="mg-between">
            <div>
              <span className="mg-eyebrow">Next upgrade</span>
              <h4>{next.name}</h4>
            </div>
            <button type="button" className="mg-gear-sample" aria-pressed={compare} disabled={confirm}
              aria-label={'Preview '+next.name} onClick={()=>setPreview(!preview)}>
              <img src={photo(id,level+1)} alt=""/>
              {compare?<Undo2 size={15}/>:<ZoomIn size={15}/>}
            </button>
          </div>
          <p className="mg-copy">{fittings(id,level+1)}</p>
          <small>{percent(next.speed)} less time than starter gear</small>
        </div>
        {confirm ? <div className="mg-stack mg-tight">
          <small>{cash(game.money - next.cost)} cash after purchase</small>
          {excess>0&&<small className="mg-warn">{cash(excess)} over today's budget</small>}
          <div className="mg-row mg-gear-confirm">
            <button type="button" className="mg-button" onClick={() => { setConfirm(false); setPreview(false) }}>Cancel</button>
            <button type="button" className="mg-primary mg-grow" data-purchase disabled={!canUpgrade} onClick={install}>Install · {cash(next.cost)}</button>
          </div>
        </div> : <button type="button" className="mg-primary" disabled={!canUpgrade} onClick={() => setConfirm(true)}>
          <Settings2 size={16}/> Upgrade · {cash(next.cost)}
        </button>}
        {game.phase!=='planning' ? <small>Install before opening</small> :
          next.cost>game.money && <small className="mg-warn">Need {cash(next.cost-game.money)} more cash</small>}
      </> : <span className="mg-badge"><Check size={14}/> Fully upgraded</span>}
    </div>
  </article>
}

export default function Equipment({game, change}: PanelProps) {
  return <div className="mg-stack mg-space">
    <div className="mg-between">
      <div className="mg-stack mg-tight">
        <h3>Station maintenance</h3>
        <p className="mg-copy">Below 50%, prep slows down. Service restores full speed.</p>
      </div>
      <label className="mg-check">
        <input type="checkbox" checked={game.autoService}
          onChange={e => change(() => setAutoService(game, e.target.checked))}/>
        Auto-service at 35% overnight
      </label>
    </div>
    <div className="mg-equipment">
      {equipmentCatalog.map(station => <StationCard station={station} key={station.id} game={game} change={change}/>)}
    </div>
    <small>Upgrades are installed before opening and include fresh equipment. Automatic service uses the listed fee if you have enough cash.</small>
  </div>
}
