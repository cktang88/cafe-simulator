import {recordings} from './callIndex'
import type {Order} from './sim/types'

const lines=new Map(recordings.map(([name,at,ms],i)=>[name,{
  file:'call-'+String(Math.floor(i/16)).padStart(2,'0'),at:at/1000,length:ms/1000,
}]))
type Segment=NonNullable<ReturnType<typeof lines.get>>
type Voice={context:AudioContext;bus:GainNode;gain:number;pan:number;cutoff:number}
type Call={id:string;segments:Segment[];when:number;stillReady?:()=>boolean}

export function pickupLine(customer:string){
  const [name,initial]=customer.split(' ')
  const first=lines.get(name)
  if(!first)return []
  const letter=initial&&lines.get(initial.replace('.',''))
  return letter?[first,letter]:[first]
}

// A single barista calls the pass. Fetch ahead during prep, keep the most
// recent voices decoded and let the chime and dishes play independently.
export function makeCalls(voice:()=>Voice|undefined){
  const loaded=new Map<string,Promise<AudioBuffer>>()
  const queue:Call[]=[]
  let current:Call|undefined,playing:AudioBufferSourceNode|undefined,level:GainNode|undefined
  function load(ctx:AudioContext,segment:Segment){
    const {file}=segment
    let record=loaded.get(file)
    if(!record){
      record=fetch(import.meta.env.BASE_URL+'audio/counter/'+file+'.mp3').then(r=>{
        if(!r.ok)throw Error('Pickup audio unavailable')
        return r.arrayBuffer()
      }).then(b=>ctx.decodeAudioData(b))
      void record.catch(()=>{if(loaded.get(file)===record)loaded.delete(file)})
    }
    loaded.delete(file)
    loaded.set(file,record)
    if(loaded.size>5)loaded.delete(loaded.keys().next().value!)
    return record
  }
  function stop(){
    queue.length=0
    current=undefined
    if(playing&&level){
      const t=playing.context.currentTime
      level.gain.setTargetAtTime(0,t,.008)
      playing.stop(t+.035)
    }
    playing=level=undefined
  }
  async function pump(){
    if(current)return
    while(queue.length){
      const call=queue.shift()!
      if(call.stillReady&&!call.stillReady()||performance.now()-call.when>5500)continue
      const mix=voice()
      if(!mix){stop();return}
      current=call
      const ctx=mix.context
      try{
        const buffers=await Promise.all(call.segments.map(s=>load(ctx,s)))
        if(call!==current)return
        if(!voice()){stop();return}
        if(performance.now()-call.when>5500){current=undefined;continue}
        for(const [i,buffer] of buffers.entries()){
          const {at,length}=call.segments[i]
          const node=ctx.createBufferSource(),gain=ctx.createGain()
          playing=node
          level=gain
          node.buffer=buffer
          gain.gain.value=mix.gain
          node.connect(gain)
          if(ctx.createStereoPanner){
            const pan=ctx.createStereoPanner()
            pan.pan.value=mix.pan
            const tone=ctx.createBiquadFilter()
            tone.frequency.value=Math.min(ctx.sampleRate*.45,mix.cutoff)
            tone.Q.value=-2.8
            gain.connect(tone).connect(pan).connect(mix.bus)
          }else gain.connect(mix.bus)
          await new Promise<void>(done=>{
            node.onended=()=>{node.disconnect();gain.disconnect();done()}
            node.start(ctx.currentTime+(i?0:.055),at,length)
          })
          if(call!==current)return
        }
      }catch{/* A missing recording cannot prevent a handoff or the next call. */}
      if(call!==current)return
      current=undefined
      playing=level=undefined
    }
  }
  return {
    stop,
    warm(orders:Order[]){
      const mix=voice()
      if(!mix)return
      for(const o of orders)if(o.status==='making'){
        for(const s of pickupLine(o.customer))void load(mix.context,s)
      }
    },
    announce(o:Order,stillReady?:()=>boolean){
      const segments=pickupLine(o.customer)
      if(!segments.length||!voice())return
      const when=performance.now()
      if(queue.some(c=>c.id===o.id)||current?.id===o.id&&when-current.when<850)return
      queue.push({id:o.id,segments,when,stillReady})
      void pump()
    },
  }
}
