// Space Invaders Server — uses only built-in Node.js modules (no npm install needed)
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const SCORES_FILE = path.join(__dirname, 'scores.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript',
  '.css':  'text/css',
  '.json': 'application/json',
  '.png':  'image/png',
  '.ico':  'image/x-icon',
};

function readScores() {
  if (!fs.existsSync(SCORES_FILE)) return [];
  try { return JSON.parse(fs.readFileSync(SCORES_FILE, 'utf8')); }
  catch { return []; }
}
function writeScores(scores) {
  fs.writeFileSync(SCORES_FILE, JSON.stringify(scores, null, 2));
}

function sendJSON(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => { data += chunk; if (data.length > 10000) reject(new Error('Too large')); });
    req.on('end', () => { try { resolve(JSON.parse(data)); } catch { reject(new Error('Bad JSON')); } });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST', 'Access-Control-Allow-Headers': 'Content-Type' });
    return res.end();
  }

  // API: GET leaderboard
  if (req.method === 'GET' && pathname === '/api/leaderboard') {
    return sendJSON(res, 200, readScores().slice(0, 20));
  }

  // API: POST score
  if (req.method === 'POST' && pathname === '/api/score') {
    try {
      const body = await readBody(req);
      const { name, score } = body;
      if (!name || typeof score !== 'number' || score < 0) return sendJSON(res, 400, { error: 'Invalid' });
      const cleanName = String(name).trim().replace(/[<>&"]/g, '').slice(0, 20) || 'Anonymous';
      const entry = { name: cleanName, score: Math.floor(score), date: new Date().toISOString().slice(0, 10) };
      const scores = readScores();
      scores.push(entry);
      scores.sort((a, b) => b.score - a.score);
      const top20 = scores.slice(0, 20);
      writeScores(top20);
      const rank = top20.findIndex(s => s.name === cleanName && s.score === entry.score) + 1;
      return sendJSON(res, 200, { rank, leaderboard: top20 });
    } catch (e) { return sendJSON(res, 400, { error: e.message }); }
  }

  // Static files
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  filePath = path.normalize(filePath);
  if (!filePath.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end('Forbidden'); }

  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`\n  Space Invaders is running!\n  Open: http://localhost:${PORT}\n`);
});
