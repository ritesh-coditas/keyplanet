// Tiny static server for local play: node serve.js
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const port = Number(process.env.PORT) || 5173;

http.createServer((request, response) => {
  let url;
  try {
    url = decodeURIComponent(request.url.split('?')[0]);
  } catch {
    url = null;
  }
  // A badly formed address must not take the server down.
  if (url === null || url.includes('\0')) {
    response.writeHead(400).end();
    return;
  }
  const file = path.join(__dirname, url === '/' ? 'index.html' : url);
  const type = TYPES[path.extname(file)];
  if (!file.startsWith(__dirname + path.sep) || !type) {
    response.writeHead(404).end();
    return;
  }
  fs.readFile(file, (error, data) => {
    if (error) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' });
    response.end(data);
  });
}).listen(port, '127.0.0.1', () => console.log(`Keyplanet on http://localhost:${port}`));
