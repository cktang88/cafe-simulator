import type {Product} from './sim'
import type {evaluateTasting} from './sim/tasting'
import {prepReading} from './prepActions'

export type Tasting=NonNullable<ReturnType<typeof evaluateTasting>>

// Read the weakest measurement in context. Overshooting a tea infusion,
// a matcha whisk and the finish of a rosetta need different corrections.
export function tastingNote(p:Product,result:Tasting){
 const {step:s,actual,score}=result.weakest
 const low=actual<s.target
 const target=prepReading(s.target,s.unit)
 if(score===1){
   if(p.ingredients.tea)return 'The water and steep time suit these leaves.'
   if(p.ingredients.matcha)return 'Fine foam, even color. No powder at the bottom.'
   if(p.ingredients.beans||p.ingredients.decaf)return p.base==='filter'?
     'An even bloom and a steady pour. The cup should taste clear.':
     'A balanced shot with a clean finish. Keep this grind.'
   if(p.base==='smoothie')return 'Even texture, with no large pieces of fruit.'
   return 'All the measures are in range. Keep these proportions.'
 }
 switch(s.action){
   case 'brew':
     if(p.base==='filter')return low?'Give the grounds time to release gas. Bloom for '+target+'.':'Finish the bloom at '+target+' before the bed cools.'
     if(p.ingredients.tea)return low?'Light and thin. Steep for '+target+' to draw out more flavor.':'A drying finish. Lift the leaves at '+target+' to soften it.'
     return low?'A sharp shot. Let it run closer to '+target+'.':'A bitter finish. Cut the shot at '+target+'.'
   case 'dose':
     if(s.unit==='°C')return low?'The leaves need hotter water. Aim for '+target+'.':'Let the water cool to '+target+' for a softer cup.'
     return (low?'A light measure. Increase to ':'A heavy measure. Reduce to ')+target+'.'
   case 'steam':return low?'Steam a little longer for a warm cup. Stop at '+target+'.':'Hot milk loses sweetness. Stop steaming at '+target+'.'
   case 'whisk':return low?'A few clumps. Keep whisking to '+target+'.':'Stop at '+target+' while the foam is fine.'
   case 'blend':return low?'Still a little coarse. Blend for '+target+'.':'Long blends warm the drink. Stop at '+target+'.'
   case 'pour':return (low?'The pour ran short. Bring it to ':'A heavy pour. Cut it at ')+target+'.'
   case 'finish':
     if(s.unit==='g')return low?'Add ice up to '+target+' for a colder drink.':'Too much ice. Stop at '+target+' to leave more room.'
     if(s.unit==='ml')return 'Stop at '+target+' to keep the fill consistent.'
     return low?'Let the foam spread a little longer before finishing.':'Finish the pour sooner for a more centered pattern.'
   default:return s.hint
 }
}
