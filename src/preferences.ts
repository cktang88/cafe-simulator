// Embedded previews and private windows may block access even on a read.
export function preference(key:string){
  try{return localStorage.getItem('cd.'+key)}catch{return null}
}
export function setPreference(key:string,value:string){
  try{localStorage.setItem('cd.'+key,value)}catch{/* Keep the live choice for this session. */}
}
export function volume(key:string,initial:number){
  const raw=preference(key),v=Number(raw)
  return raw!==null&&Number.isFinite(v)&&v>=0&&v<=1?v:initial
}
