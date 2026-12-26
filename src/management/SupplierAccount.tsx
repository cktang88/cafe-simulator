import {useState} from 'react'
import {acceptSupplierCredit,fixedCosts,INTEREST,MAX_LOAN,openingHelp,supplierPayment,supplierTerms,type SupplierQuote} from '../sim'
import {cash,LinkButton,money,percent,type PanelProps} from './common'
import {supplierOffer} from '../sim/recovery'

type Props = Pick<PanelProps,'game'|'change'|'go'>

function RepaymentTerms(){
  return <p className="mg-copy">At close, the roaster collects {percent(supplierTerms.share)} of cash above {cash(supplierTerms.reserve)} after bills. No daily interest on this account.</p>
}

function Agreement({game,change,offer}:Props & {offer:SupplierQuote}){
  const [review,setReview]=useState('')
  const signing=review===offer.confirmation
  return <section className="roaster-letter" aria-label="Supplier credit">
    <div className="mg-stack">
      <div className="mg-stack mg-tight">
        <span className="mg-eyebrow">From the roaster · Day {game.day}</span>
        <h3>Supplier credit</h3>
      </div>
      {offer.retailOnly&&<strong>You can open with merchandise alone or add coffee.</strong>}
      <p>We can {offer.cash<0?'cover the overdraft and ':''}deliver coffee on account. Your till will start at {money(0)}. We’ll list <strong>{offer.name}</strong> at {money(offer.price)}.</p>
      <RepaymentTerms/>
      <small>{offer.bank>0?'Uses the rest of your bank credit first. ':''}You’ll still owe the bank {cash(MAX_LOAN)} at {money(MAX_LOAN*INTEREST)} interest a day.</small>
    </div>
    <div className="roaster-invoice mg-stack">
      <dl>
        {offer.cash!==0&&<div><dt>{offer.cash<0?'Overdraft':'Cash applied'}</dt><dd>{money(-offer.cash)}</dd></div>}
        {offer.order.map(line=><div key={line.id}><dt>{line.label}</dt><dd>{money(line.cost)}</dd></div>)}
        {offer.bank>0&&<div><dt>From bank credit</dt><dd>{money(-offer.bank)}</dd></div>}
        <div><dt>One-time fee · {percent(supplierTerms.fee)}</dt><dd>{money(offer.fee)}</dd></div>
        {!!game.supplierDebt&&<>
          <div><dt>New advance</dt><dd>{money(offer.advance)}</dd></div>
          <div><dt>Already owed</dt><dd>{money(game.supplierDebt)}</dd></div>
        </>}
        <div><dt>Supplier balance</dt><dd>{money(offer.balance)}</dd></div>
      </dl>
      {signing?<div className="mg-stack mg-tight" role="group" aria-label="Confirm supplier credit">
        <p className="mg-copy">Signing adds {money(offer.advance)} to your supplier debt and places this order now.</p>
        <div className="mg-row mg-wrap">
          <button type="button" className="mg-button" autoFocus onClick={()=>setReview('')}>Cancel</button>
          <button type="button" className="mg-primary mg-grow" data-purchase onClick={()=>change(()=>acceptSupplierCredit(game,review))}>Sign for {money(offer.advance)}</button>
        </div>
      </div>:<button type="button" className="mg-primary" onClick={()=>setReview(offer.confirmation)}>Review agreement</button>}
    </div>
  </section>
}

export function SupplierAccount(props:Props){
  const {game,go}=props
  const help=openingHelp(game)
  const offer=supplierOffer(game,help)
  const {wages,total}=fixedCosts(offer?{...game,loan:MAX_LOAN}:game)
  const payment=supplierPayment(game,game.money-total)
  const planning=game.phase==='planning'
  if(!game.supplierDebt&&!help&&!offer&&game.money>=total)return null
  return <div className="mg-stack">
    {offer?<Agreement {...props} offer={offer}/>:<>
      {help&&help.tab!=='finance'&&<p className="mg-callout mg-warn">{help.message}</p>}
      {!!game.supplierDebt&&<div className="mg-stack mg-tight mg-callout" role="status">
        <h3>Supplier balance · {money(game.supplierDebt)}</h3>
        {planning&&!!game.today.supplierDrawn&&!help&&<strong>Delivery received. You have stock to open.</strong>}
        <RepaymentTerms/>
        <span>Payment at the current balance · {money(payment)}</span>
      </div>}
    </>}
    {game.money<total&&<div className="mg-between mg-callout mg-warn">
      <span className="mg-grow">{offer?`After signing, ${money(total)} will still be due at close.`:
        `You need ${money(total-game.money)} more to cover closing costs.`}
        {wages>0&&planning&&` Wages are ${money(wages)}. Shorten shifts and cover the rest yourself.`}</span>
      {wages>0&&planning&&<LinkButton onClick={()=>go('staff')}>Review shifts</LinkButton>}
    </div>}
  </div>
}
