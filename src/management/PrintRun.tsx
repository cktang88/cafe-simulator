import type {Brand,Product} from '../sim'
import {Plate} from '../identity/Impression'
import {merchPrint} from '../identity/merchPrint'
import {money} from './common'
import './printRun.css'

type ProofProps={brand:Brand;product:Product;current:boolean;pressed:boolean;choose:()=>void}

function Proof({brand,product,current,pressed,choose}:ProofProps){
  const proof=merchPrint({...brand,edition:product.edition},product.color)
  return <button type="button" aria-pressed={pressed} aria-label={current?'Current print':'Previous print'}
      onClick={choose} title={brand.name}>
    <svg viewBox="-132 -132 264 264" aria-hidden style={{background:product.color}}>
      <g transform={'scale('+proof.scale+')'} color={proof.ink}>
        {proof.backing&&(proof.rect?<rect x="-94" y="-97" width="188" height="194" fill={proof.backing}/>:
          <circle r="104" fill={proof.backing}/>)}
        <Plate layers={proof.layers}/>
      </g>
    </svg>
    <span>{current?'Current':'Previous'}<small>{brand.name}</small></span>
  </button>
}

interface PrintRunProps{
  shop:Brand
  product:Product
  target?:Product
  move:boolean
  toggle:(on:boolean)=>void
  choose:(current:boolean)=>void
}

export function PrintRun({shop,product,target,move,toggle,choose}:PrintRunProps){
  return <div className="print-run">
    <div className="print-proofs" role="group" aria-label="Artwork for this order">
      <Proof product={product} brand={product.printed!} current={false} pressed={!target} choose={()=>choose(false)}/>
      <Proof product={product} brand={shop} current pressed={!!target} choose={()=>choose(true)}/>
    </div>
    {target&&<>
      <small className="print-target">
        {target.id?'Restock':'New listing'} · <strong>{target.name}</strong> · {money(target.price)}
      </small>
      {!!product.refill&&(target.enabled&&!target.refill?
        <label className="mg-check">
          <input type="checkbox" checked={move} onChange={e=>toggle(e.target.checked)}/>
          Move morning refill of {product.refill} to this print
        </label>:<small>Previous refill stays at {product.refill}.</small>)}
    </>}
  </div>
}
