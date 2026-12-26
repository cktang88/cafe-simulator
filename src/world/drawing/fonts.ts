import menu from '@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2?url'
import title from '@fontsource-variable/cormorant-garamond/files/cormorant-garamond-latin-wght-normal.woff2?url'
import label from '@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2?url'
import labelItalic from '@fontsource-variable/fraunces/files/fraunces-latin-wght-italic.woff2?url'
import script from '@fontsource-variable/caveat/files/caveat-latin-wght-normal.woff2?url'
import ticket from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2?url'

// Each worker has a private font set. Load the same lettering used on the
// opening cup and menu before painting the first sign and till receipt.
export async function printingFonts(){
  const fonts=(self as unknown as {fonts?:FontFaceSet}).fonts
  if(!fonts)return
  const faces=[
    ['DM Sans Variable',menu,'100 900'],
    ['Cormorant Garamond Variable',title,'300 700'],
    ['Fraunces Variable',label,'100 900'],
    ['Fraunces Variable',labelItalic,'100 900','italic'],
    ['Caveat Variable',script,'400 700'],
    ['IBM Plex Mono',ticket,'500'],
  ]
  await Promise.allSettled(faces.map(async([family,url,weight,style])=>{
    const face=new FontFace(family,'url('+url+')',{weight,style})
    fonts.add(await face.load())
  }))
}
