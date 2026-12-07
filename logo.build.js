const sharp=require('sharp'),fs=require('fs');
(async()=>{
  await sharp('assets/brand/Rettaikili-Footer-Logo.png').trim({threshold:12})
    .resize({height:120,withoutEnlargement:true}).png({compressionLevel:9}).toFile('assets/brand/logo-h.png');
  await sharp('assets/brand/logo-new-design-1-1-scaled.png').trim({threshold:12})
    .resize({height:620,withoutEnlargement:true}).png({compressionLevel:9}).toFile('assets/brand/logo-full.png');
  for(const f of ['logo-h','logo-full']){
    const m=await sharp('assets/brand/'+f+'.png').metadata();
    console.log(f,m.width+'x'+m.height,(fs.statSync('assets/brand/'+f+'.png').size/1024).toFixed(0)+'KB');
  }
})();
