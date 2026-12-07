/* Local preview server for the RettaiKili site.

   TO RUN:  open a terminal in this folder and type:   node serve.js
   Then open http://localhost:8080 in Chrome. Ctrl+C stops it.

   Why not just double-click index.html? Opening the file directly gives the
   page a "file://" address, and browsers block those pages from contacting
   Supabase — so the admin sign-in and the order form both fail. Serving it
   over http://localhost fixes that.

   Videos are requested by the browser in byte ranges, so this answers 206
   Partial Content and streams the file rather than loading it all into
   memory. Without that, <video> will not play. */

const http = require('http');
const fs   = require('fs');
const path = require('path');

const PORT = 8080;

const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript',
  '.mp4':'video/mp4', '.webm':'video/webm', '.mov':'video/quicktime',
  '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.png':'image/png', '.gif':'image/gif',
  '.svg':'image/svg+xml', '.webp':'image/webp', '.ico':'image/x-icon',
  '.xml':'application/xml', '.txt':'text/plain', '.json':'application/json',
  '.woff':'font/woff', '.woff2':'font/woff2', '.pdf':'application/pdf'
};

const server = http.createServer((req, res) => {
  let rel = decodeURIComponent(req.url.split('?')[0]);
  if (rel === '/') rel = '/index.html';
  /* a folder URL serves its index.html, the way a real host does */
  if (rel.endsWith('/')) rel += 'index.html';

  const full = path.join(__dirname, rel);

  /* never serve anything outside this folder */
  if (!full.startsWith(__dirname)) { res.writeHead(403); res.end('forbidden'); return; }

  fs.stat(full, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404); res.end('not found: ' + rel); return; }

    const type  = types[path.extname(full).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;

    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      const start = m && m[1] ? parseInt(m[1], 10) : 0;
      const end   = m && m[2] ? parseInt(m[2], 10) : stat.size - 1;

      if (isNaN(start) || isNaN(end) || start > end || end >= stat.size) {
        res.writeHead(416, { 'Content-Range': 'bytes */' + stat.size });
        res.end();
        return;
      }

      res.writeHead(206, {
        'Content-Type': type,
        'Content-Range': 'bytes ' + start + '-' + end + '/' + stat.size,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Cache-Control': 'no-cache'
      });
      fs.createReadStream(full, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(full).pipe(res);
  });
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.log('');
    console.log('  Port ' + PORT + ' is already busy.');
    console.log('  The site is probably already running - just open:');
    console.log('    http://localhost:' + PORT);
    console.log('');
    console.log('  If you want to restart it, close the other terminal window first.');
    console.log('');
  } else {
    console.log('  Could not start: ' + e.message);
  }
});

server.listen(PORT, () => {
  console.log('');
  console.log('  RettaiKili site is running.');
  console.log('');
  console.log('    Website     http://localhost:' + PORT);
  console.log('    Dashboard   http://localhost:' + PORT + '/#/admin');
  console.log('');
  console.log('  Leave this window open while you use the site.');
  console.log('  Press Ctrl+C here to stop it.');
  console.log('');
});
