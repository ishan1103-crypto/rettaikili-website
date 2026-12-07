const { chromium } = require('playwright-core');
const { pathToFileURL } = require('url');
const path = require('path');
const GAMES = ['run','flap','pool','snake','brick','pong','mem','chess','kart','plat','surf','tetris'];
(async()=>{
  const url = 'https://rettaikili.vercel.app/';
  const b = await chromium.launch({channel:'chrome'});
  const ctx = await b.newContext({viewport:{width:1280,height:1000}});
  const p = await ctx.newPage();
  const errs=[]; p.on('pageerror', e=>errs.push(e.message.slice(0,120)));
  await p.goto(url + '#/game', {waitUntil:'domcontentloaded', timeout:60000});
  await p.waitForTimeout(2500);
  await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(b=>/Keep English/i.test(b.textContent));if(x)x.click();});
  for(const gme of GAMES){
    errs.length = 0;
    await p.evaluate(gm=>{const b=document.querySelector('.oops__pick[data-game="'+gm+'"]'); if(b) b.click();}, gme);
    await p.waitForTimeout(700);
    for(const k of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space']){
      await p.keyboard.press(k); await p.waitForTimeout(90);
    }
    const d = await p.evaluate(()=>{
      const c=document.getElementById('oops-canvas');
      const g=c.getContext('2d');
      const im=g.getImageData(0,0,c.width,c.height).data;
      let n=0; for(let i=0;i<im.length;i+=5000) if(im[i]!==0) n++;
      const r=c.getBoundingClientRect();
      return {painted:n>8, w:Math.round(r.width), h:Math.round(r.height)};
    });
    console.log(gme.padEnd(7), d.w+'x'+d.h, d.painted?'draws':'BLANK', errs.length?('ERR '+errs[0]):'');
  }
  await b.close();
})();
