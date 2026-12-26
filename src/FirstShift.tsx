import {useState} from 'react'
import {BookMarked,Boxes,Check,Coffee,DoorOpen,Footprints,HandCoins,MessageCircle,MousePointer2,Pause,Users,type LucideIcon} from 'lucide-react'
import {type Game,type Order,fixedCosts,money} from './sim'
import {ProductArt} from './Art'
import './firstShift.css'

const chapters=['Service','Floor','Office'] as const

export function Guide({game:g,ticket,close}:{game:Game,ticket?:Order,close:()=>void}){
  const [page,turn]=useState<typeof chapters[number]>('Service')
  const planning=g.phase==='planning'
  const first=g.day===1&&!g.today.served
  const product=g.products.find(p=>p.id===ticket?.items[0]?.productId)??
    g.products.find(p=>p.enabled&&p.special)??g.products.find(p=>p.enabled)
  const notes:Record<typeof page,[LucideIcon,string,string][]>={
    Service:[
      planning?[DoorOpen,'Open café','The clock starts when you open. Tap a guest’s name on the ticket to chat.']:
        [MessageCircle,'Meet your guest','Pick a portrait, then tap the name on the ticket to chat. Time stops while you talk.'],
      [Coffee,'Prepare the order','Quick prep follows the recipe. Make by hand lets you time each step for better tips.'],
      [HandCoins,'Serve while it’s fresh','Choose Serve when the order is ready. The green bar shows how long the guest will wait.'],
    ],
    Floor:[
      [Footprints,'Step inside','Use the footprints to walk, even when paused. Move with the pad or WASD. Drag or use the arrow keys to look.'],
      [MousePointer2,'Look for the dot','Aim at a guest, station or door. Choose an action or press E or F. Counter or C takes you back.'],
      [Pause,'Take a breath','Pause by the clock or press Space. Change the speed beside it. Opening a book also pauses service.'],
    ],
    Office:[
      [Users,'Share the rush','Hire in Team. Staff on shift prep and serve automatically. Pass a ticket to them or take it yourself.'],
      [Boxes,'Keep the shelves full','Stock shows expiry dates and refill targets. Bake before opening for instant batches.'],
      [BookMarked,'Plan for closing','Set aside '+money(fixedCosts(g).total)+' today for rent, wages and interest. Check Finances in the Office.'],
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
