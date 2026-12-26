import {useState} from 'react'
import {ChevronDown,RotateCcw,Paintbrush} from 'lucide-react'
import {
  choices,dimensions,pigments,readingDiameter,visibleDetail,type Detail,type InteriorDesign,type ColorRole,type Measure,
  type Choice,type Piece,
} from '../sim/design'

export const labels:Record<Detail,string>={
  ...pigments,
  wall:'Wall color',wood:'Timber stain',ceiling:'Ceiling color',metal:'Hardware',tile:'Field color',
  walls:'Wall finish',overhead:'Ceiling finish',floor:'Floor',facing:'Counter face',backsplash:'Backsplash',
  worktop:'Countertop',timber:'Wood species',sheen:'Surface finish',fittings:'Hardware finish',
  tabletop:'Top material',edging:'Edge band',table:'Top shape',base:'Legs',chair:'Chair back',textile:'Seat material',quilting:'Cushions',
  sconce:'Wall lights',wallLight:'Wall brightness',
  dressing:'Window dressing',privacy:'Screen height',aisle:'Center aisle',aisleWidth:'Aisle width',
  arrangement:'Table setting',shade:'Pendant',mullions:'Window bars',awning:'Awning',art:'Wall art',
  foliage:'Planting',rug:'Doormat',retail:'Retail wall',lettering:'Type',motif:'Motif',board:'Menu board',
  tileWidth:'Tile width',joint:'Grout width',tileAngle:'Floor angle',windowArc:'Window arch',
  edge:'Edge radius',corner:'Corner radius',bend:'Chair curve',thickness:'Top thickness',
  shelving:'Bar shelves',taskLight:'Shelf lighting',bulb:'Warmth',brightness:'Intensity',drop:'Pendant drop',diameter:'Shade width',
}
const pretty:Record<string,string>={
  counter:'Match bar',nero:'Black marble',wood:'House wood',trim:'Timber',metal:'Metal',
  opal:'Opal disk',guard:'Wire guard',gooseneck:'Gooseneck',
  brass:'Brass inlay',mosaic:'Tile mosaic',flatweave:'Woven runner',open:'Clear glass',shutters:'Wood shutters',etched:'Etched band',
  pottery:'Potter’s studio',minimal:'Minimal',coffee:'Roastery',library:'Library',bakery:'Bakehouse',bagels:'Bagel shop',frame:'Framed',petal:'Petal tile',checker:'Check',diamond:'Diagonal',fishscale:'Scallop',subway:'Subway tile',
  schoolhouse:'Schoolhouse',bell:'Bell shade',globe:'Opal globe',hairpin:'Hairpin',
  lamp:'Table lamp',card:'Table card',grid:'Fine grid',channel:'Channeled',type:'Lettering',script:'Handwritten',sans:'Sans serif',
  board:'Wood panel',line:'Keyline',grain:'Wheat',slats:'Letter rails',timber:'Timber',paint:'Painted',
  hexagon:'Hex mosaic',racetrack:'Racetrack',tapered:'Tapered',cane:'Woven cane',buttons:'Tufted',
}
const title=(s:string)=>pretty[s]??s[0].toUpperCase()+s.slice(1)
function unit(k:Measure){
  if(k==='tileAngle')return '°'
  if(k==='wallLight'||k==='taskLight'||k==='brightness'||k==='windowArc'||k==='bend'||k==='corner')return '%'
  return k==='bulb'?' K':' mm'
}
type Props={
  design:InteriorDesign;brand:string;fields:readonly Detail[];patch?:(Piece|null)
  edit:(key:Detail,value:string|number|undefined,merge?:boolean)=>void
}
function ColorChip({name,value,set,brand,reset}:{name:string;value:string;set:(s:string)=>void;brand:string;reset?:()=>void}){
  const [input,typed]=useState<string>()
  return <div className="paint-row">
    <label className="paint-sample" style={{backgroundColor:value}}>
      <input type="color" aria-label={name} value={value} onChange={e=>{typed(undefined);set(e.target.value)}}/>
    </label>
    <span>{name}</span>
    {reset&&<button aria-label={'Match house '+name} title="Use the house color" onClick={reset}><RotateCcw size={14}/></button>}
    <button aria-label={'Use brand ink for '+name} title="Use brand ink" className="brand-pick" onClick={()=>{typed(undefined);set(brand)}}>
      <Paintbrush size={15} strokeWidth={1.8}/>
    </button>
    <input aria-label={name+' hex code'} className="hex-code" spellCheck={false} maxLength={7} value={input??value}
      onFocus={e=>e.target.select()}
      onBlur={()=>typed(undefined)}
      onChange={e=>{
        const v=e.target.value.trim()
        typed(v)
        if(/^#?[a-f0-9]{6}$/i.test(v))set('#'+v.replace('#','').toLowerCase())
      }}
      onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
  </div>
}

export function Controls({design:d,fields,patch,edit,brand}:Props){
  const smallLamp=fields.includes('arrangement')&&fields.includes('shade')
  return <div className="design-fields">{fields.map(k=>{
    if(!visibleDetail(d,k))return null
    const name=k==='shade'&&smallLamp?'Lamp shade':
      k==='aisleTint'&&d.aisle==='flatweave'?'Runner color':k==='curtain'&&d.dressing==='etched'?'Etch tint':k==='privacy'&&d.dressing==='etched'?'Band height':labels[k],v=d[k]
    const reset=patch&&Object.hasOwn(patch,k)?()=>edit(k,undefined):undefined
    if(k in pigments)return <ColorChip key={k} name={name} value={d[k as ColorRole]} brand={brand} reset={reset}
      set={value=>edit(k,value,true)}/>
    if(k in dimensions){
      const prop=k as Measure
      const [min,max,step]=dimensions[prop]
      const measure=smallLamp&&k==='diameter'?readingDiameter(d.diameter,d.arrangement==='lamp'):v
      return <div key={k} className="measure">
        <label><span>{name}</span><output>{measure}{unit(prop)}</output>
          <input type="range" aria-label={name} aria-valuetext={measure+unit(prop)} min={min} max={max} step={step} value={v}
            onChange={e=>edit(k,Number(e.target.value),true)}/>
        </label>
        {reset&&<button title="Match room" aria-label={'Match house '+name} onClick={reset}><RotateCcw size={14}/></button>}
      </div>
    }
    return <div key={k} className="finish-row">
      <span>{name}</span>
      {reset&&<button title="Match room" aria-label={'Match house '+name} onClick={reset}><RotateCcw size={14}/></button>}
      <label><select aria-label={name} value={v} onChange={e=>edit(k,e.target.value)}>
        {choices[k as Choice].map(id=><option key={id} value={id}>{k==='dressing'&&id==='linen'?'Café curtains':title(id)}</option>)}
      </select><ChevronDown size={15}/></label>
    </div>
  })}</div>
}
export const fields={
  building:[
    ['Underfoot',['floor','tile','contrast','grout','tileWidth','joint','tileAngle']],
    ['At the entrance',['aisle','aisleWidth','aisleTint','rug']],
    ['Walls & millwork',['walls','wall','panels','overhead','ceiling','trim']],
    ['Windows',['dressing','privacy','curtain','windowArc','mullions','iron','awning']],
  ],
  bar:[
    ['Millwork',['worktop','counter','edge','facing','backsplash','panels','contrast','grout','tileWidth','joint']],
    ['Metal & glaze',['enamel','ceramic','metal','fittings','sheen']],
    ['Counter display',['shelving','taskLight','board','lettering','paper','ink','motif']],
  ],
  seating:[
    ['Tables',['table','tabletop','topTint','edging','corner','thickness','base','arrangement']],
    ['Seating',['chair','bend','textile','quilting','upholstery']],
    ['Woodwork',['timber','wood','trim','sheen','iron','metal']],
  ],
  lights:[
    ['Pendant lights',['shade','drop','diameter','bulb','brightness']],
    ['Wall & shelves',['sconce','wallLight','taskLight']],
    ['Fixtures',['fittings','metal','iron']],
  ],
  styling:[
    ['Around the room',['shelving','art','sconce','wallLight','retail','foliage','arrangement','rug','awning']],
    ['Printed matter',['board','lettering','motif','paper','ink','accent']],
    ['On the table',['ceramic','upholstery']],
  ],
  colors:[
    ['Architecture',['wall','ceiling','trim','panels','tile','contrast','grout']],
    ['Furniture & bar',['wood','topTint','upholstery','iron','metal','counter','enamel','ceramic']],
    ['Graphics',['paper','ink','accent']],
  ],
} as const satisfies Record<string,readonly (readonly [string,readonly Detail[]])[]>
export type FieldPage=keyof typeof fields
export function forPiece(id:string|null,hasLamp=false):Detail[]{
  const setting:Detail[]=hasLamp?['arrangement','shade','diameter','bulb','ceramic','accent']:['arrangement','ceramic','accent']
  switch(id){
    case 'plant':return ['ceramic','metal']
    case 'lamp':return ['shade','diameter','bulb','iron','metal']
    case 'shelf':return ['timber','wood','trim','metal','sheen']
    case 'stool':return ['tabletop','topTint','edging','corner','thickness','textile','upholstery','timber','wood','trim','metal','iron','sheen',...setting]
    case 'bench':case 'sofa':
      return ['table','tabletop','topTint','edging','base','corner','thickness','quilting','textile','upholstery','timber','wood','trim','metal','iron','sheen',...setting]
    default:return ['table','tabletop','topTint','edging','base','corner','thickness','chair','bend','textile','upholstery','timber','wood','trim','metal','iron','sheen',...setting]
  }
}
