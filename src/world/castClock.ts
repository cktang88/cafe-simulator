import {MINUTES_PER_SECOND} from '../sim/catalog'

// The simulation timer and the display timer are independent. Integrate
// motion continuously between 100 ms ticks. A slow renderer may deliver
// only part of that time, especially on a software GL implementation.
export function castClock(){
  let last=NaN,debt=0,elapsed=0
  return (minutes:number,dt:number,playing:boolean,speed?:number,rate=MINUTES_PER_SECOND)=>{
    const progress=(minutes-last)/rate
    last=minutes
    if(!playing||!dt){
      debt=elapsed=0
      return 0
    }
    // Isolated scene studies and old callers can supply a fixed clock. A
    // changing clock in a replay already includes the simulation multiplier.
    if(speed===undefined){
      return progress>0&&progress<1.6?progress:dt
    }
    const expected=dt*speed
    if(!Number.isFinite(progress)||progress<0||progress>3){
      debt=elapsed=0
      return expected
    }
    elapsed+=expected
    if(progress>0){
      debt=Math.max(0,debt+progress-elapsed)
      elapsed=0
    }
    // Keep one simulation tick in reserve to suppress jitter. Repay only
    // accumulated lag, with bounded substeps after an interrupted frame.
    const catchup=Math.min(.55,Math.max(0,debt-.13*speed))
    debt-=catchup
    return expected+catchup
  }
}
