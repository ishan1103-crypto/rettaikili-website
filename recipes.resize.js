const sharp=require('sharp'),fs=require('fs');
const keys=['pongal','idly','biryani','ghee','saffron','puttu','pulao','pudina','payasam','kanji'];
(async()=>{
  for(const k of keys){
    await sharp('assets/recipes/'+k+'.jpg').resize({width:300,height:300,fit:'cover'}).jpeg({quality:70}).toFile('assets/recipes/'+k+'.sm.jpg');
    console.log(k,(fs.statSync('assets/recipes/'+k+'.sm.jpg').size/1024).toFixed(0)+'KB');
  }
})();
