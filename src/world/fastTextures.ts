import type {Texture} from 'three'

// A floor, counter and chair may request the same scan at different repeat
// rates. Their UV matrices are already independent uniforms. Reuse one GPU
// upload and mip chain while preserving the sampling and colour-space rules.
export function fastTextures(){
  const images=new Map<string,Texture>()
  const matches=new WeakMap<Texture,Texture>()
  function sampler(texture?:Texture|null){
    if(!texture)return null
    const known=matches.get(texture)
    if(known)return known
    const file=(texture.image as HTMLImageElement|null)?.src
    // Never pool mutable canvases (menus, labels), render targets or videos.
    if(!file||!texture.name||!file.includes('/mat/')||texture.isRenderTargetTexture)return texture
    const key=[file,texture.type,texture.format,texture.colorSpace,texture.wrapS,texture.wrapT,
      texture.magFilter,texture.minFilter,texture.anisotropy,texture.premultiplyAlpha,texture.flipY].join('|')
    const same=images.get(key)
    if(!same)images.set(key,texture)
    matches.set(texture,same??texture)
    return same??texture
  }
  return {sampler,clear:()=>images.clear()}
}
export type FastTextures=ReturnType<typeof fastTextures>
