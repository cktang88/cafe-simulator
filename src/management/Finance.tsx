import {heldPayments} from '../sim/checkout'
import {lossLabel} from '../sim/market'
import { useState } from 'react'
import { BadgeDollarSign, Check, Coffee, CupSoda, ReceiptText } from 'lucide-react'
import {
  available, borrow, cashChange, fixedCosts, INTEREST, margin, MAX_LOAN, openingHelp, profit, RENT, repay,
  restockQuote, setBudget, spending, teamTips, weekday, type Game, type Ledger,
} from '../sim'
import { cash, Choices, LinkButton, Meter, Metric, money, percent, Stepper, useQuote, type PanelProps } from './common'
import {tradingTarget} from '../sim/business'
import {ingredientCost} from '../sim/inventory'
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
  'To go only':['Offer table service', 'policies'],
  'Dine-in only':['Offer takeaway', 'policies'],
  'Laptop policy':['Review laptop hours', 'policies'],
}

function SummaryLine({label, value, emphasis = false}: {label: string; value: number; emphasis?: boolean}) {
  return <div className={emphasis ? 'mg-between mg-total' : 'mg-between mg-copy'}>
    <span>{label}</span>
    <strong className={emphasis && value < 0 ? 'mg-warn' : ''}>{money(value || 0)}</strong>
  </div>
}

function Credit({game, change}: Pick<PanelProps,'game'|'change'>) {
  const [mode, setMode] = useState('borrow')
  const [amount, setAmount] = useState(100)
  const [posted, setPosted] = useState('')
  const draw = mode === 'borrow'
  const max = draw ? MAX_LOAN - game.loan : Math.max(0, Math.min(game.money, game.loan))
  const value = Math.round(Math.min(max, amount) * 100) / 100
  const transfer = useQuote(mode+'/'+value, () => change(() => {
    const issue = draw ? borrow(game, value) : repay(game, value)
    if (!issue) setPosted((draw ? 'Borrowed ' : 'Repaid ') + money(value))
    return issue
  }))
  return <div className="mg-card mg-stack mg-credit">
    <div className="mg-between">
      <h3>Credit line</h3>
      <BadgeDollarSign size={21} className="mg-green"/>
    </div>
    <SummaryLine label="Balance owed" value={game.loan}/>
    <Meter value={game.loan / MAX_LOAN} name="Credit used"/>
    <small>Up to {cash(MAX_LOAN)} · {(INTEREST * 100).toFixed(2)}% daily interest on your closing balance.</small>
    <Choices name="Credit action" value={mode} options={[{id:'borrow',name:'Borrow'},{id:'repay',name:'Repay'}]} onChange={mode=>{setMode(mode);setPosted('')}}/>
    {posted ? <>
      <div className="mg-between">
        <strong className="mg-row mg-green" role="status"><Check size={16}/> {posted}</strong>
        {value>0&&<button type="button" className="mg-link" onClick={()=>setPosted('')}>
          {draw ? 'Borrow more' : 'Another payment'}
        </button>}
      </div>
      <small>{game.loan ? 'Daily interest · '+money(interest(game.loan)) : 'Your balance is clear.'}</small>
    </> : value > 0 ? <>
      <div className="mg-between">
        <Stepper name="Credit amount" currency value={value} max={max} min={.01} step={50} onChange={setAmount}/>
        <button type="button" className="mg-link" onClick={() => setAmount(max)}>Max {cash(max)}</button>
      </div>
      <button type="button" className="mg-primary" data-purchase {...transfer}>
        {draw ? 'Borrow' : 'Repay'} {money(value)}
      </button>
      <small>New daily interest · {money(interest(game.loan + (draw ? value : -value)))}</small>
    </> : <p className="mg-copy">{draw ? 'Credit limit reached.' : !game.loan ? 'Your balance is clear.' : 'You need cash to repay debt.'}</p>}
  </div>
}

function Days({entries, selected, select, game}: {game: Game; entries: Ledger[]; selected: Ledger; select: (day: number) => void}) {
  const [mode, setMode] = useState('sales')
  const currentProfit = tradingTarget(game).balance
  const metric = (l: Ledger) => mode === 'sales' ? l.sales : mode === 'flow' ? cashChange(l) :
    l.day === game.day ? currentProfit : margin(l)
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

function Goal({game, go}: Pick<PanelProps,'game'|'go'>) {
  const {today} = game
  const {total:scheduled,power} = fixedCosts(game)
  const other = game.phase === 'report' ? today.other + today.wages + today.rent - scheduled :
    today.other + today.wages
  const {overhead, earned, balance, remaining, average, available: stocked, drinks, cupShare, cupCost} = tradingTarget(game)
  const covered = balance >= 0
  const viable = Number.isFinite(remaining)
  const headline = covered ? 'Costs covered' : !stocked ? 'Check the menu' : !viable ? 'Review your prices' :
    'About ' + remaining.toLocaleString('en-US') + (remaining === 1 ? ' item' : ' items') + (today.served ? ' to go' : ' to break even')
  const help = !stocked && openingHelp(game)
  const menu = !viable ? game.products.filter(p => p.enabled) : []
  const singleCategory = menu.length && menu.every(p => p.category === menu[0].category) ? menu[0].category : null
  const edit = singleCategory === 'merch' || singleCategory === 'bakery' ? singleCategory : 'menu'
  const action = help ? help.tab : !stocked && menu.length && !menu.some(p => available(game,p) > 0) ? 'stock' : edit
  const label = {stock:'Check stock',menu:'Edit menu',bakery:'Check bakery',merch:'Check merchandise',policies:'Review house rules',finance:''}

  const details = covered ? money(balance) + ' ahead after today’s bills.' :
    !stocked ? 'No items are both available and within reach for your guests.' :
    !viable ? (average < -.005 ? 'Each sale loses about ' + money(-average) : 'Sales barely cover ingredients') +
      (drinks && cupCost ? ' including cups.' : ' at these prices.') :
    money(-balance) + ' left to cover. Each item contributes about ' + money(average) + '.'
  return <section className="finance-goal mg-stack" aria-label="Break-even">
    <div className="mg-stack mg-tight">
      <span className="mg-eyebrow">Day {game.day} · {weekday(game.day)}</span>
      <h3 className={viable ? 'mg-green' : 'mg-warn'}>{headline}</h3>
      <p>{details}</p>
    </div>
    {viable ? <div className="mg-stack mg-tight">
      <Meter value={earned / overhead} name="Costs covered"/>
      <div className="mg-between"><small>{money(earned)} earned</small><small>{money(overhead)} costs</small></div>
    </div> : action !== 'finance' && <LinkButton onClick={() => go(action)}>{label[action]}</LinkButton>}
    <details>
      <summary>How it adds up</summary>
      <div className="mg-stack mg-tight">
        <SummaryLine label={today.tips?'Sales & tips kept':'Sales'} value={today.sales + today.tips}/>
        <SummaryLine label="Goods sold" value={-today.costOfGoods}/>
        <SummaryLine label="Earned" value={earned} emphasis/>
        <SummaryLine label="Rent, wages & interest" value={scheduled-power}/>
        {!!power&&<SummaryLine label="Extra utilities" value={power}/>}
        {!!today.advertising && <SummaryLine label="Advertising" value={today.advertising}/>}
        {!!today.waste && <SummaryLine label="Waste" value={today.waste}/>}
        {today.tasting && <small>Includes {money(today.tasting.cost)} in test pours.</small>}
        {other > 0 && <SummaryLine label="Other bills & overtime" value={other}/>}
        <SummaryLine label="Costs to cover" value={overhead} emphasis/>
        <small>The estimate uses today’s stocked menu before future tips or extras.
          {drinks && cupShare > 0 && ' At ' + percent(cupShare) + ' to go, cups add about ' + money(cupCost) + ' per drink.'}
          {' '}Stock purchases and upgrades affect cash separately.</small>
      </div>
    </details>
  </section>
}

// Keep the most recent four weeks in one list. A second selector opens
// the archive by range, with every ledger still available on a phone.
function LedgerDate({day,today,select}:{day:number;today:number;select:(day:number)=>void}){
  const span=28,page=Math.floor((today-day)/span),last=today-page*span
  return <div className="finance-date" role="group" aria-label="Find a receipt">
    {today>span&&<label className="mg-field">
      <select aria-label="Ledger range" value={last} onChange={event=>select(Number(event.target.value))}>
        {Array.from({length:Math.ceil(today/span)},(_,i)=>{
          const end=today-i*span
          const period=end===1?'Opening':Math.max(1,end-span+1)+'–'+end
          return <option key={end} value={end}>{i===0?'Recent':period}</option>
        })}
      </select>
    </label>}
    <label className="mg-field">
      <select aria-label="Ledger day" value={day} onChange={event=>select(Number(event.target.value))}>
        {Array.from({length:Math.min(last,span)},(_,i)=>{
          const d=last-i
          const label=today>span?weekday(d).slice(0,3):weekday(d)
          return <option value={d} key={d}>{d===today?'Today':'Day '+d} · {label}</option>
        })}
      </select>
    </label>
  </div>
}

function DailyLedger({game, ledger, select, go}: {
  game: Game; ledger: Ledger; select: (day: number) => void; go: PanelProps['go']
}) {
  const sales = Object.entries(ledger.byProduct).sort(([,a],[,b]) => b-a)
  const losses = Object.entries(ledger.lostByReason).sort(([,a],[,b]) => b-a)
  const suggestion = losses.length ? reasons[losses[0][0]] : null
  const dining = ledger.dining
  const direct = teamTips(ledger)
  const current = ledger.day === game.day && game.phase !== 'report'
  return <section className="mg-card mg-stack finance-receipt" aria-label="Daily ledger">
    <div className="mg-between">
      <h3>Daily ledger</h3>
      <LedgerDate day={ledger.day} today={game.day} select={select}/>
    </div>
    <div className="mg-stack mg-tight">
      <SummaryLine label="Sales" value={ledger.sales}/>
      {current&&heldPayments(game)>0&&<small>{money(heldPayments(game))} paid on open tickets · settles at pickup</small>}
      <SummaryLine label={direct?'Tips kept':'Tips'} value={ledger.tips}/>
      <SummaryLine label={current ? 'Cash flow so far' : 'Net cash flow'} value={cashChange(ledger)} emphasis/>
      {!current && <SummaryLine label="Trading profit" value={margin(ledger)} emphasis/>}
    </div>
    {dining && dining.here + dining.away > 0 && <div className="finance-service">
      <Coffee size={20}/> <strong>{dining.here}</strong> here
      <CupSoda size={20}/> <strong>{dining.away}</strong> to go
    </div>}
    {losses.length > 0 && <div className="mg-callout">
      <p>{ledger.lost} {ledger.lost === 1 ? 'guest' : 'guests'} lost · {lossLabel(game,losses[0][0])} ({losses[0][1]})</p>
      {suggestion && <LinkButton onClick={() => go(suggestion[1])}>{suggestion[0]}</LinkButton>}
    </div>}
    <div>
      <details>
        <summary>Cash &amp; costs</summary>
        <div className="mg-stack">
          <div className="mg-stack mg-tight">
            <SummaryLine label="Cash in" value={ledger.sales + ledger.tips} emphasis/>
            <SummaryLine label="Stock purchases" value={ledger.supplies}/>
            <SummaryLine label="Wages" value={ledger.wages}/>
            <SummaryLine label="Rent" value={ledger.rent}/>
            <SummaryLine label="Advertising" value={ledger.advertising}/>
            <SummaryLine label="Décor & gear less trade-ins" value={ledger.improvements}/>
            {!!ledger.power&&<SummaryLine label="Extra utilities" value={ledger.power}/>}
            <SummaryLine label="Interest, service, training & other" value={ledger.other-(ledger.power??0)}/>
            <SummaryLine label="Cash out" value={spending(ledger)} emphasis/>
          </div>
          <div className="mg-stack mg-tight">
            <SummaryLine label="Before financing" value={profit(ledger)}/>
            {!!ledger.creditChange && <SummaryLine label="Bank credit change" value={ledger.creditChange}/>}
            {!!ledger.supplierDrawn && <SummaryLine label="Supplier advance" value={ledger.supplierDrawn}/>}
            {!!ledger.supplierPaid && <SummaryLine label="Supplier payment" value={-ledger.supplierPaid}/>}
            <SummaryLine label="Net cash flow" value={cashChange(ledger)} emphasis/>
            {current && <small>Rent, wages, interest and any extra utilities come out at close.</small>}
          </div>
          {!!direct && <div className="mg-stack mg-tight">
            <SummaryLine label="Direct tips to staff" value={direct} emphasis/>
            <small>{game.staff.filter(e=>ledger.staffTips?.[e.id]).map(e=>
              e.name.split(' ')[0]+' '+money(ledger.staffTips![e.id])).join(' · ')}</small>
          </div>}
          <div className="mg-stack mg-tight">
            <SummaryLine label="Goods sold at cost" value={ledger.costOfGoods}/>
            {dining && dining.cups > 0 && <small>Includes {dining.cups} takeaway {dining.cups === 1 ? 'cup' : 'cups'} · {money(ingredientCost({cups:dining.cups}))}</small>}
            <SummaryLine label="Waste at cost" value={ledger.waste}/>
            {ledger.tasting&&<small>Test pours × {ledger.tasting.cups} · {money(ledger.tasting.cost)}</small>}
            {!!ledger.wasteAtClose?.pantry && <small>Expired ingredients · {money(ledger.wasteAtClose.pantry)}</small>}
            {!!ledger.wasteAtClose?.bakery && <small>Unsold pastries · {money(ledger.wasteAtClose.bakery)}</small>}
            <SummaryLine label={current ? 'Trading profit after bills' : 'Trading profit'} value={current ? tradingTarget(game).balance : margin(ledger)} emphasis/>
            <small>Counts goods sold and waste in place of stock purchases. Excludes upgrades.</small>
          </div>
        </div>
      </details>
      {ledger.served + ledger.lost > 0 && <details>
        <summary>Tickets &amp; items sold</summary>
        <div className="mg-stack">
          <div className="mg-metrics">
            <Metric name="Served">{ledger.served}</Metric>
            <Metric name="Lost">{ledger.lost}</Metric>
            <Metric name="Average ticket">{ledger.served ? money(ledger.sales / ledger.served) : '—'}</Metric>
          </div>
          {losses.length > 0 && <div className="mg-stack mg-tight">
            <span className="mg-eyebrow">Reasons for lost sales</span>
            {losses.map(([reason, count]) => <div key={reason} className="mg-between mg-copy">
              <span>{lossLabel(game,reason)}</span><strong>{count}</strong>
            </div>)}
          </div>}
          {sales.length > 0 && <div className="mg-stack mg-tight">
            <div className="mg-between mg-eyebrow"><span>Items sold</span><span>Units</span></div>
            {sales.map(([id, qty]) => <div className="mg-between mg-copy" key={id}>
              <span className="mg-grow">{ledger.productNames[id]}</span><strong>{qty}</strong>
            </div>)}
          </div>}
        </div>
      </details>}
    </div>
  </section>
}

function Budget({game, change, go}: Pick<PanelProps,'game'|'change'|'go'>) {
  const {wages, power, total:fixed} = fixedCosts(game)
  const expense = spending(game.today) + (game.phase === 'report' ? 0 : fixed)
  const remaining = game.budget - expense
  return <section className="mg-card mg-stack finance-budget">
    <div className="mg-between">
      <h3>Daily budget</h3>
      <ReceiptText size={20} className="mg-green"/>
    </div>
    <div className="mg-between">
      <Stepper name="Daily budget" currency value={game.budget} onChange={amount => change(() => setBudget(game, amount))}
        min={0} max={99999} step={25}/>
      <button type="button" className="mg-link" onClick={() => change(() => setBudget(game, 0))} disabled={!game.budget}>Turn off</button>
    </div>
    <div className="mg-stack mg-tight">
      {game.budget > 0 ? <>
        <Meter value={expense / game.budget} name="Daily budget used" warn={remaining < 0}/>
        <strong className={remaining < 0 ? 'mg-warn' : 'mg-green'}>
          {money(Math.abs(remaining))} {remaining < 0 ? 'over budget' : 'remaining'}
        </strong>
      </> : <strong>No spending target</strong>}
      <small>{money(expense)} committed, including closing bills. You can spend more.</small>
    </div>
    <details>
      <summary>Closing bills &amp; refills</summary>
      <div className="mg-stack mg-tight">
        <SummaryLine label="Rent" value={RENT}/>
        {!!power&&<SummaryLine label="Extra utilities" value={power}/>}
        <SummaryLine label="Planned wages" value={wages}/>
        <SummaryLine label="Daily interest" value={interest(game.loan)}/>
        <LinkButton onClick={() => go('staff')}>Manage shifts</LinkButton>
        <SummaryLine label={game.autoRestock ? 'Next refill estimate' : 'Manual refill'} value={restockQuote(game)}/>
        <LinkButton onClick={() => go('stock')}>Check stock</LinkButton>
      </div>
    </details>
  </section>
}

export default function Finance({game, change, go}: PanelProps) {
  const [day, setDay] = useState(game.day)
  const selected = game.history[day-1] ?? game.today
  const recent = game.history.at(-1)?.day === game.day ? game.history.slice(-10) : [...game.history.slice(-9), game.today]
  return <div className="mg-stack mg-space">
    <SupplierAccount game={game} change={change} go={go}/>
    <div className="mg-finance">
      <Goal game={game} go={go}/>
      <Budget game={game} go={go} change={change}/>
      <div className="mg-stack finance-records">
        <DailyLedger game={game} ledger={selected} select={setDay} go={go}/>
        {recent.length > 1 && <Days entries={recent} game={game} selected={selected} select={setDay}/>}
      </div>
      <Credit game={game} change={change}/>
    </div>
  </div>
}
