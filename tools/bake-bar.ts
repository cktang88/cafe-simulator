import { makeBar, makeTea } from '../src/world/bar.ts'
import { bakeAO } from './bakeAO.ts'

for (const [name,build] of [['espresso',makeBar],['tea',makeTea]] as const) {
  if (process.argv[2] && process.argv[2]!==name) continue
  const model = build()
  bakeAO(model,'public/bar/'+name+'.ao',{samples:128,radius:.23,strength:.83})
}
