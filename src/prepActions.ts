import {housePour} from './sim/pours'
import type {PrepCue} from './audio'
import type {Order,Product} from './sim'
import type {Step} from './sim/preparation'

// Keep the visible command, station label and sound tied to the operation.
// A "dose" step can be ground coffee, dry powder, citrus, or liquid.
const commands:Record<PrepCue,[string,string]>={
  grind:['Grind','Stop grinding'],
  sift:['Sift','Stop sifting'],
  heat:['Heat','Set temperature'],
  press:['Press','Release press'],
  shot:['Brew','Stop shot'],
  steep:['Steep','Lift infuser'],
  pour:['Pour','Stop pouring'],
  whisk:['Whisk','Stop whisking'],
  steam:['Steam','Stop steaming'],
  blend:['Blend','Stop blending'],
  ice:['Ice','Stop scooping'],
  pack:['Pack','Seal wrap'],
  plate:['Plate','Set on plate'],
}

function cue(p:Product,order:Pick<Order,'takeaway'>,s:Step):PrepCue{
  if(!p.temp)return p.category==='bakery'&&!order.takeaway?'plate':'pack'
  switch(s.action){
    case 'dose':
      if(p.ingredients.beans||p.ingredients.decaf)return 'grind'
      if(p.base.startsWith('matcha'))return 'sift'
      if(p.base==='lemonade')return 'press'
      return p.ingredients.tea?'heat':'pour'
    case 'brew':return p.base==='filter'?'pour':p.ingredients.tea?'steep':'shot'
    case 'finish':return s.unit==='g'?'ice':'pour'
    default:return s.action
  }
}

export function prepCommand(p:Product,order:Pick<Order,'takeaway'>,s:Step){
  const kind=cue(p,order,s)
  const [stage,action]=commands[kind]
  const mark=housePour(p)
  if(s.action==='finish'&&mark&&mark!=='plain')return {kind,stage:'Art',action:'Draw through'}
  if(kind==='pack'&&p.category==='bakery')return {kind,stage,action:'Fold bag'}
  if(kind==='pour'&&s.action==='brew')return {kind,stage:'Bloom',action:'End bloom'}
  return {kind,stage,action}
}

export const prepDigits=(n:number,unit:string)=>unit==='g'?n.toFixed(1):Math.round(n).toString()
export const prepReading=(n:number,unit:string)=>prepDigits(n,unit)+(['°C','%'].includes(unit)?'':' ')+unit
