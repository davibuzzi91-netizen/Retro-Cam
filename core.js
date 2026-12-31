/* RetroCam — estado, perfis, idiomas e ícones */
window.RC = {};
RC.PROFILES = {
  ccd2000:  {name:'CCD 2000',    res:'vga', quality:'normal', sat:1.3,  sharp:.5,  grain:.55, contrast:1.12, warm:.04,  chroma:2.2, bloom:.8,  distort:.07, vignette:true,  sensor:640},
  digi2003: {name:'DIGITAL 2003',res:'1m',  quality:'normal', sat:1.12, sharp:1.2, grain:.8,  contrast:1.2,  warm:0,    chroma:1.6, bloom:.45, distort:.05, vignette:true,  sensor:960},
  digi2005: {name:'DIGICAM 2005',res:'2m',  quality:'fine',   sat:1.28, sharp:.8,  grain:.35, contrast:1.14, warm:.03,  chroma:1.2, bloom:.6,  distort:.04, vignette:true,  sensor:1280},
  cyber2007:{name:'CYBER 2007',  res:'2m',  quality:'fine',   sat:1.25, sharp:1.3, grain:.25, contrast:1.16, warm:-.07, chroma:.9,  bloom:.4,  distort:.03, vignette:false, sensor:1600},
  digi2009: {name:'DIGITAL 2009',res:'3m',  quality:'fine',   sat:1.12, sharp:.7,  grain:.15, contrast:1.07, warm:0,    chroma:.5,  bloom:.25, distort:.015,vignette:false, sensor:2048}
};
RC.RES = {vga:[640,480,'VGA'], '1m':[1280,960,'1M'], '2m':[1600,1200,'2M'], '3m':[2048,1536,'3M']};
RC.QUALITY = {eco:.5, normal:.72, fine:.9};
RC.MODES = ['auto','manual','portrait','landscape','night','macro','timer','flash','video','play'];
RC.defaults = () => ({
  profile:'digi2005', mode:'auto', lang:'pt', sounds:true, bright:1, datetime:true, stamp:false,
  flash:'auto', timer:10, format:'4:3', disp:0, facing:'environment', counter:0,
  profiles: Object.fromEntries(Object.entries(RC.PROFILES).map(([k,v]) =>
    [k, {...v, iso:'auto', ev:0, wb:'auto'}]))
});
RC.load = () => {
  const d = RC.defaults();
  try {
    const s = JSON.parse(localStorage.getItem('retrocam') || 'null');
    if (s) {
      for (const k in d) if (k !== 'profiles' && s[k] !== undefined) d[k] = s[k];
      for (const k in d.profiles) Object.assign(d.profiles[k], (s.profiles || {})[k]);
    }
  } catch (e) {}
  return d;
};
RC.S = RC.load();
RC.save = () => { try { localStorage.setItem('retrocam', JSON.stringify(RC.S)); } catch (e) {} };
RC.P = () => RC.S.profiles[RC.S.profile];

const PT = {
 modes:{auto:'AUTO',manual:'MANUAL',portrait:'RETRATO',landscape:'PAISAGEM',night:'NOTURNO',macro:'MACRO',timer:'TIMER',flash:'FLASH',video:'FILME',play:'PLAY'},
 menu:'MENU', profile:'PERFIL', res:'RESOLUÇÃO', quality:'QUALIDADE', iso:'ISO', ev:'EXPOSIÇÃO', wb:'BALANÇO BR.', sat:'SATURAÇÃO', sharp:'NITIDEZ', grain:'GRANULAÇÃO', vignette:'VINHETA', flash:'FLASH', timer:'TIMER', datetime:'DATA/HORA', sounds:'SONS', bright:'BRILHO LCD', format:'FORMATO', stamp:'MARCA DATA', lang:'IDIOMA', facing:'CÂMERA', import:'IMPORTAR FOTO', scene:'CENA DE TESTE', reset:'RESTAURAR PERFIL',
 on:'LIG', off:'DESL', auto:'AUTO', back:'TRASEIRA', front:'FRONTAL', eco:'ECONÔMICA', normal:'NORMAL', fine:'FINA',
 daylight:'LUZ DIA', cloudy:'NUBLADO', tungsten:'TUNGST.', fluor:'FLUORESC.', run:'OK >', pt:'PORTUGUÊS', en:'ENGLISH',
 powerHint:'APERTE POWER', sensor:'INICIANDO SENSOR', processing:'PROCESSANDO', saved:'SALVA', empty:'SEM IMAGENS', delq:'EXCLUIR IMAGEM?', yes:'SIM', no:'NÃO', deleted:'EXCLUÍDA',
 noCam:'CÂMERA INDISPONÍVEL', denied:'PERMISSÃO NEGADA', insecure:'PRECISA DE HTTPS', noCamHelp:'SET: TENTAR DE NOVO\nMENU: IMPORTAR FOTO\nDISP: CENA DE TESTE', test:'CENA DE TESTE', imported:'IMPORTADA',
 noVideo:'VÍDEO NÃO SUPORTADO', noMic:'SEM MICROFONE', rec:'REC', share:'COMPARTILHAR', export:'SALVAR ARQUIVO', info:'INFORMAÇÕES', del:'EXCLUIR', thumbs:'MINIATURAS', playMenu:'REPRODUÇÃO', noShare:'USE SALVAR ARQUIVO', noStore:'SEM ARMAZENAMENTO', full:'MEMÓRIA CHEIA', sim:'SIMULADO', zoom:'ZOOM DIGITAL', help:'▲▼ ESCOLHE  < > MUDA  MENU SAI'
};
const EN = {...PT,
 modes:{auto:'AUTO',manual:'MANUAL',portrait:'PORTRAIT',landscape:'SCENERY',night:'NIGHT',macro:'MACRO',timer:'TIMER',flash:'FLASH',video:'MOVIE',play:'PLAY'},
 profile:'PROFILE', res:'IMAGE SIZE', quality:'QUALITY', ev:'EXPOSURE', wb:'WHITE BAL.', sat:'SATURATION', sharp:'SHARPNESS', grain:'GRAIN', vignette:'VIGNETTE', datetime:'DATE/TIME', sounds:'SOUNDS', bright:'LCD BRIGHT', format:'ASPECT', stamp:'DATE STAMP', lang:'LANGUAGE', facing:'CAMERA', import:'IMPORT PHOTO', scene:'TEST SCENE', reset:'RESET PROFILE',
 on:'ON', off:'OFF', back:'REAR', front:'FRONT', eco:'ECONOMY', fine:'FINE', daylight:'DAYLIGHT', cloudy:'CLOUDY', fluor:'FLUORESC.',
 powerHint:'PRESS POWER', sensor:'SENSOR START', processing:'PROCESSING', saved:'SAVED', empty:'NO IMAGES', delq:'DELETE IMAGE?', yes:'YES', no:'NO', deleted:'DELETED',
 noCam:'NO CAMERA', denied:'PERMISSION DENIED', insecure:'HTTPS REQUIRED', noCamHelp:'SET: RETRY\nMENU: IMPORT PHOTO\nDISP: TEST SCENE', test:'TEST SCENE', imported:'IMPORTED',
 noVideo:'VIDEO UNSUPPORTED', noMic:'NO MICROPHONE', share:'SHARE', export:'SAVE FILE', info:'INFORMATION', del:'DELETE', thumbs:'THUMBNAILS', playMenu:'PLAYBACK', noShare:'USE SAVE FILE', noStore:'NO STORAGE', full:'MEMORY FULL', sim:'SIMULATED', zoom:'DIGITAL ZOOM', help:'▲▼ SELECT  < > CHANGE  MENU EXIT'
};
RC.T = k => (RC.S.lang === 'en' ? EN : PT)[k] ?? k;

/* Ícones em grade de pixels (desenho próprio) */
const px = rows => { let r=''; rows.forEach((l,y)=>[...l].forEach((c,x)=>{ if(c==='#') r+=`M${x} ${y}h1v1h-1z`; }));
  return `<svg class="px" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges"><path d="${r}"/></svg>`; };
RC.ICON = {
 auto: px(['..#####..','#########','#..###..#','#.#...#.#','#.#...#.#','#..###..#','#########']),
 manual: px(['#.....#','##...##','#.#.#.#','#..#..#','#.....#','#.....#','#.....#']),
 portrait: px(['..###..','.#####.','.#####.','..###..','...#...','.#####.','#######']),
 landscape: px(['.......##','..#....##','.###.....','.####..#.','######.##','#########','#########']),
 night: px(['..###..','.##...#','##.....','##.....','##....#','.##..##','..###..']),
 macro: px(['.#.#.#.','#######','.##.##.','#######','.#.#.#.','...#...','..###..']),
 timer: px(['..###..','...#...','.#####.','#..#..#','#..##.#','#.....#','.#####.']),
 flash: px(['...###','..###.','.###..','######','..###.','.##...','.#....']),
 noflash: px(['#..###','.####.','.###..','######','..###.','.##.#.','.#...#']),
 video: px(['.##.##..','#..#..#.','.##.##..','######.#','#....###','#....###','######.#']),
 play: px(['#.....','###...','#####.','######','#####.','###...','#.....']),
 trash: px(['..###..','#######','.#.#.#.','.#.#.#.','.#.#.#.','.#.#.#.','.#####.']),
 power: px(['...#...','.#.#.#.','#..#..#','#..#..#','#.....#','.#...#.','..###..']),
 card: px(['.#####','#.#.##','######','######','######','######']),
 camera: px(['..###....','#########','#..###..#','#.#...#.#','#..###..#','#########'])
};
RC.batt = lvl => `<svg class="px batt" viewBox="0 0 14 7" shape-rendering="crispEdges"><path d="M0 0h12v7H0zM1 1v5h10V1zM12 2h2v3h-2z"/>${[0,1,2].filter(i=>lvl>i*.3+.05).map(i=>`<path d="M${2+i*3} 2h2v3h-2z"/>`).join('')}</svg>`;
