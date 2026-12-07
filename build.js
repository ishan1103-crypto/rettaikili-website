const fs=require('fs');

/* Prefer a .webp beside the original. Every browser in use supports WebP, so
   there is no need to ship both; the fallback is only here so a missing
   conversion degrades to the original rather than throwing. */
function webp(p){
  const w = p.replace(/\.(png|jpe?g)$/i, '.webp');
  return fs.existsSync(w) ? w : p;
}
/* Images used to be inlined as base64 here. That made the page 3.5 MB of
   HTML which every visitor downloaded and parsed before anything showed,
   and base64 is a third larger than the file and never cached. They are
   served as files now; the name stays so the calls below read the same. */
function inline(p){
  return webp(p);
}

const keys=['rajabogam','kolam','idly','lovebirds','vip','basmathi','jeera','starrose','mp','sonamasoori','agedponni'];
const map={};
for(const k of keys) map[k]=inline('assets/products/'+k+'.png');
map.logoH=inline('assets/brand/logo-h.png');
/* the medallion on its own, for the floating button */
map.parrotBadge=inline('assets/brand/parrot-badge.png');
/* the UPI QR is a real asset the build needs, not a temp file */
map.upiQr=fs.readFileSync('assets/data/upi-qr.txt','utf8').trim();
map.logoFull=inline('assets/brand/logo-full.png');
// 5 kg / 10 kg pack shots and the multi-size "family" shot, so a product page
// can show its own full size range
/* Served as files: these only appear once a visitor picks a pack size on a
   product page, so inlining them charged every visitor 1.35 MB for pictures
   most of them never see. The main pack shot stays inlined -- that one is in
   the shop grid and needs to be there on first paint. */
for (const f of fs.readdirSync('assets/products')) {
  const m = f.match(/^(.+)_(5|10|all)\.png$/);
  if (m) map[m[1] + '_' + m[2]] = webp('assets/products/' + f);
}
for (const k of ['hyundai','tata','ambuja','ammantry'])
  map['client-'+k]=inline('assets/clients/'+k+'.jpg');
const gal={paddy:'Paddy',mill1:'Image-1',mill2:'Image-2',mill3:'Image-3',rice1:'rice-1',millfront:'Rice-mill-front',factory:'Factory',bags:'Rice-bags'};
for(const k in gal) map[k]=inline('assets/gallery/'+gal[k]+'.sm.jpg');
const recipeKeys=['pongal','idly','biryani','ghee','saffron','puttu','pulao','pudina','payasam','kanji','neerdosa','coconut','mushroom','mango','prawn','cutlet',
  'chickenbiryani','tiranga','riceballs','mintrice','moongpongal','navratan','pohaidli','manchurian','paneerpulao',
  /* carried over from the old WordPress site before the domain moved */
  'eggbiryani','chettinadveg','puliyodarai','donne','tomatobath','brinji','palak','ellu','cashew','soya',
  'chitranna','bonda','vadam','sweetpoori','unniyappam'];
/* Served as files, not inlined: a visitor who never opens the recipes page
   should not pay for forty photographs of food on their first load. */
for(const k of recipeKeys) map['recipe-'+k]=webp('assets/recipes/'+k+'.sm.jpg');
// certificate scans, shown on the certifications section
for (const k of ['iso','fssai','haccp','halal','iec']) {
  const p = 'assets/certs/' + k + '.sm.jpg';
  if (fs.existsSync(p)) map['cert-' + k] = inline(p);
}
// reel poster frames, so each video shows a preview before it plays
if (fs.existsSync('assets/posters')) {
  for (const f of fs.readdirSync('assets/posters')) {
    if (f.endsWith('.jpg')) map['poster_' + f.replace('.jpg','')] =
      webp('assets/posters/' + f);
  }
}

/* SRC and OUT let an alternative theme be built alongside the live one:
   SRC=src.alt.html OUT=index.alt.html node build.js */
const SRC=process.env.SRC||'src.html';
const OUT=process.env.OUT||'index.html';
let h=fs.readFileSync(SRC,'utf8');
h=h.split('/*PARROT_CURSOR*/').join('data:image/png;base64,'+fs.readFileSync('assets/brand/logo-cursor.png').toString('base64'));
h=h.replace('/*IMGS_PLACEHOLDER*/','var IMGS='+JSON.stringify(map)+';');

/* The parrot model, inlined so the page needs no second request.
   NOTE: this asset is CC-BY-NC-4.0 (no commercial use), so PARROT3D stays
   off by default and the model is only inlined when RK_PARROT=1 is set at
   build time. A normal build ships an empty string and no model data. */
const wantParrot = process.env.RK_PARROT === '1';
const parrotData = wantParrot
  ? 'data:model/gltf-binary;base64,' +
    fs.readFileSync('assets/models/parrots.glb').toString('base64')
  : '';
h=h.split('/*PARROT_GLB*/').join(parrotData);
if(wantParrot) console.log('  + parrot model inlined (NC-licensed - do not deploy)');
/* Stamp the build date so crawlers and AI answer engines can see the page is current. */
const buildDate=new Date().toISOString().slice(0,10);
h=h.split('/*BUILD_DATE*/').join(buildDate);
h=h.split('/*BUILD_DATE_HUMAN*/').join(
  new Date().toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}));
/* The site's own address, in one place. Canonical, share cards, structured
   data, sitemap and robots all take it from here, so moving to a new domain
   is one line in site-url.txt (or SITE_URL=... for a one-off build). */
const SITE=(process.env.SITE_URL||fs.readFileSync('site-url.txt','utf8')).trim().replace(/\/$/,'');
h=h.split('https://rettaikili.in').join(SITE);
for(const f of ['robots.txt','sitemap.xml']){
  const src=fs.readFileSync('seo/'+f,'utf8');
  fs.writeFileSync(f, src.split('https://rettaikili.in').join(SITE).split('@LASTMOD@').join(new Date().toISOString().slice(0,10)));
}
fs.writeFileSync(OUT,h);
console.log('built '+OUT+' —',(h.length/1024/1024).toFixed(2),'MB');

/* Bake the catalogue into the HTML for search engines. */
require('child_process').execFileSync(process.execPath, ['prerender.js'],
  { stdio: 'inherit', env: { ...process.env, OUT, SITE_URL: SITE } });
