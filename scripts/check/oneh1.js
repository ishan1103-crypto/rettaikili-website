const {chromium}=require('playwright-core');
const url=require('url').pathToFileURL(require('path').resolve('index.html')).href;
const R=['/','/shop','/about','/recipes','/gallery','/contact','/export','/track','/saved',
 '/privacy','/terms','/refunds','/shipping','/game','/product/0','/recipe/0'];
(async()=>{
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:1280,height:900}});
p.on('pageerror',e=>console.log('PAGEERROR: '+e.message));
let bad=0;
for(const r of R){
  await p.goto(url+'#'+r); await p.waitForTimeout(650);
  const o=await p.evaluate(()=>{
    const h1=[...document.querySelectorAll('h1')];
    const hs=[...document.querySelectorAll('h1,h2,h3,h4,h5,h6')];
    let prev=0,jump='';
    for(const h of hs){const l=+h.tagName[1];
      if(prev&&l-prev>1){jump='H'+prev+'->H'+l;break;} prev=l;}
    return {n:h1.length, txt:h1[0]?h1[0].textContent.trim().replace(/\s+/g,' ').slice(0,34):'-', jump};
  });
  const ok = o.n===1 && !o.jump;
  if(!ok) bad++;
  console.log((ok?'ok  ':'FAIL')+' '+r.padEnd(13)+' h1='+o.n+(o.jump?' '+o.jump:'')+'  "'+o.txt+'"');
}
console.log(bad?(bad+' routes wrong'):'every route: exactly one H1, no jumps');
await b.close();
})();
