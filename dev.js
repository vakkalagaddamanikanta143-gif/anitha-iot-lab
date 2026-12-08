// Local server for testing on your laptop:  npm run dev  ->  http://localhost:3000
const http = require('http'), fs = require('fs'), path = require('path');
process.env.SESSION_SECRET ||= 'local-development-secret-only';
process.env.ADMIN_PASSWORD ||= 'admin123';
process.env.JUDGE_PASSWORD ||= 'judge123';
const api = require('./api/index.js');
const root = path.join(__dirname, 'public');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const port = process.env.PORT || 3000;
// listens on this laptop only; passwords above are for local testing
http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/api') return api(req, res);
  const file = path.join(root, url === '/' ? 'index.html' : path.normalize(url));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end('Not found'); }
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log('Open http://localhost:' + port + '   (admin123 / judge123)'));
