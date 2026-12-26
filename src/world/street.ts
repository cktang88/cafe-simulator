import * as T from 'three'
import {batch,box,group,mat,pbr,random,rod,shape,type Point} from './build'

// Street geometry beyond the shop glazing. The windows and canopy also break
// up direct sunlight, casting real moving shadows onto the floor.
export function street(){
 const g=new T.Group(),r=random(111)
 const pavement=mat(0xb6aa99),asphalt=mat(0x5b5c60),limestone=mat(0xe5dbbd),
 brick=pbr('brick',0xe89c7b,4,3,.6),brick2=pbr('brick',0xffe7cb,3,3,.6),paint=mat(0x1b302c),brass=mat(0xab8156,.3,.66)
 const windows=new T.MeshStandardMaterial({color:0x344858,metalness:.42,roughness:.2,emissive:0x172932})
 const awnings=[mat(0x335245),mat(0x743629),mat(0xe0bb87)]
 box(g,asphalt,0,-.3,0,60,.3,58)
 box(g,pavement,0,-.09,-1.8,16,.135,18.6)
 for(let j=0;j<2;j++){
  const row=group(g,j?17:0,0,j?-4:-20,j?-Math.PI/2:0)
  box(row,pavement,0,-.086,0,55,.139,6)
  for(let i=0;i<7;i++){
   const home=group(row,(i-3)*6.12,0,-1-r()*.6)
   box(home,i%3?brick:brick2,0,6,0,6.1,12,5)
   for(const h of [.36,3.78,7.37,11.9])box(home,limestone,0,h,2.61,6.12,.185,.36)
   for(let k=0;k<3;k++){
    const x=k*1.88-1.88
    for(let l=0;l<3;l++){
     const y=1.61+l*3.63
     box(home,paint,x,y,2.53,1.5,2.71,.12)
     box(home,windows,x,y,2.61,1.33,2.52,.05)
     box(home,limestone,x,y-1.35,2.68,1.65,.158,.27)
     box(home,limestone,x,y+1.34,2.68,1.65,.118,.27)
     box(home,paint,x,y,2.68,.06,2.58,.065);box(home,paint,x,y+.19,2.68,1.33,.064,.065)
    }
   }
   box(home,awnings[i%3],0,3.15,3.15,5.62,.104,1.5).rotation.x=.29
   box(home,awnings[i%3],0,2.83,3.86,5.61,.26,.071)
   for(const pos of [-1,1])box(home,brass,pos*2.78,1.52,2.63,.09,3.04,.115)
  }
 }
 g.traverse(o=>o.castShadow=false);const bark=mat(0x544030),leaves=[0x6d812c,0xb5a02a,0xb45f12,0xe8ab2f,0x7b8d3e].map(c=>mat(c))
 const points:number[]=[],colors:number[]=[]
 const v=new T.Vector3()
 for(const [x,z] of [[-3.6,-10.75],[2.6,-10.8],[7.61,-6.58],[7.75,-1.55],[7.95,3.5]]){
   const main=group(g,x,0,z)
   rod(main,bark,[0,0,0],[.06,3.45,.18],.149,.078)
   for(let i=0;i<18;i++){
     const phi=i*2.4,d=.54+r()*1.71
     const q:Point=[d*Math.cos(phi),2.6+r()*2.1,d*Math.sin(phi)]
     const sub:Point=[q[0]*.52,q[1]-.74,q[2]*.52]
     rod(main,bark,[.04,1.46+i*.088,.05],sub,.054,.03,6)
     rod(main,bark,sub,q,.031,.008,6)
     for(let k=0;k<10;k++){
       const tip:Point=[q[0]+r()*1.7-.85,q[1]+r()*.94-.25,q[2]+r()*1.7-.85]
       rod(main,bark,q,tip,.014,.004,5)
       const color=leaves[Math.floor(r()*leaves.length)].color
       for(let l=0;l<33;l++){
        v.set(x+tip[0]+r()*.98-.49,tip[1]+r()*.58-.28,z+tip[2]+r()*.92-.46)
        const h=.022+r()*.064,angle=r()*6.28,a=Math.sin(angle)*h,b=Math.cos(angle)*h
        points.push(v.x-a,v.y-h*.6,v.z-b,v.x+a,v.y,v.z+b,v.x+b,v.y+h,v.z-a)
        for(let j=0;j<3;j++)colors.push(color.r,color.g,color.b)
       }
     }
   }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals()
 const canopy=shape(g,geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x362000}))
 canopy.name='autumn'
 g.traverse(o=>o.userData.noBake=true)
 return batch(g)
}
