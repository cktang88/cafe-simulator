import {pavementAt,walkDistance,walkingRoute} from './sidewalk'

// Distances are metres along the lane. Zero is the centre of the zebra.
// A driver who would otherwise stop in the middle of the intersection
// yields before entering the junction from the far side.
const lanes=[
  {axis:'x',sign: 1,line:-12.345,stop:3.98},
  {axis:'z',sign:-1,line: 12.63, stop:3.98},
  {axis:'x',sign:-1,line:-14.867,stop:10.64},
  {axis:'z',sign: 1,line:  9.484,stop:9.28},
] as const
type Lane=typeof lanes[number]

const stopping=2.83,starting=1.879
const startLine=-27,finishLine=27
export const carHalfLength=2.16
export const carHalfWidth=1.004
const crossing=carHalfLength+1.12

function occupied(lane:Lane,day:number,second:number,tracks:number){
  // Use all scheduled tracks, including a walker hidden behind a mullion
  // or waiting on a rig download. Observe both shoulders of the crossing.
  for(let i=0;i<tracks;i++){
    const walk=walkingRoute(day,second,i)
    if(walk.distance>walkDistance(walk.reverse))continue
    const {x,z}=pavementAt(walk.distance,walk.reverse)
    if(lane.axis==='x'
      ?Math.abs(x-6.58)<.913&&z>-16.69&&z< -10.54
      :Math.abs(z+9.79)<.913&&x>7.38&&x<14.75)return true
  }
  return false
}

// The forecast advances with the same clock as pedestrians. Evaluate once
// per car. Pausing, changing rooms or missing frames cannot drift the two
// tracks apart. Release only if the whole car can clear a usable gap.
function gap(lane:Lane,day:number,tracks:number,arrival:number,duration:number){
  let clear=arrival
  for(let t=arrival;t<clear+duration;t+=.16){
    if(occupied(lane,day,t,tracks))clear=t+.57
  }
  return clear
}

export function planTraffic(day:number,number:number,start:number,tracks:number,rain=false){
  const key=day*739+number*397
  const lane=lanes[(day+number+(number%8>=4?2:0))%lanes.length]
  const speed=(5.28+(key%67)*.023)*(rain?.814:1)
  const braking=speed/stopping
  const acceleration=speed/starting
  const brake=start+(-lane.stop-startLine)/speed-braking*.5
  const stop=brake+braking
  const arrival=start+(-crossing-startLine)/speed-.28
  const yields=gap(lane,day,tracks,arrival,2*crossing/speed+.73)>arrival
  let release=stop
  if(yields){
    function afterRest(d:number){
      return d<speed*acceleration*.5?Math.sqrt(2*d/starting):d/speed+.5*acceleration
    }
    const approach=Math.max(0,afterRest(lane.stop-crossing)-1.73)
    const passage=afterRest(lane.stop+crossing)-approach
    release=gap(lane,day,tracks,stop+.68+approach,passage+.48)-approach
  }
  const end=yields?release+(finishLine+lane.stop)/speed+.5*acceleration:start+(finishLine-startLine)/speed
  const next=end+12.66+(key%47)*.273
  return {lane,speed,start,brake,stop,release,end,next,number,day,yields,
    paint:(day+number*7+Math.floor(number/3))%5,acceleration}
}
type Plan=ReturnType<typeof planTraffic>

export function carAt(plan:Plan,second:number){
  const {start,end,lane,speed,brake,stop,release,acceleration}=plan
  if(second<start||second>end)return
  let distance=startLine+(second-start)*speed,pace=speed
  const braking=plan.yields&&second>=brake&&second<release
  if(plan.yields&&second>=brake){
    const before=Math.max(0,stop-second),after=Math.max(0,second-release)
    const power=Math.min(after,acceleration)
    pace=before*stopping+power*starting
    distance=-lane.stop-.5*stopping*before*before+.5*starting*power*power+speed*(after-power)
  }
  const x=lane.axis==='x'?6.58+lane.sign*distance:lane.line
  const z=lane.axis==='z'?-9.79+lane.sign*distance:lane.line
  const yaw=lane.axis==='x'?(lane.sign>0?0:Math.PI):-lane.sign*Math.PI*.5
  return {x,z,yaw,pace,braking,distance}
}

// At most one vehicle occupies the block. A gap between passes lets the
// pavement and passers-by come back into view during a long conversation.
export function traffic(tracks:number){
  let plan:Plan|undefined
  return (day:number,elapsed:number,rain:boolean)=>{
    if(!plan||plan.day!==day||plan.start>elapsed&&plan.number>0)plan=planTraffic(day,0,1.7+day%5*.83,tracks,rain)
    while(plan.next<=elapsed)plan=planTraffic(day,plan.number+1,plan.next,tracks,rain)
    if(elapsed>plan.end)return
    const where=carAt(plan,elapsed)
    return where?{...where,paint:plan.paint}:undefined
  }
}
