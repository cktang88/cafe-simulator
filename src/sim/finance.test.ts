import assert from 'node:assert/strict'
import {test} from 'node:test'
import {
  addProduct, borrow, breakEven, campaigns, closeDay, createGame, dismissOrder, fixedCosts, hire, launchCampaign,
  margin, openDay, RENT, train, type Game,
} from './index'
import {tradingTarget} from './business'
import {cents, spend} from './common'
import {ingredientCost} from './inventory'

function listOnly(g: Game, id: string) {
  for (const p of g.products) p.enabled = p.id === id
  return g.products.find(p => p.enabled)!
}

test('a compulsory takeaway cup can wipe out the entire drink margin', () => {
  const g = createGame(121)
  g.decor.layout.fill(null)
  const filter = listOnly(g, 'filter-hot')
  filter.price = .5
  assert.equal(cents(tradingTarget(g).average), -.02)
  assert.equal(breakEven(g), Infinity)

  filter.enabled = false
  assert.equal(addProduct(g, {base:'black-tea',temp:'hot',price:.5,name:'Chip tea',
    topping:'chips',flavor:'',color:'#ffffff'}), null)
  assert.equal(cents(tradingTarget(g).average), -.10)
  assert.equal(breakEven(g), Infinity)
  const tea = g.products.at(-1)!
  tea.price = 2
  assert.equal(breakEven(g), Math.ceil(RENT / (2 - ingredientCost({...tea.ingredients,cups:1}))))
  g.inventory.cups = {qty:0,par:0,lots:[]}
  assert.equal(tradingTarget(g).available, false)
  assert.equal(breakEven(g), Infinity)
})

test('keeps the no-cups bakery and gift business separate from the drinks counter', () => {
  const g = createGame()
  g.decor.layout.fill(null)
  const cookie = listOnly(g, 'cookie')
  const latte = g.products.find(p => p.id === 'latte-hot')!
  latte.enabled = true
  const takeaway = latte.price - latte.cost - ingredientCost({cups:1})
  const pastry = cookie.price - cookie.cost
  assert.equal(cents(tradingTarget(g).average), cents((.82 * takeaway + .14 * pastry) / .96))
  g.inventory.cups = {qty:0,par:0,lots:[]}
  assert.equal(breakEven(g), Math.ceil(RENT / pastry))
  const mug = listOnly(g, 'mug')
  assert.equal(breakEven(g), Math.ceil(RENT / (mug.price - mug.cost)))
})

test('ads, training, interest, overtime and waste raise the target only once', () => {
  const g = createGame(121)
  assert.equal(hire(g, 'jo'), null)
  const before = tradingTarget(g)
  assert.equal(before.overhead, 180)
  for (const campaign of campaigns) assert.equal(launchCampaign(g, campaign.id), null)
  assert.equal(tradingTarget(g).overhead, 354)
  assert.equal(breakEven(g), Math.ceil(354 / before.average))
  assert.equal(train(g, 'jo'), null)
  assert.equal(tradingTarget(g).overhead, 449)
  assert.equal(breakEven(g), Math.ceil(449 / before.average))
  spend(g, 'improvements', 112)
  spend(g, 'supplies', 20)
  assert.equal(tradingTarget(g).overhead, 449)
  assert.equal(borrow(g, 1000), null)
  assert.equal(openDay(g), null)
  for (const order of [...g.orders]) assert.equal(dismissOrder(g, order.id), null)
  spend(g, 'wages', 2.13)
  g.today.waste = .75
  assert.equal(tradingTarget(g).overhead, 453.38)
  assert.equal(closeDay(g), null)
  assert.equal(tradingTarget(g).overhead, cents(452.63 + g.today.waste))
  assert.equal(tradingTarget(g).balance, margin(g.today))
})

test('remaining items use actual sales, tips and ticket costs, even if the menu changes', () => {
  const g = createGame()
  const mug = listOnly(g, 'mug')
  g.today.sales = 50
  g.today.tips = 2.85
  g.today.costOfGoods = 17
  const t = tradingTarget(g)
  assert.equal(t.earned, 35.85)
  assert.equal(t.balance, -16.15)
  assert.equal(t.remaining, Math.ceil((fixedCosts(g).total - t.earned) / (mug.price - mug.cost)))
  mug.enabled = false
  assert.equal(tradingTarget(g).remaining, Infinity)
  g.today.sales = 80
  assert.equal(tradingTarget(g).remaining, 0)
})

test('house service and measured drink counts drive the price of packaging', () => {
  const g = createGame()
  const latte = listOnly(g, 'latte-hot')
  const cup = ingredientCost({cups:1})
  const cost = latte.price - latte.cost
  g.house = {service:'here',laptops:'always',tables:0,calls:'inside',sound:'social'}
  assert.equal(breakEven(g), Math.ceil(RENT / cost))
  assert.equal(tradingTarget(g).cupCost, 0)
  g.house.service = 'takeaway'
  assert.equal(tradingTarget(g).cupCost, cup)
  assert.equal(breakEven(g), Math.ceil(RENT / (cost - cup)))
  g.house.service = 'both'
  const first = tradingTarget(g)
  assert.equal(cents(first.cupShare), .59)
  g.today.dining = {here:1,away:3,cups:9,ceramics:1}
  const now = tradingTarget(g)
  assert.equal(cents(now.cupShare * 100), 74.5)
  assert(now.average < first.average)
  assert(now.average > cost - cup)
  const old = structuredClone(g)
  delete old.house
  delete old.today.dining
  assert.deepEqual(tradingTarget(old), first)
  g.inventory.cups = {qty:0,par:0,lots:[]}
  assert.equal(tradingTarget(g).average, cost)
  g.house.service = 'takeaway'
  assert.equal(breakEven(g), Infinity)
})
