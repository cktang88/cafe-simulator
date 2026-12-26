# Reusing the shop renderer

An exclusive overlay can borrow the world canvas once the shop has presented
its first frame. The shop stops rendering until the overlay releases it. The
two scenes share compiled WebGL programs and texture uploads but have separate
cameras, lighting, depth buffers and post-processing.

```ts
import {Lens} from '../world/lens'
import {borrowRenderer} from '../world/rendererLease'
import {dispose} from '../world/build'

function mount(host:HTMLElement,quality:boolean) {
  const lease=borrowRenderer(host)
  if(!lease)return // Supply a local canvas or an alternate preview.
  const view=new Lens(lease.canvas,quality,lease.renderer)
  view.resize(host.clientWidth,host.clientHeight)
  let done=false
  function close(){
    if(done)return
    done=true
    // Cancel the overlay loop and disconnect observers here.
    dispose(view.scene)
    view.dispose()
    lease?.release()
  }
  lease.signal.addEventListener('abort',close,{once:true})
  // Add the scene and render. Check lease.active after every await.
  return close
}
```

Give the host explicit dimensions and style its direct canvas to fill them.
The original canvas moves back to its original parent on release. Omit the host
to draw in place. Use a fresh Lens for each overlay and call its resize method
before drawing. Never call dispose or forceContextLoss on the renderer itself.
Withdrawals during world replacement abort the lease synchronously. Keep
cleanup idempotent and dispose any async asset loaded after the abort.
