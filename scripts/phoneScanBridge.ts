import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import type { Plugin, ViteDevServer, PreviewServer } from 'vite';

const API = '/__kaiwriter/phone-scan/';
const TTL = 10 * 60_000, MAX_BODY = 24 * 1024 * 1024, MAX_PAGES = 10, MAX_PAGE = 5 * 1024 * 1024;
type Scan = { name: string; type: string; base64: string };
type Status = 'waiting' | 'received' | 'saved' | 'cancelled';
type Session = { server: Server; timer: NodeJS.Timeout; phone: string; desktop: string; origin: string; expires: number; status: Status; scans?: Scan[] };
const token = () => randomBytes(32).toString('base64url');
const privateAddress = (address: string) => {
  const a = address.split('.').map(Number);
  return a.length === 4 && a.every(x => Number.isInteger(x) && x >= 0 && x <= 255) && (a[0] === 10 || (a[0] === 172 && a[1] >= 16 && a[1] <= 31) || (a[0] === 192 && a[1] === 168));
};
export function phoneScanAddresses() {
  try { return Object.entries(networkInterfaces()).flatMap(([name, entries]) => (entries ?? []).filter(e => e.family === 'IPv4' && !e.internal && privateAddress(e.address)).map(e => ({ address: e.address, name }))); } catch { return []; }
}
function bearer(req: IncomingMessage, expected: string) {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return false;
  const actual = Buffer.from(header.slice(7)), wanted = Buffer.from(expected);
  return actual.length === wanted.length && timingSafeEqual(actual, wanted);
}
function send(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(data));
}
function body(req: IncomingMessage, max: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks: Buffer[] = [];
    const len = Number(req.headers['content-length'] ?? 0);
    if (req.headers['content-type'] !== 'application/json' || !Number.isFinite(len) || len > max) { reject(new Error('Invalid or oversized request')); req.resume(); return; }
    req.on('data', (chunk: Buffer) => { size += chunk.length; if (size > max) { req.destroy(); reject(new Error('Request too large')); } else chunks.push(chunk); });
    req.on('error', reject); req.on('aborted', () => reject(new Error('Request interrupted')));
    req.on('end', () => { if (size > max) return; try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('Invalid request')); } });
  });
}
export function validatePhoneScans(value: unknown): Scan[] {
  if (!Array.isArray(value) || !value.length || value.length > MAX_PAGES) throw new Error('Choose 1–10 photos.');
  let total = 0;
  return value.map((image, index) => {
    if (!image || typeof image !== 'object') throw new Error('Invalid photo.');
    const { type, base64 } = image as Partial<Scan>;
    if (type !== 'image/jpeg' && type !== 'image/png' && type !== 'image/webp') throw new Error('Use JPEG, PNG or WebP images.');
    if (typeof base64 !== 'string' || base64.length > Math.ceil(MAX_PAGE / 3) * 4 || base64.length % 4 !== 0 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(base64)) throw new Error('Invalid photo or photo exceeds 5 MiB.');
    const bytes = Buffer.from(base64, 'base64'); total += bytes.length;
    if (bytes.length > MAX_PAGE || total > 16 * 1024 * 1024) throw new Error('Transfer up to 16 MiB at a time.');
    const jpeg = bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const png = bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const webp = bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    if (!(type === 'image/jpeg' ? jpeg : type === 'image/png' ? png : webp)) throw new Error('File contents do not match the photo type.');
    return { type, base64, name: 'Phone scan ' + (index + 1) + (jpeg ? '.jpg' : png ? '.png' : '.webp') };
  });
}
const phoneHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KaiWriter phone scan</title><link rel="stylesheet" href="/phone.css"><script defer src="/phone.js"></script></head><body><main><h1>Send scans to KaiWriter</h1><p>Take photos or select existing images, then send them to the computer that showed this QR code. Keep this page open until the computer saves them.</p><p class="notice">Use a trusted private Wi-Fi network. The local HTTP transfer is not encrypted. For sensitive documents, use Continuity Camera or a cable.</p><label>Take a photo<input id="camera" type="file" accept="image/*" capture="environment"></label><label>Choose photos<input id="photos" type="file" accept="image/*" multiple></label><ul id="list"></ul><p id="status" role="status">Connecting…</p><button id="send" disabled>Send to computer</button></main></body></html>`;
const phoneCss = `*{box-sizing:border-box}body{font:16px system-ui,sans-serif;background:#f5f7fa;color:#14243a;margin:0}main{max-width:540px;margin:0 auto;padding:24px}h1{font-size:25px;margin:0 0 12px}p{line-height:1.5}.notice{padding:12px;background:#fff3ce;border-radius:10px;font-size:14px}label,button{display:block;background:#fff;border:1px solid #ccd5df;border-radius:10px;padding:13px;margin:14px 0;width:100%;font:inherit}input{display:block;max-width:100%;margin-top:8px}button{background:#1357b7;color:white;font-weight:bold}button:disabled{opacity:.5}ul{padding:0;list-style:none}li{display:flex;align-items:center;gap:10px;margin:8px 0}li img{width:55px;height:65px;object-fit:contain;background:#fff}li button{width:auto;padding:8px;margin-left:auto;background:#fff;color:#14243a}#status{min-height:2em}`;
const phoneJs = `'use strict';
const secret = location.hash.slice(1); if(secret)history.replaceState(null,'',location.pathname);
const camera=document.getElementById('camera'), photos=document.getElementById('photos'), list=document.getElementById('list'), status=document.getElementById('status'), send=document.getElementById('send');
const queue=[]; let connected=false, sending=false, sent=false, pollTimer;
function render(){list.replaceChildren(...queue.map((p,i)=>{const li=document.createElement('li'),img=document.createElement('img'),label=document.createElement('span'),button=document.createElement('button');img.src='data:'+p.type+';base64,'+p.base64;img.alt='Photo '+(i+1);label.textContent='Page '+(i+1);button.textContent='Remove';button.type='button';button.disabled=sending||sent;button.onclick=()=>{queue.splice(i,1);render()};li.append(img,label,button);return li}));send.disabled=!connected||!queue.length||sending||sent;camera.disabled=photos.disabled=!connected||sending||sent;}
async function request(path,options={}){const response=await fetch(path,{...options,headers:{Authorization:'Bearer '+secret,...options.headers},cache:'no-store'});if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||'The receiving session is unavailable. Generate a new QR code on the computer.')}return response.json();}
async function convert(file){if(file.size>25*1024*1024)throw new Error('Photo exceeds 25 MiB.');const url=URL.createObjectURL(file);try{const image=new Image();image.src=url;await image.decode();if(!image.naturalWidth||!image.naturalHeight)throw new Error('Photo could not be decoded.');const scale=Math.min(1,2400/Math.max(image.naturalWidth,image.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);const base64=canvas.toDataURL('image/jpeg',0.91).split(',')[1];canvas.width=canvas.height=0;if(!base64||base64.length>5*1024*1024*4/3)throw new Error('Photo is too large after preparation.');return {type:'image/jpeg',base64};}finally{URL.revokeObjectURL(url);}}
async function add(input){const files=Array.from(input.files||[]);input.value='';if(!files.length)return;if(queue.length+files.length>10){status.textContent='Choose no more than ten pages per transfer.';return}sending=true;render();try{const prepared=[];for(const file of files){status.textContent='Preparing photo…';prepared.push(await convert(file));}if([...queue,...prepared].reduce((n,p)=>n+p.base64.length,0)>16*1024*1024*4/3)throw new Error('Choose fewer images (16 MiB total).');queue.push(...prepared);status.textContent=queue.length+' page(s) ready to send.';}catch(error){status.textContent=error.message+' Try a JPEG or PNG photo.';}finally{sending=false;render();}}
camera.onchange=()=>void add(camera);photos.onchange=()=>void add(photos);
async function poll(){try{const r=await request('/status');connected=true;if(r.status==='saved'){status.textContent='Saved on your computer. You can close this page.';queue.length=0;sent=true;render();return}if(r.status==='cancelled'){connected=false;status.textContent='The computer cancelled this scan. Your original photos are unchanged.';render();return}if(r.status==='received'){sent=true;status.textContent='Received by your computer. Review the pages and save the scan there.';}else if(sent){sent=false;status.textContent='Ready to send again.';}else if(!queue.length){status.textContent='Connected. Take a photo or choose photos.';}render();pollTimer=setTimeout(poll,1800);}catch(error){connected=false;status.textContent=error.message+' Keep your originals until the computer confirms saving.';render();}}
send.onclick=async()=>{if(sending||sent)return;sending=true;clearTimeout(pollTimer);render();status.textContent='Sending to computer…';try{await request('/upload',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(queue)});sent=true;status.textContent='Received by your computer. Review and save there.';}catch(error){status.textContent=error.message;}finally{sending=false;render();void poll();}};
if(!/^[A-Za-z0-9_-]{43}$/.test(secret)){status.textContent='Scan a fresh QR code from your computer.';render()}else{void poll()}
`;
/** Local-only receiver. A dedicated LAN listener never exposes Vite or project files. */
export function phoneScanBridge(): Plugin {
  let current: Session | undefined, starting = false;
  function close(s = current) { if (!s) return; clearTimeout(s.timer); s.scans = undefined; s.server.closeAllConnections(); s.server.close(); if (current === s) current = undefined; }
  function finish(s: Session, status: 'saved' | 'cancelled') { s.status = status; s.scans = undefined; clearTimeout(s.timer); s.timer = setTimeout(() => close(s), 60_000); s.timer.unref(); }
  async function start(address: string) {
    if (starting || (current && (current.status === 'waiting' || current.status === 'received'))) throw new Error('A receiving session is already active. Cancel it or wait for expiry.');
    if (!phoneScanAddresses().some(a => a.address === address)) throw new Error('Choose a current private network address.');
    close(); starting = true;
    const phone = token(), desktop = token(), expires = Date.now() + TTL;
    let session: Session | undefined;
    const server = createServer(async (req, res) => {
      const s = session;
      if (!s || req.headers.host !== new URL(s.origin).host || (req.headers.origin && req.headers.origin !== s.origin)) { send(res, 403, { error: 'Invalid receiving address.' }); return; }
      const pathname = req.url;
      if (req.method === 'GET' && ['/', '/phone.css', '/phone.js'].includes(pathname ?? '')) {
        const html = pathname === '/', css = pathname === '/phone.css';
        res.writeHead(200, { 'Content-Type': html ? 'text/html; charset=utf-8' : css ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" });
        res.end(html ? phoneHtml : css ? phoneCss : phoneJs); return;
      }
      if (!bearer(req, s.phone)) { send(res, 403, { error: 'Invalid QR code. Open a fresh receiving code.' }); return; }
      if (req.method === 'GET' && pathname === '/status') { send(res, 200, { status: s.status }); return; }
      if (req.method === 'POST' && pathname === '/upload' && req.headers.origin === s.origin && s.status === 'waiting' && Date.now() < s.expires) {
        try {
          const scans = validatePhoneScans(await body(req, MAX_BODY));
          if (current !== s || s.status !== 'waiting' || Date.now() >= s.expires) { send(res, 409, { error: 'Session expired or already received.' }); return; }
          s.scans = scans; s.status = 'received'; send(res, 202, { status: s.status });
        } catch (e) { if (!res.destroyed) send(res, 400, { error: e instanceof Error ? e.message : 'Transfer failed.' }); }
        return;
      }
      send(res, 409, { error: 'This session is not accepting another transfer.' });
    });
    server.requestTimeout = 30_000; server.headersTimeout = 10_000; server.maxConnections = 8;
    try {
      await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, address, () => { server.removeListener('error', reject); resolve(); }); });
      const bound = server.address(); if (!bound || typeof bound === 'string') throw new Error('Could not establish local receiver.');
      const origin = 'http://' + address + ':' + bound.port;
      const timer = setTimeout(() => close(session), TTL); timer.unref();
      session = { server, timer, phone, desktop, origin, expires, status: 'waiting' }; current = session;
      server.on('error', () => close(session));
      return { url: origin + '/#' + phone, desktopToken: desktop, expires };
    } catch (e) { server.close(); throw e; } finally { starting = false; }
  }
  const configure = (vite: ViteDevServer | PreviewServer) => {
    vite.httpServer?.once('close', () => close());
    vite.middlewares.use((req, res, next) => {
      if (!req.url?.startsWith(API)) { next(); return; }
      const host = req.headers.host ?? '', remote = req.socket.remoteAddress;
      if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host) || !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(remote ?? '') || (req.headers.origin && req.headers.origin !== 'http://' + host) || (req.method !== 'GET' && req.headers.origin !== 'http://' + host)) { send(res, 403, { error: 'Receiver controls must be opened on this computer via localhost.' }); return; }
      void (async () => {
        const route = req.url!.slice(API.length);
        if (req.method === 'GET' && route === 'addresses') { send(res, 200, { addresses: phoneScanAddresses() }); return; }
        if (req.method === 'POST' && route === 'start') {
          const value = await body(req, 1024) as { address?: unknown };
          if (typeof value?.address !== 'string') throw new Error('Choose a network address.');
          send(res, 201, await start(value.address)); return;
        }
        const s = current;
        if (!s || !bearer(req, s.desktop)) { send(res, 404, { error: 'Receiving session expired. Start a new one.' }); return; }
        if (req.method === 'GET' && route === 'status') { send(res, 200, { status: s.status, scans: s.status === 'received' ? s.scans : undefined }); return; }
        if (req.method === 'POST' && route === 'saved' && s.status === 'received') { finish(s, 'saved'); send(res, 200, { status: s.status }); return; }
        if (req.method === 'POST' && route === 'cancel' && (s.status === 'waiting' || s.status === 'received')) { finish(s, 'cancelled'); send(res, 200, { status: s.status }); return; }
        send(res, 409, { error: 'Session no longer active.' });
      })().catch((e: unknown) => { if (!res.destroyed) send(res, 400, { error: e instanceof Error ? e.message : 'Could not start local receiver.' }); });
    });
  };
  return { name: 'kaiwriter-local-phone-scan', configureServer: configure, configurePreviewServer: configure };
}
