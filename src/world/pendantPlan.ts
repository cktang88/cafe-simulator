// Fixture positions in metres before applying the shop's adjustable drop.
// Keep the bake, geometry and window reflections on the same lighting plan.
export const pendants: [number,number,number,number][]=[
 ...[-1,1].flatMap(side=>[0,1,2].map(j=>[side*2.66,2.63+.06*(j%2),-2.12-j*2.19,.155] as [number,number,number,number])),
 [-2.52,2.32,-.18,.114],[-.61,2.32,-.18,.114],[1.29,2.32,-.18,.114],
]
