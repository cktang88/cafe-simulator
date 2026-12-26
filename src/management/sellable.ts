import {available,freeQty,seats,type Game,type Product} from '../sim'

// The menu represents an additional walk-in. Reserve existing tickets and
// count packaging only when there is no option of serving the drink here.
export function listedPortions(g:Game,p:Product){
  const portions=available(g,p)
  if(!p.temp)return portions
  if(g.house?.service==='here'&&!seats(g))return 0
  return g.house?.service==='takeaway'||!seats(g)?Math.min(portions,freeQty(g,'cups')):portions
}
