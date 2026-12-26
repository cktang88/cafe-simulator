import {createGame,validateGame,type Game} from './sim'
export type Stage='identity'|'menu'|'play'
export type Save={game:Game,stage:Stage}
export const key='cafedays.state.v1'
export const fresh=():Save=>({game:createGame(Math.floor(Math.random()*4294967296)),stage:'identity'})
export function load():Save{
 try{
   const save=JSON.parse(localStorage.getItem(key)||'null')
   if(validateGame(save?.game)&&['identity','menu','play'].includes(save.stage))return save
 }catch{}
 return fresh()
}
export function write(save:Save){
 try{localStorage.setItem(key,JSON.stringify(save));return true}catch{return false}
}
