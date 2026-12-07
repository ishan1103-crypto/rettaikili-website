const sharp=require('sharp'),fs=require('fs');
const keys=['rajabogam','kolam','idly','lovebirds','vip','basmathi','jeera','starrose','mp'];
(async()=>{
  for(const k of keys){
    const src='assets/products/'+k+'.png';
    const buf=await sharp(src).resize({width:600,withoutEnlargement:true})
      .png({compressionLevel:9,quality:82}).toBuffer();
    fs.writeFileSync(src,buf);
    console.log(k,(buf.length/1024).toFixed(0)+'KB');
  }
})();
