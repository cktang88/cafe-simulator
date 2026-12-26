import * as T from 'three'
import type {Brand,ProductDesign} from '../sim'
import {makeMerch} from './merch'
import {makePastry} from './pastry'
import {makeDrink} from './drink'

export const goods = new Set(['shirt','hat','tote','mug','cup','bottle'])

export async function productModel(p:ProductDesign,b:Brand,detail=true):Promise<T.Group>{
  if(p.temp)return makeDrink(p,detail)
  if(goods.has(p.base))return makeMerch(p,b,detail)
  return makePastry(p,detail,b)
}
