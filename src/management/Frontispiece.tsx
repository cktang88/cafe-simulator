import {useId} from 'react'
import type {Game} from '../sim'
import {resolveDesign} from '../sim/design'
import {marks} from '../Art'

// Copperplate on the flyleaf of the shop ledger. The fanlights, shade,
// joinery, name and seal follow the storefront the player is actually running.
export function Frontispiece({game:g}:{game:Game}){
 const d=resolveDesign(g.decor.theme,g.decor.design)
 const id=useId()
 const Mark=marks[g.brand.logo as keyof typeof marks]??marks.cup
 const paper=d.paper
 const n=d.mullions==='grid'?6:d.mullions==='classic'?4:2
 return <svg className="imprint" viewBox="0 0 423 266" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round">
  <defs>
   <pattern id={id} patternUnits="userSpaceOnUse" width="4" height="5" patternTransform="rotate(35)">
     <path d="M1 0V5" strokeWidth=".7"/>
   </pattern>
  </defs>
  <path d="M29 222H395M69 228H203m55 0h104M40 225H59M5 222H20m382 0h14M22 233h96m158 3h116" strokeWidth=".85"/>
  <path d="M47 215H380V51H47zM37 41h353v6H37zM44 48h338v4H44zM55 55H374v24H55zm-11 26h339v5H44zM43 216h341v5H43z" strokeWidth="1.65"/>
  <path fill={'url(#'+id+')'} d="M58 60h58v14H58zm249 0h63v14h-63zM49 87H380v22H49zM49 190h328v23H49z" opacity=".7"/>
  <text x="212" y="73" textAnchor="middle" fontFamily="var(--display)" fontWeight="700" fontSize={Math.min(19,307/g.brand.name.length)} stroke="none" fill="currentColor" letterSpacing=".75">{g.brand.name.toUpperCase()}</text>
  {[58,180,262].map((x,i)=>{
    const door=i===1,w=door?64:108,arc=(door?18:27)*d.windowArc/100,top=89+arc
    const path='M0 218 V'+top+' q0 '+(-arc-2)+' '+w/2+' '+(-arc-2)+' q'+w/2+' 0 '+w/2+' '+(arc+2)+' V218Z'
    return <g transform={'translate('+x+' 0)'} key={x}>
      <path fill={paper} d={path} strokeWidth="2.1"/>
      <path d={'M4 217 V'+(top+1)+' q0 '+(-arc+2)+' '+(w/2-4)+' '+(-arc+2)+' q'+(w/2-4)+' 0 '+(w/2-4)+' '+(arc-2)+' V217'}/>
      <path fill={'url(#'+id+')'} d={'M5 '+(top+4)+'h'+(w-10)+'v12H5zM6 211v-25h'+(w-12)+'v25z'} opacity=".4"/>
      <path d={'M2 '+(top+2)+' H'+(w-2)+'M3 139H'+(w-6)+'M0 185H'+w+'M6 188H'+(w-6)+'V213H6z'}/>
      {Array.from({length:(door?2:n)-1},(_,k)=><path key={k} d={'M'+w*(k+1)/(door?2:n)+' '+(top+2)+'V185'}/>)}
      {door?<><Mark x={18} y={150} width="27" height="27" stroke="currentColor"/><path d="M5 160h6v13h-6m20 35h14M0 217h64" strokeWidth="2"/></>:<>
        <path d="M6 181h95m-92-5h20v5H9zm4 0v-5h10v5m40 5v-11q15-24 31 0v11m-27-5h23M79 160v-4M41 112v25m-8 5 8-6 8 6z" fill={paper}/>
        {[0,1,2].map(k=><path key={k} strokeWidth=".7" opacity=".56" d={'M'+(46+k*4)+' 149l-12 14m'+(-8+k)+' 5-4 5'}/>)}
      </>}
    </g>
  })}
  {[49,169,249,372].map(x=><path key={x} d={'M'+x+' 89h6v125h-6zM'+(x-1)+' 178h8m-7 2h7'} fill={paper}/>)}
  {d.awning!=='none'&&<g>
    <path d="M45 87h335l10 20H34z" fill={paper}/>
    {Array.from({length:22},(_,k)=>{
      const x=34+16.18*k,x1=45+15.22*k
      return <path key={k} d={'M'+x1+' 87h15.22L'+(x+16.18)+' 107v4q-8 10-16.18 0V107Z'}
        fill={d.awning==='stripe'&&k%2?'url(#'+id+')':paper}/>
    })}
    <path d="M35 107H389"/>
  </g>}
  <path d="M308 221l13-35h25l-2 35m-7 0 11-35 11 35m-37-28 20 1-7 20h-20z" fill={paper}/>
  <path d="M323 198h13m-14 3h12m-12 4h11m-13 4h9"/>
  {[26,390].map((x,p)=><g key={p} transform={'translate('+x+' 0)'} fill={paper}>
    <path d="M-12 185h27l-5 35H-6zm-2-5h31v6h-31z"/>
    {d.foliage!=='none'&&Array.from({length:12},(_,j)=><path key={j} d={'M3 181q-8-17 0-'+(34+(j*13)%30)+' Q12 164 3 181'} transform={'rotate('+(-54+j*10)+' 3 181)'}/>)}
  </g>)}
 </svg>
}
