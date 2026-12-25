// Le rendu : un rayon par pixel, suivi à rebours dans l'espace-temps de Kerr, sur la carte graphique.
// Mêmes équations que kerr.js, écrites en GLSL.
import { isco, horizon, diskFlux } from './kerr.js';
import { blackbody } from './couleur.js';

const VS = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv=p; gl_Position=vec4(p,0.,1.); }`;

const TRACE = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 uv; out vec4 color;
uniform float a, rh, r0, rOut, tMax, time, tanF, aspect, eta, far, gain; uniform vec3 pos; uniform vec4 e0, e1, e2, e3; uniform int steps, sky, disk, rings, cine;
uniform sampler2D flux, planck; uniform vec2 jitter;
const float PI=3.14159265;

float hash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float noise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float s=0.,w=.5; for(int i=0;i<4;i++){ s+=w*noise(p); p=p*2.03+7.; w*=.5; } return s; }

// Hamilton : dx = dH/dp, dp = -dH/dx. q est l'impulsion, qt sa composante de temps (constante).
float rayon(vec3 x){ float w=dot(x,x)-a*a; return sqrt(.5*(w+sqrt(w*w+4.*a*a*x.z*x.z))); }
void deriv(vec3 x, vec3 p, float pt, out vec3 dx, out vec3 dp){
  float a2=a*a, w=dot(x,x)-a2, D=sqrt(w*w+4.*a2*x.z*x.z), r2=.5*(w+D), r=sqrt(r2), k=1./(r2+a2), q=r2*r2+a2*x.z*x.z, f=2.*r2*r/q;
  vec3 l=vec3((r*x.x+a*x.y)*k,(r*x.y-a*x.x)*k,x.z/r);
  float P=dot(l,p)-pt, fP=f*P, A=x.x*p.x+x.y*p.y, Bz=x.y*p.x-x.x*p.y, Sr=A*k-(r*A+a*Bz)*2.*r*k*k-x.z*p.z/r2;
  vec3 gr=vec3(x.x*r,x.y*r,x.z*(r2+a2)/r)/D; float iq=1./(q*q), fr=(6.*r2*q-8.*r2*r2*r2)*iq, fz=-4.*r2*r*a2*x.z*iq, u=.5*P*P;
  dx=p-fP*l; dp=u*(fr*gr+vec3(0,0,fz))+fP*(vec3(k*(r*p.x-a*p.y),k*(r*p.y+a*p.x),p.z/r)+Sr*gr);
}
vec3 bb(float T, out float Y){ float u=clamp(log(T/600.)/log(100.),0.,1.)*127.; int i=int(u); vec4 c=mix(texelFetch(planck,ivec2(i,0),0),texelFetch(planck,ivec2(min(i+1,127),0),0),fract(u)); Y=exp(c.w); return c.rgb; }

vec3 stars(vec3 d, float fp){
  vec3 c=vec3(0.);
  for(int k=0;k<3;k++){ float N=k==0?26.:k==1?52.:96., w=k==0?1.:k==1?.42:.2; vec3 p=d*N, i=floor(p); float h=hash(i+float(k)*17.);
    if(h>.72){ vec3 s=i+.5+.55*(vec3(hash(i+3.1),hash(i+5.7),hash(i+9.2))-.5); float R=length(s); if(abs(R-N)<.42){
      float t=length(d-s/R), z=.0011+.00075*w, m=max(z,fp*.75), b=pow(hash(i+2.3),7.)*5.+.12, Y; vec3 col=bb(mix(2800.,16000.,pow(hash(i+8.8),2.2)),Y); c+=col*b*w*(z*z)/(m*m)*exp(-t*t/(m*m))*3.4; } } }
  vec3 n=normalize(vec3(.35,-.62,.7)); float z=dot(d,n), band=exp(-z*z*9.); float g=fbm(d*3.2+2.), dust=smoothstep(.42,.72,fbm(d*6.5+11.))*exp(-z*z*42.);
  c+=band*(pow(g,2.4)*vec3(.20,.17,.19)+pow(g,5.)*vec3(.5,.33,.24))*(1.-.86*dust);
  return c;
}
vec3 board(vec3 d, float fp){ // damier noir et blanc : on voit mieux la déformation
  float th=acos(clamp(d.z,-1.,1.)), ph=atan(d.y,d.x), n=9.; float u=sin(ph*n), v=sin(th*n), w=max(fp*n*1.2,1e-3);
  float s=clamp(u/(w/max(sin(th),.05)),-1.,1.)*clamp(v/w,-1.,1.); return vec3(.5+.5*s)*.92; }

float clumps(float r, float ph, float t){ return fbm(vec3(r*1.9,cos(ph)*3.2*sqrt(r)*.6,sin(ph)*3.2*sqrt(r)*.6)+vec3(0,0,t)); }

void main(){
  vec2 s=(uv+jitter)*tanF*vec2(aspect,1.); vec3 n=normalize(vec3(s,1.));
  vec4 v=-e0+n.x*e1+n.y*e2+n.z*e3; vec3 x=pos;
  float r=rayon(x); bool inside=r<rh; float k=1./(r*r+a*a), f=2.*r*r*r/(r*r*r*r+a*a*x.z*x.z); vec3 l=vec3((r*x.x+a*x.y)*k,(r*x.y-a*x.x)*k,x.z/r);
  float c=f*(v.x+dot(l,v.yzw)), qt=-v.x+c; vec3 q=v.yzw+c*l;
  vec3 col=vec3(0.), dir=vec3(0.,0.,1.), k1,k2,k3,k4,m1,m2,m3,m4; float tr=1.; bool out_=false; int cross_=0;
  for(int i=0;i<400;i++){ if(i>=steps||tr<.01) break;
    deriv(x,q,qt,k1,m1); float sp=length(k1); r=rayon(x);
    if(r>far && dot(x,k1)>0.){ dir=k1/sp; out_=abs(dot(q,q)/(qt*qt)-1.)<.35; break; } // une impulsion absurde trahit un rayon capturé
    if(dot(q,q)>1e5*qt*qt+1e4 || (!inside && r<rh*1.004)) break;
    float h=eta*r/sp; if(disk==1 && r<rOut*1.3) h=min(h, max(abs(x.z)*1.2,.06*r)/sp);
    deriv(x+.5*h*k1,q+.5*h*m1,qt,k2,m2); deriv(x+.5*h*k2,q+.5*h*m2,qt,k3,m3); deriv(x+h*k3,q+h*m3,qt,k4,m4);
    vec3 y=x+h/6.*(k1+2.*k2+2.*k3+k4), qn=q+h/6.*(m1+2.*m2+2.*m3+m4);
    if(length(y-x)>.7*r) break; // un bond pareil n'arrive qu'à l'horizon : rayon capturé
    if(x.z*y.z<0.){ float t=x.z/(x.z-y.z); vec3 z=mix(x,y,t)+t*(1.-t)*.0*k1; float R=sqrt(max(dot(z.xy,z.xy)-a*a,0.));
      if(disk==1 && R>r0 && R<rOut){ vec3 qm=mix(q,qn,t); float sr=sqrt(R), om=1./(R*sr+a), ut=(R*sr+a)/sqrt(R*R*R-3.*R*R+2.*a*R*sr);
        float g=1./max(ut*(qt+om*(z.x*qm.y-z.y*qm.x)),1e-3); // décalage Doppler et gravitationnel
        float u=(R-r0)/(rOut-r0)*255.; int j=int(u); float T=tMax*mix(texelFetch(flux,ivec2(j,0),0).r,texelFetch(flux,ivec2(min(j+1,255),0),0).r,fract(u)); if(cine==1){ g=1.; T=tMax*.8; } // comme au cinéma : ni Doppler, ni disque plus chaud au centre
        float Y,Y0; vec3 e=bb(max(T*g,600.),Y); bb(tMax,Y0); float ph=atan(z.y,z.x), P=26.*6.2832/om*.02+40., t1=mod(time,P), t2=mod(time+.5*P,P), w=abs(2.*t1/P-1.);
        float cl=mix(clumps(R,ph-om*t1,1.),clumps(R,ph-om*t2,5.),w), den=.35+1.5*cl*cl*1.6, edge=smoothstep(r0,r0*1.04,R)*(1.-smoothstep(rOut*.62,rOut,R));
        float op=clamp(.55+.75*cl,0.,.97)*edge; vec3 em=e*min(Y/Y0,40.)*den*gain*smoothstep(700.,1300.,T*g);
        if(rings==1) em=cross_==0?vec3(dot(em,vec3(.3,.6,.1)))*.10*vec3(.8,.85,1.):(cross_==1?vec3(1.,.42,.05):vec3(.75,.85,1.))*(.35+.5*dot(em,vec3(.33)));
        col+=tr*op*em; tr*=1.-op; cross_++; } else if(R>rh) cross_+=0; }
    x=y; q=qn;
  }
  float fp=clamp(length(fwidth(dir)),1e-5,.35);
  if(out_) col+=tr*(sky==1?board(dir,fp):sky==0?stars(dir,min(fp,.05)):vec3(0.));
  color=vec4(min(col,vec3(60.)),1.);
}`;

const BLUR = `#version 300 es
precision highp float; in vec2 uv; out vec4 color; uniform sampler2D src; uniform vec2 d; uniform float cut;
void main(){ vec2 p=uv*.5+.5; vec3 c=vec3(0.); float s=0.; for(int i=-6;i<=6;i++){ float w=exp(-float(i*i)/14.); vec3 t=texture(src,p+float(i)*d).rgb; if(cut>0.) t*=smoothstep(cut,cut*3.,max(t.r,max(t.g,t.b))); c+=w*min(t,vec3(12.)); s+=w; } color=vec4(c/s,1.); }`;
const SHOW = `#version 300 es
precision highp float; in vec2 uv; out vec4 color; uniform sampler2D src,b1,b2; uniform float bloom,expo,seed;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+seed)*43758.5453); }
void main(){ vec2 p=uv*.5+.5; vec3 c=texture(src,p).rgb+bloom*(texture(b1,p).rgb*.5+texture(b2,p).rgb*.55); c*=expo;
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2)); color=vec4(c+(h(gl_FragCoord.xy)-.5)/110.,1.); }`;

export class Renderer {
  constructor(canvas) {
    const gl = (this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }));
    if (!gl) throw new Error('webgl2'); this.canvas = canvas;
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear');
    this.p = { trace: this.program(TRACE), blur: this.program(BLUR), show: this.program(SHOW) };
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const lut = new Float32Array(128 * 4); for (let i = 0; i < 128; i++) { const c = blackbody(600 * 100 ** (i / 127)); lut.set([...c.rgb, Math.log(c.Y + 1e-30)], i * 4); }
    this.planck = this.data(lut, 128); this.setSpin(0.9); this.targets = null;
  }
  program(fs) {
    const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i); u[n.name] = [gl.getUniformLocation(p, n.name), n.type]; } return { p, u };
  }
  data(arr, w) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, 1, 0, gl.RGBA, gl.FLOAT, arr); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); return t; }
  setSpin(a, rOut = 22) {
    if (this.a === a) return; this.a = a; this.r0 = isco(a); this.rOut = rOut; const f = diskFlux(a, rOut, 256), d = new Float32Array(1024); f.forEach((v, i) => { d[i * 4] = Math.max(v, 0) ** 0.25; });
    if (this.flux) this.gl.deleteTexture(this.flux); this.flux = this.data(d, 256);
  }
  target(w, h) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); if (this.hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h };
  }
  resize(w, h) {
    if (this.targets && this.targets.main.w === w && this.targets.main.h === h) return; const gl = this.gl; if (this.targets) for (const t of Object.values(this.targets)) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); }
    const s = (d) => [Math.max(2, Math.ceil(w / d)), Math.max(2, Math.ceil(h / d))]; this.targets = { main: this.target(w, h), a1: this.target(...s(3)), b1: this.target(...s(3)), a2: this.target(...s(10)), b2: this.target(...s(10)), eye: this.target(16, 16) };
  }
  pass(prog, tgt, uni, tex = {}) {
    const gl = this.gl, { p, u } = prog; gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, tgt ? tgt.f : null); gl.viewport(0, 0, tgt ? tgt.w : this.canvas.width, tgt ? tgt.h : this.canvas.height);
    let k = 0; for (const [n, t] of Object.entries(tex)) if (u[n]) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[n][0], k++); }
    for (const [n, v] of Object.entries(uni)) { if (!u[n]) continue; const [l, t] = u[n]; if (t === gl.INT) gl.uniform1i(l, v); else if (t === gl.FLOAT) gl.uniform1f(l, v); else gl[`uniform${v.length}fv`](l, v); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** Posemètre : luminance qui dépasse 80 % de l'image, lue sur 16 × 16 points. */
  meter() {
    const gl = this.gl, T = this.targets; if (!this.hdr) return 1; this.pass(this.p.blur, T.eye, { d: [1 / 90, 0], cut: 0 }, { src: T.main.t }); const b = (this.lux ??= new Float32Array(1024)); gl.readPixels(0, 0, 16, 16, gl.RGBA, gl.FLOAT, b);
    const l = []; for (let i = 0; i < 1024; i += 4) l.push(0.3 * b[i] + 0.6 * b[i + 1] + 0.1 * b[i + 2]); return l.sort((x, y) => x - y)[205];
  }
  /** cam : {pos, e (repère : temps, droite, haut, avant), fov}. o : options d'image. */
  draw(cam, o) {
    const w = Math.max(2, Math.round(this.canvas.width * o.scale)), h = Math.max(2, Math.round(this.canvas.height * o.scale)); this.resize(w, h); const T = this.targets, asp = this.canvas.width / this.canvas.height;
    const tan = Math.tan(cam.fov / 2), r = Math.hypot(...cam.pos);
    this.pass(this.p.trace, T.main, { a: this.a, rh: horizon(this.a), r0: this.r0, rOut: this.rOut, tMax: o.temp, time: o.time, tanF: asp < 1 ? tan / asp : tan, aspect: asp, eta: o.eta ?? 0.14, far: Math.max(60, r * 1.3), gain: o.gain ?? 1.6, pos: cam.pos, e0: cam.e[0], e1: cam.e[1], e2: cam.e[2], e3: cam.e[3], steps: o.steps ?? 170, sky: o.sky, disk: o.disk ? 1 : 0, rings: o.rings ? 1 : 0, cine: o.cine ? 1 : 0, jitter: o.jitter ?? [0, 0] }, { flux: this.flux, planck: this.planck });
    this.pass(this.p.blur, T.a1, { d: [1.4 / T.a1.w, 0], cut: 0.55 }, { src: T.main.t }); this.pass(this.p.blur, T.b1, { d: [0, 1.4 / T.a1.h], cut: 0 }, { src: T.a1.t });
    this.pass(this.p.blur, T.a2, { d: [1.5 / T.a2.w, 0], cut: 0 }, { src: T.b1.t }); this.pass(this.p.blur, T.b2, { d: [0, 1.5 / T.a2.h], cut: 0 }, { src: T.a2.t });
    this.pass(this.p.show, null, { bloom: o.sky === 1 && !o.disk ? 0 : o.bloom ?? 0.6, expo: o.expo ?? 1, seed: (o.time * 7.13) % 6.28 }, { src: T.main.t, b1: T.b1.t, b2: T.b2.t });
  }
}
