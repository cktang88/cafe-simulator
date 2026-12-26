import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {ArrowRight,Check,Coffee,Leaf,X} from 'lucide-react'
import type {PanelProps} from './management/common'
import {ProductArt} from './Art'
import {Manual} from './Manual'
import {ingredients,formatTime,money,portions,type Product} from './sim'
import {drinkStation} from './sim/equipment'
import {beginTasting,evaluateTasting,finishTasting,sampleRecipe,tastingIssue,tunedUntil,type DrinkBar,type TestCup} from './sim/tasting'
import {preparation} from './sim/preparation'
import {prepReading} from './prepActions'
import {tastingNote,type Tasting} from './tastingNote'
import './stationPractice.css'

type Props=Pick<PanelProps,'game'|'go'|'change'>&{bar:DrinkBar;quality:boolean}
const measure=(p:Product)=>Object.entries(p.ingredients).map(([id,n])=>{
  const item=ingredients.find(i=>i.id===id)!
  return n+' '+item.unit+' '+item.name.toLowerCase()
}).join(' · ')

function PracticeBook({game:g,go,change,quality,bar,close}:Props&{close:()=>void}){
  const modal=useRef<HTMLDialogElement>(null)
  const title=useRef<HTMLHeadingElement>(null)
  const [choice,choose]=useState('')
  const [cup,start]=useState<TestCup>()
  const [result,record]=useState<Tasting>()
  const menu=g.products.filter(p=>p.temp&&p.enabled&&drinkStation(p)===bar)
  const tuned=g.products.find(p=>p.id===g.today.tasting?.[bar])
  const product=menu.find(p=>p.id===choice)??menu.find(p=>p.special)??menu[0]
  const steps=product&&preparation(product,sampleRecipe)
  const issue=product&&tastingIssue(g,product)
  const remaining=product&&portions(g,product)
  const until=formatTime(tunedUntil(g))
  const committed=useRef(false)
  useEffect(()=>{
    const el=modal.current!
    el.showModal()
    return ()=>el.close()
  },[])
  useEffect(()=>{
    if(result)title.current?.focus()
    if(cup)modal.current?.focus()
  },[cup,result])
  const leave=()=>{modal.current?.close();close()}
  const jump=(target:string)=>{leave();go(target)}
  function begin(){
    if(committed.current)return
    committed.current=true
    change(()=>{
      const next=beginTasting(g,product.id)
      if(typeof next==='string'){committed.current=false;return next}
      start(next)
      return null
    })
  }
  function finish(_:number,readings:readonly number[]){
    if(!cup||cup.ended)return
    const evaluation=evaluateTasting(cup.product,readings)
    if(!evaluation){leave();return}
    change(()=>{
      const issue=finishTasting(g,cup,readings)
      if(issue){leave();return issue}
      record(evaluation)
      start(undefined)
      committed.current=false
      return null
    })
  }
  const room=bar==='espresso'?'Espresso bar':'Tea station'
  const label=room+' test pour'
  return <dialog ref={modal} aria-label={label} className={'tasting-book'+(cup?' tasting-live':'')}
    onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();leave()}}}
    onCancel={e=>{e.preventDefault();leave()}}>
    {cup?<Manual g={g} quality={quality} sample finish={finish} skip={leave}
      order={{...sampleRecipe,id:'sample-'+cup.number,customer:'Test pour',total:cup.product.cost,
       items:[{productId:cup.product.id,name:cup.product.name,price:cup.product.cost,qty:1}]}}/>:
      <article className="tasting-slip">
        <header><div>
          <span className="eyebrow">{room} · Day {g.day}</span>
          <h2 ref={title} tabIndex={-1}>{result?result.ready?'Dialed in':'Taste & adjust':'Test pour'}</h2>
        </div><button type="button" aria-label="Close test pour" onClick={leave}><X size={20}/></button></header>
        {!product?<><p>No drinks listed at this bar. Add one to your menu first.</p>
          <button className="solid" onClick={()=>jump('menu')}>Edit menu <ArrowRight size={17}/></button></>:
          result?<><div className="tasting-drink">
            <ProductArt product={product} brand={g.brand} size={72}/>
            <div><h3>{product.name}</h3>
              <p>{tastingNote(product,result)}</p></div>
          </div>
          <ul className="measurements">
            {result.checks.map(({step:s,actual,score},i)=><li key={i}>
              <span>{s.label}</span>
              {score===1?<Check size={15} aria-label="In range"/>:<small>Aim for {prepReading(s.target,s.unit)}</small>}
              <b>{prepReading(actual,s.unit)}</b>
            </li>)}
          </ul>
          <p className="tasting-impact">{result.ready?'Your quick prep takes 10% less time on this recipe until '+until+'.':
            tuned?tuned.name+' stays dialed in until '+until+'.':'Every guest still gets your usual service.'}</p>
          <footer><button onClick={()=>record(undefined)}>Test another</button>
            <button className="solid" onClick={leave}>Back to bar <ArrowRight size={16}/></button></footer></>:
          <><label className="tasting-choice">
            <ProductArt product={product} brand={g.brand} size={70}/>
            <span><small>From your menu</small>
              <select aria-label="Test recipe" onChange={e=>choose(e.target.value)} value={product.id}>
                {menu.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </span>
          </label>
          <p className="tasting-stock">{measure(product)}</p>
          <ul className="measurements">
            {steps.map((s,i)=><li key={i}><span>{s.label}</span><b>{prepReading(s.target,s.unit)}</b></li>)}
          </ul>
          <p className="tasting-impact">{tuned&&<strong>{tuned.name} dialed in. </strong>}
            {tuned===product?'Another test won’t increase your speed.':
            'Dial in '+(tuned?'this drink instead':'one drink')+' for 10% less quick prep time until '+until+'.'}</p>
          {issue?<><p role="alert">{issue}</p>
            <button className="solid" onClick={()=>jump('stock')}>Check stock <ArrowRight size={17}/></button></>:
          <footer>
            <small className={remaining<=2?'tasting-low':''}>
              {remaining===1?'Last serving':remaining+' servings in stock'}<br/>Uses one now
            </small>
            <button className="solid" onClick={begin}>Brew · {money(product.cost)}<ArrowRight size={16}/></button>
          </footer>}</>}
      </article>}
  </dialog>
}

export function StationPractice(props:Props){
  const [open,show]=useState(false)
  const Icon=props.bar==='espresso'?Coffee:Leaf
  return <>
    <button className="engraved" onClick={()=>show(true)}><Icon size={18}/>Test pour</button>
    {open&&createPortal(<PracticeBook {...props} close={()=>show(false)}/>,document.body)}
  </>
}
