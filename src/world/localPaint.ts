import * as T from 'three'

// THREE.Material.clone() leaves custom shader hooks behind. Keep those
// hooks and the shared maps, and register all local slots for disposal.
function copy<TM extends T.Material>(source:TM){
  const own=source.clone()
  own.onBeforeCompile=source.onBeforeCompile
  own.customProgramCacheKey=source.customProgramCacheKey
  return own
}

export function localMaterial(mesh:T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>){
  mesh.userData.localPaint=true
  return mesh.material=copy(mesh.material)
}

// Alpha cards use the first slot for fringe or hair. The second slot
// can carry eyelashes. Never recolor those along with the garment.
export function tintStrands(root:T.Group,pigment:T.Color){
  const loose=root.getObjectByName('temple hair') as T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>|undefined
  if(loose)localMaterial(loose).color.multiply(pigment)
  const cards=root.getObjectByName('actor_opacity') as T.SkinnedMesh|undefined
  if(!cards)return
  const set=cards.material=Array.isArray(cards.material)?cards.material.map(copy):copy(cards.material)
  const first=Array.isArray(set)?set[0]:set
  if(first instanceof T.MeshStandardMaterial)first.color.multiply(pigment)
  cards.userData.localPaint=true
}
