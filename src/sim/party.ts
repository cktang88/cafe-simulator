import {preferenceRoll} from './common'
import type {Game,Guest} from './types'

type Party=Pick<Guest,'portrait'|'companions'>
const portraits=16
// A guest who has left the ledger can still be picking up a drink or
// walking down the aisle. Keep a short, bounded history in simulation
// minutes so a reload, fast forward or a slow frame all give the same result.
const walkOut=16

// First visits remember the last hour, but the same model can still be
// needed sooner for a regular. The save keeps one time per model.
export const portraitMemory=60

export function departing(g:Game,q:Party){
  const leaving=[q.portrait,...(q.companions??[])]
  const recent=(g.departures??[]).filter(d=>d.at>g.time-portraitMemory&&!leaving.includes(d.portrait))
  g.departures=[...recent,...leaving.map(portrait=>({portrait,at:g.time}))]
}

// Lower is better. Prefer a fresh face, then the least recent departure.
// Reusing a model at a distant table beats having twins in line together.
export function facePriority(g:Game,minutes=walkOut){
  const rank=new Array<number>(portraits).fill(0)
  for(const {portrait,at} of g.departures??[])rank[portrait]=Math.max(0,1-(g.time-at)/minutes)
  for(const q of [...g.guests,...g.orders]){
    rank[q.portrait]='items' in q?3:2
    for(const id of q.companions??[])rank[id]=Math.max(rank[id],2)
  }
  for(const p of g.walkIns??[])rank[p.portrait]=Math.max(3,rank[p.portrait])
  return rank
}

// Pick a face in a stable order for each friend. The counter and walk-ins
// take priority over event hosts, who have no assigned portrait.
function chooseFace(rank:number[],start:number){
  let choice=start
  for(let i=1;i<portraits;i++){
    const id=(start+i)%portraits
    if(rank[id]<rank[choice])choice=id
  }
  return choice
}

export function hostPortrait(g:Game,approaching?:number){
  const rank=facePriority(g)
  if(approaching!==undefined)rank[approaching]=Infinity
  return chooseFace(rank,9)
}

// The lead has a permanent portrait. Pick each friend once at booking,
// independently of the game RNG. Friends retain their chair order when the
// order is served, when the game is saved, and when the room is rebuilt.
export function assignCompanions(g:Game,q:Pick<Guest,'party'|'customer'|'portrait'|'companions'>,approaching?:number){
  if(q.party===1||q.companions)return
  const rank=facePriority(g)
  if(approaching!==undefined)rank[approaching]=Infinity
  rank[q.portrait]=Infinity
  q.companions=[]
  for(let member=1;member<q.party;member++){
    const start=Math.floor(preferenceRoll(q.customer,751+member)*portraits)
    const choice=chooseFace(rank,start)
    rank[choice]=Infinity
    q.companions.push(choice)
  }
}
