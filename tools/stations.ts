import {makeBar,makeTea} from '../src/world/bar.ts'
import {stationFile} from '../src/world/barLayout.ts'

export function* stations(filter?:string) {
  for(const [kind,make,levels,halfWidth,halfDepth] of [
    ['espresso',makeBar,[0,1,2],1.42,.38],
    ['tea',makeTea,[0,1,2],1.4,.35],
  ] as const){
    for(const level of levels){
      const id=stationFile(kind,level)
      if(!filter||filter===kind||filter===id)
        yield {kind,id,level,halfWidth,halfDepth,station:make(level)}
    }
  }
}
