import { coffeeTools } from './barCoffee.ts'
import { blendTools } from './barBlend.ts'
import { teaTools } from './barTea.ts'
import { matchaTools } from './barMatcha.ts'
import { Fixture } from './barGeometry.ts'
import { espressoMachine } from './barMachine.ts'
import { applyAO } from './backAO.ts'

export { espressoSpout, espressoTrayY } from './barMachine.ts'

function assemble(kit: Fixture, name:string, file:string) {
  const group = kit.finish(name)
  if (typeof window !== 'undefined' && import.meta.env?.BASE_URL)
    void applyAO(group,'bar/'+file+'.ao').catch(()=>false)
  return group
}

export function makeBar() {
  const kit = new Fixture()
  espressoMachine(kit)
  coffeeTools(kit)
  return assemble(kit,'Espresso bar','espresso')
}

export function makeTea() {
  const kit = new Fixture()
  matchaTools(kit)
  teaTools(kit)
  blendTools(kit)
  return assemble(kit,'Tea station','tea')
}
