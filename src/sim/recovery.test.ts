import test from 'node:test'
import assert from 'node:assert/strict'
import {
  acceptSupplierCredit, addProduct, available, bake, borrow, buyStock, cashChange, chooseEvent,
  createGame, editProduct, finishOrder, hire, margin, MAX_LOAN, nextDay, openDay, openingHelp,
  placeFurniture, productionQuote, schedule, serveOrder, setAutoRestock, setHours, startOrder,
  supplierPayment, MINUTES_PER_SECOND, tick, upgradeEquipment, validateGame, type Game,
} from './index'
import {atRegister} from './checkout'
import {cents} from './common'
import {prepareToOpen,supplierOffer} from './recovery'

const ok=(error:string|null)=>assert.equal(error,null)
function stranded(){
  const g=createGame(121)
  g.money=-1190.98
  g.loan=MAX_LOAN
  g.autoRestock=false
  g.decor.layout.fill(null)
  for(const p of g.products)p.stock=0
  for(const s of Object.values(g.inventory)){s.qty=0;s.lots=[]}
  assert(validateGame(g))
  return g
}

function shift(g:Game,owner=false){
  ok(openDay(g))
  while(g.phase!=='report'){
    if(g.event)ok(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)))
    if(owner)for(const order of [...g.orders]){
      if(g.event)break
      if(!g.orders.includes(order))continue
      if(atRegister(order)){
        ok(startOrder(g,order.id))
        if(order.checkoutAt)tick(g,(order.checkoutAt-g.time)/MINUTES_PER_SECOND)
      }
      if(!g.event&&order.assigned==='player'&&order.status==='making'&&order.precision===null)ok(finishOrder(g,order.id,1))
      if(order.assigned==='player'&&order.status==='ready'&&g.orders.includes(order))ok(serveOrder(g,order.id))
    }
    tick(g,owner ? 1 : 1200)
  }
  assert(validateGame(JSON.parse(JSON.stringify(g))))
}

test('seed 121 can trade again after exhausting supplies, wages, furniture and bank credit',()=>{
  const g=createGame(121)
  for(const id of ['jo','mei','ria'])ok(hire(g,id))
  ok(setHours(g,5,15))
  for(const e of g.staff.filter(e=>e.hired))ok(schedule(g,e.id,5,15,e.role))
  ok(borrow(g,MAX_LOAN))
  ok(setAutoRestock(g,false))
  for(const id of ['espresso','prep','oven'] as const)
    for(let i=0;i<2;i++)upgradeEquipment(g,id)
  for(const p of g.products)if(p.temp)ok(editProduct(g,p.id,{enabled:true}))
  const extras={flavor:'',topping:'',color:'#ffffff',price:3.25}
  ok(addProduct(g,{...extras,base:'espresso',name:'Decaf espresso',temp:'hot',decaf:true}))
  ok(addProduct(g,{...extras,base:'cookie',name:'Plain cookie',temp:null}))
  const plain=g.products.at(-1)!
  ok(addProduct(g,{...extras,base:'matcha',name:'Oat matcha',temp:'iced',price:6.5,milk:'oat'}))
  for(let day=0;day<12;day++){
    if(!productionQuote(g,plain,1).blocked)ok(bake(g,plain.id))
    if(!g.products.some(p=>p.enabled&&available(g,p)>0))break
    shift(g)
    ok(nextDay(g))
  }
  for(let i=0;i<g.decor.layout.length;i++)ok(placeFurniture(g,i,null))
  assert(g.money<0)
  assert.equal(g.loan,MAX_LOAN)
  assert(validateGame(g))
  // The cookie and coffee run no longer exhausts the whole pantry. Use
  // the remaining bread blend before requesting emergency credit.
  assert.match(openingHelp(g)!.message,/Bake and list Sesame bagel/)
  ok(bake(g,'bread',2))
  assert.match(openingHelp(g)!.message,/List Country loaf/)
  ok(editProduct(g,'bread',{enabled:true}))
  shift(g)
  ok(nextDay(g))
  const saved=structuredClone(g)
  assert.match(openDay(g)!,/Finance/)
  const offer=openingHelp(g)!.offer!
  assert(offer)
  assert.deepEqual(g,saved)
  ok(acceptSupplierCredit(g,offer.confirmation))
  assert.equal(g.money,0)
  assert.equal(g.supplierDebt,offer.balance)
  for(const k of ['day','history','staff','equipment','decor','brand','visits'] as const)
    assert.deepEqual(g[k],saved[k])
  assert(validateGame(JSON.parse(JSON.stringify(g))))
  // All three people stay on the roster. The owner covers the other hours.
  for(const [i,e] of g.staff.filter(e=>e.hired).entries())ok(schedule(g,e.id,7+i,8+i,e.role))
  shift(g,true)
  assert(g.today.served>0)
  assert(g.money>30.5)
  assert.equal(g.money,cents(saved.money+cashChange(g.today)-cashChange(saved.today)))
  ok(nextDay(g))
  ok(buyStock(g,'beans',1))
  ok(buyStock(g,'cups',1))
  assert.equal(openingHelp(g),null)
})

test('unlisted products, viable plain recipes and affordable orders take priority over credit',()=>{
  const g=stranded()
  const quote=openingHelp(g)!.offer!
  assert(quote)
  const original=structuredClone(g)
  assert(acceptSupplierCredit(g,'unconfirmed'))
  assert.deepEqual(g,original)
  g.products.find(p=>p.id==='mug')!.stock=1
  ok(editProduct(g,'mug',{enabled:false}))
  assert.match(openingHelp(g)!.message,/List Ceramic mug/)
  assert(acceptSupplierCredit(g,quote.confirmation))
  g.products=[]
  for(const id of ['sugar','butter','egg','flour'])g.inventory[id]=createGame().inventory[id]
  assert.match(openingHelp(g)!.message,/Bake and list Cookie/)
  assert(!openingHelp(g)?.offer)
  const decaf=stranded()
  decaf.inventory.decaf=createGame().inventory.decaf
  // No cups and no seats still blocks an otherwise usable drink.
  assert(openingHelp(decaf)?.offer)
  decaf.inventory.cups=createGame().inventory.cups
  assert.match(openingHelp(decaf)!.message,/decaf/i)
  assert(!openingHelp(decaf)?.offer)
  const solvent=stranded()
  solvent.money=0
  solvent.loan=MAX_LOAN-6
  assert.match(openingHelp(solvent)!.message,/Borrow \$6.00/)
  assert(!openingHelp(solvent)?.offer)
  assert(!openingHelp(createGame()))
})

test('a lone mug leaves the door open and the roaster accessible to a cash-strapped café',()=>{
  for(const price of [18,99]){
    const g=stranded()
    g.products.find(p=>p.id==='mug')!.stock=1
    ok(editProduct(g,'mug',{enabled:true,price}))
    const before=structuredClone(g)
    assert.equal(openingHelp(g),null)
    const plan=supplierOffer(g)!
    assert.ok(plan.retailOnly)
    assert.deepEqual(g,before)
    ok(openDay(before))
    assert.equal(supplierOffer(before),undefined)
    const stale=structuredClone(g)
    stale.products.find(p=>p.id==='cookie')!.stock=1
    assert.equal(supplierOffer(stale),undefined)
    assert.ok(acceptSupplierCredit(stale,plan.confirmation))
    assert.equal(stale.money,g.money)
    ok(acceptSupplierCredit(g,plan.confirmation))
    assert.equal(g.money,0)
    assert.equal(g.supplierDebt,plan.balance)
    assert.equal(g.inventory.beans.qty,1000)
    assert.equal(g.inventory.cups.qty,50)
    assert.equal(g.products.find(p=>p.id==='mug')!.stock,1)
    assert.equal(supplierOffer(g),undefined)
    assert.ok(acceptSupplierCredit(g,plan.confirmation))
    assert.ok(validateGame(g))
    ok(openDay(g))
  }
})

test('the roaster leaves merchandise shops and affordable food and drink plans alone',()=>{
  const g=stranded()
  const mug=g.products.find(p=>p.id==='mug')!
  mug.enabled=true
  mug.stock=8
  assert.equal(supplierOffer(g),undefined)
  mug.stock=1
  const full=createGame()
  g.inventory.cups=full.inventory.cups
  g.inventory.decaf=full.inventory.decaf
  assert.equal(supplierOffer(g),undefined)
  g.inventory.cups={qty:0,par:0,lots:[]}
  assert.ok(supplierOffer(g))
  g.money=8.50
  assert.equal(supplierOffer(g),undefined)
  g.money=-1
  g.loan=0
  assert.equal(supplierOffer(g),undefined)
  g.loan=MAX_LOAN
  for(const p of g.products)if(p.temp)p.enabled=false
  assert.equal(openingHelp(g),null)
  assert.equal(supplierOffer(g),undefined)
})

test('opening from existing stock lists the quoted item without changing cash, credit or random sequence',()=>{
  const g=stranded()
  const mug=g.products.find(p=>p.id==='mug')!
  mug.stock=2
  ok(editProduct(g,mug.id,{price:22.75,enabled:false}))
  const before=structuredClone(g)
  const offer=openingHelp(g)!.starter!
  assert.deepEqual(g,before)
  assert.equal(offer.price,22.75)
  assert.equal(offer.bank,0)
  assert.equal(offer.cost,0)
  ok(prepareToOpen(g,offer.confirmation))
  assert.equal(g.products.find(p=>p.id==='mug')!.price,22.75)
  assert.equal(g.products.find(p=>p.id==='mug')!.stock,2)
  assert.equal(g.money,before.money)
  assert.equal(g.loan,before.loan)
  assert.equal(g.seed,before.seed)
  assert.ok(validateGame(g))
  ok(openDay(g))
})
test('opening from a plain recipe stages a unique new design and a tray or decaf drink',()=>{
  for(const drink of [true,false]){
    const g=stranded()
    const original=createGame()
    for(const id of drink?['decaf','cups']:['butter','sugar','flour','egg'])g.inventory[id]=original.inventory[id]
    const occupied=drink?'Decaf espresso':'Cookie'
    ok(editProduct(g,'mug',{name:occupied}))
    const offer=openingHelp(g)!.starter!
    assert.equal(offer.item.name,occupied+' 2')
    assert.equal(offer.cost,0)
    ok(prepareToOpen(g,offer.confirmation))
    const recipe=g.products.at(-1)!
    assert.equal(recipe.name,offer.item.name)
    assert.equal(recipe.price,recipe.suggested)
    assert.equal(recipe.stock,drink?0:6)
    assert.equal(recipe.decaf,drink)
    assert.ok(available(g,recipe)>0)
    assert.equal(g.money,-1190.98)
    assert.equal(g.today.supplies,0)
    assert.ok(validateGame(g))
    ok(openDay(g))
  }
})
test('a quoted packs order charges once, stays atomic on stale terms and requires no financing when funded',()=>{
  const g=stranded()
  g.money=5.15
  g.inventory.cups=createGame().inventory.cups
  const offer=openingHelp(g)!.starter!
  assert.equal(offer.bank,0)
  assert.deepEqual(offer.order.map(line=>[line.id,line.packs]),[['lemon',1],['sugar',1]])
  assert.equal(offer.cost,5.15)
  const changed=structuredClone(g)
  changed.inventory.sugar=createGame().inventory.sugar
  const snapshot=structuredClone(changed)
  assert.ok(prepareToOpen(changed,offer.confirmation))
  assert.deepEqual(changed,snapshot)
  ok(prepareToOpen(g,offer.confirmation))
  assert.equal(g.money,0)
  assert.equal(g.today.supplies,5.15)
  assert.equal(g.today.creditChange,undefined)
  assert.ok(validateGame(g))
  assert.ok(prepareToOpen(g,offer.confirmation))
  assert.equal(g.money,0)
  ok(openDay(g))
})
test('bank-funded recovery borrows only the quoted shortfall, including any overdraft',()=>{
  const g=stranded()
  g.money=-1.36
  g.loan=MAX_LOAN-10
  const offer=openingHelp(g)!.starter!
  assert.equal(offer.bank,7.36)
  assert.equal(offer.cost,6)
  assert.equal(offer.interest,3)
  ok(prepareToOpen(g,offer.confirmation))
  assert.equal(g.money,0)
  assert.equal(g.loan,MAX_LOAN-2.64)
  assert.equal(g.today.creditChange,7.36)
  assert.equal(g.today.supplies,6)
  assert.equal(g.products.find(p=>p.id===offer.item.id)!.stock,1)
  assert.ok(validateGame(g))
  ok(openDay(g))
})

test('terms are binding, the signed delivery adds no free cash and debt is repaid once per close',()=>{
  const g=stranded()
  const initial=openingHelp(g)!.offer!
  g.loan-=20
  assert(acceptSupplierCredit(g,initial.confirmation))
  const offer=openingHelp(g)!.offer!
  assert.equal(offer.bank,20)
  assert.equal(offer.supplies,30.5)
  assert.equal(offer.fee,36.04)
  assert.equal(offer.balance,1237.52)
  ok(acceptSupplierCredit(g,offer.confirmation))
  assert.equal(g.money,0)
  assert.equal(g.loan,MAX_LOAN)
  assert.equal(g.today.sales,0)
  assert.equal(g.today.tips,0)
  assert.equal(g.today.supplies,30.5)
  assert.equal(g.today.other,36.04)
  assert.equal(margin(g.today),-36.04)
  assert.equal(cashChange(g.today),1190.98)
  const signed=structuredClone(g)
  assert(acceptSupplierCredit(g,offer.confirmation))
  assert.deepEqual(g,signed)
  assert.equal(supplierPayment(g,-200),0)
  assert.equal(supplierPayment(g,100),0)
  assert.equal(supplierPayment(g,180),20)
  assert.equal(supplierPayment(g,10000),1237.52)
  shift(g,true)
  assert(g.today.supplierPaid)
  assert.equal(g.supplierDebt,cents(offer.balance-g.today.supplierPaid))
  assert.equal(g.money,cents(cashChange(g.today)-1190.98))
  assert(acceptSupplierCredit(g,offer.confirmation))
})

test('a deleted coffee board gets a fresh, uniquely named listing without discarding designs',()=>{
  const g=stranded()
  g.products=[]
  ok(addProduct(g,{base:'mug',name:'House americano',price:18,topping:'',flavor:'',color:'#ffffff',temp:null}))
  const offer=openingHelp(g)!.offer!
  assert.equal(offer.name,'House americano 2')
  ok(acceptSupplierCredit(g,offer.confirmation))
  assert.equal(g.products.length,2)
  assert.equal(g.products[0].base,'mug')
  assert.equal(g.products[1].price,offer.price)
  assert(validateGame(g))
  ok(openDay(g))
  assert(acceptSupplierCredit(g,offer.confirmation))
})

test('a solo shop can restock, pay off the agreement and keep its reserve',()=>{
  const g=stranded()
  const offer=openingHelp(g)!.offer!
  let paid=0
  for(let day=1;day<=30;day++){
    // Include equipment service and supplies booked by nextDay in today's flow.
    const startingCash=g.money
    const settled=g.supplierDebt===0
    if(day===1)ok(acceptSupplierCredit(g,offer.confirmation))
    else {
      ok(nextDay(g))
      if(g.inventory.beans.qty<1000)ok(buyStock(g,'beans',1))
      if(g.inventory.cups.qty<50)ok(buyStock(g,'cups',1))
    }
    shift(g,true)
    const payment=g.today.supplierPaid??0
    paid=cents(paid+payment)
    assert.equal(g.money,cents(startingCash+cashChange(g.today)))
    assert.equal(g.supplierDebt,cents(offer.balance-paid))
    assert(!payment||g.money>=100)
    if(settled){
      assert.equal(payment,0)
      assert.equal(paid,offer.balance)
      return
    }
  }
  assert.fail('expected the supplier agreement to be paid off within 30 days')
})

test('after the first delivery a solo owner can follow the opening plan out of supplier debt',()=>{
  const g=stranded()
  g.money=-125
  ok(acceptSupplierCredit(g,openingHelp(g)!.offer!.confirmation))
  const before=g.loan
  for(let i=0;i<10;i++){
    shift(g,true)
    if(!g.supplierDebt)break
    ok(nextDay(g))
    const plan=openingHelp(g)?.starter
    if(!plan)continue
    assert.equal(plan.bank,0)
    if(plan.cost>0){
      assert.equal(plan.item.base,'americano')
      assert.ok(plan.cost<=g.money)
    }
    ok(prepareToOpen(g,plan.confirmation))
  }
  assert.equal(g.loan,before)
  assert.equal(g.supplierDebt,0)
  assert.ok(g.money>=100)
})
