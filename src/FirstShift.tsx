import {useState} from 'react'
import {BookMarked,Layers,BellRing,Boxes,Check,Coffee,DoorOpen,Footprints,HandPlatter,MessageCircle,MousePointer2,Pause,Users,type LucideIcon} from 'lucide-react'
import {type Game,type Order,fixedCosts,money} from './sim'
import {ProductArt} from './Art'
import {oneHour} from './sim/featured'
import './firstShift.css'

const chapters=['Service','Rush','Floor','Office'] as const

export function Guide({game:g,ticket,close}:{game:Game,ticket?:Order,close:()=>void}){
  const [page,turn]=useState<typeof chapters[number]>('Service')
  const planning=g.phase==='planning'
  const first=g.day===1&&!g.today.served
  const product=g.products.find(p=>p.id===ticket?.items[0]?.productId)??
    g.products.find(p=>p.enabled&&p.special)??g.products.find(p=>p.enabled)
  const costs=fixedCosts(g)
  const bills=['rent']
  if(costs.wages)bills.push('wages')
  if(costs.interest)bills.push('interest')
  if(costs.power)bills.push('utilities')
  const due=new Intl.ListFormat('en').format(bills)
  const shift=g.closeHour-g.openHour===1?'Your shop closes after one hour.':
    oneHour(g)?'After one hour, simulate to close or keep playing.':
    'Play until close. Pick One hour for a shorter shift.'
  const notes:Record<typeof page,[LucideIcon,string,string][]>={
    Service:[
      planning?[DoorOpen,'Open café','Try a test pour at Espresso or Tea. '+shift]:
        [MessageCircle,'Meet your guest','Pick a portrait or use ↑ ↓. Tap the name on the ticket to chat. Time pauses.'],
      [Coffee,'Prepare the order','Quick prep takes payment and starts the order. Time each step in Make by hand for tips.'],
      [HandPlatter,'Serve while it’s fresh','Tap Serve when ready. Guests can also collect on their own. Enter starts or serves one order.'],
    ],
    Rush:[
      [Coffee,'Take all (A)','Take the line while shots pull. Each guest pays in turn and prep starts as space opens.'],
      [Layers,'Start 2 or 3 (B)','Start the named orders together. More group heads let you pull several shots at once.'],
      [BellRing,'Call for pickup','Names are called when ready. Tap Call again (R) if needed. Shift + Enter serves the pinned ticket.'],
    ],
    Floor:[
      [Footprints,'Step inside','Tap the footprints. Move with the pad or WASD. Drag or use the arrows to look.'],
      [MousePointer2,'Look for the dot','Aim at a guest or station. Tap a prompt or press E or F. Tap Counter (C) to return.'],
      [Pause,'Take a breath','Pause by the clock (Space). Tap the eye to watch the bar or switch back (V).'],
    ],
    Office:[
      [Users,'Share the rush','Hire in Team for automatic service. When a ticket says Yours, keep it or pass it on.'],
      [Boxes,'Keep the shelves full','Check expiry dates and refill targets in Stock. Bake before opening for instant batches.'],
      [BookMarked,'Plan for closing','Reserve '+money(costs.total)+' for '+due+'. Find your break-even point in Office → Finances.'],
    ],
  }
  return <section className="shift-guide">
    <header>
      {product&&<ProductArt product={product} brand={g.brand} size={62}/>}
      <div>
        <div className="eyebrow">Day {g.day} · {planning?'Before opening':'Time held'}</div>
        <h2 id="shift-guide-title">{first?'Your first shift':'Behind the bar'}</h2>
      </div>
    </header>
    <nav aria-label="Guide topics">
      {chapters.map(label=><button key={label} aria-pressed={page===label} onClick={()=>turn(label)}>{label}</button>)}
    </nav>
    <div className="shift-lessons" aria-live="polite">
      {notes[page].map(([Icon,title,text])=><article key={title}>
        <Icon size={22} strokeWidth={1.65}/><div><h3>{title}</h3><p>{text}</p></div>
      </article>)}
    </div>
    <button className="solid wide" onClick={close}><Check size={17}/>Back to café</button>
  </section>
}
