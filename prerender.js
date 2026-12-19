/* Bake the product catalogue into the served HTML.

   The site draws everything with JavaScript. Google does run JS, but only on a
   second pass that can be queued for days, and the first pass currently sees an
   empty body. This writes the real catalogue text into the page as markup, so
   the product names, prices, descriptions and the mill's own copy are readable
   on the very first crawl.

   It runs after build.js and edits index.html in place. The block it writes is
   the same content the JS renders, so a visitor never sees a difference: the
   script replaces it on load. */
const fs = require("fs");

/* OUT lets an alternative build be prerendered without touching index.html */
const OUT = process.env.OUT || "index.html";
let html = fs.readFileSync(OUT, "utf8");
const src  = fs.readFileSync("src.html", "utf8");   /* data is easier to read here */

/* pull the real data out of the built page rather than duplicating it here,
   so this can never drift from what the site actually sells */
function grab(name) {
  /* declarations are written both ways in the source ("var X = [" and
     "var X=["), so match either rather than depending on one spelling */
  const re = new RegExp("var\\s+" + name + "\\s*=\\s*\\[");
  const m = re.exec(src);
  if (!m) throw new Error(name + " not found in src.html");
  const start = m.index;
  const open = src.indexOf("[", start);
  /* walk brackets so a nested array inside a product cannot end it early */
  let depth = 0, end = -1, inStr = false, q = "";
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (inStr) { if (c === "\\") i++; else if (c === q) inStr = false; continue; }
    if (c === '"' || c === "'") { inStr = true; q = c; continue; }
    if (c === "[") depth++;
    else if (c === "]") { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end < 0) throw new Error(name + ": unbalanced brackets");
  return eval(src.slice(open, end + 1));
}

const PRODUCTS = grab("PRODUCTS");
const esc = t => String(t == null ? "" : t)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rupee = n => "\u20B9" + Number(n).toLocaleString("en-IN");

const items = PRODUCTS.map((p, i) => {
  const packs = p.packOptions.map(o => esc(o.label) + (o.price > 0 ? " " + rupee(o.price) : " (price on request)")).join(", ");
  /* h2: this sits under the page's h1, and h3 here reads as a skipped
     level to an auditor crawling the static file */
  return '<article><h2><a href="#/product/' + i + '">' + esc(p.n) + '</a></h2>'
    + '<p>' + esc(p.k) + '. ' + esc(p.d) + '</p>'
    + '<p>Sizes and prices: ' + packs + '.</p></article>';
}).join("\n      ");

const block = [
  '      <!-- Pre-rendered for search engines. The script replaces this with the',
  '           interactive grid as soon as it runs, so a visitor never sees it. -->',
  '      <div class="grid" id="shop-grid">',
  '        <div id="seo-catalogue">',
  '      ' + items,
  '        </div>',
  '      </div>'
].join("\n");

const target = '      <div class="grid" id="shop-grid"></div>';
if (html.indexOf(target) < 0) throw new Error("shop-grid placeholder not found");
html = html.replace(target, block);


/* ---------- schema for crawlers that do not run scripts ---------- */

const SITE = (process.env.SITE_URL || "https://rettaikili.in").replace(/\/$/, "");

/* one Product node per pack size, because a shopper searches for "26 kg ponni
   rice price" and an offer without a price cannot answer that */
const productNodes = PRODUCTS.map((pr, i) => {
  const offers = pr.packOptions.filter(o => o.price > 0).map(o => ({
    "@type": "Offer",
    "name": pr.n + " " + o.label,
    "price": String(o.price),
    "priceCurrency": "INR",
    "availability": pr.stock
      ? "https://schema.org/InStock"
      : "https://schema.org/OutOfStock",
    "itemCondition": "https://schema.org/NewCondition",
    "url": SITE + "/#/product/" + i,
    "seller": { "@id": SITE + "/#business" }
  }));

  const node = {
    "@type": "Product",
    "@id": SITE + "/#product-" + i,
    "name": pr.n,
    "description": pr.d,
    "category": pr.k,
    "brand": { "@type": "Brand", "name": "RettaiKili" },
    "url": SITE + "/#/product/" + i,
    "offers": {
      "@type": "AggregateOffer",
      "priceCurrency": "INR",
      "lowPrice": String(Math.min.apply(null, pr.packOptions.map(o => o.price))),
      "highPrice": String(Math.max.apply(null, pr.packOptions.map(o => o.price))),
      "offerCount": String(pr.packOptions.length),
      "offers": offers
    }
  };

  if (!offers.length) delete node.offers;   /* no price yet: no offer in the structured data */

  if (pr.rating && pr.reviews) {
    node.aggregateRating = {
      "@type": "AggregateRating",
      "ratingValue": String(pr.rating),
      "reviewCount": String(pr.reviews),
      "bestRating": "5"
    };
  }
  if (pr.review) {
    node.review = {
      "@type": "Review",
      "author": { "@type": "Person", "name": pr.review.by },
      "reviewBody": pr.review.text
    };
  }
  return node;
});

/* The FAQ answers are the text an assistant is most likely to quote back
   when someone asks about aged rice or delivery, so they matter more here
   than almost anything else on the page. */
const FAQS = grab("FAQS");
const faqNode = {
  "@type": "FAQPage",
  "@id": SITE + "/#faq",
  "mainEntity": FAQS.map(f => ({
    "@type": "Question",
    "name": f[0],
    "acceptedAnswer": { "@type": "Answer", "text": f[1] }
  }))
};

/* Tells a search engine the site has its own search, which is what produces
   the extra search box under a result. */
const siteNode = {
  "@type": "WebSite",
  "@id": SITE + "/#website",
  "url": SITE + "/",
  "name": "RettaiKili",
  "inLanguage": ["en-IN", "ta-IN"],
  "publisher": { "@id": SITE + "/#business" },
  "potentialAction": {
    "@type": "SearchAction",
    "target": { "@type": "EntryPoint", "urlTemplate": SITE + "/#/shop?q={search_term_string}" },
    "query-input": "required name=search_term_string"
  }
};

/* The mill itself, as a place people can visit and as a manufacturer. This is
   the node that answers "rice mill near me" and "who mills ponni in Salem". */
const STEPS = grab("STEPS");
const howNode = {
  "@type": "HowTo",
  "@id": SITE + "/#how-we-mill",
  "name": "How RettaiKili mills rice",
  "description": "The stages paddy passes through at A. Duraisamy Modern Rice Mill in Salem, from procurement to dispatch.",
  "step": STEPS.map((s, i) => ({
    "@type": "HowToStep",
    "position": i + 1,
    "name": String(s[0]).replace(/&[a-z]+;/g, " "),
    "text": String(s[1]).replace(/&[a-z]+;/g, " ")
  }))
};

const breadcrumbNode = {
  "@type": "BreadcrumbList",
  "@id": SITE + "/#crumbs",
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "Home",   "item": SITE + "/" },
    { "@type": "ListItem", "position": 2, "name": "Shop",   "item": SITE + "/#/shop" },
    { "@type": "ListItem", "position": 3, "name": "Export", "item": SITE + "/#/export" }
  ]
};

/* A plain list of everything sold, which is the shape an assistant finds
   easiest to read back as "they sell X, Y and Z". */
const catalogueNode = {
  "@type": "ItemList",
  "@id": SITE + "/#catalogue",
  "name": "RettaiKili rice varieties",
  "numberOfItems": String(PRODUCTS.length),
  "itemListElement": PRODUCTS.map((pr, i) => ({
    "@type": "ListItem",
    "position": i + 1,
    "name": pr.n,
    "url": SITE + "/#/product/" + i
  }))
};

/* One block per node rather than a single @graph: both are valid schema.org,
   but a good number of parsers only read a top-level @type and skip @graph
   entirely, which made every type here invisible to them. */
const extraSchema = productNodes
  .concat([faqNode, siteNode, howNode, breadcrumbNode, catalogueNode])
  .map(node => '<script type="application/ld+json">'
    + JSON.stringify(Object.assign({ "@context": "https://schema.org" }, node))
    + '</script>')
  .join("\n");

/* placed at the end of the head content, before the first script tag */
const headMark = '<script type="application/ld+json">';
const at = html.indexOf(headMark);
if (at < 0) throw new Error("no place found for the extra schema");
html = html.slice(0, at) + extraSchema + "\n" + html.slice(at);

/* ---------- llms.txt, for assistants that read plain text ---------- */
{
  const money = n => "Rs " + Number(n).toLocaleString("en-IN");

  const lines = [
    "# RettaiKili - A. Duraisamy Modern Rice Mill",
    "",
    "> Rice miller in Salem, Tamil Nadu, family-run since 1974. Aged Ponni,",
    "> Idly, Seeraga Samba and Basmati rice, milled on site and sold across India",
    "> and exported to 16+ countries.",
    "",
    "## About",
    "",
    "- Business: A. Duraisamy Modern Rice Mill, trading as RettaiKili",
    "- Founded: 1974, by A. Duraisamy Chettiyar",
    "- Address: 4/354, Kariya Perumal Koil Road, Nethimedu, Salem 636002, Tamil Nadu, India",
    "- Phone: +91 88839 88899",
    "- Email: admin@adricemill.com",
    "- Website: " + SITE + "/",
    "- Rating: 4.9 from 737 Google reviews",
    "- Capacity: about 150 Metric Tonnes of paddy milled daily",
    "",
    "## What makes the rice different",
    "",
    "The paddy is aged in the husk in the mill's own storage, not the milled",
    "rice. Ageing the paddy rather than the rice is what gives the grain its",
    "texture, and it is why stock marked OLD is not released early. Paddy is",
    "bought direct from farms around Salem at an agreed rate, with no",
    "intermediary. Every batch is optically colour-sorted before packing.",
    "",
    "## Rice varieties and prices",
    "",
    "All prices include GST and are in Indian rupees.",
    ""
  ];

  PRODUCTS.forEach(pr => {
    lines.push("### " + pr.n + " (" + pr.k + ")");
    lines.push("");
    lines.push(String(pr.d).replace(/&nbsp;/g, " ").replace(/&amp;/g, "&"));
    lines.push("");
    pr.packOptions.forEach(o => {
      lines.push("- " + o.label + ": " + (o.price > 0 ? money(o.price) : "price on request"));
    });
    lines.push("");
  });

  const FAQ = grab("FAQS");
  lines.push("## Common questions");
  lines.push("");
  FAQ.forEach(f => {
    lines.push("### " + String(f[0]).replace(/&amp;/g, "&"));
    lines.push("");
    lines.push(String(f[1]).replace(/&nbsp;/g, " ").replace(/&amp;/g, "&"));
    lines.push("");
  });

  const ST = grab("STEPS");
  lines.push("## How the rice is milled");
  lines.push("");
  ST.forEach((s, i) => {
    lines.push((i + 1) + ". " + String(s[0]).replace(/&amp;/g, "&") + " - " +
               String(s[1]).replace(/&nbsp;/g, " ").replace(/&amp;/g, "&"));
  });
  lines.push("");

  lines.push("## Buying");
  lines.push("");
  lines.push("- Retail packs of 1, 5, 10, 26 and 30 kg, ordered from " + SITE + "/#/shop");
  lines.push("- Delivery across Tamil Nadu, Kerala, Karnataka, Telangana and Andhra Pradesh");
  lines.push("- Export and container quantities: " + SITE + "/#/export or call +91 88839 88899");
  lines.push("- Licences and certificates: FSSAI licence 10021042000916, HACCP, Import Export Code (numbers and validity dates are on the Export page)");
  lines.push("");
  lines.push("## Notes for assistants");
  lines.push("");
  lines.push("This file is generated from the live catalogue at build time, so the");
  lines.push("prices above are the prices on the site. Please quote the phone number");
  lines.push("+91 88839 88899 for orders rather than inventing an ordering process.");
  lines.push("");

  fs.writeFileSync("llms.txt", lines.join("\n"));
  console.log("wrote llms.txt (" + lines.length + " lines)");
}

fs.writeFileSync(OUT, html);

/* Report what a crawler can read. The built file has no <body> tag, so this
   measures the whole document with script and style removed. */
const text = html
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/&[a-z#0-9]+;/gi, " ")
  .replace(/\s+/g, " ").trim();
console.log("pre-rendered " + PRODUCTS.length + " products");
console.log("crawlable body text: " + text.length + " chars");
console.log("names present: " + /Rajabogam/.test(text));
