// Dimensions shared by the sign painter and the three-dimensional fixtures.
// First the main street eastward, then the side street heading south.
export const shopNames=['FOLIO','RILL GALLERY','Fennel & Stem','OCTAVE','Alba Market','Atlas Books','INK & PLATE','Morrow'] as const
export const sheetWidth=1024,sheetHeight=768
export const prints={
  lintel:{w:512,h:64,y:0},
  shield:{w:128,h:128,y:256},
  poster:{w:128,h:160,y:384},
  sleeve:{w:128,h:128,y:544},
  cover:{w:64,h:96,y:672},
}
export type Printing=keyof typeof prints

export function artBounds(kind:Printing,index:number){
  const {w,h,y}=prints[kind]
  const column=sheetWidth/w
  return {x:(index%column)*w,y:y+Math.floor(index/column)*h,w,h}
}
