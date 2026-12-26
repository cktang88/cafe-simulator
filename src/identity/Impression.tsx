import type {Impression} from './print'

export function Plate({layers}:{layers:Impression[]}) {
  return <g fill="currentColor" stroke="none" strokeLinecap="round" strokeLinejoin="round" textAnchor="middle" letterSpacing="0">
    {layers.map((p,i)=>{
      const move='translate('+p.x+' '+p.y+')'
      if('d' in p)return <path key={i} transform={move+' scale('+p.scale+')'} d={p.d} fillRule="evenodd"
        fill={p.stroke?'none':'currentColor'} stroke={p.stroke?'currentColor':'none'} strokeWidth={p.stroke}/>
      return <text key={i} transform={move+' rotate('+p.angle*180/Math.PI+') scale('+p.scale+' 1)'}
        fontFamily={p.family} fontSize={p.size} fontWeight={p.weight} unicodeBidi="plaintext">{p.text}</text>
    })}
  </g>
}
