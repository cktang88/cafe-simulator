import { canSpend, cents, log, money, planningOnly, spend } from './common'
import type { EquipmentSpec, Game, Product, Result, Station } from './types'

// Speeds are fractional reductions in the relevant preparation time. An
// upgrade starts with a fresh machine and reduces future wear per use.
export const equipmentCatalog: EquipmentSpec[] = [
  {
    id:'espresso', name:'Coffee bar', description:'Coffee drinks, except cold brew.',
    serviceCost:28, wear:.5,
    levels:[
      {name:'Single group', cost:0, speed:0},
      {name:'Heat exchanger', cost:490, speed:.15},
      {name:'Dual boiler', cost:980, speed:.3},
    ],
  },
  {
    id:'prep', name:'Drink station', description:'Matcha, tea, cold brew and other drinks.',
    serviceCost:22, wear:.45,
    levels:[
      {name:'Hand tools', cost:0, speed:0},
      {name:'Chilled prep rail', cost:320, speed:.15},
      {name:'Integrated drink bar', cost:740, speed:.3},
    ],
  },
  {
    id:'oven', name:'Bakery oven', description:'Faster baking and two more trays per upgrade.',
    serviceCost:32, wear:2.5,
    levels:[
      {name:'Four-tray oven', cost:0, speed:0},
      {name:'Convection oven', cost:440, speed:.15},
      {name:'Double deck oven', cost:830, speed:.3},
    ],
  },
]

export function makeEquipment(): Game['equipment'] {
  return {
    espresso:{level:0,condition:100},
    prep:{level:0,condition:100},
    oven:{level:0,condition:100},
  }
}

export function drinkStation(p: Pick<Product,'base'|'category'>): Exclude<Station,'oven'> {
  return p.category === 'coffee' && p.base !== 'cold-brew' ? 'espresso' : 'prep'
}

// The catalogue, active bookings and physical machines all use the
// same limits. Level zero is the equipment supplied with the lease.
export const capacity={
  groups:(level:number)=>1+level,
  wands:(level:number)=>Math.min(2,1+level),
  infusions:(level:number)=>3+level,
  mixing:(level:number)=>1+level,
  trays:(level:number)=>4+level*2,
}
export function ovenCapacity(g: Game): number {
  return capacity.trays(g.equipment.oven.level)
}

export function timeFactor(g: Game, id: Station): number {
  const {level, condition} = g.equipment[id]
  const upgrade = equipmentCatalog.find(s => s.id === id)!.levels[level]
  const wear = Math.max(0, 50-condition) * .008
  return (1 - upgrade.speed) * (1 + wear)
}

export function useEquipment(g: Game, id: Station, qty: number): void {
  const spec = equipmentCatalog.find(s => s.id === id)!
  const unit = g.equipment[id]
  const wasGood = unit.condition >= 50
  const loss = spec.wear * qty * (1 - .15 * unit.level)
  unit.condition = Math.max(0, cents(unit.condition - loss))
  if (wasGood && unit.condition < 50) log(g, `${spec.name} is slowing down. Service restores full speed.`)
}

export function upgradeEquipment(g: Game, id: Station): Result {
  const phaseError = planningOnly(g)
  if (phaseError) return phaseError
  const spec = equipmentCatalog.find(s => s.id === id)
  if (!spec) return 'Choose an equipment station.'
  const unit = g.equipment[id]
  const next = spec.levels[unit.level + 1]
  if (!next) return 'This station is fully upgraded.'
  const error = canSpend(g,next.cost)
  if (error) return error
  spend(g,'improvements',next.cost)
  unit.level++
  unit.condition = 100
  log(g, `${next.name} installed at the ${spec.name.toLowerCase()}.`)
  return null
}

export function serviceEquipment(g: Game, id: Station): Result {
  const spec = equipmentCatalog.find(s => s.id === id)
  if (!spec) return 'Choose an equipment station.'
  const unit = g.equipment[id]
  if (unit.condition === 100) return 'This station is in perfect condition.'
  const error = canSpend(g,spec.serviceCost)
  if (error) return error
  spend(g,'other',spec.serviceCost)
  unit.condition = 100
  log(g, `${spec.name} serviced for ${money(spec.serviceCost)}.`)
  return null
}

export function setAutoService(g: Game, enabled: boolean): Result {
  const error = canSpend(g)
  if (error) return error
  g.autoService = enabled
  return null
}

export function maintainEquipment(g: Game): void {
  if (!g.autoService) return
  for (const {id,name} of equipmentCatalog) {
    if (g.equipment[id].condition <= 35 && serviceEquipment(g,id)) {
      log(g, `Not enough cash to service the ${name.toLowerCase()}.`, 'loss')
    }
  }
}
