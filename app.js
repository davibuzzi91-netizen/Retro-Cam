/* RetroCam — câmera, LCD, controles, menus e reprodução */
(() => {
const $ = id => document.getElementById(id), S = RC.S, T = RC.T, I = RC.ICON;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const cam = $('cam'), view = $('view'), osd = $('osd'), video = document.createElement('video');
video.muted = true; video.playsInline = true; video.setAttribute('playsinline','');
const fx = RC.makeFX(view);
const work = document.createElement('canvas'), wx = work.getContext('2d');
const C = {on:false, booting:false, busy:false, stream:null, still:null, source:null, err:null, zoom:1, batt:1,
  ui:'shoot', sel:0, items:[], idx:0, item:null, url:null, pz:1, px:0, py:0, showInfo:true, rec:null, count:0, lum:.45, msg:'', msgT:0, flashCharge:0, epoch:0};
RC.C = C;

/* ---------- fonte de imagem ---------- */
function testScene() {
  const c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const x = c.getContext('2d');
  const g = x.createLinearGradient(0,0,0,800); g.addColorStop(0,'#3f7fd0'); g.addColorStop(1,'#d9ecf7'); x.fillStyle = g; x.fillRect(0,0,1600,1200);
  const sun = x.createRadialGradient(1220,220,10,1220,220,190); sun.addColorStop(0,'#fff'); sun.addColorStop(.4,'#fff6c8'); sun.addColorStop(1,'rgba(255,240,180,0)'); x.fillStyle = sun; x.fillRect(1000,0,450,450);
  const hill = (col,y,a,f) => { x.fillStyle = col; x.beginPath(); x.moveTo(0,1200); for (let i=0;i<=1600;i+=20) x.lineTo(i, y+Math.sin(i/f)*a); x.lineTo(1600,1200); x.fill(); };
  hill('#6e8fa8',720,60,210); hill('#4f8a3a',830,45,160); hill('#386b2a',980,30,110);
  x.fillStyle = '#e8e2d5'; x.fillRect(230,650,330,260); x.fillStyle = '#b8402f'; x.beginPath(); x.moveTo(200,660); x.lineTo(395,500); x.lineTo(590,660); x.fill();
  x.fillStyle = '#2b3442'; x.fillRect(280,710,80,90); x.fillRect(430,710,80,90); x.fillStyle = '#6b4326'; x.fillRect(360,790,70,120);
  ['#e53935','#fdd835','#1e88e5','#fff','#8e24aa','#43a047'].forEach((k,i) => { x.fillStyle = k; x.fillRect(780+i*75, 930, 70, 150); });
  for (let i=0;i<700;i++) { x.fillStyle = ['#ffd54f','#ff7043','#fff','#7cb342'][i%4]; const a=(i*97)%1600, b=1060+(i*53)%140; x.fillRect(a,b,7,7); }
  return c;
}
function stopStream() { if (C.stream) C.stream.getTracks().forEach(t => t.stop()); C.stream = null; video.srcObject = null; }
async function startCamera() {
  stopStream(); C.err = null; C.source = null; const ep = ++C.epoch;
  if (!window.isSecureContext) { C.err = 'insecure'; return render(); }
  if (!navigator.mediaDevices?.getUserMedia) { C.err = 'noCam'; return render(); }
  try {
    const s = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:S.facing}, width:{ideal:1920}, height:{ideal:1440}}, audio:false});
    if (ep !== C.epoch || !C.on || document.hidden) { s.getTracks().forEach(t=>t.stop()); return; }
    C.stream = s; video.srcObject = s; await video.play(); C.source = 'camera';
    s.getVideoTracks()[0].addEventListener('ended', () => { if (C.stream === s) { C.err='noCam'; C.source=null; render(); } });
  } catch (e) { if (ep !== C.epoch) return; C.err = e.name === 'NotAllowedError' ? 'denied' : 'noCam'; }
  render();
}
const srcEl = () => C.source === 'camera' ? (video.readyState >= 2 && video.videoWidth ? video : null) : C.still;
function useStill(canvas, kind) { stopStream(); C.epoch++; C.still = canvas; C.source = kind; C.err = null; render(); }

/* ---------- parâmetros do processamento ---------- */
const aspect = () => ({'4:3':4/3,'3:2':3/2,'16:9':16/9,'1:1':1}[S.format]);
const flashFires = () => S.mode === 'flash' || S.flash === 'on' || (S.flash === 'auto' && C.lum < .24 && !['night','landscape','video'].includes(S.mode));
const isoValue = () => { const p = RC.P(); if (S.mode === 'manual' && p.iso !== 'auto') return +p.iso;
  const base = C.lum > .4 ? 100 : C.lum > .25 ? 200 : C.lum > .14 ? 400 : 800; return S.mode === 'night' ? Math.max(400, base) : base; };
function params(src, shot) {
  const p = RC.P(), sw = src.videoWidth || src.width, sh = src.videoHeight || src.height, a = aspect();
  let cw = sw, ch = sw/a; if (ch > sh) { ch = sh; cw = sh*a; }
  cw /= C.zoom; ch /= C.zoom;
  const manual = S.mode === 'manual';
  const WB = {auto:[1,1,1], daylight:[1.04,1,.96], cloudy:[1.12,1.02,.88], tungsten:[.82,.96,1.3], fluor:[1.02,.92,1.12]};
  const w = WB[manual || S.mode === 'auto' ? p.wb : 'auto'], warm = p.warm + (S.mode === 'portrait' ? .035 : 0);
  let gain = Math.pow(2, p.ev/1.6);
  if (!manual) gain *= Math.min(1.25, Math.max(.95, .45/Math.max(C.lum,.2)));
  if (S.mode === 'night') gain *= 1.45;
  const isoN = Math.log2(isoValue()/100)/3;
  if (manual && p.iso !== 'auto') gain *= 1 + (isoN - .33)*.35;
  return {
    crop:[(sw-cw)/2/sw, (sh-ch)/2/sh, cw/sw, ch/sh], sensorW:p.sensor, mirror: C.source==='camera' && S.facing==='user',
    seed: Math.random()*10, wb:[w[0]*(1+warm), w[1], w[2]*(1-warm)], gain,
    sat: p.sat * (S.mode==='landscape'?1.08:1) * (S.mode==='portrait'?.94:1),
    sharp: p.sharp + (S.mode==='landscape'?.3:0) + (S.mode==='macro'?.5:0) - (S.mode==='portrait'?.4:0),
    grain:p.grain, contrast:p.contrast, chroma:p.chroma, bloom:p.bloom, distort:p.distort,
    vig: p.vignette, soft: S.mode==='portrait'?1: S.mode==='macro'?.8:0, flash: shot && flashFires() ? 1 : 0,
    iso:isoN, land: S.mode==='landscape'?1:0
  };
}

/* ---------- laço do visor (≈24 q/s) ---------- */
const meter = document.createElement('canvas'); meter.width = 16; meter.height = 12; const mx = meter.getContext('2d', {willReadFrequently:true});
let last = 0, frame = 0;
function loop(t) {
  requestAnimationFrame(loop);
  if (!C.on || C.booting || C.busy || document.hidden || C.ui === 'play' || C.err) return;
  if (t - last < 40) return; last = t;
  const src = srcEl(); if (!src) return;
  if (frame++ % 12 === 0) { mx.drawImage(src,0,0,16,12); const d = mx.getImageData(0,0,16,12).data; let s=0; for (let i=0;i<d.length;i+=4) s += d[i]*.299+d[i+1]*.587+d[i+2]*.114; C.lum = s/192/255; if (frame%48===1) render(); }
  const a = aspect(), W = 640, H = Math.round(W/a);
  if (view.width !== W || view.height !== H) { view.width = W; view.height = H; fit(); }
  fx.render(src, params(src, false));
  if (C.rec) drawRec();
}
function fit() { view.dataset.wide = view.width/view.height >= 4/3 ? '1' : '0'; }

/* ---------- LCD ---------- */
const msg = (k, ms=1400) => { C.msg = k; clearTimeout(C.msgT); C.msgT = setTimeout(()=>{C.msg=''; render();}, ms); render(); };
const pad = n => String(n).padStart(2,'0');
const fmtDate = d => `${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const remaining = () => Math.max(0, 999 - C.items.length);
function hud() {
  const p = RC.P(), r = RC.RES[p.res], m = S.mode;
  if (S.disp === 3) return C.rec ? recTag() : '';
  const grid = S.disp === 2 ? '<div class="grid"></div>' : '';
  const af = '<div class="af"><i></i><i></i><i></i><i></i></div>';
  if (S.disp === 1) return af + `<div class="tl">${I[m]}</div><div class="tr">${RC.batt(C.batt)}</div>` + (C.rec?recTag():'');
  const fl = flashFires() ? I.flash : S.flash === 'off' ? I.noflash : '';
  return grid + af + `
  <div class="tl">${I[m]}<b>${T('modes')[m]}</b>${m!=='video'?fl:''}${m==='timer'?I.timer+S.timer+'s':''}</div>
  <div class="tr"><span>${m==='video'?'VGA':r[2]}</span><i class="q">${p.quality==='fine'?'***':p.quality==='normal'?'**':'*'}</i><span>[${pad(remaining())}]</span>${I.card}${RC.batt(C.batt)}</div>
  <div class="ml">${['portrait','macro'].includes(m)?`<span>${T('sim')}</span>`:''}<span>ISO ${isoValue()}</span><span>EV ${p.ev>0?'+':''}${p.ev.toFixed(1)}</span><span>WB ${p.wb==='auto'?'AUTO':T(p.wb)}</span></div>
  <div class="zoom ${C.zoom>1.01?'':'dim'}"><em>W</em><u><s style="left:${(C.zoom-1)/3*100}%"></s></u><em>T</em> x${C.zoom.toFixed(1)}</div>
  <div class="bl">${p.name}${C.source==='test'?'<br>'+T('test'):C.source==='import'?'<br>'+T('imported'):''}</div>
  <div class="br">${S.datetime?fmtDate(new Date()):''}</div>` + (C.rec?recTag():'');
}
const recTag = () => { const s = Math.floor((Date.now()-C.rec.start)/1000); return `<div class="rec"><i></i>${T('rec')} ${pad(Math.floor(s/60))}:${pad(s%60)}</div>`; };

/* ---------- menus ---------- */
const onoff = k => ({label:k, val:()=>T(S[k]?'on':'off'), step:()=>S[k]=!S[k]});
const cyc = (obj, key, list, name, fmt) => ({label:name||key, val:()=>fmt?fmt(obj()[key]):T(obj()[key]), step:d=>{ const i=list.indexOf(obj()[key]); obj()[key]=list[(i+d+list.length)%list.length]; }});
const num = (key, min, max, st, name) => ({label:name||key, val:()=>{ const v=RC.P()[key]; return key==='ev'?(v>0?'+':'')+v.toFixed(1):Math.round(v*100)+'%'; }, step:d=>{ const p=RC.P(); p[key]=Math.round(Math.min(max,Math.max(min,p[key]+d*st))*100)/100; }});
const G = () => S;
function mainMenu() { return [
  cyc(G,'profile',Object.keys(RC.PROFILES),'profile',v=>S.profiles[v].name),
  cyc(RC.P,'res',Object.keys(RC.RES),'res',v=>RC.RES[v][2]),
  cyc(RC.P,'quality',['eco','normal','fine']),
  cyc(RC.P,'iso',['auto','100','200','400','800'],'iso',v=>v==='auto'?'AUTO':v+(S.mode==='manual'?'':' (M)')),
  num('ev',-2,2,.3), cyc(RC.P,'wb',['auto','daylight','cloudy','tungsten','fluor']),
  num('sat',0,2,.05), num('sharp',0,2,.1), num('grain',0,1.5,.05),
  {label:'vignette', val:()=>T(RC.P().vignette?'on':'off'), step:()=>RC.P().vignette=!RC.P().vignette},
  cyc(G,'flash',['auto','on','off']), cyc(G,'timer',[2,5,10],'timer',v=>v+'s'),
  cyc(G,'format',['4:3','3:2','16:9','1:1'],'format',v=>v), onoff('datetime'), onoff('stamp'), onoff('sounds'),
  num2(), cyc(G,'lang',['pt','en']),
  {label:'facing', val:()=>T(S.facing==='user'?'front':'back'), step:()=>{ S.facing = S.facing==='user'?'environment':'user'; startCamera(); }},
  {label:'import', val:()=>T('run'), run:()=>$('file').click()},
  {label:'scene', val:()=>T('run'), run:()=>{ useStill(testScene(),'test'); closeMenu(); }},
  {label:'reset', val:()=>T('run'), run:()=>{ S.profiles[S.profile] = RC.defaults().profiles[S.profile]; RC.sound('ok'); }}
]; }
function num2() { return {label:'bright', val:()=>Math.round(S.bright*100)+'%', step:d=>{ S.bright = Math.round(Math.min(1.3,Math.max(.6,S.bright+d*.1))*10)/10; }}; }
function playMenu() { return [
  {label:'share', val:()=>T('run'), run:()=>share()}, {label:'export', val:()=>T('run'), run:()=>exportFile()},
  {label:'info', val:()=>T(C.showInfo?'on':'off'), step:()=>C.showInfo=!C.showInfo},
  {label:'thumbs', val:()=>T('run'), run:()=>{ C.ui='thumbs'; thumbs(); }}, {label:'del', val:()=>T('run'), run:()=>askDelete()}
]; }
let MENU = [];
function openMenu() { C.from = C.ui === 'play' || C.ui === 'thumbs' ? 'play' : 'shoot'; MENU = C.from === 'play' ? playMenu() : mainMenu(); C.ui = 'menu'; C.sel = 0; render(); }
function closeMenu() { if (C.ui !== 'menu') return; C.ui = C.from; C.from === 'play' ? showItem() : render(); }
function menuAct(d, ok) { const it = MENU[C.sel]; if (it.step) it.step(d); else if (ok) it.run(); RC.save(); apply(); render(); }

/* ---------- reprodução ---------- */
async function refreshItems() { try { C.items = await RC.store.ids(); } catch (e) { RC.storeOK = false; } }
function freeURL() { const v = $('pvideo'); v.pause(); v.removeAttribute('src'); v.load(); if (C.url) URL.revokeObjectURL(C.url); C.url = null; }
async function showItem() {
  C.pz = 1; C.px = C.py = 0; freeURL(); C.item = null;
  if (C.items.length) {
    C.idx = Math.min(Math.max(0,C.idx), C.items.length-1);
    const id = C.items[C.idx], it = await RC.store.get(id);
    if (id !== C.items[C.idx] || C.ui !== 'play' || !it) return;
    C.item = it; C.url = URL.createObjectURL(it.blob);
    if (it.kind === 'video') { $('pvideo').src = C.url; } else $('pimg').src = C.url;
  }
  render();
}
function enterPlay() { if (C.rec) stopRec(); C.ui = 'play'; refreshItems().then(()=>{ C.idx = C.items.length-1; showItem(); }); render(); }
function exitPlay() { C.ui = 'shoot'; freeURL(); if (S.mode === 'play') { S.mode = 'auto'; setDial(); } render(); }
async function thumbs() {
  freeURL(); const start = Math.floor(C.idx/6)*6, list = await Promise.all(C.items.slice(start,start+6).map(id=>RC.store.get(id)));
  if (C.ui !== 'thumbs') return;
  $('thumbs').innerHTML = list.map((it,i)=>`<button class="th ${start+i===C.idx?'on':''}" data-i="${start+i}"><img alt="" src="${esc(it.thumb)}">${it.kind==='video'?I.video:''}</button>`).join('');
  render();
}
function askDelete() { if (!C.item && C.ui!=='thumbs') { RC.sound('error'); return; } C.ui = 'confirm'; C.yes = false; render(); }
async function doDelete() {
  await RC.store.del(C.items[C.idx]); await refreshItems(); C.idx = Math.min(C.idx, C.items.length-1); C.ui = 'play'; showItem(); msg('deleted');
}
const fileOf = it => new File([it.blob], `RETRO${String(it.num).padStart(4,'0')}.${it.kind==='video'?(it.blob.type.includes('mp4')?'mp4':'webm'):'jpg'}`, {type:it.blob.type});
let dl = null; window.claude?.use?.('downloads').then(d => dl = d).catch(()=>{});
async function share() {
  if (!C.item) return; const f = fileOf(C.item);
  if (navigator.canShare?.({files:[f]})) { try { await navigator.share({files:[f]}); } catch (e) { if (e.name !== 'AbortError') msg('noShare',2200); } }
  else msg('noShare',2200);
}
async function exportFile() {
  if (!C.item) return; const f = fileOf(C.item);
  try {
    if (dl) await dl.save({filename:f.name, data:f});
    else { const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u), 4000); }
  } catch (e) { RC.sound('error'); }
}
function playZoom(z) {
  if (C.item?.kind === 'video') return;
  C.pz = Math.min(4, Math.max(1, z)); if (C.pz === 1) C.px = C.py = 0; RC.sound('zoom'); render();
}

/* ---------- desenho do LCD ---------- */
function render() {
  if (!C.on || C.booting) return;
  const play = C.ui === 'play' || C.ui === 'confirm' && C.from !== 'shoot' || C.ui === 'menu' && C.from === 'play';
  const it = C.item;
  view.hidden = play || C.ui === 'thumbs' || !!C.err;
  $('pimg').hidden = !(play && it && it.kind !== 'video'); $('pvideo').hidden = !(play && it && it.kind === 'video');
  $('thumbs').hidden = C.ui !== 'thumbs';
  const clamp = 50*(C.pz-1); C.px = Math.min(clamp,Math.max(-clamp,C.px)); C.py = Math.min(clamp,Math.max(-clamp,C.py));
  $('pimg').style.transform = `translate(${C.px}%,${C.py}%) scale(${C.pz})`;
  let h = '';
  if (C.err && !play && C.ui!=='thumbs') h += `<div class="err">${I.camera}<b>${T(C.err)}</b><p>${esc(T('noCamHelp'))}</p></div>`;
  else if (C.ui === 'shoot') h += hud();
  if (play || C.ui === 'thumbs') {
    if (!C.items.length) h += `<div class="err">${I.play}<b>${T('empty')}</b></div>`;
    else {
      h += `<div class="tl">${I.play}<b>${C.idx+1}/${C.items.length}</b>${it?.kind==='video'?I.video:''}</div><div class="tr">${C.pz>1?'x'+C.pz.toFixed(1):''}${RC.batt(C.batt)}</div>`;
      if (it && C.showInfo && C.ui === 'play' && C.pz === 1) h += `<div class="bl">RETRO${String(it.num).padStart(4,'0')} ${it.w}x${it.h} ${Math.round(it.blob.size/1024)}KB<br>${esc(it.profile)} · ${T('modes')[it.mode]}<br>ISO ${it.iso} EV ${it.ev.toFixed(1)} x${it.zoom.toFixed(1)}${it.flash?' FLASH':''}<br>${fmtDate(new Date(it.date))}</div>`;
      if (it?.kind === 'video' && C.ui === 'play') h += `<div class="br">SET ${$('pvideo').paused?'>':'= ='}</div>`;
    }
  }
  if (C.ui === 'menu') {
    const n = 7, top = Math.min(Math.max(0, C.sel-3), Math.max(0, MENU.length-n));
    h += `<div class="menu"><header>${I.camera}<span>${C.from==='play'?T('playMenu'):T('menu')+' · '+T('modes')[S.mode]}</span><small>${C.sel+1}/${MENU.length}</small></header><ul>` +
      MENU.slice(top,top+n).map((m,i)=>`<li data-m="${top+i}" class="${top+i===C.sel?'sel':''}"><span>${T(m.label)}</span><em>${m.step?'< '+esc(m.val())+' >':esc(m.val())}</em></li>`).join('') +
      `</ul><div class="sb"><i style="top:${top/MENU.length*100}%;height:${Math.min(1,n/MENU.length)*100}%"></i></div><footer>${T('help')}</footer></div>`;
  }
  if (C.ui === 'confirm') h += `<div class="dlg"><b>${I.trash} ${T('delq')}</b><div><span data-y="0" class="${C.yes?'':'sel'}">${T('no')}</span><span data-y="1" class="${C.yes?'sel':''}">${T('yes')}</span></div></div>`;
  if (C.count) h += `<div class="count">${C.count}</div>`;
  if (C.msg) h += `<div class="msg">${T(C.msg)}</div>`;
  if (!RC.storeOK) h += `<div class="warn">${T('noStore')}</div>`;
  osd.innerHTML = h;
}
function apply() { $('lcd').style.setProperty('--bright', S.bright); document.documentElement.lang = S.lang === 'en' ? 'en' : 'pt-BR'; }

/* ---------- captura ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const toBlob = (c,q) => new Promise((ok,no) => c.toBlob(b => b ? ok(b) : no(new Error('jpeg')), 'image/jpeg', q));
function thumbOf(c) { const t = document.createElement('canvas'); t.width = 160; t.height = 120; const x = t.getContext('2d');
  const k = Math.max(160/c.width, 120/c.height); x.drawImage(c, (160-c.width*k)/2, (120-c.height*k)/2, c.width*k, c.height*k); return t.toDataURL('image/jpeg', .7); }
async function saveMedia(blob, kind, thumb, w, h, meta) {
  const num = ++S.counter; RC.save();
  try { await RC.store.put({id: Date.now(), num, kind, blob, thumb, w, h, date: Date.now(), ...meta}); }
  catch (e) { RC.sound('error'); msg('full', 2500); return false; }
  await refreshItems(); return true;
}
const meta = flash => ({profile:RC.P().name, mode:S.mode, iso:isoValue(), ev:RC.P().ev, zoom:C.zoom, flash});
async function shoot() {
  if (C.busy || C.count) { if (C.count) C.cancel = true; return; }
  if (!srcEl()) { RC.sound('error'); return; }
  if (S.mode === 'video') return C.rec ? stopRec() : startRec();
  const delay = S.mode === 'timer' ? S.timer : 0;
  C.busy = true; const ep = C.epoch; C.cancel = false;
  try {
    RC.sound('af'); $('lcd').classList.add('focus');
    if (delay) {
      C.busy = false;
      for (C.count = delay; C.count > 0 && !C.cancel && C.on; C.count--) { render(); RC.sound('timer'); if (C.count <= 2) setTimeout(()=>RC.sound('timer'),500); await sleep(1000); }
      C.count = 0; if (C.cancel || !C.on || C.ui !== 'shoot') { render(); return; }
      C.busy = true;
    }
    await sleep(160);
    let src = srcEl(); if (!src) return;
    const flash = flashFires();
    if (flash) { $('screenflash').classList.add('on'); await sleep(350); src = srcEl() || src; }
    /* congela o quadro na resolução do "sensor" */
    const p = RC.P(), sw = src.videoWidth || src.width, sh = src.videoHeight || src.height, k = Math.min(1, p.sensor/sw);
    work.width = Math.round(sw*k); work.height = Math.round(sh*k); wx.globalAlpha = 1; wx.drawImage(src,0,0,work.width,work.height);
    if (S.mode === 'night') { /* média de vários quadros reais */
      for (let i=1;i<10;i++) { await sleep(60); const s = srcEl(); if (!s) break; wx.globalAlpha = 1/(i+1); wx.drawImage(s,0,0,work.width,work.height); }
      wx.globalAlpha = 1;
    }
    RC.sound('shutter'); $('screenflash').classList.remove('on');
    $('shutterfx').classList.remove('go'); void $('shutterfx').offsetWidth; $('shutterfx').classList.add('go');
    msg('processing', 8000); await sleep(60);
    if (!C.on) return;
    const [rw,rh] = RC.RES[p.res], a = aspect(), long = rw, W = long, H = Math.round(long/a);
    const prm = params(work, true); prm.flash = flash ? 1 : 0; prm.mirror = C.source==='camera' && S.facing==='user';
    view.width = W; view.height = H; fit(); fx.render(work, prm);
    const out = document.createElement('canvas'); out.width = W; out.height = H; const ox = out.getContext('2d');
    ox.drawImage(view, 0, 0);
    if (S.stamp) RC.dateStamp(ox, W, H, new Date());
    const blob = await toBlob(out, RC.QUALITY[p.quality]);
    const ok = await saveMedia(blob, 'photo', thumbOf(out), W, H, meta(flash));
    if (ok) { /* revisão rápida */
      const u = URL.createObjectURL(blob); $('review').src = u; $('review').hidden = false; msg('saved', 900); await sleep(900); $('review').hidden = true; URL.revokeObjectURL(u);
    }
    out.width = out.height = 0;
    C.batt = Math.max(.02, C.batt - (flash ? .02 : .006));
  } catch (e) { console.error(e); RC.sound('error'); }
  finally { $('screenflash').classList.remove('on'); $('lcd').classList.remove('focus'); C.busy = false; render(); }
}

/* ---------- vídeo ---------- */
const recC = document.createElement('canvas'); recC.width = 640; recC.height = 480; const rx = recC.getContext('2d');
function drawRec() { rx.fillStyle = '#000'; rx.fillRect(0,0,640,480); const h = view.height; rx.drawImage(view, 0, (480-h)/2, 640, h); if (S.stamp) RC.dateStamp(rx,640,480,new Date()); }
async function startRec() {
  if (!window.MediaRecorder || !recC.captureStream) { RC.sound('error'); return msg('noVideo', 2500); }
  C.busy = true; let mic = null;
  try { mic = await navigator.mediaDevices.getUserMedia({audio:true}); } catch (e) { msg('noMic', 2000); }
  C.busy = false;
  if (!C.on || S.mode !== 'video') { mic?.getTracks().forEach(t=>t.stop()); return; }
  try {
    RC.sound('ok'); drawRec();
    const stream = recC.captureStream(24); mic?.getAudioTracks().forEach(t => stream.addTrack(t));
    const type = ['video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(t => MediaRecorder.isTypeSupported(t));
    const mr = new MediaRecorder(stream, {...(type?{mimeType:type}:{}), videoBitsPerSecond:1500000}), chunks = [], m = meta(false), thumb = thumbOf(recC);
    mr.ondataavailable = e => e.data.size && chunks.push(e.data);
    mr.onstop = async () => { stream.getTracks().forEach(t=>t.stop()); mic?.getTracks().forEach(t=>t.stop());
      if (chunks.length && await saveMedia(new Blob(chunks,{type:mr.mimeType||'video/webm'}), 'video', thumb, 640, 480, m)) msg('saved'); };
    mr.start(1000); C.rec = {mr, start:Date.now()}; render();
  } catch (e) { mic?.getTracks().forEach(t=>t.stop()); RC.sound('error'); msg('noVideo', 2500); }
}
function stopRec() { if (!C.rec) return; const {mr} = C.rec; C.rec = null; if (mr.state !== 'inactive') mr.stop(); RC.sound('ok'); render(); }
setInterval(() => { if (!C.on) { C.batt = Math.min(1, C.batt+.02); return; } C.batt = Math.max(.02, C.batt - .001); if (C.rec && Date.now()-C.rec.start > 180000) stopRec(); if (C.ui==='shoot' && !C.busy) render(); }, 1000);

/* ---------- energia ---------- */
async function power() {
  if (C.on) {
    stopRec(); C.on = false; C.booting = false; C.cancel = true; C.count = 0; C.epoch++; stopStream(); freeURL(); RC.sound('off');
    cam.classList.remove('on'); $('lcd').className = 'off'; osd.innerHTML = ''; view.hidden = true; $('pimg').hidden = $('pvideo').hidden = $('thumbs').hidden = $('review').hidden = true; $('boot').hidden = true;
    return;
  }
  RC.audioUnlock(); C.on = true; C.booting = true; C.ui = 'shoot'; C.zoom = 1; C.err = null; C.msg = ''; const ep = ++C.epoch;
  cam.classList.add('on'); $('lcd').className = 'lit'; $('boot').hidden = false; $('boot').className = ''; view.hidden = true; osd.innerHTML = '';
  await sleep(300); if (ep !== C.epoch) return; $('boot').className = 'logo'; RC.sound('on');
  await sleep(850); if (ep !== C.epoch) return; $('boot').className = 'logo sensor'; $('bootmsg').textContent = T('sensor');
  await sleep(450); if (ep !== C.epoch) return; $('boot').hidden = true; C.booting = false;
  if (S.mode === 'play') enterPlay();
  if (C.still && (C.source === 'test' || C.source === 'import')) render(); else startCamera();
  render();
}

/* ---------- controles ---------- */
function setDial() {
  const i = RC.MODES.indexOf(S.mode); $('dialface').style.setProperty('--a', (-i*36)+'deg');
  $('modename').textContent = T('modes')[S.mode];
}
function setMode(m) {
  if (C.busy || C.count) return; stopRec(); const was = S.mode; S.mode = m; RC.save(); setDial(); RC.sound('nav');
  if (!C.on || C.booting) return;
  if (m === 'play') return enterPlay();
  if (was === 'play' || C.ui !== 'shoot') { freeURL(); C.ui = 'shoot'; }
  render();
}
function zoom(d) {
  if (!C.on || C.booting || C.busy) return;
  if (C.ui === 'play') { if (d < 0 && C.pz === 1) { if (C.items.length) { C.ui = 'thumbs'; thumbs(); RC.sound('nav'); } return; } return playZoom(C.pz + d*.5); }
  if (C.ui === 'thumbs') { if (d > 0) { C.ui = 'play'; showItem(); } return; }
  if (C.ui !== 'shoot') return;
  const z = Math.min(4, Math.max(1, C.zoom + d*.2)); if (z !== C.zoom) { C.zoom = z; RC.sound('zoom'); render(); }
}
function dir(k) {
  if (C.ui === 'menu') {
    if (k==='up'||k==='down') { C.sel = (C.sel + (k==='up'?-1:1) + MENU.length) % MENU.length; render(); }
    else menuAct(k==='left'?-1:1, false);
  } else if (C.ui === 'confirm') { C.yes = !C.yes; render(); }
  else if (C.ui === 'play') {
    if (C.pz > 1) { const s = 18; if (k==='left') C.px+=s; if (k==='right') C.px-=s; if (k==='up') C.py+=s; if (k==='down') C.py-=s; render(); }
    else if ((k==='left'||k==='right') && C.items.length) { C.idx = (C.idx + (k==='left'?-1:1) + C.items.length) % C.items.length; showItem(); }
  } else if (C.ui === 'thumbs') {
    if (!C.items.length) return;
    C.idx = Math.min(C.items.length-1, Math.max(0, C.idx + {left:-1,right:1,up:-3,down:3}[k])); thumbs();
  } else { /* modo de disparo */
    const p = RC.P();
    if (k==='up' || k==='down') p.ev = Math.round(Math.min(2,Math.max(-2,p.ev+(k==='up'?.3:-.3)))*10)/10;
    if (k==='right') S.flash = {auto:'on',on:'off',off:'auto'}[S.flash];
    if (k==='left') return setMode(S.mode==='timer'?'auto':'timer');
    RC.save(); render();
  }
}
function set() {
  if (C.err && C.ui === 'shoot') return void startCamera();
  if (C.ui === 'menu') return menuAct(1, true);
  if (C.ui === 'confirm') { if (C.yes) return void doDelete(); C.ui = C.from==='shoot'?'shoot':'play'; return void (C.ui==='play'?showItem():render()); }
  if (C.ui === 'thumbs') { C.ui = 'play'; return void showItem(); }
  if (C.ui === 'play') {
    if (C.item?.kind === 'video') { const v = $('pvideo'); v.paused ? v.play().catch(()=>{}) : v.pause(); setTimeout(render,50); }
    else if (C.pz > 1) playZoom(1); else { C.showInfo = !C.showInfo; render(); }
    return;
  }
  const k = Object.keys(RC.PROFILES); S.profile = k[(k.indexOf(S.profile)+1)%k.length]; RC.save(); render();
}
function press(a) {
  if (a === 'power') return void power();
  if (a.startsWith('mode:')) return setMode(a.slice(5));
  if (a === 'dial') return setMode(RC.MODES[(RC.MODES.indexOf(S.mode)+1)%RC.MODES.length]);
  if (!C.on || C.booting) return;
  if (C.busy) return;
  if (a === 'shutter') { if (C.ui === 'shoot') return void shoot(); if (C.ui==='play'||C.ui==='thumbs') return exitPlay(); closeMenu(); return; }
  if (C.count) { C.cancel = true; return; }
  RC.sound(a === 'set' ? 'ok' : 'nav');
  if (a === 'menu') { if (C.ui === 'menu') closeMenu(); else if (C.ui !== 'confirm') { if (C.err && C.ui==='shoot') { openMenu(); C.sel = MENU.findIndex(m=>m.label==='import'); render(); } else openMenu(); } }
  else if (a === 'disp') { if (C.err && C.ui==='shoot') useStill(testScene(),'test'); else if (C.ui==='play') { C.showInfo=!C.showInfo; render(); } else { S.disp = (S.disp+1)%4; RC.save(); render(); } }
  else if (a === 'play') { if (C.ui==='play'||C.ui==='thumbs') exitPlay(); else enterPlay(); }
  else if (a === 'del') {
    if (C.ui === 'play' || C.ui === 'thumbs') { C.from = 'play'; if (C.items.length) { C.ui='confirm'; C.yes=false; render(); } else RC.sound('error'); }
    else if (C.ui === 'shoot') { if (!C.items.length) return void (RC.sound('error'), msg('empty'));
      C.ui = 'play'; C.idx = C.items.length-1; showItem().then(()=>{ C.from='play'; askDelete(); }); }
  }
  else if (a === 'set') set();
  else dir(a);
}
/* feedback físico + repetição para zoom */
let hold = null;
const release = () => { clearInterval(hold); hold = null; document.querySelectorAll('.down').forEach(e=>e.classList.remove('down')); };
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; e.preventDefault(); release();
  b.classList.add('down'); navigator.vibrate?.(8);
  const a = b.dataset.a;
  if (a === 'wide' || a === 'tele') { const d = a==='tele'?1:-1; zoom(d); hold = setInterval(()=>{ if (C.ui==='shoot') zoom(d); }, 130); }
  else if (a !== 'set') press(a); /* SET age no click: compartilhar/importar exigem gesto confirmado no iOS */
});
['pointerup','touchend'].forEach(n => document.addEventListener(n, () => RC.audioUnlock(), true));
['pointerup','pointercancel','blur'].forEach(n => addEventListener(n, release));
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b && (e.detail === 0 || b.dataset.a === 'set')) { const a = b.dataset.a; a==='wide'?zoom(-1):a==='tele'?zoom(1):press(a); return; } /* teclado/leitor de tela */
  const li = e.target.closest('[data-m]'), th = e.target.closest('[data-i]'), y = e.target.closest('[data-y]');
  if (li) { C.sel = +li.dataset.m; menuAct(1, true); RC.sound('nav'); }
  else if (th) { C.idx = +th.dataset.i; C.ui = 'play'; showItem(); }
  else if (y) { C.yes = y.dataset.y === '1'; set(); }
});
addEventListener('keydown', e => {
  const k = {ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',' ':'shutter',m:'menu',d:'disp',p:'play',Delete:'del',s:'set'}[e.key];
  if (k) { e.preventDefault(); press(k); } else if (e.key==='+') zoom(1); else if (e.key==='-') zoom(-1);
});
$('file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const u = URL.createObjectURL(f), img = new Image(); img.src = u;
  try { await img.decode(); const k = Math.min(1, 2048/Math.max(img.width,img.height)), c = document.createElement('canvas'); c.width = img.width*k; c.height = img.height*k;
    c.getContext('2d').drawImage(img,0,0,c.width,c.height); if (C.on) { closeMenu(); useStill(c,'import'); } } catch (er) { RC.sound('error'); }
  URL.revokeObjectURL(u);
});
$('pvideo').addEventListener('ended', () => render());
document.addEventListener('visibilitychange', () => {
  if (!C.on) return;
  if (document.hidden) { stopRec(); C.cancel = true; C.epoch++; stopStream(); $('pvideo').pause(); }
  else if (C.source === 'camera' || !C.source) startCamera();
});

/* ---------- início ---------- */
$('dialface').innerHTML = RC.MODES.map((m,i)=>`<button class="pos" style="--i:${i}" data-a="mode:${m}" aria-label="${m}">${I[m]}</button>`).join('');
document.querySelectorAll('[data-icon]').forEach(e => e.innerHTML = I[e.dataset.icon]);
apply(); setDial(); view.hidden = true;
RC.store.open().then(refreshItems);
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('sw.js').catch(()=>{});
requestAnimationFrame(loop);
})();
