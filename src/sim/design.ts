// One set of design decisions feeds the renderer, inspector and save codec.
// Colors are sRGB. Physical distances here are millimetres unless stated.
export const pigments = {
  topTint: 'Table color',
  wall: 'Walls', ceiling: 'Ceiling', wood: 'Timber', trim: 'Frames', panels: 'Joinery',
  upholstery: 'Upholstery', metal: 'Hardware', iron: 'Window metal', counter: 'Worktop',
  tile: 'Field tile', contrast: 'Inlay', grout: 'Grout', accent: 'Accent',
  enamel: 'Machine', ceramic: 'Ceramics', paper: 'Paper', ink: 'Ink', curtain: 'Window fabric', aisleTint:'Border color',
}
export const choices = {
  walls: ['plaster','brick','board','subway','fluted'],
  overhead: ['timber','plaster','painted'],
  floor: ['parquet','planks','checker','diamond','hexagon','petal','terrazzo','concrete'],
  facing: ['fluted','frame','paneled','subway','fishscale','petal','checker'],
  backsplash: ['subway','checker','fishscale','petal','plain'],
  worktop: ['timber','oak','marble','nero','terrazzo','steel','concrete'],
  timber: ['oak','walnut','pine','paint'],
  sheen: ['matte','satin','polished'],
  fittings: ['brushed','polished','patinated','painted'],
  tabletop:['wood','counter','marble','nero','terrazzo','concrete','checker','petal','hexagon'],
  edging:['classic','plain','metal','trim'],
  table: ['round','square','oval','racetrack'],
  base: ['pedestal','tapered','trestle','hairpin'],
  chair: ['hoop','spindle','panel','cane'],
  textile: ['leather','linen','velvet','timber'],
  quilting: ['channel','buttons','plain'],
  arrangement: ['flowers','candle','lamp','card','bare'],
  sconce:['none','opal','gooseneck','guard'],
  shade: ['globe','schoolhouse','bell','drum','cone','lantern'],
  mullions: ['classic','single','grid'],
  dressing: ['open','linen','shutters','etched'],
  awning: ['stripe','canvas','none'],
  art: ['abstract','botanical','type','mirror','bare'],
  foliage: ['spare','garden','none'],
  rug: ['kilim','woven','monogram','none'],
  aisle:['none','brass','mosaic','flatweave'],
  retail: ['pegboard','shelves','none'],
  lettering: ['serif','sans','script'],
  motif: ['line','botanical','check','grain'],
  shelving: ['coffee','bakery','bagels','pottery','library','minimal'],
  board: ['chalk','paper','slats'],
} as const
export const dimensions = {
  tileWidth: [80,520,10], joint: [1,12,1],
  tileAngle: [0,90,5], windowArc: [0,100,1], edge: [2,42,1],
  corner: [0,100,1], bend: [0,100,1], thickness: [24,72,2],
  wallLight:[0,160,5],taskLight: [0,100,1], bulb: [2200,5000,100], brightness:[15,160,5], drop: [920,1520,20],
  diameter: [180,460,10], privacy: [300,820,10], aisleWidth:[940,1440,20],
} as const
export type ColorRole = keyof typeof pigments
export type Choice = keyof typeof choices
export type Measure = keyof typeof dimensions
export type InteriorDesign = Record<ColorRole,string> & Record<Measure,number> &
  {[K in Choice]: typeof choices[K][number]}
export type Detail = keyof InteriorDesign

// Stow each treatment's settings when the player switches away. Leave
// hidden adjustments out of both the inspector and the final invoice.
export function visibleDetail(d:InteriorDesign,k:Detail){
  if(k==='topTint')return d.tabletop!=='wood'&&d.tabletop!=='counter'
  if(k==='wallLight')return d.sconce!=='none'
  if(k==='aisleTint'||k==='aisleWidth')return d.aisle!=='none'
  if(k==='curtain')return d.dressing==='linen'||d.dressing==='etched'
  if(k==='privacy')return d.dressing!=='open'
  return true
}

export const pieceKeys = ['wood','trim','metal','iron','upholstery','accent','ceramic','timber','sheen',
  'tabletop','topTint','edging','table','chair','base','textile','quilting','arrangement','corner','bend','thickness','shade','diameter','bulb'] as const
export type PieceKey = typeof pieceKeys[number]
// The fine angle is in clockwise degrees from a square placement, before
// quarter turns. Missing values retain legacy room orientations exactly.
export type Orientation={ turns:number; angle?:number }
export type Piece = Orientation & Partial<Pick<InteriorDesign,PieceKey>>
export function adjustable(id:string|null){
  return id==='bistro'||id==='stool'||id==='communal'||id==='plant'
}
// A long four-top swings its corners into both walking lanes at a
// steeper angle. The limit keeps room for a party to reach its seats
// even if the owner fills all twelve spaces with communal tables.
export function angleLimit(id:string|null){return id==='communal'?15:45}
export function orientation(p?:Piece|null):Orientation{
  return p?.angle==null?{turns:p?.turns??0}:{turns:p.turns,angle:p.angle}
}
export function hasFinish(p?:Piece|null){
  return !!p&&pieceKeys.some(key=>Object.hasOwn(p,key))
}
export function finish(p:Piece){
  const {turns,angle,...patch}=p
  return patch
}
export type Pieces = (Piece|null)[]

// Face a new solo counter toward the nearest window. Keep this in the
// initial placement so turning it, moving it or loading an older shop
// always honors the player's saved orientation.
export function startingPiece(id:string|null,slot:number):Piece|null{
  if(id!=='stool')return null
  if(slot<4)return {turns:3}
  return slot%4===3?{turns:2}:null
}

// Stage a new café without changing the footprint of an existing one.
// Turn guests at the middle pair partly toward each other across the
// aisle. A palm by the doors frames the street without hiding the till.
export function openingRoom(){
  const layout=[
    'lamp', 'stool', 'plant',  'bench',
    'sofa', null,    'bistro', 'bistro',
    null,   'bistro',null,     'bistro',
  ]
  const pieces=layout.map(startingPiece)
  pieces[6]={turns:1,angle:37}
  pieces[7]={turns:0,angle:-22}
  pieces[9]={turns:1,angle:28}
  return {layout,pieces}
}

// The house shade setting is in pendant dimensions. Keep the same scale
// control, but show the real width in millimetres for each compact lamp.
export function readingDiameter(width:number,table:boolean){
  const scale=(width-310)/150
  return Math.round(table?96+14*scale:156+30*scale)
}

export const oak: InteriorDesign = {
  tabletop:'wood',topTint:'#f0e6d3',edging:'classic',
  wall:'#ffefdd',ceiling:'#a2866c',wood:'#a25f32',trim:'#a56648',panels:'#3c3025',
  upholstery:'#b5af6e',metal:'#c69652',iron:'#231e19',counter:'#ffdec4',
  tile:'#e6b684',contrast:'#3b4c41',grout:'#a39b8c',accent:'#af5634',enamel:'#244337',
  ceramic:'#f1dfbd',paper:'#fff3da',ink:'#203029',
  walls:'plaster',overhead:'timber',floor:'parquet',facing:'fluted',backsplash:'subway',worktop:'timber',
  timber:'oak',sheen:'satin',fittings:'brushed',table:'round',base:'pedestal',chair:'hoop',textile:'leather',
  quilting:'channel',arrangement:'flowers',shade:'globe',mullions:'classic',awning:'stripe',
  art:'abstract',foliage:'garden',rug:'kilim',retail:'pegboard',lettering:'serif',motif:'line',board:'chalk',shelving:'coffee',taskLight:62,
  tileWidth:260,joint:4,tileAngle:0,windowArc:73,edge:13,corner:74,bend:78,thickness:48,
  bulb:2800,brightness:100,drop:1080,diameter:310,
  sconce:'opal',wallLight:100,dressing:'open',privacy:550,curtain:'#eee1c9',aisle:'brass',aisleWidth:1360,aisleTint:'#603922',
}
export const collections = {
  oak:{name:'Oak & linen',note:'Honey oak, opal glass and a fine brass edge.',design:oak},
  boulevard:{name:'Boulevard',note:'Milk white tile, ink lines and bentwood curves.',
    design:{...oak,wall:'#fefbf1',ceiling:'#f9f7e8',wood:'#a96f43',trim:'#3f3025',panels:'#ece9de',
      iron:'#242220',metal:'#2a302c',counter:'#fffbf3',upholstery:'#c1a67d',tile:'#ede9df',contrast:'#222622',
      grout:'#a59f90',accent:'#31594e',enamel:'#e6eadf',paper:'#fdfaf1',ink:'#232527',
      ceramic:'#fffcf1',overhead:'plaster',floor:'hexagon',facing:'frame',worktop:'marble',timber:'walnut',
      shade:'bell',tabletop:'marble',topTint:'#fcf7f2',edging:'metal',table:'round',chair:'hoop',textile:'timber',arrangement:'card',art:'type',rug:'monogram',
      tileWidth:110,joint:2,windowArc:50,corner:88,bend:96,edge:8,diameter:360,drop:1260,
      sconce:'gooseneck',wallLight:90,
      aisle:'mosaic',aisleTint:'#2f3934',dressing:'linen',privacy:490,curtain:'#fffbed',bulb:3200,shelving:'pottery',taskLight:44,foliage:'spare',board:'paper',awning:'canvas',fittings:'painted',retail:'shelves'}},
  canopy:{name:'Canopy',note:'Pale ash, dark steel and a ribbon of greenery.',
    design:{...oak,wall:'#ecece1',ceiling:'#edc496',wood:'#ffe9bf',trim:'#edcb94',panels:'#253735',
      iron:'#1f2726',metal:'#232627',counter:'#f2f0e5',upholstery:'#617472',tile:'#b9b3a6',
      contrast:'#54695a',grout:'#c8bfae',accent:'#50715c',enamel:'#232422',paper:'#f5f3e6',ink:'#2e403a',
      ceramic:'#edf2e4',floor:'concrete',facing:'fluted',worktop:'terrazzo',fittings:'painted',table:'racetrack',
      base:'hairpin',tabletop:'counter',edging:'trim',chair:'panel',textile:'linen',arrangement:'bare',art:'botanical',rug:'none',lettering:'sans',
      aisle:'none',aisleTint:'#314238',curtain:'#c3d3c9',motif:'botanical',board:'slats',awning:'none',mullions:'single',windowArc:6,edge:42,corner:100,bend:59,
      tileWidth:150,diameter:340,shelving:'minimal',taskLight:80,bulb:3500,drop:1240,quilting:'plain'}},
  archive:{name:'Archive',note:'Red brick, aged brass and warm pools of light.',
    design:{...oak,wall:'#df9d70',ceiling:'#805235',wood:'#79432c',trim:'#865030',panels:'#4a3023',
      iron:'#473530',metal:'#bf8149',counter:'#986647',upholstery:'#9c472d',tile:'#ae7049',
      contrast:'#843320',grout:'#b99674',accent:'#8c3222',enamel:'#7d2423',paper:'#ffefcf',ink:'#4b281c',
      ceramic:'#f6eacd',walls:'brick',floor:'planks',facing:'paneled',backsplash:'plain',timber:'walnut',
      fittings:'patinated',base:'trestle',table:'square',chair:'spindle',quilting:'buttons',shade:'lantern',
      art:'type',arrangement:'candle',foliage:'spare',motif:'check',lettering:'script',retail:'shelves',
      sconce:'guard',wallLight:115,
      aisle:'flatweave',aisleTint:'#81382d',dressing:'shutters',privacy:470,curtain:'#efddbe',mullions:'grid',tileWidth:210,windowArc:36,edge:6,corner:12,bend:28,shelving:'bagels',taskLight:42,bulb:2300,drop:1420,diameter:210}},
  mill:{name:'The Mill',note:'Flour sacks, blue patterned tile and a crust of oak.',
    design:{...oak,wall:'#f2e4c9',ceiling:'#c09b75',wood:'#cf8443',trim:'#916240',panels:'#295473',
      iron:'#253d48',metal:'#c39d64',counter:'#efd3ae',upholstery:'#486783',tile:'#edcd97',
      contrast:'#f7efd9',grout:'#c0aa84',accent:'#a8632a',enamel:'#254460',paper:'#fef0d5',ink:'#273c49',
      ceramic:'#f7f0d8',walls:'board',floor:'planks',facing:'petal',backsplash:'subway',timber:'pine',worktop:'oak',
      shade:'schoolhouse',table:'square',base:'tapered',chair:'cane',textile:'linen',arrangement:'card',
      art:'botanical',rug:'woven',motif:'grain',board:'paper',retail:'shelves',mullions:'grid',tileWidth:190,
      sconce:'gooseneck',wallLight:75,
      aisle:'mosaic',aisleTint:'#2f536f',dressing:'etched',privacy:570,curtain:'#ebd4ad',windowArc:88,edge:16,corner:22,bend:45,thickness:56,shelving:'bakery',taskLight:71,bulb:3000,drop:1200,diameter:300}},
  fern:{name:'Fern house',note:'Pale oak with sage panels and linen seats.',
    design:{...oak,wall:'#edf3cf',wood:'#ffedae',trim:'#fce4ac',panels:'#828a68',upholstery:'#f6efb9',
      ceiling:'#fbf1ce',tile:'#fff2d7',counter:'#ffedcd',enamel:'#8a9d83',shelving:'pottery',worktop:'oak',art:'botanical',
      aisle:'brass',aisleTint:'#857752',dressing:'linen',privacy:430,curtain:'#e9e8c7',textile:'linen',motif:'botanical',base:'tapered',chair:'cane'}},
  walnut:{name:'Midnight walnut',note:'Deep green leather and polished walnut.',
    design:{...oak,wall:'#685241',wood:'#643626',trim:'#684333',panels:'#203530',upholstery:'#307567',
      iron:'#b68849',tile:'#bb9170',counter:'#704334',timber:'walnut',shade:'drum',shelving:'library',quilting:'buttons',
      sconce:'guard',wallLight:85,
      aisle:'flatweave',aisleTint:'#284339',dressing:'shutters',privacy:610,curtain:'#cfa06e',bulb:2400,sheen:'polished',enamel:'#151f1e',art:'mirror',arrangement:'candle'}},
} satisfies Record<string,{name:string;note:string;design:InteriorDesign}>
export type Collection = keyof typeof collections

export function resolveDesign(theme:string,design?:InteriorDesign):InteriorDesign {
  return design ?? (Object.hasOwn(collections,theme) ? collections[theme as Collection].design : oak)
}
export function designForPiece(design:InteriorDesign,piece?:Piece|null):InteriorDesign {
  if (!piece) return design
  return {...design,...finish(piece)}
}
export function validDetail(key: string, value:unknown) {
  if (Object.hasOwn(pigments,key)) return typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value)
  if (Object.hasOwn(choices,key)) return typeof value==='string' && (choices[key as Choice] as readonly string[]).includes(value)
  if (Object.hasOwn(dimensions,key)) {
    const [low,high]=dimensions[key as Measure]
    return typeof value==='number' && Number.isInteger(value) && value>=low && value<=high
  }
  return false
}
const record=(d:unknown):d is Record<string,unknown>=>!!d && typeof d==='object' && !Array.isArray(d)
// Apply migrations only to complete earlier editions of a drawing or
// backup. Leave a partially edited set of settings invalid. The canonical
// key order also makes an unedited v1 plan compare equal to its original.
export function upgradeDesign(raw:unknown){
  if(!record(raw))return raw
  const d={...raw}
  if(!('topTint' in d)&&!('tabletop' in d)&&!('edging' in d)){
    d.tabletop=oak.tabletop
    d.topTint=oak.topTint
    d.edging=oak.edging
  }
  if(!('shelving' in d)&&!('taskLight' in d)){
    d.shelving=oak.shelving
    d.taskLight=oak.taskLight
  }
  if(!('dressing' in d)&&!('curtain' in d)&&!('privacy' in d)){
    d.dressing=oak.dressing
    d.privacy=oak.privacy
    d.curtain=oak.curtain
  }
  if(!('aisle' in d)&&!('aisleWidth' in d)&&!('aisleTint' in d)){
    d.aisle='none'
    d.aisleWidth=oak.aisleWidth
    d.aisleTint=oak.aisleTint
  }
  if(!('sconce' in d)&&!('wallLight' in d)){
    d.sconce='none'
    d.wallLight=oak.wallLight
  }
  if(!validDesign(d))return raw
  return {...oak,...d}
}
export function validDesign(d:unknown):d is InteriorDesign {
  return record(d) && Object.keys(d).length===Object.keys(oak).length && Object.entries(d).every(([k,v])=>validDetail(k,v))
}
export function validPieces(p:unknown,layout:(string|null)[]):p is Pieces {
  return Array.isArray(p) && p.length===layout.length && p.every((part,i)=>part===null || (
    !!layout[i] && record(part) && Number.isInteger(part.turns) && Number(part.turns)>=0 && Number(part.turns)<4 &&
    Object.entries(part).every(([k,v])=>k==='turns'||
      (k==='angle'?adjustable(layout[i])&&Number.isInteger(v)&&Math.abs(Number(v))<=angleLimit(layout[i]):
        pieceKeys.includes(k as PieceKey)&&validDetail(k,v)))))
}
