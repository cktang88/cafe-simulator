import { coffeeTools } from './barCoffee.ts'
import { blendTools } from './barBlend.ts'
import { teaTools } from './barTea.ts'
import { matchaTools } from './barMatcha.ts'
import { Fixture } from './barGeometry.ts'
import { espressoMachine } from './barMachine.ts'
import type {StationName} from './barLayout'

const parts={espresso:[espressoMachine,coffeeTools],tea:[matchaTools,teaTools,blendTools]}
export function buildStation(id:StationName,level:number){
  const kit=new Fixture()
  for(const part of parts[id])part(kit,level)
  return kit.batches()
}
