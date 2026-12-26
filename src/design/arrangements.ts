import type {Plan} from '../sim/renovation'
import {finish,hasFinish,type Pieces} from '../sim/design'

// Front windows at the top, service counter at the bottom. All four leave
// C3 free to approach the water crock and dish return beside the pastry case.
export interface Arrangement{
  name:string
  layout:readonly (string|null)[]
  turns:Readonly<Record<number,number>>
}
export const arrangements={
  aisle:{
    name:'Open aisle',
    layout:[
      'sofa',  'stool', 'plant','bench',
      'bistro','bistro',null,   'bistro',
      'lamp',  null,    null,   'bistro',
    ],
    turns:{1:3,5:1},
  },
  windows:{
    name:'Window row',
    layout:[
      'bistro','stool', null,'bench',
      'sofa',  'plant', null,'bench',
      'lamp',  'bistro',null,'bench',
    ],
    turns:{1:3,9:1},
  },
  reading:{
    name:'Reading room',
    layout:[
      'shelf', 'stool','lamp','communal',
      'bistro','sofa', null,  'bistro',
      'bistro',null,   null,  'bistro',
    ],
    turns:{1:3,5:1},
  },
  family:{
    name:'Family tables',
    layout:[
      'bistro',  'stool','plant','bench',
      'communal',null,   null,   'communal',
      'sofa',    'lamp', null,   'bistro',
    ],
    turns:{1:3},
  },
} satisfies Record<string,Arrangement>

export function arrangeRoom(plan:Plan,floor:Arrangement):Plan{
  const layout=[...floor.layout]
  const pieces:Pieces=layout.map((id,i)=>id&&floor.turns[i]?{turns:floor.turns[i]}:null)
  // Prefer keeping a hand-finished piece in place, then find it another
  // position of the same kind. Reusing a piece never clones its finish.
  const free=new Set(layout.keys())
  for(const staying of [true,false]){
    plan.pieces.forEach((piece,i)=>{
      if(!piece||!hasFinish(piece))return
      const id=plan.layout[i]
      if(staying!==(id===layout[i]))return
      const target=staying?i:layout.findIndex((f,j)=>f===id&&free.has(j))
      if(target<0)return
      free.delete(target)
      pieces[target]={turns:floor.turns[target]??0,...finish(piece)}
    })
  }
  return {...plan,layout,pieces}
}

export function follows(plan:Plan,floor:Arrangement){
  return floor.layout.every((id,i)=>plan.layout[i]===id&&plan.pieces[i]?.angle==null&&(plan.pieces[i]?.turns??0)===(floor.turns[i]??0))
}
