import { Policies, ServicePages } from './Policies'
import './management.css'
import { useLayoutEffect, useRef, useState } from 'react'
import type { PanelProps } from './common'
import Products from './Products'
import Pantry from './Pantry'
import { Staff, Hours, Marketing } from './Operations'
import Finance from './Finance'
import Decor from './Decor'
import Equipment from './Equipment'
import { OpeningSlip } from './OpeningSlip'
import {clearRecipe,recoverRecipe} from './recipeDraft'

export default function Management(props: PanelProps) {
  return <Panel key={props.tab} {...props}/>
}

function Panel(props: PanelProps) {
  const { tab, onEditing } = props
  const body = useRef<HTMLDivElement>(null)
  const scroll = useRef(0)
  const previous = useRef('')
  const [view, setView] = useState(() => {
    const draft=props.setup&&recoverRecipe(props.game)
    return draft&&draft.tab===tab?draft.view:''
  })
  const screen = (next: string, createdId?: string) => {
    if (!view || createdId) {
      previous.current = createdId ?? next.split('/')[1] ?? 'new'
      scroll.current = createdId ? 0 : body.current?.scrollTop ?? 0
    }
    if(props.setup)clearRecipe()
    props.onDirty?.(false)
    setView(next)
  }

  useLayoutEffect(() => {
    onEditing?.(!!view)
    if (!body.current) return
    body.current.scrollTo(0, view ? 0 : scroll.current)
    if (view) body.current.querySelector('button')?.focus({preventScroll:true})
    else if (previous.current) {
      const trigger = body.current.querySelector<HTMLButtonElement>(`button[data-item="${CSS.escape(previous.current)}"]`)
      ;(trigger ?? body.current.querySelector('button'))?.focus({preventScroll:true})
      trigger?.scrollIntoView({block:'nearest'})
    }
  }, [view])

  return <div className="mg" ref={body}>
    {!props.setup&&!view&&props.game.phase==='planning'&&<OpeningSlip {...props}/>}
    {['menu', 'bakery', 'merch'].includes(tab) && <Products {...props} view={view} screen={screen} />}
    {tab === 'stock' && <Pantry {...props} />}
    {tab === 'staff' && <Staff {...props} />}
    {tab === 'marketing' && <Marketing {...props} />}
    {(tab === 'hours' || tab === 'policies') && <ServicePages {...props}/>}
    {tab === 'policies' && <Policies {...props}/>}
    {tab === 'hours' && <Hours {...props} />}
    {tab === 'finance' && <Finance {...props} />}
    {tab === 'decor' && <Decor {...props} />}
    {tab === 'equipment' && <Equipment {...props} />}
  </div>
}
