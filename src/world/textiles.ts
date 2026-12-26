import * as T from 'three'

// Mipmapped cotton duck for the uniform and heavier jackets. The bias
// weave, low-frequency dye variation and tiny flecks share one sampler.
export function cotton() {
  const n=128,pixels=new Uint8Array(n*n*4)
  const tau=Math.PI*2/n
  let seed=90437
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    seed=Math.imul(1664525,seed)+1013904223|0
    const fibre=(seed>>>24)/255-.5
    const fold=11*Math.sin(tau*(5*x+y))+6*Math.cos(tau*(x-2*y))
    const ridges=((x+y)%3===1?13:-9)+10*Math.sin(tau*44*x)
    const k=4*(y*n+x),v=Math.min(255,193+fold+ridges+fibre*74)
    pixels[k]=pixels[k+1]=pixels[k+2]=v
    pixels[k+3]=255
  }
  const t=new T.DataTexture(pixels,n,n)
  t.generateMipmaps=true
  t.minFilter=T.LinearMipMapLinearFilter
  t.magFilter=T.LinearFilter
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.needsUpdate=true
  return t
}

export function apronFabric(mesh:T.SkinnedMesh,m:T.MeshStandardMaterial) {
  const p=mesh.geometry.getAttribute('position')
  const uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
  for(let i=0;i<p.count;i++)uv.setXY(i,4.83*p.getX(i)+1.18*p.getZ(i),4.83*p.getY(i))
  mesh.geometry.setAttribute('uv',uv)
  m.map=m.bumpMap=cotton()
  m.bumpScale=.00035
  m.color.multiplyScalar(1.41)
}

const garments:Record<string,number>={guest0:1,guest2:2,guest6:3,guest15:4}

// Refer to the undeformed garment pattern even when an arm bends. Keep
// the actual surface normal and seam detail from the source fabric.
export function knit(m:T.MeshStandardMaterial,key:string){
  const style=garments[key]
  if(!style)return
  const base=m.onBeforeCompile
  m.customProgramCacheKey=()=>'counter-knit-1'
  m.onBeforeCompile=(shader,renderer)=>{
    base.call(m,shader,renderer)
    shader.uniforms.knitStyle={value:style}
    const point='varying vec3 yarnPoint;\n'
    shader.vertexShader=point+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      yarnPoint=position;
    `)
    shader.fragmentShader=point+'uniform float knitStyle;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 pattern=diffuseColor.rgb;
        float height=yarnPoint.y;
        float sleeve=abs(yarnPoint.x);
        float value=dot(pattern,vec3(.3,.59,.11));
        float pixelWidth=fwidth(height);
        if(knitStyle==1.) {
          // Wine ribbed knit and charcoal winter hosiery.
          if(height>1.035 && sleeve<.50 && pattern.r<.26)
            pattern=vec3(.162,.026,.036)*clamp(value*17.,.29,1.67);
          if(height<.84 && height>.18 && pattern.r>pattern.g*1.37)
            pattern=mix(pattern,vec3(.027,.022,.026)*(.5+value),.95);
        }else if(knitStyle==2.) {
          if(height>=.805 && height<1.062 && sleeve<.245)pattern=vec3(.029,.019,.016)*(.77+value*1.55);
          else if(height<.805 && height>.085 && pattern.r>pattern.g*1.16)
            pattern=mix(pattern,vec3(.023,.019,.023)*(.56+value),.958);
        }else if(knitStyle==3. && height>1.017 && sleeve<.557 && value>.156){
          // A ring of stepped lozenges and double stripes around the yoke.
          float y=height-1.315-.051*min(1.,sleeve*5.);
          y+=max(0.,sleeve-.165)*.68;
          vec2 cell=floor(vec2(yarnPoint.x+.33*yarnPoint.z,y)*201.+.5);
          float v=abs(cell.y);
          float u=abs(mod(cell.x+7.,14.)-7.);
          float diamond=u+v*.79;
          vec3 wool=vec3(.91,.83,.696);
          vec3 red=vec3(.354,.071,.053), pine=vec3(.078,.164,.157);
          if(v==14. || v==16. || v==10. || (diamond>=4. && diamond<6.))wool=pine;
          if(diamond<2.9 || v==12. || (v>6. && v<=8. && u<2.))wool=red;
          if(v>17. && mod(cell.x+mod(cell.y,8.),10.)<1. && mod(cell.y,5.)==0.)wool=red;
          float visibility=1.-smoothstep(.004,.016,pixelWidth);
          pattern=mix(pattern,wool*(.37+value),visibility);
        }else if(knitStyle==4. && height>.80 && pattern.r>2.75*pattern.g){
          pattern=vec3(.224,.086,.041)*clamp(value*5.,.23,1.55);
        }
        diffuseColor.rgb=pattern;
      `)
  }
}
