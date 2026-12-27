import { stations } from './stations.ts'
import { bakeAO } from './bakeAO.ts'

for (const {station,id} of stations(process.argv[2])) {
  bakeAO(station,'public/bar/'+id+'.ao',{samples:128,radius:.23,strength:.83})
}
