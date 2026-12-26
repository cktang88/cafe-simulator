import { useState } from 'react'
import { BadgeDollarSign, ReceiptText } from 'lucide-react'
import {
  borrow, breakEven, cashChange, fixedCosts, INTEREST, margin, MAX_LOAN, profit, RENT, repay,
  restockQuote, setBudget, spending, weekday, type Game, type Ledger,
} from '../sim'
import { cash, Choices, LinkButton, Meter, Metric, money, Stepper, type PanelProps } from './common'
import {SupplierAccount} from './SupplierAccount'
import './finance.css'

const interest = (balance: number) => Math.round((balance * INTEREST + Number.EPSILON) * 100) / 100
const reasons: Record<string, [string, string]> = {
  'Long line':['Cover the rush', 'staff'],
  'Timed out':['Review shift coverage', 'staff'],
  'No drinks':['Check drink selection', 'menu'],
  'High prices':['Review menu prices', 'menu'],
  'Sold out':['Check supplies', 'stock'],
  'No cups':['Order takeaway cups', 'stock'],
  'No seating':['Plan more seats', 'decor'],
}

function SummaryLine({label, value, emphasis = false}: {label: string; value: number; emphasis?: boolean}) {
  return <div className={emphasis ? 'mg-between mg-total' : 'mg-between mg-copy'}>
    <span>{label}</span>
    <strong className={emphasis && value < 0 ? 'mg-warn' : ''}>{money(value)}</strong>
  </div>
}

function Credit({game, change}: Pick<PanelProps,'game'|'change'>) {
  const [mode, setMode] = useState('borrow')
  const [amount, setAmount] = useState(100)
  const draw = mode === 'borrow'
  const max = draw ? MAX_LOAN - game.loan : Math.max(0, Math.min(game.money, game.loan))
  const value = Math.round(Math.min(max, amount) * 100) / 100
  return <div className="mg-card mg-stack mg-credit">
    <div className="mg-between">
      <h3>Credit line</h3>
      <BadgeDollarSign size={21} className="mg-green"/>
    </div>
    <SummaryLine label="Balance owed" value={game.loan}/>
    <Meter value={game.loan / MAX_LOAN} name="Credit used"/>
    <small>Up to {cash(MAX_LOAN)} · {(INTEREST * 100).toFixed(2)}% daily interest on your closing balance.</small>
    <Choices name="Credit action" value={mode} options={[{id:'borrow',name:'Borrow'},{id:'repay',name:'Repay'}]} onChange={setMode}/>
    {value > 0 ? <>
      <div className="mg-between">
        <Stepper name="Credit amount" currency value={value} max={max} min={.01} step={50} onChange={setAmount}/>
        <button type="button" className="mg-link" onClick={() => setAmount(max)}>Max {cash(max)}</button>
      </div>
      <button type="button" className="mg-primary" onClick={() => change(() => draw ? borrow(game, value) : repay(game, value))}>
        {draw ? 'Borrow' : 'Repay'} {money(value)}
      </button>
      <small>New daily interest · {money(interest(game.loan + (draw ? value : -value)))}</small>
    </> : <p className="mg-copy">{draw ? 'Credit limit reached.' : !game.loan ? 'Your balance is clear.' : 'You need cash to repay debt.'}</p>}
  </div>
}

function Days({all, selected, select}: {all: Ledger[]; selected: Ledger; select: (day: number) => void}) {
  const [mode, setMode] = useState('sales')
  const metric = (l: Ledger) => mode === 'sales' ? l.sales : mode === 'flow' ? cashChange(l) : margin(l)
  const entries = all.slice(-10)
  const max = Math.max(1, ...entries.map(metric))
  const min = Math.min(0, ...entries.map(metric))
  const baseline = 100 * max / (max - min)
  return <div className="mg-card mg-stack">
    <div className="mg-between">
      <h3>Recent days</h3>
      <Choices name="Trend" value={mode} onChange={setMode}
        options={[{id:'sales',name:'Sales'},{id:'flow',name:'Cash flow'},{id:'margin',name:'Trading profit'}]}/>
    </div>
    <div className="mg-trend" role="group" aria-label="Inspect a day">
      {entries.map(l => {
        const amount = metric(l)
        const height = Math.abs(amount) * 100 / (max - min)
        return <button type="button" key={l.day} aria-pressed={l === selected} title={money(amount)}
          onClick={() => select(l.day)} aria-label={`Day ${l.day} · ${money(amount)}`}>
          <span>
            <i style={{top: baseline + '%'}}/>
            <b className={amount < 0 ? 'mg-negative' : ''} style={{
              top: (amount < 0 ? baseline : baseline - height) + '%',
              height: Math.max(.8,height) + '%',
            }}/>
          </span>
          <small>{l.day}</small>
        </button>
      })}
    </div>
    <div className="mg-between mg-copy">
      <span>Day {selected.day} · {weekday(selected.day)}</span>
      <strong>{money(metric(selected))}</strong>
    </div>
  </div>
}

function DailyLedger({game, ledger, all, select, go}: {
  game: Game; ledger: Ledger; all: Ledger[]; select: (day: number) => void; go: PanelProps['go']
}) {
  const sales = Object.entries(ledger.byProduct).sort(([,a],[,b]) => b-a)
  const losses = Object.entries(ledger.lostByReason).sort(([,a],[,b]) => b-a)
  const suggestion = losses.length ? reasons[losses[0][0]] : null
  return <div className="mg-card mg-stack">
    <div className="mg-between">
      <h3>Daily ledger</h3>
      <label className="mg-field">
        <select aria-label="Ledger day" value={ledger.day} onChange={event => select(Number(event.target.value))}>
          {[...all].reverse().map(l => <option value={l.day} key={l.day}>{l.day === game.day ? 'Today' : `Day ${l.day}`} · {weekday(l.day)}</option>)}
        </select>
      </label>
    </div>
    <div className="mg-stack mg-tight">
      <SummaryLine label="Sales" value={ledger.sales}/>
      <SummaryLine label="Tips" value={ledger.tips}/>
      <SummaryLine label="Cash in" value={ledger.sales + ledger.tips} emphasis/>
    </div>
    <div className="mg-stack mg-tight">
      <SummaryLine label="Stock purchases" value={ledger.supplies}/>
      <SummaryLine label="Wages" value={ledger.wages}/>
      <SummaryLine label="Rent" value={ledger.rent}/>
      <SummaryLine label="Advertising" value={ledger.advertising}/>
      <SummaryLine label="Décor & gear less trade-ins" value={ledger.improvements}/>
      <SummaryLine label="Interest, service, training & other" value={ledger.other}/>
      <SummaryLine label="Cash out" value={spending(ledger)} emphasis/>
    </div>
    <div className="mg-callout">
      <SummaryLine label="Before financing" value={profit(ledger)}/>
      {!!ledger.creditChange&&<SummaryLine label="Bank credit change" value={ledger.creditChange}/>}
      {!!ledger.supplierDrawn&&<SummaryLine label="Supplier advance" value={ledger.supplierDrawn}/>}
      {!!ledger.supplierPaid&&<SummaryLine label="Supplier payment" value={-ledger.supplierPaid}/>}
      <SummaryLine label="Net cash flow" value={cashChange(ledger)} emphasis/>
    </div>
    <div className="mg-stack mg-tight">
      <SummaryLine label="Goods sold at cost" value={ledger.costOfGoods}/>
      <SummaryLine label="Waste at cost" value={ledger.waste}/>
      {!!ledger.wasteAtClose?.pantry&&<small>Expired ingredients · {money(ledger.wasteAtClose.pantry)}</small>}
      {!!ledger.wasteAtClose?.bakery&&<small>Unsold pastries · {money(ledger.wasteAtClose.bakery)}</small>}
      <SummaryLine label="Trading profit" value={margin(ledger)} emphasis/>
      <small>Counts goods sold and waste in place of stock purchases. Excludes décor and equipment upgrades.</small>
    </div>
    {(ledger.served > 0 || ledger.lost > 0) && <>
      <hr className="mg-rule"/>
      <div className="mg-metrics">
        <Metric name="Served">{ledger.served}</Metric>
        <Metric name="Lost">{ledger.lost}</Metric>
        <Metric name="Average ticket">{ledger.served ? money(ledger.sales / ledger.served) : '—'}</Metric>
      </div>
    </>}
    {losses.length > 0 && <div className="mg-stack mg-tight">
      <span className="mg-eyebrow">Reasons for lost sales</span>
      {losses.map(([reason, count]) => <div key={reason} className="mg-between mg-copy">
        <span>{reason}</span><strong>{count}</strong>
      </div>)}
      {suggestion && <LinkButton onClick={() => go(suggestion[1])}>{suggestion[0]}</LinkButton>}
    </div>}
    {sales.length > 0 && <>
      <hr className="mg-rule"/>
      <div className="mg-stack mg-tight">
        <div className="mg-between mg-eyebrow"><span>Items sold</span><span>Units</span></div>
        {sales.map(([id, qty]) => <div className="mg-between mg-copy" key={id}>
          <span className="mg-grow">{ledger.productNames[id]}</span><strong>{qty}</strong>
        </div>)}
      </div>
    </>}
  </div>
}

export default function Finance({game, change, go}: PanelProps) {
  const [day, setDay] = useState(game.day)
  const all = game.history.at(-1)?.day === game.day ? game.history : [...game.history, game.today]
  const selected = all.find(l => l.day === day) ?? game.today
  const {wages, total:fixed} = fixedCosts(game)
  const expense = spending(game.today) + (game.phase === 'report' ? 0 : fixed)
  const remaining = game.budget - expense
  const target = breakEven(game)
  return <div className="mg-stack mg-space">
    <div className="mg-metrics">
      <Metric name="Cash on hand">{money(game.money)}</Metric>
      <Metric name="Sales today">{money(game.today.sales)}</Metric>
      <Metric name="Fixed costs" note="Rent, shifts and interest">{money(fixed)}</Metric>
      <Metric name="Break-even" note={Number.isFinite(target) ? 'Typical mix of stocked items' : 'Check stock and prices'}>{Number.isFinite(target) ? target + ' items' : '—'}</Metric>
    </div>
    <SupplierAccount game={game} change={change} go={go}/>
    <div className="mg-split mg-finance">
      <div className="mg-stack">
        {all.length > 1 && <Days all={all} selected={selected} select={setDay}/>}
        <DailyLedger game={game} ledger={selected} all={all} select={setDay} go={go}/>
      </div>
      <div className="mg-stack">
        <div className="mg-card mg-stack">
          <div className="mg-between">
            <h3>Daily budget</h3>
            <ReceiptText size={20} className="mg-green"/>
          </div>
          <div className="mg-between">
            <Stepper name="Daily budget" currency value={game.budget} onChange={amount => change(() => setBudget(game, amount))}
              min={0} max={99999} step={25}/>
            <button type="button" className="mg-link" onClick={() => change(() => setBudget(game, 0))} disabled={!game.budget}>Turn off</button>
          </div>
          {game.budget > 0 && <>
            <Meter value={expense / game.budget} name="Daily budget used" warn={remaining < 0}/>
            <strong className={remaining < 0 ? 'mg-warn' : 'mg-green'}>
              {money(Math.abs(remaining))} {remaining < 0 ? 'over budget' : 'remaining'}
            </strong>
          </>}
          <p className="mg-copy">A spending target, including rent and scheduled wages at close. You can spend more if needed.</p>
          <hr className="mg-rule"/>
          <div className="mg-stack mg-tight">
            <SummaryLine label="Rent" value={RENT}/>
            <SummaryLine label="Planned wages" value={wages}/>
            <SummaryLine label="Daily interest" value={interest(game.loan)}/>
            <LinkButton onClick={() => go('staff')}>Manage shifts</LinkButton>
          </div>
          <div className="mg-stack mg-tight">
            <SummaryLine label={game.autoRestock ? 'Next refill estimate' : 'Manual refill'} value={restockQuote(game)}/>
            <LinkButton onClick={() => go('stock')}>Check stock</LinkButton>
          </div>
        </div>
        <Credit game={game} change={change}/>
      </div>
    </div>
  </div>
}
