import {createRoot} from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/cormorant-garamond'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '../src/base.css'
import '../src/game.css'
import '../src/floor.css'
import '../src/opening.css'
import {Manual} from '../src/Manual'
import {World} from '../src/World'
import {createGame,openDay} from '../src/sim'

const g=createGame()
openDay(g)
const root=createRoot(document.getElementById('root')!)
const order=g.orders[0]
order.customer='Hannah'
const shop=new URL(location.href).searchParams.has('shop')
let sequence=0
function screen(item?:string,reduced=false,takeaway=false,result?:number) {
  const p=g.products.find(p=>p.id===item||p.base===item)
  if(item&&!p)throw new Error('Unknown item '+item)
  if(p){
    order.modifier=''
    order.takeaway=takeaway
    order.total=p.price
    order.items=[{name:p.name,productId:p.id,price:p.price,qty:1}]
  }
  const finish=(value:number)=>screen(undefined,reduced,false,value)
  root.render(<main className="game">
    {shop&&<World g={g} view="floor" ticket={order} paused={!!item} explore={false} quality={!reduced}
      speed={1} backFocus={null} onSpot={()=>{}} setUnavailable={()=>{}}/>}
    {item&&<Manual key={++sequence} g={g} order={order} quality={!reduced} skip={()=>finish(-1)} finish={finish}/>}
    {result!==undefined&&<output id="result">{result}</output>}
  </main>)
}
screen()
Object.assign(window,{screenRecipe:screen})
