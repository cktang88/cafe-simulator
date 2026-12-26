// Repack the seamless ambientCG CC0 materials for café-sized slabs.
// Unpack each 1K-JPG release inside its matching asset ID directory.
// node tools/marble.mjs path/to/maps [path/to/output]
import {join} from 'node:path'
import sharp from 'sharp'

const [, ,folder,out='public/mat']=process.argv
if(!folder)throw Error('Supply a folder holding the unpacked Marble012 and Marble023 sets')
for(const [name,id] of [['vein','Marble012'],['inkstone','Marble023']]){
  for(const [kind,channel,n,q] of [['Color','d',1024,86],['Roughness','r',512,83],['NormalGL','n',512,91]]){
    const source=join(folder,id,id+'_1K-JPG_'+kind+'.jpg')
    const path=join(out,name+'-'+channel+'.webp')
    const {size}=await sharp(source).resize(n,n).webp({quality:q,effort:6,smartSubsample:true}).toFile(path)
    console.log(path,size)
  }
}
