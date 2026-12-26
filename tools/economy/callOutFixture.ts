import {createGame,hire,MINUTES_PER_SECOND,nextDay,openDay,tick,type Game} from '../../src/sim'
import {sickCall} from '../../src/sim/callOut'
import {triggerIncident} from '../../src/sim/events'

// Build a real fourth morning and wait for a quiet handoff. Pin only
// the incident roll so menu, dialogue and party changes can't move this
// test to a different event or make it wait weeks for a sick call.
export function callOutFixture():Game{
  const g=createGame(91)
  hire(g,'jo')
  while(g.day<4){
    if(openDay(g))throw Error('The test shop could not open.')
    g.nextIncident=1441
    tick(g,1200)
    if(nextDay(g))throw Error('The test shop did not close.')
  }
  if(openDay(g))throw Error('The test shop could not open.')
  g.nextIncident=1441
  tick(g,140/MINUTES_PER_SECOND)
  for(let i=0;i<75&&g.orders.length;i++)tick(g,1/MINUTES_PER_SECOND)
  if(g.orders.length||!sickCall(g))throw Error('No free handoff in the test shop.')
  const events=g.recentIncidents
  g.nextIncident=g.time
  for(let i=0;i<120;i++){
    triggerIncident(g)
    if(g.event?.id==='sick')return g
    g.recentIncidents=events
    g.event=null
  }
  throw Error('No sick call in the available incidents.')
}
