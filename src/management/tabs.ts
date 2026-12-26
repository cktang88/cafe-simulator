import {Armchair,BookOpen,Boxes,ChartNoAxesCombined,Clock3,Croissant,Megaphone,Shirt,Users,Wrench} from 'lucide-react'

export const tabs=[
 ['menu','Menu',BookOpen,'Menu board'],['bakery','Bakery',Croissant,'Bakery'],['merch','Merch',Shirt,'Merchandise'],
 ['stock','Stock',Boxes,'Stockroom'],['staff','Team',Users,'Your team'],['decor','Décor',Armchair,'Floor & décor'],
 ['marketing','Ads',Megaphone,'Advertising'],['hours','Hours',Clock3,'Hours & rules'],
 ['finance','Finance',ChartNoAxesCombined,'Finances'],['equipment','Gear',Wrench,'Equipment'],
] as const
