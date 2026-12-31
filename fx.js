/* Simulação de sensor CCD em WebGL (com alternativa 2D) */
(() => {
const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FS = `precision highp float;
varying vec2 v; uniform sampler2D tex;
uniform vec4 crop; uniform vec2 texel, outPx; uniform float mirror, seed;
uniform vec3 wb; uniform float gain, sat, sharp, grain, contrast, chroma, bloom, distort, vig, soft, flash, iso, land;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+seed)*43758.5453);}
vec3 S(vec2 q){return texture2D(tex, crop.xy + clamp(q,0.,1.)*crop.zw).rgb;}
float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){
  vec2 uv=vec2(v.x, 1.-v.y); if(mirror>.5) uv.x=1.-uv.x;
  vec2 d=uv-.5; float r2=dot(d,d);
  uv=.5+d*(1.+distort*r2*2.)/(1.+distort);            /* distorção de barril */
  vec2 px=texel; vec2 ca=d*r2*chroma*px.x*9.;
  vec3 c=vec3(S(uv+ca).r, S(uv).g, S(uv-ca).b);       /* aberração cromática */
  vec3 nb=(S(uv+vec2(px.x,0))+S(uv-vec2(px.x,0))+S(uv+vec2(0,px.y))+S(uv-vec2(0,px.y)))*.25;
  vec3 wide=(S(uv+px*vec2(2.2,1.3))+S(uv+px*vec2(-2.2,-1.3))+S(uv+px*vec2(-1.3,2.2))+S(uv+px*vec2(1.3,-2.2)))*.25;
  float edge=smoothstep(.04,.22,r2)*soft;
  c=mix(c,(wide+nb)*.5,edge);                          /* desfoque simulado nas bordas */
  c+=(c-nb)*sharp*(1.-edge);                           /* nitidez artificial (halos) */
  float yy=L(c); vec3 chr=mix(c-yy, wide-L(wide), .28*iso+.12); c=yy+chr; /* redução de ruído imperfeita */
  c*=wb*gain;
  vec3 b=vec3(0.); float rot=hash(floor(v*outPx)+3.)*6.2832;
  for(int i=0;i<20;i++){float n=float(i); float a=n*2.39996+rot; float rad=sqrt((n+.5)/20.)*15.;
    vec3 s=S(uv+vec2(cos(a),sin(a))*px*rad); b+=s*smoothstep(.72,1.,L(s));}
  c+=max(b/20.-smoothstep(.72,1.,L(c))*c*.6,0.)*bloom*.55*vec3(1.,.95,1.02); /* bloom difuso, sem cópias */
  if(flash>0.){ float f=1.-smoothstep(0.,.5,r2); c*=mix(.62,1.+.55*flash,f); c+=.04*f*flash; c.b*=1.+.04*flash; }
  c=(c-.5)*contrast+.5;
  c=clamp(c*1.035-.008,0.,1.);                         /* estouro e pretos cortados */
  float y=L(c); c=mix(vec3(y),c,sat);
  if(land>0.){ c.g*=1.+.07*land*step(c.r,c.g); c.b*=1.+.09*land*step(c.r,c.b); }
  vec2 g=floor(v*outPx/max(1.,outPx.x/900.));
  float shadow=1.-y*.65; float amt=grain*(.055+.11*iso)*shadow;
  c+=(hash(g)-.5)*amt;                                 /* ruído de luminância */
  vec2 g2=floor(g/3.);
  c+=(vec3(hash(g2+7.),hash(g2+19.),hash(g2+31.))-.5)*amt*.8; /* ruído de cor em blocos */
  c*=1.-vig*smoothstep(.12,.55,r2)*.45;
  gl_FragColor=vec4(clamp(c,0.,1.),1.);
}`;
RC.makeFX = canvas => {
  const gl = canvas.getContext('webgl', {preserveDrawingBuffer:true, antialias:false});
  if (!gl) {
    const x = canvas.getContext('2d');
    return { gl:false, render(src, o) {
      const [a,b,c,d] = o.crop, w = src.width || src.videoWidth, h = src.height || src.videoHeight;
      x.save(); x.filter = `saturate(${o.sat}) contrast(${o.contrast}) brightness(${o.gain})`;
      if (o.mirror) { x.translate(canvas.width,0); x.scale(-1,1); }
      x.drawImage(src, a*w, b*h, c*w, d*h, 0, 0, canvas.width, canvas.height); x.restore(); } };
  }
  let loc, lost = false;
  const init = () => {
    const sh = (t,s) => { const o = gl.createShader(t); gl.shaderSource(o,s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER,VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER,FS));
    gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p,'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D,k,v);
    loc = {}; 'crop texel outPx mirror seed wb gain sat sharp grain contrast chroma bloom distort vig soft flash iso land'.split(' ').forEach(n => loc[n] = gl.getUniformLocation(p,n));
  };
  init();
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { init(); lost = false; });
  return { gl:true, render(src, o) {
    if (lost) return;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,src);
    gl.uniform4f(loc.crop, ...o.crop);
    /* passo de amostragem relativo a uma largura de sensor */
    gl.uniform2f(loc.texel, 1/o.sensorW, 1/(o.sensorW*canvas.height/canvas.width));
    gl.uniform2f(loc.outPx, canvas.width, canvas.height);
    gl.uniform3f(loc.wb, ...o.wb);
    for (const n of ['mirror','seed','gain','sat','sharp','grain','contrast','chroma','bloom','distort','vig','soft','flash','iso','land']) gl.uniform1f(loc[n], +o[n] || 0);
    gl.drawArrays(gl.TRIANGLES,0,3);
  } };
};

/* Marca de data laranja em dígitos de 7 segmentos */
RC.dateStamp = (x, w, h, date) => {
  const p = n => String(n).padStart(2,'0');
  const txt = `'${p(date.getFullYear()%100)} ${p(date.getMonth()+1)} ${p(date.getDate())}`;
  const H = h*.045, W = H*.55, gap = H*.22, t = H*.13;
  const seg = {0:'abcdef',1:'bc',2:'abged',3:'abgcd',4:'fgbc',5:'afgcd',6:'afgedc',7:'abc',8:'abcdefg',9:'abcfgd'};
  const R = {a:[0,0,W,t],b:[W-t,0,t,H/2],c:[W-t,H/2,t,H/2],d:[0,H-t,W,t],e:[0,H/2,t,H/2],f:[0,0,t,H/2],g:[0,H/2-t/2,W,t]};
  const adv = c => c===' ' ? W*.8 : c==="'" ? t*2+gap : W+gap;
  let X = w - w*.045 - [...txt].reduce((s,c)=>s+adv(c),0), Y = h - h*.055 - H;
  x.save(); x.fillStyle = '#ff9a1f'; x.shadowColor = 'rgba(255,70,0,.85)'; x.shadowBlur = H*.18;
  for (const c of txt) {
    if (c === "'") x.fillRect(X, Y, t, H*.3);
    else if (seg[c]) for (const s of seg[c]) { const [a,b,cw,ch] = R[s]; x.fillRect(X+a, Y+b, cw, ch); }
    X += adv(c);
  }
  x.restore();
};
})();
