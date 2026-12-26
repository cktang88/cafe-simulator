// Pen-and-wash stamps on the supplier's order book. The five types match
// the sacks, canisters, nesting cups, chilled cases and produce in the shop.
const palette:Record<string,string>={
  beans:'#b8783e',decaf:'#c79860',cocoa:'#95613c',flour:'#e5c492',sugar:'#eee6d2',
  breadMix:'#dab274',sesame:'#bf8847',chips:'#8e5936',nuts:'#ad7343',matcha:'#83a15b',tea:'#5b7862',
  milk:'#668997',oat:'#bc883b',cream:'#b26341',cups:'#aa7139',
  cold:'#6a4329',chai:'#b07945',tonic:'#a7b3a0',syrup:'#b26928',lemon:'#deb448',
  berries:'#ad4842',butter:'#e7bd52',egg:'#bc7542',
}
export function SupplyArt({id}:{id:string}){
  const wash=palette[id]
  const paper='#fff4da'
  return <svg className="supply-art" aria-hidden="true" viewBox="0 0 54 54"
    fill={wash} stroke="#533b27" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="28" cy="47" rx="19" ry="2.5" fill="#67361e" opacity=".16" stroke="none"/>
    {['beans','decaf','flour','sugar','breadMix','sesame'].includes(id)?<g transform="rotate(-3 27 27)">
      <path d="M15 9h24l3 15-1 12 2 9q-13 5-31 0l2-13-2-8Z"/>
      <path d="m36 10 1 10-1 18 5 7-8 2V9" fill="#533018" opacity=".32"/>
      <path d="M14 6h26v6H14z"/>
      <path d="M20 6v5m2-5v5m2-5v5m2-5v5m2-5v5m2-5v5m2-5v5m-17 25 2-6m20 10-3-4" opacity=".44" fill="none"/>
      <path d="M17 19h15v18H17z" fill={paper}/>
      {id==='sesame'?<g fill="#744a23" strokeWidth=".6">
        <ellipse cx="22" cy="25" rx="1.4" ry="2.6" transform="rotate(28 22 25)"/>
        <ellipse cx="27" cy="24" rx="1.4" ry="2.6" transform="rotate(-20 27 24)" fill={wash}/>
        <ellipse cx="25" cy="30" rx="1.5" ry="2.7" transform="rotate(67 25 30)"/>
      </g>:id==='beans'||id==='decaf'?<g transform="rotate(29 24 26)">
        <ellipse cx="24" cy="26" rx="4" ry="5.3" fill="#684229"/>
        <path d="M24 21q-2 3 0 5t0 5" stroke={paper}/>
      </g>:<path d="M24 31V21m-3 2 3 3 3-3m-6 4 3 3 3-3" fill="none"/>}
      <path d="M20 34h9"/>
    </g>:['matcha','tea','chips','cocoa','nuts'].includes(id)?<g>
      <path d="M12 14v28c0 7 30 7 30 0V14Z"/>
      <path d="M35 16v29l6-2V16" fill="#391e10" stroke="none" opacity=".27"/>
      <path d="M16 19v20m2-18v16" stroke={paper} opacity=".65"/>
      <path d="M11 10v6c0 6 32 6 32 0v-6Z" fill="#b29b72"/>
      <ellipse cx="27" cy="10" rx="16" ry="4" fill="#e1cba0"/>
      <path d="M16 10q9-4 22 0" fill="none" opacity=".42"/>
      <circle cx="26" cy="31" r="8" fill={paper}/>
      {id==='tea'||id==='matcha'?<path d="M23 34q-3-6 7-7-1 8-7 7m0 0 4-4"/>:
        <path d="M21 31l4-4 5 3-5 5Z"/>}
      <path d="M13 41q9 5 27 1" opacity=".45" fill="none"/>
    </g>:['milk','oat','cream'].includes(id)?<g>
      <path d="M17 5h20v6l6 9v25l-12 3-21-3V19l7-8Z" fill={paper}/>
      <path d="M10 19l7-8h20l-6 10Zm0 0 21 2v27l-21-3Z" fill={id==='milk'?paper:wash}/>
      <path d="M31 21l12-1v25l-12 3Z" opacity=".67"/>
      <path d="M17 6h20v5H17zm-7 33 21 2v6l-21-2Z"/>
      <path d="M14 28q6-6 13 0v7l-13-1Z" fill={id==='milk'?wash:paper}/>
      <path d="M35 24l5-1m-5 4 5-1m-5 4 5-1m-5 10 5-1m-5 4 5-1" strokeWidth="1"/>
    </g>:id==='egg'?<g>
      {[0,1,2].map(n=><ellipse key={n} cx={14+13*n} cy={21-n%2*4} rx="7.5" ry="10" fill={n===1?'#f2c38e':wash}/>)}
      <path d="M4 25h45l-4 17H9Z" fill="#8fa18a"/>
      <path d="M5 29h43M18 29l2 12m12 0 3-12m-24 3 1 6m11-6 1 6m14-6-1 6" fill="none"/>
      <path d="M11 20q0-4 3-5m9 1q0-4 3-5m10 9q0-4 3-5" stroke={paper} fill="none"/>
    </g>:id==='butter'?<g>
      <path d="M5 20 35 13l14 7v17l-30 6-14-8Z"/>
      <path d="M5 20l14 7 30-7-14-7Z" fill={paper}/>
      <path d="M5 20l14 7v16L5 35Zm14 7h-7l-7 8m14 8-7-16" fill="#d9ab4d"/>
      <path d="m25 25 17-4v16l-17 4Z" fill={paper}/>
      <path d="m28 31 11-3m-10 6 8-2"/>
    </g>:id==='berries'?<g>
      {[0,1,2,3,4,5].map(i=><g key={i} transform={'translate('+(i<3?14+i*12:13+(i%3)*14)+' '+(i<3?17:28)+')'}>
        <path d="M0-7q-14 1 0 15 14-14 0-15"/>
        <path d="m-5-8 4 1L2-11v4l4 1-6 2Z" fill="#667b41"/>
        <path d="M-3-3v2m3 3v1m2-6v1" stroke={paper} strokeWidth=".9"/>
      </g>)}
      <path d="M6 33h42l-5 11H11Z" fill="#b98a54"/>
      <path d="M8 36h37m-30 2v3m4-3v3m15-3v3m4-3v3"/>
    </g>:id==='cups'?<g>
      <path d="M13 18h28l-4 28H17Z" fill={paper}/>
      {[0,1,2,3,4].map(i=><rect key={i} x="11" y={5+i*4} width="32" height="4" rx="1" fill={paper}/>)}
      <path d="M14 28h26l-1 11H15Z"/><circle cx="27" cy="33" r="4" fill={paper}/>
    </g>:<g>
      <path d="M22 8h10v10q6 2 7 8v18c0 5-24 5-24 0V26q1-6 7-8Z"/>
      <path d="M28 23q6 2 6 8v14q4-1 4-2V27q-1-5-6-6" fill="#50341e" opacity=".24"/>
      <path d="M18 26q0-4 6-7V12m-6 29v2" fill="none" stroke={paper}/>
      <path d="M15 28q12 3 24 0v11q-12 3-24 0Z" fill={paper}/>
      <path d="M21 5h12v5H21Z" fill="#877552"/>
      <path d="M21 33h12m-10 3h8"/>
      {id==='syrup'&&<path d="M27 5V2h12l3 2" fill="none" strokeWidth="2.5"/>}
    </g>}
  </svg>
}
