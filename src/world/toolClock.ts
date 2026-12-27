// Simulation updates arrive every 100 ms. Advance only the visual
// phase of an already booked tool between updates. The service ledger
// decides when each machine turns on and when a pair of hands is free.
export function toolClock(){
  let stamp=NaN,sample=NaN,since=0,advance=0
  return (minutes:number,dt:number,playing:boolean,speed:number|undefined,rate:number)=>{
    if(stamp!==minutes||speed===undefined&&playing){
      const reset=minutes<stamp||!playing||speed===undefined||!Number.isFinite(sample)
      sample=reset?minutes:Math.max(minutes,sample)
      stamp=minutes
      since=advance=0
    }else if(playing&&dt>0&&speed!==undefined){
      const elapsed=Math.min(.098-since,dt)
      since+=elapsed
      advance+=elapsed*speed*rate
      sample=Math.max(sample,stamp+advance)
    }
    return sample
  }
}
