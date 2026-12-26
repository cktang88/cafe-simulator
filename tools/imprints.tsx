import {createRoot} from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/cormorant-garamond'
import {Logo} from '../src/Art'
import {stamp} from '../src/world/brand'
import {layouts} from '../src/sim/print'
import type {Brand} from '../src/sim'

const examples:Brand[]=[
  {name:'Honey & Oak',logo:'sun',color:'#285441'},
  {name:'Wild Thyme',logo:'wheat',color:'#9c4529'},
  {name:'Lumière du Printemps',logo:'cup',color:'#254568'},
  {name:'Fika',logo:'pastry',color:'#7d3747'},
  {name:'بيت البن',logo:'cat',color:'#553527'},
  {name:'Summer & Stone',logo:'monogram',initials:'SÉ',color:'#fff3b9'},
  {name:'At the Lake',logo:'drawing',color:'#242120',strokes:[[50,86,13,54,10,28,28,14,50,35,74,14,90,28,86,52,50,86]]},
  {name:'WWWWWWWWWWWWWWWWWWWWWW',logo:'leaf',color:'#285441'},
  {name:'A',logo:'peak',color:'#6c567e'},
  {name:'A Quiet Corner',logo:'flower',color:'#8b362a'},
  {name:'Été',logo:'monogram',initials:'É',color:'#285441'},
]

async function proof() {
  await Promise.all(['800 21px "DM Sans Variable"','700 42px "Fraunces Variable"',
    '700 29px "Cormorant Garamond Variable"'].map(face=>document.fonts.load(face)))
  const paper='#fff5e3',size=178
  const brands=examples.flatMap(b=>layouts.map(layout=>({...b,layout})))
  createRoot(document.querySelector('main')!).render(<>
    {layouts.flatMap(id=>['SVG','Canvas'].map(mode=><h2 key={mode+id}>{id} · {mode}</h2>))}
    {brands.flatMap((b,i)=>[
      <Logo key={'s'+i} brand={b} size={size} paper={paper}/>,
      <canvas aria-label={b.name+' '+b.layout} key={'c'+i} ref={el=>{
        if(el) stamp(el.getContext('2d')!,b,size/2,size/2,size/2,paper)
      }} width={size} height={size}/>
    ])}
  </>)
}
void proof()
