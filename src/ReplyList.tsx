import {useEffect,useRef,type ReactNode} from 'react'

// React to the arrow keys from the initially focused close button too.
// Native buttons still handle Tab, Enter and Space, including a blocked
// remake. Merely navigating never spends supplies or gives a discount.
export function ReplyList({children}:{children:ReactNode}){
  const menu=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const move=(event:KeyboardEvent)=>{
      if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||event.isComposing)return
      if(event.key!=='ArrowUp'&&event.key!=='ArrowDown')return
      const choices=menu.current?.querySelectorAll('button:enabled')
      if(!choices?.length)return
      const buttons=Array.from(choices) as HTMLButtonElement[]
      const index=buttons.findIndex(b=>b===document.activeElement)
      const down=event.key==='ArrowDown'
      const next=index<0?(down?0:buttons.length-1):(index+(down?1:-1)+buttons.length)%buttons.length
      event.preventDefault()
      buttons[next].focus()
    }
    window.addEventListener('keydown',move)
    return ()=>window.removeEventListener('keydown',move)
  },[])
  return <div className="replies" role="group" aria-label="Your response" aria-description="Use the arrow keys to choose." ref={menu}>
    {children}
  </div>
}
