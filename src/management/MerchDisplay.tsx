import {Check,Sun} from 'lucide-react'
import type {Product} from '../sim'
import {displayGoods,rackStyle,setSpotlight,type Rack} from '../sim/merchandising'
import type {PanelProps} from './common'
import './merchDisplay.css'

// A small front elevation on the wholesale slip. The slots follow the
// physical bays from left to right, then the two ledges and two pegs.
const positions=[[20,56],[60,56],[100,56],[64,37],[64,22],[23,37],[101,37]]
const pieces:Record<string,string>={
  hat:'M-5-1C-5-9 5-9 5-1L8 0H-5Z',
  mug:'M-5-7H3V-6H6V-2H3V0H-5ZM3-5V-3H5V-5Z',
  cup:'M-4-8H4L3 0H-3ZM-5-10H5V-9H-5Z',
  bottle:'M-3 0V-9Q-3-11-1-11V-13H1V-11Q3-11 3-9V0Z',
  shirt:'M-10 0V-16L-15-13L-19-23L-7-29Q0-23 7-29L19-23L15-13L10-16V0Z',
  tote:'M-11 0V-18H-6C-6-32 6-32 6-18H11V0ZM-4-18H4C4-29-4-29-4-18Z',
}
function Elevation({rack,selected}:{rack:Rack;selected:Product}){
  const slots=[...rack.shelves,rack.shirt,rack.tote]
  return <svg aria-hidden viewBox="0 0 120 60">
    <path d="M1 1H119V59H1ZM1 40H119M40 40V59M80 40V59M46 24H82M46 39H82"
      stroke="currentColor" strokeWidth="2" fill="none"/>
    {slots.map((line,i)=>{
      if(!line)return null
      const [x,y]=positions[i]
      const {product,count}=line
      return <g key={product.id} color={product===selected?'var(--mg-clay)':'currentColor'} fill="currentColor"
        opacity={product===selected?1:.38} transform={'translate('+x+' '+y+')'}>
        {Array.from({length:count},(_,j)=>
          <path d={pieces[product.base]} key={j} fillRule="evenodd" transform={i>=5?undefined:
            'translate('+((j-(count-1)/2)*34/count)+' 0) scale('+Math.min(1,2.7/count)+' 1)'}/>)}
        {product===selected&&<path d="M-15 1H15V4H-15Z"/>}
      </g>
    })}
  </svg>
}

export function MerchDisplay({game,product,stock,reserved,printing,change}:Pick<PanelProps,'game'|'change'>&{product:Product;stock:number;reserved:number;printing:number}){
  const rack=displayGoods(game)
  const off=rackStyle(game)==='none'
  const pick=game.products.find(p=>p.spotlight)
  const shown=[...rack.shelves,rack.shirt,rack.tote].find(f=>f?.product===product)?.count??0
  const active=!!product.spotlight
  const note=off?'Add a retail wall in Design':!active&&pick?'Replaces '+pick.name:
    !stock?reserved?'Held for pickup':printing?'Due next opening':'Ready when restocked':active?'Featured on the wall':!shown?'At the counter only':'Catch more shoppers’ eyes'
  return <div className="merch-wall">
    {!off&&<Elevation rack={rack} selected={product}/>}
    <div className="wall-stock" aria-live="polite">
      <strong>{off?'Counter only':!stock?reserved?'All reserved':printing?'At print shop':'Sold out':!shown?stock+' in back':shown+' on display'+(stock>shown?' · '+(stock-shown)+' in back':'')}</strong>
      <small>{note}</small>
    </div>
    {(!off||active)&&<button type="button" className="mg-button" aria-pressed={active}
      aria-label={'Spotlight '+product.name}
      title={active?'Clear house pick':'Spotlight one design on the retail wall'}
      onClick={()=>change(()=>setSpotlight(game,product.id,!active))}>
      {active?<><Check size={15}/> House pick</>:<><Sun size={15}/> Spotlight</>}
    </button>}
  </div>
}
