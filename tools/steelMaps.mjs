// Drop the last diffuse level and reduce each of the remaining levels by
// two in linear light. This keeps the original GGX roughness progression
// for polished metal while taking a quarter of the texture memory.
export function compactMaps(bytes){
  if(bytes.length!==1047552)throw Error('Missing source cubemap')
  const out=Buffer.alloc(261120)
  let start=0,q=0
  const factors=Array.from({length:256},(_,e)=>2**(e-127)/255)
  for(let face=0;face<12;face++)for(let w=128;w>=8;w>>=1){
    if(w>8)for(let y=0;y<w;y+=2)for(let x=0;x<w;x+=2){
      const offset=start+(x+w*y)*4
      let r=0,g=0,b=0
      for(let k=0;k<4;k++){
        const p=offset+((k&1)+(k>>1)*w)*4
        const factor=.25*factors[bytes[p+3]]
        r+=bytes[p]*factor
        g+=bytes[p+1]*factor
        b+=bytes[p+2]*factor
      }
      const exponent=Math.ceil(Math.log2(Math.max(r,g,b,.00012)))
      const scale=255/2**exponent
      out[q++]=Math.round(r*scale)
      out[q++]=Math.round(g*scale)
      out[q++]=Math.round(b*scale)
      out[q++]=exponent+127
    }
    start+=w*w*4
  }
  if(start!==bytes.length||q!==out.length)throw Error('Invalid mip count')
  return out
}
