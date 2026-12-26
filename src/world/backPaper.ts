import * as T from 'three'

// Approximate the very short-range light that cannot reach the paper under
// an unbaked edge. Project the bottom few centimetres of the six pieces onto
// their own parchment, keeping soft contact with the real moving silhouette.
// A small changing material map avoids an extra draw or another shadow pass.
const w=192,h=144
export function benchContact() {
  const data=new Uint8Array(w*h*4).fill(255)
  const map=new T.DataTexture(data,w,h)
  map.magFilter=map.minFilter=T.LinearFilter
  const near=new Uint8Array(w*h),horizontal=new Uint8Array(w*h)
  const m=new T.Matrix4()
  function shade(mesh:T.InstancedMesh) {
    near.fill(0)
    const p=mesh.geometry.attributes.position
    for(let j=0;j<mesh.count;j++){
      mesh.getMatrixAt(j,m)
      const a=m.elements
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        const height=a[1]*x+a[5]*y+a[9]*z+a[13]
        if(height>29)continue
        const u=Math.floor(w*(.5+(a[0]*x+a[4]*y+a[8]*z+a[12])/589))
        const v=Math.floor(h*(.5-(a[2]*x+a[6]*y+a[10]*z+a[14])/431))
        const at=u+v*w
        const dark=184*(1-T.MathUtils.smoothstep(height,2,29))
        near[at]=Math.max(near[at],dark)
      }
    }
    // Bridge gaps between vertices, then convolve a soft edge in both axes.
    // Keep a warm paper bounce in the darkest part of a contact shadow.
    for(let i=2;i<w*h-2;i++){
      horizontal[i]=Math.max(near[i],near[i-1],near[i+1],.51*near[i-2],.51*near[i+2])
    }
    for(let i=2*w;i<w*(h-2);i++){
      near[i]=Math.max(horizontal[i],horizontal[i-w],horizontal[i+w],.53*horizontal[i-2*w],.53*horizontal[i+2*w])
    }
    for(let i=2;i<w*h-2;i++)horizontal[i]=(near[i]*6+4*(near[i-1]+near[i+1])+near[i-2]+near[i+2])/16
    for(let i=2*w;i<w*(h-2);i++){
      const d=(horizontal[i]*6+4*(horizontal[i-w]+horizontal[i+w])+horizontal[i-2*w]+horizontal[i+2*w])/16
      data[4*i]=255-d*.89
      data[4*i+1]=255-d*.97
      data[4*i+2]=255-d
    }
    map.needsUpdate=true
  }
  return {map,shade}
}
