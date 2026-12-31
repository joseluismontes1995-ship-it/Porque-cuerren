const http = require('http');
const { WebSocketServer } = require('ws');
const { TikTokLiveConnection, WebcastEvent } = require('tiktok-live-connector');

const PORT = process.env.PORT || 3000;
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Servidor tap tap OK');
});
const wss = new WebSocketServer({ server });

let tiktok = null;
let usuarioActual = '';

function enviar(obj) {
  const texto = JSON.stringify(obj);
  wss.clients.forEach(c => { if (c.readyState === 1) c.send(texto); });
}

function nombreDe(data) {
  const u = data.user || {};
  return u.uniqueId || data.uniqueId || u.nickname || '';
}

function conectarTikTok(uniqueId) {
  if (tiktok && usuarioActual === uniqueId) return;
  if (tiktok) { try { tiktok.disconnect(); } catch (e) {} }
  usuarioActual = uniqueId;
  tiktok = new TikTokLiveConnection(uniqueId, {
    signApiKey: process.env.EULER_API_KEY || undefined
  });

  tiktok.on(WebcastEvent.CHAT, data => {
    enviar({ type: 'chat', user: nombreDe(data), comment: data.comment || '' });
  });
  tiktok.on(WebcastEvent.LIKE, data => {
    enviar({ type: 'like', user: nombreDe(data), count: data.likeCount || 1 });
  });
  tiktok.on(WebcastEvent.GIFT, data => {
    if (data.repeatEnd === false) return;
    const diam = (data.giftDetails && data.giftDetails.diamondCount) || data.diamondCount || 1;
    enviar({ type: 'gift', user: nombreDe(data), diamonds: diam });
  });
  tiktok.on(WebcastEvent.STREAM_END, () => {
    enviar({ type: 'end' });
  });

  tiktok.connect()
    .then(() => { console.log('Conectado a', uniqueId); enviar({ type: 'connected' }); })
    .catch(err => { console.log('Error TikTok', err.message); enviar({ type: 'error', message: err.message }); });
}

wss.on('connection', ws => {
  ws.on('message', msg => {
    try {
      const data = JSON.parse(msg);
      if (data.uniqueId) conectarTikTok(data.uniqueId);
    } catch (e) {}
  });
});

server.listen(PORT, () => console.log('Servidor en puerto', PORT));
