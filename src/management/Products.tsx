import {bakeNotes,bakeReady,bellTime,benchTime} from '../bakeNotes'
import {distinctRecipes} from '../sim/market'
import {housePour,pours} from '../sim/pours'
import {listedPortions} from './sellable'
import {ingredientCost} from '../sim/inventory'
import {cents} from '../sim/common'
import {overBudget} from './shiftPlan'
import {previousPrint} from '../sim/merchPrint'
import {reprint,reprintQuote} from '../sim/reprint'
import {PrintRun} from './PrintRun'
import {MerchDisplay} from './MerchDisplay'
import {MerchPrint} from './MerchPrint'
import {Seasonal} from './Seasonal'
import {postSeasonalDesign,seasonalMenu} from './seasonalMenu'
import {seasonEnd} from '../sim/seasons'
import {StarterMenus} from './StarterMenus'
import {clearRecipe,keepRecipe,recoverRecipe} from './recipeDraft'
import {printColors} from '../design/contrast'
import { ArrowLeft, BookOpen, Check, ChevronRight, Copy, Flame, Minus, PackageOpen, Pencil, Plus, Search, Snowflake, Star, Trash2, Wheat } from 'lucide-react'
import {resolveDesign} from '../sim/design'
import {inbound,onTickets,printCommitted,printLocked,retailRoom,retailSpace} from '../sim/deliveries'
import {pullTray} from '../sim/oven'
import {unloadAt} from '../sim/products'
import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import { Logo, ProductArt } from '../Art'
import {
  addAndPrepare, addProduct, available, bakeryToppings, bases, BATCH_SIZE, DAWN_MINUTES, designProduct, editProduct, flavors,
  formatTime, freeQty, ingredients, MAX_PRODUCTS, MAX_SPECIALS, ovenCapacity, prepareStock,
  productionQuote, removeProduct, setRefill, toppings,
  type Category, type Game, type Product, type ProductDesign, type ProductionQuote, type Temp,
} from '../sim'
import { Choices, clearSearch, LinkButton, Metric, money, percent, Picker, Stepper, useQuote, type PanelProps } from './common'
import './products.css'

interface ProductProps extends PanelProps {
  view: string
  screen: (view: string, createdId?: string) => void
}
type ItemProps = ProductProps & { product: Product }

const categories: {id: Category; name: string}[] = [
  {id: 'coffee', name: 'Coffee'}, {id: 'matcha', name: 'Matcha'}, {id: 'tea', name: 'Tea'},
  {id: 'other', name: 'Other drinks'}, {id: 'bakery', name: 'Bakery'}, {id: 'merch', name: 'Merch'},
]
const colorways = [
  ['Linen', '#efe4ce'], ['Clay', '#b75b38'], ['Sage', '#869479'], ['Ink', '#263a41'],
  ['Blush', '#e2b4ab'], ['Marigold', '#deaa47'],
]
const extras: Record<string,string> = {
  vanilla:'#d8b679', caramel:'#ab5626', hazelnut:'#a7754d', rose:'#ca7882',
  cinnamon:'#9b4831', chocolate:'#5c3623', berry:'#b34852', matcha:'#7c954f',
  citrus:'#efb122', cream:'#fff9ed', foam:'#f9efd7', chips:'#614132', drizzle:'#aa5927',
  sesame:'#bfa579', nuts:'#b4804a', berries:'#c34244', glaze:'#f4e2c9', decaf:'#5c4334', oat:'#d3ad75',
}
const isDrink = (category: Category) => category !== 'bakery' && category !== 'merch'
const newestFirst = (products: Product[]) => {
  const custom = products.filter(p => p.id.startsWith('custom-')).reverse()
  return [...custom, ...products.filter(p => !p.id.startsWith('custom-'))]
}

function MenuSwitch({product, game, change, onSwitch}: ItemProps & {onSwitch?:()=>void}) {
  const {enabled, special} = product
  return <div className="mg-switches">
    <button type="button" className="mg-icon mg-star" aria-pressed={special}
      title={special ? 'Remove from specials' : 'Feature on the menu'}
      aria-label={`${product.name} special`}
      onClick={() => change(() => {
        const issue=editProduct(game, product.id, {enabled: true, special: !special})
        if (!issue) onSwitch?.()
        return issue
      })}>
      <Star size={18} fill={special ? 'currentColor' : 'none'} />
    </button>
    <button type="button" className="mg-toggle" role="switch" aria-checked={enabled}
      title={enabled ? 'Take off the menu' : 'Add to the menu'} aria-label={`${product.name} on menu`}
      onClick={() => change(() => {
        const issue=editProduct(game, product.id, {enabled: !enabled})
        if (!issue) onSwitch?.()
        return issue
      })}>
      <span>{enabled ? <Check size={11}/> : <Minus size={11}/>}</span>
    </button>
  </div>
}

function MenuRow(props: ItemProps & {onSwitch:()=>void}) {
  const {product, game, screen} = props
  const count = listedPortions(game, product)
  return <div className="mg-menu-row">
    <button type="button" className="mg-product-link" data-item={product.id} onClick={() => screen('edit/' + product.id)} aria-label={`Edit ${product.name}`}>
      <ProductArt brand={game.brand} product={product} size={54} />
      <span className="mg-grow">
        <strong>{product.name}</strong>
        <small className={!product.enabled || !count ? 'mg-warn' : ''}>
          {!product.enabled && 'Off menu · '}
          {product.rotation&&product.rotation.through>game.day?'Through day '+product.rotation.through+' · ':
            (product.daySpecial||product.rotation)&&'Until close · '}
          {product.temp === 'iced' && <Snowflake size={12} />}
          {product.temp === 'hot' && <Flame size={12} />}
          {product.temp ? (product.temp === 'iced' ? 'Iced' : 'Hot') : product.category === 'merch' ? 'Merch' : 'Bakery'}
          {' · '}{count ? count + (product.temp ? ' portions' : ' ready') : product.enabled?'Sold out':'No stock'}
        </small>
      </span>
      <span className="mg-menu-price">{money(product.price)} <Pencil size={13}/></span>
    </button>
    <MenuSwitch {...props}/>
  </div>
}

function MenuBoard({ game }: {game: Game}) {
  const listed = game.products.filter(p => p.enabled)
  const groups = [
    {title: 'House specials', list: listed.filter(p => p.special)},
    ...categories.map(({id,name}) => ({title: name, list: listed.filter(p => p.category === id && !p.special)})),
  ]
  const d=resolveDesign(game.decor.theme,game.decor.design)
  const {ink,ground:surface,accent}=printColors(d)
  return <div className={'mg-board printed-'+d.board} style={{
      color:ink,backgroundColor:surface,borderColor:d.trim,outlineColor:d.metal,
      '--print-face':d.lettering==='script'?'var(--written)':d.lettering==='sans'?'var(--sans)':'var(--display)',
      '--print-accent':accent,
    } as React.CSSProperties}>
    <Logo brand={{...game.brand,color:ink}} size={51}/>
    <h3>{game.brand.name}</h3>
    {groups.map(({title,list}) => list.length > 0 && <section key={title}>
      <h4>{title}</h4>
      {list.map(p => <div key={p.id} className={listedPortions(game,p) === 0 ? 'mg-unavailable' : ''}>
        <span>{p.name}</span><i aria-hidden/>
        <span>{listedPortions(game,p) ? money(p.price) : 'Sold out'}</span>
      </div>)}
    </section>)}
    {!listed.length && <p>List your first item to fill the board.</p>}
  </div>
}

function Menu(props: ProductProps & {filter: string; search: string; setFilter: (s:string) => void; setSearch: (s:string) => void}) {
  const { game, screen, setup } = props
  const {filter:selection, search, setFilter, setSearch} = props
  const [showBoard, setShowBoard] = useState(false)
  // Don't let the next switch slide under a finger when the owner removes
  // a listing. Keep that item in place until the user changes the filter.
  const [touched,keep]=useState<Set<string>>(new Set())
  const listed = game.products.filter(p => p.enabled)
  const drinks=distinctRecipes(listed.filter(p=>p.temp))
  const soldOut=listed.filter(p=>!listedPortions(game,p))
  const specials = listed.filter(p => p.special)
  const query=search.toLowerCase().trim()
  // Initially show the board, but let a first search find off-menu recipes.
  // Explicit category choices stay in effect while the owner types.
  const filter=selection||(query?'all':'listed')
  const products = newestFirst(game.products).filter(p => (
    filter === 'all' || filter === 'listed' && p.enabled || filter==='special' && p.special ||
    filter==='sold' && soldOut.includes(p) || filter==='ready' && listedPortions(game,p)>0 || p.category===filter || touched.has(p.id)
  ) && p.name.toLowerCase().includes(query))
  const browse=(next:string,term='')=>{
    keep(new Set())
    setSearch(term)
    setFilter(next)
    setShowBoard(false)
  }
  const list=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    if(!props.stockRequest)return
    browse('ready')
    props.stockRequest()
    requestAnimationFrame(()=>{
      const first=list.current?.querySelector<HTMLButtonElement>('[role="switch"]')
      first?.focus({preventScroll:true})
      first?.scrollIntoView({block:'center'})
    })
  },[props.stockRequest])
  const starCount=specials.length+' of '+MAX_SPECIALS
  return <div className="mg-stack menu-leaf">
    <div className="mg-between mg-menu-heading">
      <div className="mg-stack mg-tight">
        <h3>{setup ? 'Edit your recipes' : 'On the board'}</h3>
        <div className="mg-copy menu-summary">
          <button type="button" onClick={()=>browse('listed')}>{setup&&<Check size={13}/>} {listed.length} listed</button>
          <button type="button" onClick={()=>browse('special')}><Star size={13} fill="currentColor"/> {starCount} specials</button>
          {!!soldOut.length&&<button type="button" className="mg-warn" onClick={()=>browse('sold')}>{soldOut.length} sold out</button>}
        </div>
      </div>
      <button type="button" className="mg-primary" data-item="new" disabled={game.products.length >= MAX_PRODUCTS}
        onClick={() => screen('new')}><Plus size={17}/> New recipe</button>
    </div>
    <div className="mg-split mg-menu-pane">
      <div className="mg-stack">
        {setup && <StarterMenus {...props} onApply={()=>browse('')}/>}
        {!setup&&!showBoard&&!query&&(filter==='listed'||filter==='special')&&
          (game.phase==='planning'||game.phase==='open')&&
          <Seasonal {...props} stars={()=>browse('special')} edit={screen}/>}
        <div className="mg-menu-search">
          <label className="mg-field">
            <Search aria-hidden size={16}/>
            <input type="search" placeholder="Find a recipe" value={search} aria-label="Search menu"
              onKeyDown={clearSearch(()=>browse(selection))}
              onChange={e=>browse(selection,e.target.value)} />
          </label>
          <select aria-label="Menu category" value={filter} onChange={e => browse(e.target.value,search)}>
            <option value="listed">On menu</option>
            <option value="all">All items</option>
            <option value="special">Specials</option>
            <option value="ready">In stock</option>
            <option value="sold">Sold out</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button type="button" className="mg-button mg-preview-toggle" aria-pressed={showBoard}
            aria-label={showBoard?'Edit selection':'Preview menu board'} onClick={() => setShowBoard(v => !v)}>
            {showBoard ? <><Pencil size={15}/> Edit selection</> : <><BookOpen size={15}/> Board</>}
          </button>
        </div>
        <div ref={list} className={'mg-card mg-menu-list' + (showBoard ? ' mg-previewing' : '')}>
          {drinks.length===1&&!query&&filter==='listed'&&
            <p className="mg-copy">One drink can build a following. Add {drinks[0].temp==='hot'?'an iced option':'a hot option'} to reach more guests.</p>}
          {setup&&filter==='ready'&&products.length>0&&listed.length===soldOut.length&&
            <p role="status" className="stock-hint">Check a box to add an item to your menu.</p>}
          {products.map(product => <MenuRow key={product.id} {...props} product={product}
            onSwitch={()=>keep(prev=>new Set(prev).add(product.id))}/>)}
          {!products.length && <div className="mg-stack">
            <p>{query?'No matches for “'+search+'”.':filter==='special'?'Star any recipe to feature it.':
              filter==='listed'&&setup?'List an item or pick a starter menu.':
              filter==='ready'?'Nothing in stock. Bake a batch or order merchandise.':
              filter==='sold'?'Everything on the board is in stock.':'No recipes here yet.'}</p>
            {query&&filter!=='all'?<button type="button" className="mg-button" onClick={()=>browse('all',search)}>Search all items</button>:
              <button type="button" className="mg-button" onClick={()=>browse('all')}>Show all items</button>}
          </div>}
        </div>
        {products.length>0&&filter==='listed'&&listed.length<game.products.length&&
          <button className="mg-button menu-explore" onClick={()=>browse('all')}>
            <BookOpen size={16}/> Browse all {game.products.length} recipes &amp; goods
          </button>}
      </div>
      <div className={'mg-board-wrap' + (showBoard ? ' mg-previewing' : '')} tabIndex={0} role="region" aria-label="Menu board preview">
        <MenuBoard game={game}/>
      </div>
    </div>
  </div>
}

function QuoteDetails({quote}: {quote: ProductionQuote}) {
  if (!quote.packs.length && !quote.blocked) return null
  return <div className="mg-callout mg-warn mg-stack mg-tight" role="status">
    {quote.packs.length > 0 && <>
      <strong>Supplier packs needed</strong>
      {quote.packs.map(line => <span key={line.id} className="mg-between">
        <span>{line.packs} × {line.name}</span>
        <span>{money(line.cost)}</span>
      </span>)}
    </>}
    {quote.blocked && <span>{quote.blocked}</span>}
  </div>
}

function OrderSlip(props: ItemProps & {
  posted:string;receipt:(text:string)=>void;openStock:(item:Product,receipt?:string)=>void
}) {
  const {game, product:source, change, screen, posted,receipt,openStock} = props
  const [current,choose]=useState(false)
  const [transfer,toggle]=useState(false)
  const [requested, setQuantity] = useState(1)
  const compare=previousPrint(source,game.brand)
  const offer=current&&compare?reprintQuote(game,source,requested,transfer):null
  const product=offer?.target??source
  const baking = product.category === 'bakery'
  const first = productionQuote(game, product, requested)
  const maximum = Math.max(1, first.limit)
  const quantity = Math.min(requested, maximum)
  const issue=offer&&requested!==quantity?reprintQuote(game,source,quantity,transfer):offer
  const quote = requested === quantity ? first : productionQuote(game,product,quantity)
  if(issue)quote.blocked=issue.blocked
  const {units, readyAt, charge} = quote
  const waiting = game.batches.filter(b => b.productId === product.id)
  const nextTray = baking && game.phase==='open' && !quote.limit && game.batches.length>0 && Math.min(...game.batches.map(b => unloadAt(game,b)))
  const canSchedule = baking ? !quote.blocked || charge > 0 : quote.limit>0
  const printing = inbound(game,product.id,'merch')
  const reserved = onTickets(game,product)
  const overnight = game.phase !== 'planning'
  const stock=available(game,product)
  const contribution=cents(product.price-product.cost)
  const excess=overBudget(game,charge)
  const buy=useQuote(issue?.confirmation??[units,charge,quote.supplierAt].join('/'),()=>change(()=>{
    const problem=issue?reprint(game,source.id,quantity,transfer,issue.confirmation):
      prepareStock(game,product.id,quantity,charge)
    if(!problem){
      const result=quote.supplierAt?'booked':readyAt?'in the oven':baking?'baked':overnight?'ordered':'delivered'
      const text=units+' '+result+(charge?' · '+money(charge)+' paid':'')
      if(issue)openStock(product.id?product:game.products.at(-1)!,text+(transfer?' · Refill moved':''))
      else receipt(text)
      setQuantity(1)
    }
    return problem
  }))
  return <div className="mg-stack order-slip-page" role="group" aria-label={product.name} id="item-order">
    <div className="mg-row slip-product">
      <ProductArt brand={game.brand} product={product} size={81}/>
      <div className="mg-grow">
        <span className="mg-eyebrow">{baking?'Bake sheet':'Wholesale order'}</span>
        <h3>{product.name}</h3>
        <div className="recipe-slip-actions">
          {issue?product.id&&<button type="button" className="mg-link" onClick={()=>openStock(product)}>
            View {product.name} <ChevronRight size={14}/>
          </button>:<button type="button" className="mg-link" aria-label={`Edit ${product.name}`}
            onClick={()=>screen('edit/'+product.id)}><Pencil size={13}/> Edit design &amp; price</button>}
          {baking&&!props.setup&&<button type="button" className="mg-link"
            onClick={()=>props.go('visit:kitchen/'+product.id+'/'+quantity)}>
            <Wheat size={14}/> Shape by hand
          </button>}
        </div>
      </div>
    </div>
    {compare&&<PrintRun shop={game.brand} product={source} target={issue?.target}
      move={transfer} toggle={toggle} choose={on=>{choose(on);toggle(false);receipt('')}}/>}
    <div className="mg-between slip-count">
      <strong>{stock} ready{reserved>0&&' · '+reserved+' reserved'} · {product.sold} sold</strong>
      <small className={contribution<=0?'mg-warn':''}>{money(product.cost)} cost · {money(contribution)} per sale</small>
    </div>
    {printing>0&&<small className="mg-green">{printing} in print · Paid · Due next opening</small>}
    {!product.enabled && <div className="mg-between slip-list">
      <small className="mg-warn">Off menu</small>
      <button type="button" className="mg-link" onClick={()=>change(()=>editProduct(game,product.id,{enabled:true}))}>
        <Plus size={15}/> List {product.name}
      </button>
    </div>}
    {waiting.map((b,i) => b.readyAt > game.time
      ? <span className="mg-callout" key={i}>{b.qty} {b.supplierAt?'booked · Delivery '+bellTime(b.supplierAt):'in the oven'} · Ready at {bellTime(b.readyAt)}</span>
      : <button type="button" className="mg-primary" key={i} onClick={() => change(() => pullTray(game,b))}>
        <Flame size={16}/> Pull {b.qty} now · Auto at {formatTime(unloadAt(game,b))}
      </button>)}
    {canSchedule && <div className="mg-between slip-quantity">
      <div className="mg-stack mg-tight">
        <strong>{baking ? `${quantity} batch${quantity > 1 ? 'es' : ''} · ${units} pieces` : `${quantity} unit${quantity > 1 ? 's' : ''}`}</strong>
        <small>{!baking ? (overnight?'Due next opening':'Before opening')+' · '+quote.limit+' max' : bakeReady(quote)}</small>
      </div>
      <Stepper name={product.name + (baking ? ' batches' : ' units')} min={1} max={maximum} value={quantity}
        onChange={n=>{receipt('');setQuantity(n)}}/>
    </div>}
    {baking&&canSchedule&&!posted&&bakeNotes(quote)&&<small className="bake-timing">{bakeNotes(quote)}</small>}
    {nextTray ? <div className="mg-callout mg-between"><strong>Oven full</strong> Tray free at {bellTime(nextTray)}</div> :
      (!posted||!canSchedule)&&<QuoteDetails quote={quote}/>}
    {!posted&&!quote.blocked&&excess>0&&<small className="mg-warn" role="status">
      Would put spending {money(excess)} over budget
    </small>}
    {posted ? <div className="slip-receipt">
      <div className="mg-row" role="status"><Check size={16}/> {posted}</div>
      {canSchedule&&<button type="button" className="mg-link" onClick={()=>receipt('')}>
        {baking?'Bake again':'Order again'}
      </button>}
    </div> : canSchedule && <button type="button" className="mg-primary" data-purchase disabled={!!quote.blocked} {...buy}>
      {!baking ? <><PackageOpen size={17}/> {issue?'Order current print':compare?'Order previous print':'Order'} · {money(charge)}</> :
        charge ? <><Wheat size={17}/> Restock &amp; bake {units} · {money(charge)}</> :
        <><Wheat size={17}/> Bake {units} · use pantry stock</>}
    </button>}
    {!issue&&<div className="mg-between slip-auto">
      <div className="mg-stack mg-tight">
        <strong>{baking ? 'Morning batches' : 'Morning refill'}</strong>
        <small>{!product.enabled ? 'Paused until listed' : !product.refill ? 'Automatic prep off' :
          baking ? 'Aim for '+product.refill * BATCH_SIZE + ' each day' : 'Top up to '+product.refill+' each day'}</small>
      </div>
      <Stepper name={product.name + ' morning refill'} max={baking ? 4 : 100} value={product.refill}
        onChange={value => change(() => setRefill(game, product.id, value))}/>
    </div>}
    {!issue&&!baking&&product.enabled&&<MerchDisplay game={game} product={product} stock={stock} reserved={reserved} printing={printing} change={change}/>}
  </div>
}

function Production(props:ProductProps & {selected:string|null;select:(id:string)=>void}){
  const {tab,game,screen,selected,select}=props
  const baking=tab==='bakery'
  const order=useRef<HTMLDivElement>(null)
  // Preserve placement when a product is listed or removed. A shelf
  // shouldn't reorder itself while the player is reaching for a switch.
  const [posted,receipt]=useState('')
  const [products,setProducts]=useState(()=>newestFirst(game.products.filter(p=>p.category===tab))
    .sort((a,b)=>Number(b.enabled)-Number(a.enabled)))
  const active=selected===null?products[0]:products.find(p=>p.id===selected)
  function openStock(item:Product,text=''){
    if(!products.includes(item))setProducts(rows=>{
      const i=active?rows.indexOf(active)+1:0
      return [...rows.slice(0,i),item,...rows.slice(i)]
    })
    receipt(text)
    select(item.id)
  }
  const trays=game.batches.reduce((n,b)=>n+b.qty/BATCH_SIZE,0)
  useLayoutEffect(()=>{
    const view=order.current
    if(!view||!selected)return
    const desk=view.closest('.mg')
    if(!desk)return
    const rect=view.getBoundingClientRect(),bounds=desk.getBoundingClientRect()
    // Keep the item photograph and name above a compact order slip when
    // both fit. This is the only heading for a slip on a small screen.
    const row=view.previousElementSibling?.getBoundingClientRect()
    if(row&&row.bottom<=rect.top+1&&rect.bottom-row.top<=bounds.height){
      if(row.top<bounds.top)desk.scrollTop+=row.top-bounds.top
      else if(rect.bottom>bounds.bottom)desk.scrollTop+=rect.bottom-bounds.bottom
      return
    }
    if(rect.bottom<=bounds.bottom&&rect.top>=bounds.top)return
    view.scrollIntoView({block:rect.height>bounds.height?'start':'nearest'})
  },[selected])
  return <div className="mg-stack product-shelf">
    <div className="mg-between mg-menu-heading">
      <div className="mg-stack mg-tight">
        <h3>{baking?'From the oven':'Branded goods'}</h3>
        <p className="mg-copy">{baking?`${BATCH_SIZE} per tray · Unsold bakes expire at closing`:
          'Custom prints · '+retailRoom(game)+' of '+retailSpace+' stock spaces free'}</p>
      </div>
      <button type="button" className="mg-primary" data-item="new" disabled={game.products.length>=MAX_PRODUCTS}
        onClick={()=>screen('new')}><Plus size={17}/> {baking?'New bake':'Design item'}</button>
    </div>
    {baking&&<div className="mg-between shelf-trays">
      {!props.setup&&<button className="visit-workroom" onClick={()=>props.go('visit:kitchen')}><Flame size={16}/> Visit kitchen →</button>}
      {game.phase==='planning'?<small className="bake-shift">
        <b>Owner prep</b> {formatTime(game.time-DAWN_MINUTES)} – {formatTime(game.time)}
        <span>{benchTime(game)} used</span>
      </small>:<small>Oven · {trays} of {ovenCapacity(game)} trays booked</small>}
    </div>}
    {baking&&!game.equipment.oven.condition&&!props.setup&&<button className="mg-link mg-warn"
      onClick={()=>props.go('equipment')}>Oven stopped · Book service →</button>}
    {products.length>0?<div className="production-split" style={{'--shelf-rows':products.length} as React.CSSProperties}>
      {products.map(product=>{
        const open=product===active
        const count=available(game,product)
        const tray=game.batches.filter(b=>b.productId===product.id).sort((a,b)=>a.readyAt-b.readyAt)[0]
        const printing=inbound(game,product.id,'merch')
        const reserved=onTickets(game,product)
        const morning=product.refill*(baking?BATCH_SIZE:1)
        return <Fragment key={product.id}>
          <div className="mg-menu-row shelf-row" data-open={open}>
            <button type="button" className="mg-product-link" data-item={product.id}
              aria-label={`${baking?'Bake':'Order'} ${product.name}`} aria-expanded={open} aria-controls={open?'item-order':undefined}
              onClick={()=>{receipt('');select(open?'':product.id)}}>
              <ProductArt brand={game.brand} product={product} size={64}/>
              <span className="mg-grow">
                <strong>{product.name}</strong>
                <small className={product.enabled&&!count&&!reserved&&!tray&&!printing?'mg-warn':''}>
                  {!product.enabled?'Off menu':tray&&tray.readyAt<=game.time?'Pull tray':
                    count?count+' ready':tray?'Ready at '+bellTime(tray.readyAt):reserved?reserved+' reserved':printing?'Next opening':'Sold out'}
                  {product.enabled&&!!count&&tray&&tray.readyAt>game.time&&' · Next '+bellTime(tray.readyAt)}
                  {!!count&&reserved>0&&' · '+reserved+' reserved'}
                  {printing>0&&' · '+printing+' in print'}
                  {previousPrint(product,game.brand)&&' · Previous print'}
                  {product.spotlight&&' · House pick'}
                  {product.enabled&&!tray&&morning>0&&(baking?' · '+morning+' every morning':' · Refill to '+morning)}
                </small>
              </span>
              <span className="mg-menu-price">{money(product.price)}<ChevronRight size={15}/></span>
            </button>
            <MenuSwitch {...props} product={product}/>
          </div>
          {open&&<div className="mg-production" ref={order}>
            <OrderSlip {...props} product={product} posted={posted} receipt={receipt} openStock={openStock}/>
          </div>}
        </Fragment>
      })}
      {!active&&<div className="shelf-hint">{baking?'Select a bake to prepare a tray.':'Select a design to order stock.'}</div>}
    </div>:<p className="mg-callout">Start a design to add your first item.</p>}
  </div>
}

export default function Products(props: ProductProps) {
  const {tab, game, view} = props
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const [selected,select]=useState<string|null>(null)
  const [mode, id] = view.split('/')
  const idea=mode==='seasonal'?seasonalMenu(game).choices.find(c=>c.id===id)?.p:undefined
  if (mode) return <Design key={view} {...props} existing={idea??game.products.find(p => p.id === id)} copy={mode === 'copy'||!!idea}
    created={() => {
      const created=game.products.at(-1)!.id
      setFilter('')
      setSearch('')
      select(created)
      props.screen('',created)
    }}/>
  return tab === 'menu' ? <Menu {...props} filter={filter} search={search} setFilter={setFilter} setSearch={setSearch}/> : <Production {...props} selected={selected} select={select}/>
}

function defaultName(game: Game, recipe: ProductDesign) {
  const base = bases.find(b => b.id === recipe.base)!
  const flavor = flavors.find(f => f.id === recipe.flavor)
  const topping = bakeryToppings.find(t => t.id === recipe.topping)
  const temperature = recipe.temp === 'iced' && base.temps.length > 1 ? 'Iced' : ''
  const color = base.category === 'merch' ? colorways.find(([,hex]) => hex === recipe.color)?.[0] : ''
  const first = [temperature, recipe.decaf && 'Decaf', recipe.milk === 'oat' && 'Oat', color,
    flavor?.id && flavor.name, base.name].filter(Boolean).join(' ')
  const full = topping?.id ? first + ' · ' + topping.name : first
  const title = (full.length <= 32 ? full : first).slice(0,32)
  let name = title
  for (let i = 2; game.products.some(p => p.name.toLowerCase() === name.toLowerCase()); i++) {
    name = title.slice(0, 29) + ' ' + i
  }
  return name
}

function Design(props: ProductProps & {existing?: Product; copy: boolean; created: () => void}) {
  const { tab, existing, copy, screen, game, change, go, setup } = props
  const editing = !!existing && !copy
  const seasonal=props.view.startsWith('seasonal/')
  const [through,setThrough]=useState(game.day)
  const until=seasonEnd(game.day)
  const first = bases.find(b => tab === 'menu' ? b.id === 'latte' : b.category === tab)!
  const [draft]=useState(()=>{
    const saved=setup&&recoverRecipe(game)
    return saved&&saved.tab===tab&&saved.view===props.view?saved:null
  })
  const [firstRecipe]=useState<ProductDesign>(()=>existing ?? {
    name: '', price: first.price, base: first.id, temp: first.temps[0], color: colorways[0][1],
    flavor: tab === 'menu' ? 'vanilla' : tab === 'bakery' ? 'berry' : '', topping: '',
  })
  const [recipe, setRecipe] = useState<ProductDesign>(draft?.recipe??firstRecipe)
  const [name, setName] = useState<string | null>(draft ? draft.name : editing ? existing.name : null)
  const [price, setPrice] = useState<number | null>(draft ? draft.price : editing ? existing.price : null)
  const [confirm, setConfirm] = useState(false)
  const [special, setSpecial] = useState(draft ? draft.special : editing ? existing.special : false)
  const canFeature = game.products.filter(p => p.special && (!editing || p.id !== existing.id)).length < MAX_SPECIALS
  const original=seasonal&&recipe.base===firstRecipe.base&&recipe.flavor===firstRecipe.flavor&&
    recipe.topping===firstRecipe.topping&&recipe.temp===firstRecipe.temp&&recipe.milk===firstRecipe.milk&&recipe.decaf===firstRecipe.decaf
  const generated = original ? firstRecipe.name : defaultName(game, recipe)
  const item = designProduct({...recipe, name: name ?? generated})
  item.price = price ?? item.suggested
  const pattern=housePour(item)
  const snapshot=(p:Product,star:boolean)=>JSON.stringify([p.name,p.price,star,p.base,p.temp,p.color,housePour(p),
    p.flavor,p.topping,p.milk,p.decaf,p.edition])
  const [initial] = useState(()=>{
    const start=designProduct({...firstRecipe,name:editing||seasonal?firstRecipe.name:defaultName(game,firstRecipe)})
    return editing?snapshot(start,existing.special):snapshot({...start,price:start.suggested},false)
  })
  const dirty=snapshot(item,special)!==initial||through!==game.day
  useLayoutEffect(()=>{
    if(!setup)return
    if(dirty)keepRecipe(game,{tab,view:props.view,recipe,name,price,special})
    else clearRecipe()
  },[setup,dirty,game,tab,props.view,recipe,name,price,special])
  const discard = useRef<HTMLDialogElement>(null)
  const destination = useRef('')
  useLayoutEffect(() => { props.onDirty?.(dirty) }, [props.onDirty, dirty])
  const leave = (next: string) => {
    if (!dirty) return screen(next)
    destination.current = next
    discard.current?.showModal()
  }
  useLayoutEffect(() => {
    const back = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== 'Escape' ||
        !discard.current || discard.current.open || discard.current.closest('[inert]')) return
      event.stopPropagation()
      event.preventDefault()
      if (confirm) setConfirm(false)
      else leave('')
    }
    document.addEventListener('keydown',back)
    return () => document.removeEventListener('keydown',back)
  })
  const merchandising = item.category === 'merch'
  const locked = editing && printLocked(game,existing)
  const baking = item.category === 'bakery'
  const base = bases.find(b => b.id === item.base)!
  const options = [
    flavors.find(f => f.id === item.flavor), bakeryToppings.find(t => t.id === item.topping),
    item.milk === 'oat' ? {id:'oat', name:'Oat milk'} : null,
    item.decaf ? {id:'decaf', name:'Decaf'} : null,
  ]
  const contribution = cents(item.price - item.cost)
  const cup = ingredientCost({cups:1})
  const takeaway = cents(contribution - cup)
  const duplicate = game.products.some(p => !(editing && p.id === existing.id) && p.name.toLowerCase() === item.name.trim().toLowerCase())
  const changedBase = (id: string) => {
    const next = bases.find(b => b.id === id)!
    setRecipe({...recipe, base: id, temp: next.temps.includes(item.temp) ? item.temp : next.temps[0],
      milk: next.ingredients.milk ? item.milk : 'whole', decaf: !!next.ingredients.beans && item.decaf})
  }
  const firstOrder = !editing && (baking || merchandising) ? productionQuote(game,item) : null
  const excess = overBudget(game,firstOrder?.charge ?? 0)
  const invalid = duplicate || !item.name.trim()
  const warn = !invalid && !firstOrder?.blocked && excess>0
  const deliveryNote = firstOrder?.supplierAt?'Delivery '+bellTime(firstOrder.supplierAt):
    merchandising&&game.phase!=='planning'?'Next opening':''
  const showTime=!invalid&&firstOrder&&(!!deliveryNote||!!firstOrder.readyAt)
  const save = (prepare = false) => change(() => {
    const result = seasonal ? postSeasonalDesign(game,item,through) : editing
      ? editProduct(game, existing.id, {name: item.name, price: item.price, color: item.color, special, pour:item.pour, edition:item.edition})
      : prepare && firstOrder ? addAndPrepare(game,item,special,firstOrder.charge) : addProduct(game, item)
    if (!result) {
      if (editing) screen('')
      else {
        if (special && !prepare) editProduct(game, game.products.at(-1)!.id, {special:true})
        props.created()
      }
    }
    return result
  })
  const priceField = <div className="mg-between recipe-price">
    <div className="mg-stack mg-tight">
      <strong>Menu price</strong>
      <button type="button" className="mg-link" aria-label={'Use suggested '+money(item.suggested)}
        onClick={() => setPrice(null)}>Use suggested {money(item.suggested)}</button>
    </div>
    <Stepper name="Menu price" value={item.price} onChange={setPrice} min={.5} max={99.99} step={.25} currency/>
  </div>
  const whole = baking ? BATCH_SIZE : 1
  const productTitle = seasonal ? 'seasonal drink' : merchandising ? 'merchandise' : baking ? 'baked good' : 'drink'
  const section = tab === 'menu' ? 'menu' : tab === 'bakery' ? 'bakery' : 'merch'
  return <div className="recipe-editor">
    <div className="recipe-page mg-stack">
      <div className="mg-between recipe-nav">
        <button type="button" className="mg-link" onClick={() => leave('')}><ArrowLeft size={16}/> Back to {section}</button>
        {editing && <button type="button" className="mg-button" disabled={game.products.length >= MAX_PRODUCTS}
          onClick={() => leave('copy/' + existing.id)}><Copy size={15}/> Create variation</button>}
      </div>
      <dialog className="mg-draft" ref={discard} aria-labelledby="draft-title" aria-describedby="draft-warning"
        onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation() }}>
        <div className="mg-stack">
          <h2 id="draft-title">Leave this recipe?</h2>
          <p id="draft-warning">Changes to this draft will be lost.</p>
          <div className="mg-between">
            <button type="button" className="mg-button" onClick={() => discard.current?.close()}>Keep editing</button>
            <button type="button" className="mg-danger" onClick={() => {
              discard.current?.close()
              screen(destination.current)
            }}>Discard</button>
          </div>
        </div>
      </dialog>
      <div className="mg-split mg-design">
        <div className="mg-stack recipe-fields">
          <h3>{editing ? 'Edit' : 'New'} {productTitle}</h3>
          {!editing && <>
            {isDrink(item.category) && <Choices name="Drink category" value={item.category} options={categories.filter(c => isDrink(c.id))}
              onChange={id => changedBase(bases.find(b => b.category === id)!.id)}/>}
            <Picker name={merchandising ? 'Style' : 'Base'} value={item.base} options={bases.filter(b => b.category === item.category)}
              onChange={changedBase}/>
            {item.temp && <Choices name="Temperature" options={base.temps.map(t => ({
              id: t!, name: t === 'iced' ? <><Snowflake size={14}/> Iced</> : <><Flame size={14}/> Hot</>,
            }))} value={item.temp} onChange={temp => setRecipe({...recipe, temp: temp as Temp})}/>}
            {item.temp && !!(base.ingredients.milk || base.ingredients.beans) && <div className="mg-row mg-wrap mg-space">
              {!!base.ingredients.milk && <label className="mg-check">
                <input type="checkbox" checked={item.milk === 'oat'}
                  onChange={e => setRecipe({...recipe, milk:e.target.checked ? 'oat' : 'whole'})}/>
                Oat milk
              </label>}
              {!!base.ingredients.beans && <label className="mg-check">
                <input type="checkbox" checked={!!item.decaf} onChange={e => setRecipe({...recipe, decaf:e.target.checked})}/>
                Decaf
              </label>}
            </div>}
            {!merchandising && <div className="mg-grid mg-pair">
              <Picker name="Flavor" value={item.flavor} options={flavors} onChange={flavor => setRecipe({...recipe, flavor})}/>
              <Picker name="Topping" value={item.topping} options={baking ? bakeryToppings : toppings} onChange={topping => setRecipe({...recipe, topping})}/>
            </div>}
          </>}
          {locked&&<p className="mg-copy">{printCommitted(game,existing)?'This print run is committed.':
            existing.refill?'Turn off the morning refill to retire this print.':'This design keeps its previous print.'} Create a variation to change the color or artwork.</p>}
          {merchandising && !locked && <div className="mg-stack mg-tight">
            <span className="mg-field">Color</span>
            <div className="mg-row mg-wrap mg-swatches" role="group" aria-label="Merchandise color">
              {colorways.map(([title, color]) => <button type="button" style={{backgroundColor:color}}
                key={color} aria-label={title} title={title} aria-pressed={color === item.color} onClick={() => setRecipe({...recipe, color})}/>)}
              <input type="color" aria-label="Custom color" title="Custom color" value={item.color}
                onChange={e => setRecipe({...recipe, color:e.target.value})}/>
            </div>
          </div>}
          <label className="mg-field">Menu name
            <input aria-label="Menu name" value={item.name} maxLength={32} onChange={e => setName(e.target.value)}
              placeholder={generated} aria-invalid={duplicate || !item.name.trim()}/>
            {invalid && <span role="alert" className="mg-warn">{duplicate?'That name is in use. Try another.':'Name your item before saving.'}</span>}
          </label>
          {seasonal?until===game.day?<span className="mg-copy">Featured until close</span>:
            <Choices name="Feature duration" value={String(through)} onChange={d=>setThrough(Number(d))}
              options={[{id:String(game.day),name:'Today only'},{id:String(until),name:'Through day '+until}]}/>:
            <label className="mg-check">
            <input type="checkbox" checked={special} disabled={!canFeature} onChange={() => setSpecial(!special)}/>
            {canFeature ? 'Feature as a special' : 'All special slots are in use'}
          </label>}
          {firstOrder && priceField}
          {firstOrder && <QuoteDetails quote={firstOrder}/>}
          {editing && !setup && !isDrink(item.category) && tab === 'menu' && <LinkButton onClick={() => go(item.category)}>
            {baking ? 'Bake a batch' : 'Order more goods'}
          </LinkButton>}
          {editing && (!locked||!existing.refill&&!printCommitted(game,existing)) && <div className="mg-between">
            {confirm ? <>
              <span className="mg-copy">Delete this item?</span>
              <div className="mg-row">
                <button type="button" className="mg-button" onClick={() => setConfirm(false)}>Cancel</button>
                <button type="button" className="mg-danger" onClick={() => change(() => {
                  const result = removeProduct(game,existing.id)
                  if (!result) screen('')
                  return result
                })}>Delete</button>
              </div>
            </> : <button type="button" className="mg-link mg-warn" onClick={() => setConfirm(true)}><Trash2 size={15}/> Delete item</button>}
          </div>}
        </div>
        <div className="mg-stack mg-preview">
          <div className="mg-art-stage">
            <ProductArt brand={locked?existing.printed??game.brand:game.brand} product={item} size={154}/>
            <div className="mg-stack mg-tight">
              <h3>{item.name || generated}</h3>
              <p>{money(item.price)}</p>
              {options.some(option => option?.id) && <div className="mg-extras">
                {options.map(extra => extra?.id &&
                  <span key={extra.id}><i style={{backgroundColor:extras[extra.id]}}/>{extra.name}</span>)}
              </div>}
            </div>
          </div>
          {merchandising&&!locked&&<MerchPrint game={game} recipe={recipe}
            onChange={edition=>setRecipe({...recipe,edition})}/>}
          {pattern&&<div className="recipe-art">
            <span className="mg-eyebrow">Milk art</span>
            <Choices name="Milk art" value={pattern}
              options={pours.map(id=>({id,name:id[0].toUpperCase()+id.slice(1)}))}
              onChange={pour=>setRecipe({...recipe,pour})}/>
          </div>}
          <div className="mg-metrics recipe-costs">
            <Metric name={item.temp ? 'Ingredients' : 'Unit cost'}>{money(item.cost)}</Metric>
            <Metric name={item.temp ? 'For here' : 'Per sale'}><span className={contribution <= 0 ? 'mg-warn' : 'mg-green'}>{money(contribution)}</span></Metric>
            {item.temp ? <Metric name="To go"><span className={takeaway <= 0 ? 'mg-warn' : 'mg-green'}>{money(takeaway)}</span></Metric> :
              <Metric name="Margin">{percent(contribution / item.price)}</Metric>}
          </div>
          {item.temp && <small className="recipe-cup">Per sale after ingredients. To go includes a {money(cup)} cup.</small>}
          {contribution <= 0 ? <p className="mg-callout mg-warn">This price leaves nothing for rent or staff.</p> :
            item.temp && takeaway <= 0 && <p className="mg-callout mg-warn">A cup uses up the margin on this drink.</p>}
          {item.price > item.suggested * 1.25 && <p className="mg-callout mg-warn">A high price may turn some guests away.</p>}
          {!merchandising && <details className="recipe-amounts">
            <summary>{baking ? `Supplies per batch of ${whole}` : 'Ingredients per drink'}</summary>
            <div className="mg-stack mg-tight">
              {Object.entries(item.ingredients).map(([id,qty]) => {
                const ingredient = ingredients.find(i => i.id === id)!
                return <div className="mg-between mg-copy" key={id}>
                  <span>{ingredient.name}</span>
                  <strong className={freeQty(game,id) < qty * whole ? 'mg-warn' : ''}>{Math.round(qty * whole * 100) / 100} {ingredient.unit}</strong>
                </div>
              })}
            </div>
          </details>}
        </div>
      </div>
    </div>
    <div className="recipe-save" data-stock={!!firstOrder} data-warning={warn||showTime||undefined}>
      {firstOrder ? <div className="recipe-note" role="status">
        {invalid ? <span className="mg-warn">{duplicate ? 'Name in use' : 'Name your item'}</span> :
          warn ? <span className="mg-warn">{deliveryNote?deliveryNote+' · ':'Order puts you '}{money(excess)} over budget</span> :
          <span>{firstOrder.blocked ? 'List now, stock later' : merchandising ? (game.phase==='planning'?'Stock one before opening':'Print for next opening') :
            firstOrder.readyAt ? (deliveryNote?deliveryNote+' · ':'')+bakeReady(firstOrder) : firstOrder.charge ? 'Extra stock goes to the pantry' :
            bakeNotes(firstOrder)}</span>}
      </div> : priceField}
      <button type="button" className={firstOrder && !firstOrder.blocked ? 'mg-button' : 'mg-primary'} disabled={invalid} onClick={() => save()}>
        {invalid ? (duplicate ? 'Name in use' : 'Name your item') : seasonal ? <><Star size={16}/> {through===game.day?'Feature today':'Feature to day '+until}</> : editing ? <><Check size={17}/> Save changes</> : <><Plus size={17}/> Add to menu</>}
      </button>
      {firstOrder && <button type="button" className="mg-primary" data-purchase disabled={invalid || !!firstOrder.blocked} onClick={() => save(true)}>
        {merchandising ? <><PackageOpen size={17}/> Add &amp; order 1 · {money(firstOrder.charge)}</> :
          firstOrder.charge ? <><Wheat size={17}/> Add, restock &amp; bake {whole} · {money(firstOrder.charge)}</> :
          <><Wheat size={17}/> Add &amp; bake {whole}</>}
      </button>}
    </div>
  </div>
}
