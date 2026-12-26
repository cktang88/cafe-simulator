import {strFromU8,strToU8,zlibSync,unzlibSync} from 'fflate'
import type {Game} from './sim/types'
import type {Save} from './state'

// A completed ledger is immutable. Every changed visit, including feedback
// at a table, carries today's day number. Pack the old records once each
// morning, then overlay just this shift's activity on each autosave.
// Everything remains in one atomic localStorage record. JSON exports use
// the ordinary full Game, and early saves need no archive.
const limit=24*1024*1024
type Block={length:number,data:string}
const mornings=new WeakMap<Game,{day:number,archive:Block}>()
function pack(g:Game):Block{
  const bytes=strToU8(JSON.stringify({history:g.history.slice(0,g.day-1),visits:g.visits}))
  return {length:bytes.length,data:btoa(strFromU8(zlibSync(bytes,{level:1}),true))}
}

export function localSave(save:Save){
  const g=save.game,day=g.day
  if(day<=14)return JSON.stringify(save)
  let morning=mornings.get(g)
  if(!morning||morning.day!==day){
    morning={day,archive:pack(g)}
    mornings.set(g,morning)
  }
  if(morning.archive.length>limit)return JSON.stringify(save)
  const visits:Game['visits']={}
  for(const name in g.visits)if(g.visits[name].day===day)visits[name]=g.visits[name]
  const game={...g,visits,history:g.history.slice(day-1)}
  return JSON.stringify({stage:save.stage,game,archive:morning.archive})
}

// fflate bounds output to the supplied buffer but leaves checking the zlib
// trailer to the caller. Verify its Adler-32 before accepting any record.
function intact(text:Uint8Array,data:Uint8Array){
  let a=1,b=0
  for(let i=0;i<text.length;){
    const end=Math.min(text.length,i+5552)
    while(i<end){a+=text[i++];b+=a}
    a%=65521;b%=65521
  }
  return 65536*b+a===new DataView(data.buffer,data.byteOffset,data.length).getUint32(data.length-4)
}

export function restoreArchive(save:Save & {archive?:Block}){
  const {archive,game}=save
  if(archive===undefined)return true
  const {length,data}=archive
  if(!Number.isInteger(length)||length<1||length>limit||typeof data!=='string'||
     !Array.isArray(game.history)||!game.visits||Array.isArray(game.visits)||typeof game.visits!=='object')return false
  const compressed=strToU8(atob(data),true)
  // One extra byte detects an understated length, even on truncated output.
  const bytes=unzlibSync(compressed,{out:new Uint8Array(length+1)})
  if(bytes.length!==length||!intact(bytes,compressed))return false
  const old=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
  if(!Array.isArray(old.history)||old.history.length!==game.day-1||
      !old.visits||Array.isArray(old.visits)||typeof old.visits!=='object'||
      !Object.values(game.visits).every(v=>v?.day===game.day))return false
  game.history=old.history.concat(game.history)
  // Preserve insertion order. It determines the seeded repeat-guest draw.
  game.visits={...old.visits,...game.visits}
  mornings.set(game,{day:game.day,archive})
  return true
}
