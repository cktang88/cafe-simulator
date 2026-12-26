import { Check, Settings2, Wrench } from 'lucide-react'
import { useState } from 'react'
import { art } from '../Art'
import {
  equipmentCatalog, ovenCapacity, serviceEquipment, setAutoService, timeFactor, upgradeEquipment,
  type EquipmentSpec,
} from '../sim'
import { cash, Meter, percent, type PanelProps } from './common'
import { overBudget } from './shiftPlan'
import './equipment.css'

const rooms = {espresso:'bar', prep:'tea', oven:'kitchen'}

function StationCard({station, game, change}: Pick<PanelProps,'game'|'change'> & {station: EquipmentSpec}) {
  const [confirm, setConfirm] = useState(false)
  const {id, name, description, levels, serviceCost} = station
  const {level, condition} = game.equipment[id]
  const current = levels[level]
  const next = levels[level + 1]
  const time = timeFactor(game, id)
  const worn = condition < 50
  // A 99.55% drink station can be serviced, and 49.8% is already slow.
  // Rounding those values to 100 or 50 contradicts the service controls.
  const shown = Math.floor(condition)
  const changeInTime = Math.abs(1-time)
  const rate = changeInTime < .005 ? '<1%' : percent(changeInTime)
  const serviceExcess = overBudget(game,serviceCost)
  const canUpgrade = game.phase === 'planning' && next && game.money >= next.cost
  const excess=overBudget(game,next?.cost ?? 0)
  const install = () => change(() => {
    const error = upgradeEquipment(game, id)
    if (!error) setConfirm(false)
    return error
  })
  return <article className="mg-card mg-gear" aria-label={name}>
    <div className="mg-gear-photo" style={{backgroundImage:'url(' + art(rooms[id]) + ')'}}>
      <span>Level {level + 1} / {levels.length}</span>
      <h3>{name}</h3>
    </div>
    <div className="mg-stack mg-gear-body">
      <div className="mg-stack mg-tight">
        <h4>{current.name}{id === 'oven' && ' · ' + ovenCapacity(game) + ' trays'}</h4>
        <p className="mg-copy">{description}</p>
      </div>
      <div className="mg-stack mg-tight">
        <div className="mg-between">
          <span className="mg-small">Condition</span>
          <strong className={worn ? 'mg-warn' : 'mg-green'}>{shown}%</strong>
        </div>
        <Meter name={name + ' condition'} value={shown / 100} warn={worn}/>
        <small className={worn ? 'mg-warn' : ''}>
          {time === 1 ? 'Standard prep time' : rate + (time < 1 ? ' less' : ' more') + ' time than starter gear'}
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
        <div className="mg-stack mg-tight">
          <span className="mg-eyebrow">Next upgrade</span>
          <h4>{next.name}</h4>
          <small>{percent(next.speed)} less time than starter gear{id === 'oven' && ' · ' + (ovenCapacity(game) + 2) + ' trays'}</small>
        </div>
        {confirm ? <div className="mg-stack mg-tight">
          <small>{cash(game.money - next.cost)} cash after purchase</small>
          {excess>0&&<small className="mg-warn">{cash(excess)} over today's budget</small>}
          <div className="mg-row">
            <button type="button" className="mg-button" onClick={() => setConfirm(false)}>Cancel</button>
            <button type="button" className="mg-primary mg-grow" data-purchase disabled={!canUpgrade} onClick={install}>Install · {cash(next.cost)}</button>
          </div>
        </div> : <button type="button" className="mg-primary" disabled={!canUpgrade} onClick={() => setConfirm(true)}>
          <Settings2 size={16}/> Upgrade · {cash(next.cost)}
        </button>}
      </> : <span className="mg-badge"><Check size={14}/> Fully upgraded</span>}
    </div>
  </article>
}

export default function Equipment({game, change}: PanelProps) {
  return <div className="mg-stack mg-space">
    <div className="mg-between">
      <div className="mg-stack mg-tight">
        <h3>Station maintenance</h3>
        <p className="mg-copy">Below 50% condition, prep slows down. Service restores full speed.</p>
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
