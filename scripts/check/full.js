const { chromium } = require('playwright-core');
const ROUTES = ['/game','/','/shop','/about','/recipes','/gallery','/contact','/export','/track','/saved',
 '/privacy','/terms','/refunds','/shipping',
 '/product/0','/product/1','/product/2','/product/3','/product/4','/product/5','/product/6','/product/7','/product/8'];

const AUDIT = () => {
  const text = el => (el && el.textContent ? el.textContent.trim() : "");
  const getMeta = (n, a='name') => { const e=document.querySelector(`meta[${a}="${n}"]`); return e? (e.getAttribute("content")||"") : ""; };
  const wordCount = s => (s.match(/\S+/g)||[]).length;
  const cs = w => { w=w.toLowerCase().replace(/[^a-z]/g,""); if(!w)return 0; if(w.length<=3)return 1;
    w=w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/,"").replace(/^y/,"");
    const m=w.match(/[aeiouy]{1,2}/g); return m?m.length:1; };
  const flesch = str => { const se=str.split(/(?<=[.!?])\s+/).filter(s=>wordCount(s)>0);
    const w=str.match(/[A-Za-z']+/g)||[]; if(!se.length||!w.length) return null;
    const sy=w.reduce((a,x)=>a+cs(x),0);
    return Math.max(0,Math.min(100,206.835-1.015*(w.length/se.length)-84.6*(sy/w.length))); };

  const bodyText = document.body ? document.body.innerText : "";
  const F = [];
  const add = (cat,id,pass,detail) => { if(!pass) F.push(cat+' | '+id+' | '+detail); };

  // --- SEO
  const title = document.title||"";
  add('SEO','title', title.length>=10&&title.length<=60, `"${title}" (${title.length})`);
  const desc = getMeta("description");
  add('SEO','meta_description', desc.length>=50&&desc.length<=160, `${desc.length} chars`);
  const h1s = [...document.querySelectorAll("h1")];
  add('SEO','h1', h1s.length===1, `${h1s.length} H1`);
  add('SEO','canonical', !!document.querySelector('link[rel="canonical"]'), 'missing');
  const imgs=[...document.querySelectorAll("img")];
  const bad=imgs.filter(i=>!i.getAttribute("alt")||i.getAttribute("alt").trim()==="");
  add('SEO','img_alt', bad.length===0, `${bad.length}/${imgs.length} missing: `+bad.slice(0,3).map(i=>(i.src||'').split('/').pop().slice(0,40)).join(','));
  add('SEO','viewport', !!getMeta("viewport"), 'missing');
  add('SEO','word_count', wordCount(bodyText)>=300, `${wordCount(bodyText)} words`);
  add('SEO','https', location.protocol==='https:', location.protocol);
  add('SEO','robots_meta', !/noindex/i.test(getMeta("robots")), getMeta("robots"));
  const hs=[...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map(h=>parseInt(h.tagName[1],10));
  let prev=0, order=true, skipAt='';
  for(const l of hs){ if(prev&&l-prev>1){order=false;skipAt='H'+prev+'->H'+l;break;} prev=l; }
  add('SEO','heading_order', order, skipAt);
  const host=location.hostname; let inC=0,exC=0;
  [...document.querySelectorAll("a[href]")].forEach(a=>{ try{ const u=new URL(a.getAttribute("href"),location.href);
    if(u.hostname===host) inC++; else if(/^https?:$/.test(u.protocol)) exC++; }catch(e){} });
  add('SEO','internal_links', inC>=3, `${inC} internal`);

  // --- AEO
  const lds=[...document.querySelectorAll('script[type="application/ld+json"]')];
  let types=[];
  lds.forEach(s=>{ try{ const d=JSON.parse(s.textContent);
    (Array.isArray(d)?d:[d]).forEach(it=>{ if(it&&it["@type"]) types=types.concat(it["@type"]); });
  }catch(e){} });
  add('AEO','schema_present', lds.length>0, 'none');
  const faqH=[...document.querySelectorAll("h2,h3")].filter(h=>/\?\s*$/.test(text(h)));
  add('AEO','faq_schema', types.some(t=>/FAQPage/i.test(t))||faqH.length===0, `${faqH.length} q-headings, no FAQPage`);
  const ols=[...document.querySelectorAll("ol")].some(o=>o.children.length>=3);
  add('AEO','howto_schema', types.some(t=>/HowTo/i.test(t))||!ols, 'ordered list but no HowTo');
  const fp=document.querySelector("article p, main p, p");
  const fpt=text(fp);
  add('AEO','direct_answer_lead', fpt.length>0&&fpt.length<=320&&/[.!?]$/.test(fpt), `${fpt.length} chars: "${fpt.slice(0,70)}"`);
  add('AEO','scannable_formats', (document.querySelectorAll("table").length+document.querySelectorAll("ul,ol").length)>0, 'none');
  add('AEO','author_entity', types.some(t=>/Person|Organization/i.test(t))||!!document.querySelector('[rel="author"],.author,[itemprop="author"]'), 'none');

  // --- GEO
  const sents=bodyText.split(/(?<=[.!?])\s+/).filter(s=>s.trim().length>0);
  const asl=sents.length? sents.reduce((a,s)=>a+wordCount(s),0)/sents.length : 0;
  add('GEO','sentence_clarity', asl>0&&asl<=25, asl.toFixed(1)+' words');
  const fl=flesch(bodyText);
  add('GEO','readability', fl!==null&&fl>=50, fl===null?'n/a':fl.toFixed(0));
  const stats=bodyText.match(/\b\d+(\.\d+)?%|\b\d{4}\b|\$\d+/g)||[];
  add('GEO','concrete_facts', stats.length>=3, `${stats.length} data points`);
  add('GEO','definitional_framing', /\bis (a|an|the)\b|\brefers to\b|\bmeans\b/i.test(bodyText.trim().split(/\s+/).slice(0,150).join(' ')), 'none in first 150 words');
  add('GEO','external_citations', [...document.querySelectorAll('a[href^="http"]')].length>=2, 'few');
  add('GEO','freshness_signal', !!(getMeta("last-modified")||getMeta("article:modified_time","property")||getMeta("date")), 'none');
  const sem=["article","main","section","nav","header","footer","aside"].reduce((s,t)=>s+document.querySelectorAll(t).length,0);
  add('GEO','semantic_html', sem>=3, `${sem}`);
  let bl=0;
  ["nav","footer","aside","header","[class*='ad-']","[id*='ad-']"].forEach(sel=>
    document.querySelectorAll(sel).forEach(el=>bl+=(el.innerText||"").length));
  const br=Math.min(bl/(bodyText.length||1),1);
  add('GEO','signal_to_noise', br<0.5, (br*100).toFixed(0)+'%');

  return F;
};

(async()=>{
  const b=await chromium.launch({channel:'chrome'});
  const p=await b.newPage();
  let totalFail=0;
  for(const r of ROUTES){
    /* SITE lets this run against the local build before deploying; without
       it the audit silently reports the LIVE site, which is why local fixes
       appeared to do nothing. */
    const BASE = process.env.SITE || 'https://rettaikili.vercel.app/';
    await p.goto(BASE.replace(/\/$/,'/')+'#'+r,{waitUntil:'networkidle',timeout:90000});
    await p.waitForTimeout(2600);
    const fails=await p.evaluate(AUDIT);
    totalFail+=fails.length;
    if(fails.length){ console.log('\n### '+r+'  ('+fails.length+' failing)');
      fails.forEach(f=>console.log('   '+f)); }
    else console.log('OK  '+r);
  }
  console.log('\n===== TOTAL FAILING CHECKS: '+totalFail+' =====');
  await b.close();
})();
