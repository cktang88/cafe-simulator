import {oak} from './sim/design'
import {createGame,validateGame,type Game} from './sim'
export type Stage='identity'|'menu'|'play'
export type Save={game:Game,stage:Stage}
export const key='cafedays.state.v1'
export const fresh=():Save=>({game:createGame(Math.floor(Math.random()*4294967296)),stage:'identity'})
export function decodeSave(text:string):Save|null{
 try{
   if(text.length>4_000_000)return null
   const save=JSON.parse(text)
   const design=save?.game?.decor?.design
   // Early Studio saves predate independent task lighting and shelf displays.
   if(design&&typeof design==='object'&&!('shelving' in design)&&!('taskLight' in design)){
     design.shelving=oak.shelving
     design.taskLight=oak.taskLight
   }
   if(validateGame(save?.game)&&['identity','menu','play'].includes(save.stage))return save
 }catch{}
 return null
}
export function load():Save{
 try{return decodeSave(localStorage.getItem(key)??'')??fresh()}catch{return fresh()}
}
export function write(save:Save){
 try{localStorage.setItem(key,JSON.stringify(save));return true}catch{return false}
}
