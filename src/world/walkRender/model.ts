// Structured-clone boundary for the optional background walking renderer.
// Only geometry and the transforms actually used in this view cross it.
export interface Pixels {
  id:number
  width:number
  height:number
  data:Uint8Array|Uint8ClampedArray
}
export interface MapData {
  id:number
  image:number
  flags:number
  matrix:number[]
}
export interface Coat {
  id:number
  flags:number
  values:number[]
  maps:number[]
  pigment?:number[]
}
export interface Piece {
  id:number
  vertex:Float32Array
  index:Uint16Array|Uint32Array
  skin?:Float32Array
  side:number
  material:number
  features:number
  bound:number[]
}
export interface Packet {
  images:Pixels[]
  maps:MapData[]
  materials:Coat[]
  meshes:Piece[]
}
export function packet():Packet{return {images:[],maps:[],materials:[],meshes:[]}}
export interface Sky {
  mips:Uint16Array[]
  values:number[]
  count:number
}
export interface Pose {
  width:number
  height:number
  vp:number[]
  eye:number[]
  // Most characters wear several meshes attached to one rig.
  palettes:Float32Array[]
  // Object id followed by its current palette index.
  moving:number[]
}
export type WalkRequest=
  | {kind:'start';url:string;sky:Sky}
  | {kind:'geometry';data:Packet}
  | {kind:'light';values:number[]}
  | {kind:'finish'}
  | {kind:'frame';data:Packet;pose:Pose;id:number}

export type Reply=
  | {kind:'ready';memory:number}
  | {kind:'failed';reason:string}
  | {kind:'frame';image:ImageData;ms:number;id:number;memory:number}

