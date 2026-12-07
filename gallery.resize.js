const sharp=require('sharp'),fs=require('fs');
const files=['Factory','Rice-mill-front','Rice-mill','Paddy','Image-1','Image-2','Image-3','rice-1','Rice-bags'];
(async()=>{
  for(const f of files){
    await sharp('assets/gallery/'+f+'.jpg')
      .resize({width:720,withoutEnlargement:true})
      .jpeg({quality:72})
      .toFile('assets/gallery/'+f+'.sm.jpg');
    const sz=fs.statSync('assets/gallery/'+f+'.sm.jpg').size;
    console.log(f,(sz/1024).toFixed(0)+'KB');
  }
})();
