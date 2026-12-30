import * as THREE from '../vendor/three.module.min.js';
import { noise, rng, TAU, smooth, lerp, clamp } from './util.js';
import { SPAN } from './terrain.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), COL = s => new THREE.Color(s);
const u = value => ({ value });
/** 모든 재질이 함께 쓰는 값 */
export const U = {
  uTime: u(0), uUnder: u(0), uFogK: u(.016), uAirK: u(1e-6), uNight: u(0), uDay: u(1), uGlowAll: u(0), uCloud: u(.45), uAurora: u(0),
  uLightDir: u(V3(0, 1, 0)), uSunDir: u(V3(0, 1, 0)), uMoonDir: u(V3(0, -1, 0)), uLightCol: u(COL('#fff')),
  uSky0: u(COL('#1f6fc0')), uSky1: u(COL('#bfe2ef')), uSkyS: u(COL('#fff0cf')),
  uWLit: u(COL('#2fb4c8')), uWDeep: u(COL('#052447')), uShallow: u(COL('#35c4b5')), uBody: u(COL('#0a4f78')),
  uLampPos: u(V3()), uLampDir: u(V3(0, 0, 1)), uLampPow: u(0), uLampReach: u(1),
  uPulse: u(new THREE.Vector4(0, 0, 0, 0)), uPulseA: u(0),
  uSpots: u([...Array(9)].map(() => new THREE.Vector4())), uCaus: u(null), uNoise: u(null), uHM: u(null), uSea: u(.6), uDeepK: u(1), uBoat: u(new THREE.Vector4(0, 0, 1, 0)), uBoatV: u(0)
};

function noiseTexture() {
  const S = 256, d = new Uint8Array(S * S * 4), h = new Float32Array(S * S);
  const fb = (x, y, f, o) => { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x * f + i * 17, y * f + i * 5, f); f *= 2; a *= .5; } return s; };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) h[j * S + i] = fb(i / S, j / S, 8, 4);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const k = (j * S + i) * 4, w = n => (n + S) % S;
    const dx = h[j * S + w(i + 1)] - h[j * S + w(i - 1)], dy = h[w(j + 1) * S + i] - h[w(j - 1) * S + i];
    d[k] = clamp(fb(i / S, j / S, 4, 5) * .62 + .5) * 255; d[k + 1] = clamp(h[j * S + i] * .7 + .5) * 255;
    d[k + 2] = clamp(dx * 2.4 + .5) * 255; d[k + 3] = clamp(dy * 2.4 + .5) * 255;
  }
  return tex(d, S);
}
function causticTexture() {
  const S = 256, d = new Uint8Array(S * S * 4);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const px = i / S * TAU - 250, py = j / S * TAU - 250; let ix = px, iy = py, c = 1;
    for (let n = 0; n < 5; n++) {
      const t = 23.4 * (1 - 3.5 / (n + 1));
      const nx = px + Math.cos(t - ix) + Math.sin(t + iy), ny = py + Math.sin(t - iy) + Math.cos(t + ix); ix = nx; iy = ny;
      c += 1 / Math.hypot(px / (Math.sin(ix + t) / .005), py / (Math.cos(iy + t) / .005));
    }
    c = 1.17 - Math.pow(c / 5, 1.4); const v = clamp(Math.pow(Math.abs(c), 8)) * 255, k = (j * S + i) * 4;
    d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255;
  }
  return tex(d, S);
}
function tex(d, S) {
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
export function initTextures(hm) { U.uNoise.value = noiseTexture(); U.uCaus.value = causticTexture(); U.uHM.value = hm; }

/** GPU 마다 결과가 달라지는 계산을 피하는 함수들. smoothstep 은 a>b 일 때 규격에 정의가 없고, NaN 비교는 컴파일러가 지울 수 있어 비트로 본다 */
const SAFE = /* glsl */`
float sst(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
float fin1(float x){ return (floatBitsToUint(x)&0x7f800000u)==0x7f800000u?0.:x; }
// exp(-x) 대신 쓴다. 어떤 GPU 에서도 0..1 을 벗어날 수 없어 깊은 물이 하얗게 넘치지 않는다 (오차 0.1% 안팎)
float dk(float x){ x=max(x,0.)*.125; float r=1./(1.+x*(1.+x*(.5+x*(.1666667+x*.0416667)))); r*=r; r*=r; return clamp(r*r,0.,1.); }
vec3 dk3(vec3 x){ return vec3(dk(x.x),dk(x.y),dk(x.z)); }
vec3 sane(vec3 c,float hi){ return clamp(vec3(fin1(c.r),fin1(c.g),fin1(c.b)),0.,hi); }
`;
const DECL = SAFE + /* glsl */`
uniform float uTime,uUnder,uFogK,uAirK,uNight,uDay,uGlowAll,uCloud,uAurora,uLampPow,uLampReach,uPulseA,uSea,uBoatV,uDeepK;
uniform vec3 uLightDir,uSunDir,uMoonDir,uLightCol,uSky0,uSky1,uSkyS,uWLit,uWDeep,uShallow,uBody,uLampPos,uLampDir;
uniform vec4 uPulse,uBoat,uSpots[9]; uniform sampler2D uCaus,uNoise,uHM;
vec3 skyBase(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(uSky1,uSky0,1.-exp(-h*3.6));
  float s=max(dot(d,uSunDir),0.);
  return c+uSkyS*(pow(s,5.)*.22+pow(s,48.)*.55);
}
float eff(float d){ return 90.*(1.-dk(d/110.))+d*.05; } // 깊어질수록 천천히 어두워진다
vec3 waterFog(vec3 dir){
  // 카메라 깊이에 따른 감쇠(uDeepK)는 자바스크립트에서 계산해 넘긴다
  vec3 c=mix(uWDeep,uWLit,clamp(uDeepK*(.62+.38*sst(-1.,.7,dir.y)),0.,1.));
  return c*mix(.5,1.25,sst(-.9,.9,dir.y));
}
vec3 waterBody(float dep){ vec3 c=mix(uShallow,uBody,1.-exp(-max(dep,0.)*.085)); return c*mix(1.,.5,sst(60.,320.,dep)); }
`;
const SHADE = /* glsl */`
vec3 shade(vec3 lit,vec3 alb,vec3 em,vec3 wp,vec3 n){
  vec3 v=wp-cameraPosition; float d=length(v); vec3 dir=v/max(d,1e-4);
  float dep=max(0.,-wp.y);
  if(dep>0.||uUnder>.5){
    lit*=dk3(eff(dep)*vec3(.05,.017,.011))*mix(1.,.8,step(.01,dep));
    vec2 q=wp.xz+uLightDir.xz*dep*.35;
    float c1=texture2D(uCaus,q*.052+vec2(uTime*.011,uTime*.007)).r,c2=texture2D(uCaus,q*.067+vec2(-uTime*.009,uTime*.012)+.37).r;
    float ca=min(c1,c2);
    lit+=alb*uLightCol*ca*2.6*dk(dep*.045)*sst(0.,1.4,dep)*(.25+.75*max(n.y,0.));
    lit+=alb*waterFog(n)*.34;
    vec3 L=uLampPos-wp; float ld=max(length(L),1e-3); L/=ld;
    float cone=sst(.62,.97,dot(-L,uLampDir));
    lit+=alb*vec3(1.,.93,.78)*uLampPow*(cone*2.6+.22)*(1.-.5*dk(ld*ld*.02))*(.25+.75*max(dot(n,L),0.))/(1.+ld*ld*.018/uLampReach);
  }
  float pd=distance(wp,uPulse.xyz),pr=pd-uPulse.w;
  float ring=uPulseA*(dk(pr*pr*.09)+.22*step(pr,0.)*dk(-pr*.12));
  lit+=(alb*.7+vec3(.02,.05,.06))*vec3(.45,1.,.95)*ring*1.6;
  em*=1.+ring*3.+uGlowAll*.8;
  if(uUnder>.5){
    float fk=d*uFogK*.55,f=1.-dk(d*uFogK+fk*fk*fk);
    lit=mix(lit,waterFog(dir),f)+em*dk(d*uFogK*.55);
  }else{
    lit+=em;
    if(dep>0.){ float path=dep/max(.18,-dir.y); lit=mix(lit,waterBody(dep),1.-exp(-path*.075)); }
    lit=mix(lit,skyBase(vec3(dir.x,abs(dir.y)*.3,dir.z)),1.-exp(-d*d*uAirK));
  }
  return lit;
}`;

/** 물속 빛을 아는 공통 재질. 형상은 color 와 aGlow 속성을 가진다. */
export function mat(o = {}) {
  const m = new THREE.MeshLambertMaterial({
    vertexColors: true, flatShading: !!o.flat, side: o.double ? THREE.DoubleSide : THREE.FrontSide,
    transparent: !!o.alpha, opacity: o.alpha || 1, depthWrite: !o.alpha, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending
  });
  const own = { uGlow: u(o.glow ?? 1), uWake: u(0), uPhase: u(o.phase || 0), uLen: u(o.len || 1), uSwim: u(new THREE.Vector3(...(o.swim || [2, .1, 4]))), uFade: u(o.fade || 0), uFlee: u(V3(0, 1e4, 0)) };
  m.userData.u = own;
  m.defines = {};
  for (const k of ['ground', 'sway', 'fish', 'cetacean', 'flap', 'jelly', 'school', 'ribbon', 'walk', 'stars', 'cloth', 'soft']) if (o[k]) m.defines['K_' + k.toUpperCase()] = 1;
  if (o.fade) m.defines.K_FADE = 1;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
${SAFE}attribute float aGlow; varying float vGlow; varying vec3 vWP; varying vec3 vOP; uniform float uTime,uPhase,uLen,uFade; uniform vec3 uSwim,uFlee;
#ifdef K_SCHOOL
attribute vec4 aS; attribute vec2 aT;
#endif`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
#ifdef K_SCHOOL
float sa=aS.y+uTime*aS.w, sr=aS.x*(1.+.22*sin(uTime*.4+aS.y*5.)), sg=sign(aS.w);
vec3 sF=normalize(vec3(-sin(sa),.22*cos(uTime*.7+aS.y*3.),cos(sa)))*sg; vec3 sR=normalize(cross(vec3(0.,1.,0.),sF)); vec3 sU=cross(sF,sR);
objectNormal=sR*objectNormal.x+sU*objectNormal.y+sF*objectNormal.z;
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vGlow=aGlow; vOP=position;
#ifdef K_FISH
{ float k=sst(.45,-.55,transformed.z/uLen); transformed.x+=sin(transformed.z/uLen*uSwim.z-uTime*uSwim.x+uPhase
#ifdef K_SCHOOL
+aS.y*9.
#endif
)*uSwim.y*uLen*(.12+k); }
#endif
#ifdef K_CETACEAN
{ float q=transformed.z/uLen; float k=sst(.5,-.55,q); transformed.y+=sin(q*uSwim.z+uTime*uSwim.x+uPhase)*uSwim.y*uLen*(.08+k*k); float w=max(abs(transformed.x)/uLen-.12,0.); transformed.y+=sin(uTime*uSwim.x*.7+uPhase)*w*w*2.6*uLen; }
#endif
#ifdef K_FLAP
{ float w=max(abs(transformed.x)/uLen-uSwim.z,0.); transformed.y+=sin(uTime*uSwim.x-w*3.+uPhase+transformed.z/uLen*.8
#ifdef K_SCHOOL
+aS.y*9.
#endif
)*w*uSwim.y*uLen*(1.+w); }
#endif
#ifdef K_WALK
{ float w=sst(.2,.42,abs(transformed.x)/uLen), ph=uTime*uSwim.x-transformed.z/uLen*uSwim.z+step(0.,transformed.x)*3.14+uPhase; transformed.y+=max(0.,sin(ph))*w*uSwim.y*uLen+sin(uTime*uSwim.x*2.)*(1.-w)*.004*uLen; transformed.z+=cos(ph)*w*uSwim.y*uLen*.9; }
#endif
#ifdef K_RIBBON
{ float q=transformed.z/uLen; transformed.x+=sin(q*uSwim.z-uTime*uSwim.x)*uSwim.y*uLen*(.4+abs(q)); transformed.y+=sin(q*uSwim.z*.6-uTime*uSwim.x*.7)*uSwim.y*uLen*.7; }
#endif
#ifdef K_JELLY
{ float ph=uTime*uSwim.x+uPhase;
#ifdef USE_INSTANCING
ph+=instanceMatrix[3].x*1.7+instanceMatrix[3].z;
#endif
float t=max(-transformed.y,0.); transformed.xz*=1.+uSwim.y*sin(ph-transformed.y*2.)*sst(.7,-.2,transformed.y); transformed.x+=sin(t*1.6-ph*.6)*.12*t; transformed.z+=cos(t*1.3-ph*.5)*.12*t; }
#endif
#ifdef K_SCHOOL
{ transformed=(sR*transformed.x+sU*transformed.y+sF*transformed.z)*aT.x;
vec3 c=vec3(cos(sa)*sr,aS.z+sin(uTime*.7+aS.y*3.)*.7,sin(sa)*sr); vec3 e=c-uFlee; float ed=length(e); c+=e/max(ed,.1)*sst(8.,0.,ed)*5.; transformed+=c; }
#endif`)
      .replace('#include <project_vertex>', `
#if defined(USE_INSTANCING)
vec3 io=instanceMatrix[3].xyz;
#else
vec3 io=vec3(0.);
#endif
vec4 w4=vec4(transformed,1.);
#ifdef K_FADE
{ float fd=distance((modelMatrix*vec4(io,1.)).xz,cameraPosition.xz); w4.xyz*=1.-sst(uFade*.72,uFade,fd); }
#endif
#ifdef USE_INSTANCING
w4=instanceMatrix*w4;
#endif
w4=modelMatrix*w4;
#ifdef K_SWAY
{ float hh=position.y*uSwim.y; float a=uTime*uSwim.x+io.x*.35+io.z*.21; w4.x+=(sin(a)+.5*sin(a*1.7+position.y*uSwim.z))*hh; w4.z+=(cos(a*.8)+.5*sin(a*1.3+position.y*uSwim.z))*hh; }
#endif
#ifdef K_CLOTH
{ w4.x+=sin(uTime*uSwim.x+position.y*.6+position.x*.4)*aGlow*0.+sin(uTime*uSwim.x+position.y*.8)*uSwim.y; w4.z+=cos(uTime*uSwim.x*.8+position.x*.7)*uSwim.y; }
#endif
vWP=w4.xyz; vec4 mvPosition=viewMatrix*w4; gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vGlow; varying vec3 vWP; varying vec3 vOP; uniform float uGlow,uWake,uLen;` + DECL + SHADE)
      .replace('#include <color_fragment>', `#include <color_fragment>
#ifdef K_GROUND
{ float a=texture2D(uNoise,vWP.xz*.021).r,b=texture2D(uNoise,vWP.xz*.13).g; diffuseColor.rgb*=.62+.5*a+.28*b;
 float rp=sin(vWP.x*2.1+vWP.z*1.2+a*16.)*.5+.5; diffuseColor.rgb*=1.-.13*rp*sst(-1.,-4.,vWP.y)*sst(-60.,-20.,vWP.y); }
#endif`)
      .replace('#include <opaque_fragment>', `
vec3 wn=inverseTransformDirection(normal,viewMatrix); if(!(dot(wn,wn)>.5)||fin1(wn.x+wn.y+wn.z)!=wn.x+wn.y+wn.z) wn=vec3(0.,1.,0.);
float face=clamp(abs(dot(wn,normalize(cameraPosition-vWP))),0.,1.); outgoingLight=sane(outgoingLight,5.);
vec3 em=diffuseColor.rgb*vGlow*(uGlow+uWake*2.2)*(.85+.15*sin(uTime*1.3+vWP.x*.4+vWP.z*.3));
#ifdef K_STARS
{ float ss=110./uLen; vec3 sp=floor(vOP*ss); float h=fract(sin(dot(sp,vec3(127.1,311.7,74.7)))*43758.5); vec3 fr=fract(vOP*ss)-.5;
 float st=step(.955,h)*sst(.42,.05,length(fr))*(.5+.5*sin(uTime*(1.+h*3.)+h*90.)); float nb=texture2D(uNoise,vOP.zy*2.2/uLen+vOP.x*1.4/uLen+uTime*.004).r;
 float rim=pow(1.-face+1e-4,2.5);
 em=vec3(.75,.92,1.)*st*5.+vec3(.12,.2,.75)*pow(nb,3.)*1.5+vec3(.25,.7,1.)*rim*1.4; em*=uGlow; outgoingLight*=.25; }
#endif
#ifdef K_GROUND
{ float w=sin(uTime*.8+texture2D(uNoise,vWP.xz*.02).r*9.)*.16; float a=texture2D(uNoise,vWP.xz*.16+uTime*.01).r; float y=vWP.y-w;
 float f=sst(.42,.05,y)*sst(-.75,-.05,y)*sst(.36,.6,a+.16*(1.-abs(y)*2.)); outgoingLight=mix(outgoingLight,vec3(.95)*(uLightCol*.24+uSky1*.35),f*.85); }
#endif
#ifdef K_SOFT
diffuseColor.a*=(.35+.65*pow(1.-face+1e-4,1.4))*sst(.5,2.6,distance(cameraPosition,vWP));
#endif
gl_FragColor=vec4(sane(shade(outgoingLight,diffuseColor.rgb,em,vWP,wn),9.),clamp(diffuseColor.a,0.,1.));`)
      .replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '').replace('#include <fog_fragment>', '');
  };
  const key = Object.keys(m.defines).join('|'); m.customProgramCacheKey = () => key;
  return m;
}

// ── 하늘 ────────────────────────────────────────────────
const raw = (o, vs, fs) => new THREE.ShaderMaterial({ ...o, vertexShader: vs, fragmentShader: fs, toneMapped: false });
export function makeSky() {
  const m = raw({ side: THREE.BackSide, depthWrite: false, uniforms: U }, `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    DECL + `varying vec3 vD;
float h31(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
void main(){
  vec3 d=normalize(vD);
  if(uUnder>.5){ gl_FragColor=vec4(waterFog(d),1.); return; }
  vec3 c=skyBase(d);
  float up=sst(0.,.25,d.y);
  vec3 g=d*170.; vec3 id=floor(g); float r=h31(id);
  float st=step(.9962,r)*sst(.5,.0,length(fract(g)-.5))*(.6+.4*sin(uTime*(1.+r*2.)+r*400.));
  float mw=sst(.55,0.,abs(dot(d,normalize(vec3(.5,.35,-.8)))))*texture2D(uNoise,d.xz*.8+d.y).r;
  c+=uNight*up*(vec3(.9,.95,1.)*st*3.+vec3(.16,.2,.42)*mw*mw*.9);
  float sd=dot(d,uSunDir); c+=(uSkyS*vec3(1.,.8,.5)+.12)*sst(.99935,.9998,sd)*12.;
  float md=dot(d,uMoonDir); vec3 mn=normalize(cross(uMoonDir,vec3(0.,1.,0.)));
  float cr=texture2D(uNoise,vec2(dot(d,mn),d.y)*4.).r;
  c+=uNight*(vec3(.95,.97,1.)*sst(.99955,.99972,md)*(1.1+cr*1.3)+vec3(.2,.3,.5)*pow(max(md,0.),90.)*.5);
  if(uAurora>.01&&d.y>.02){ float a=atan(d.x,-d.z); float w=texture2D(uNoise,vec2(a*.22+uTime*.0016,uTime*.002)).r; float y=d.y-.12-w*.42;
    float cur=exp(-y*7.)*sst(-.03,.03,y)*texture2D(uNoise,vec2(a*2.6+w,uTime*.006)).g*sst(2.4,.6,abs(a)); c+=uAurora*uNight*cur*mix(vec3(.15,1.,.6),vec3(.5,.3,1.),clamp(y*3.,0.,1.))*1.5; }
  if(d.y>.0){ vec2 p=d.xz/(d.y+.16); float n=texture2D(uNoise,p*.045+uTime*.0011).r*.62+texture2D(uNoise,p*.13-uTime*.0016).r*.27+texture2D(uNoise,p*.37).g*.14;
    float k=sst(1.02-uCloud,1.32-uCloud,n+.24)*sst(.0,.16,d.y); float n2=texture2D(uNoise,(p+uLightDir.xz*.5)*.045+uTime*.0011).r;
    vec3 cc=mix(uSky1*.95,uLightCol*.3+uSky1*.55,clamp(.7+(n-n2)*2.2,0.,1.)); cc+=uSkyS*pow(max(sd,0.),10.)*.35; c=mix(c,cc,k*.86); }
  gl_FragColor=vec4(sane(c,24.),1.);
}`);
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}

// ── 바다 표면 ───────────────────────────────────────────
const W = [[.8, .6, .52, 64, 5.2], [-.35, .94, .38, 43, 4.6], [.98, -.2, .26, 27, 4.1], [-.7, -.71, .16, 17, 3.4], [.3, -.95, .095, 10.5, 2.9], [.6, .8, .055, 6.3, 2.4]];
export function waveHeight(x, z) {
  const t = U.uTime.value; let h = 0;
  for (const [dx, dz, a, l, s] of W) { const k = TAU / l; h += a * (Math.exp(Math.sin((x * dx + z * dz) * k - t * s * k * 1.4) - 1) - .466) * 1.7; }
  return h * U.uSea.value;
}
export function waveNormal(x, z, out) {
  const e = .8, h = waveHeight(x, z); return out.set(h - waveHeight(x + e, z), e, h - waveHeight(x, z + e)).normalize();
}
const WAVE = `vec3 wave(vec2 p){ vec3 r=vec3(0.); float ph,e;` + W.map(([dx, dz, a, l, s]) => {
  const k = TAU / l, f = n => n.toFixed(5);
  return `ph=dot(p,vec2(${f(dx)},${f(dz)}))*${f(k)}-uTime*${f(s * k * 1.4)}; e=exp(sin(ph)-1.); r.x+=${f(a * 1.7)}*(e-.466); r.yz+=vec2(${f(dx)},${f(dz)})*(${f(a * 1.7 * k)}*e*cos(ph));`;
}).join('\n') + `return r*uSea; }`;
export function makeOcean() {
  const rs = [0]; let r = 0, st = .9; while (r < 5200) { r += st; rs.push(r); if (r > 34) st *= 1.062; }
  const A = 112, pos = new Float32Array(rs.length * A * 3), ix = [];
  rs.forEach((R, i) => { for (let j = 0; j < A; j++) { const a = (j + (i & 1) * .5) / A * TAU, k = (i * A + j) * 3; pos[k] = Math.cos(a) * R; pos[k + 2] = Math.sin(a) * R; } });
  for (let i = 0; i < rs.length - 1; i++) for (let j = 0; j < A; j++) {
    const a = i * A + j, b = i * A + (j + 1) % A, c = a + A, d = b + A; i & 1 ? ix.push(a, d, c, a, b, d) : ix.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(ix);
  const m = raw({ uniforms: U, side: THREE.DoubleSide, transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor },
    DECL + WAVE + `varying vec3 vP; void main(){ vec3 p=position+vec3(cameraPosition.x,0.,cameraPosition.z); float d=length(position.xz); p.y=wave(p.xz).x*exp(-d*d*2e-6); vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    DECL + WAVE + `varying vec3 vP;
void main(){
  vec3 v=vP-cameraPosition; float d=max(length(v),1e-3); vec3 dir=v/d;
  vec2 bl=vP.xz-uBoat.xy; bl=vec2(bl.x*uBoat.z-bl.y*uBoat.w,bl.x*uBoat.w+bl.y*uBoat.z);
  if(uUnder<.5&&bl.x*bl.x/1.25+bl.y*bl.y/10.2<1.) discard;
  vec3 w=wave(vP.xz); float ff=exp(-d*.0016);
  vec2 n1=texture2D(uNoise,vP.xz*.034+uTime*vec2(.012,.007)).ba+texture2D(uNoise,vP.xz*.011-uTime*vec2(.004,.006)).ba-1.;
  vec2 n2=texture2D(uNoise,vP.xz*.13+uTime*vec2(-.021,.017)).ba-.5;
  vec2 gr=w.yz*(.35+.65*ff)+(n1*.62+n2*.42*exp(-d*.012))*(.55+uSea*.55)*(.3+.7*ff);
  vec3 n=normalize(vec3(-gr.x,1.,-gr.y));
  if(uUnder>.5){
    float tk=1.-1.7689*(1.-pow(clamp(dot(dir,n),0.,1.),2.)); vec3 T=tk>0.?refract(dir,-n,1.33):vec3(0.); vec3 c;
    vec3 body=waterFog(vec3(dir.x,-dir.y*.3,dir.z))*.9;
    float co=max(dot(dir,n),0.); float win=sst(.655,.71,co);
    if(dot(T,T)<.01) T=normalize(vec3(dir.x,.02,dir.z));
    vec3 sk=skyBase(T)*.95+uSkyS*pow(max(dot(T,uSunDir),0.),260.)*16.+uLightCol*uNight*pow(max(dot(T,uMoonDir),0.),400.)*4.;
    c=mix(body+uWLit*.25*pow(max(gr.x+gr.y,0.),1.2),sk*mix(vec3(1.),uWLit*2.2+.25,.35),win);
    float f=max(1.-dk(d*uFogK*1.05),sst(55.,115.,-cameraPosition.y)); gl_FragColor=vec4(mix(sane(c,16.),waterFog(dir),f),1.); return;
  }
  vec3 V=-dir; float nv=max(dot(n,V),0.02); float F=.02+.98*pow(1.-nv,5.); F*=mix(1.,.72,sst(100.,1200.,d));
  vec3 R=reflect(dir,n); R.y=abs(R.y)+.015; R=normalize(R);
  vec3 rf=skyBase(R); vec2 cp=R.xz/(R.y+.16); float cl=texture2D(uNoise,cp*.045+uTime*.0011).r*.75+.13; rf=mix(rf,uLightCol*.2+uSky1*.6,sst(1.02-uCloud,1.32-uCloud,cl+.2)*.55);
  float sp=max(dot(R,uLightDir),0.); vec3 spec=uLightCol*(pow(sp,700.)*9.+pow(sp,90.)*.35)*(1.-uNight*.4);
  float floorY=texture2D(uHM,vP.xz/${SPAN}.+.5).r; vec3 body=waterBody(max(-floorY,1.));
  body+=uShallow*(max(w.x,0.)*.3+pow(max(dot(dir,vec3(uLightDir.x,0.,uLightDir.z)),0.),3.)*max(w.x+.25,0.)*.45);
  float ns=texture2D(uNoise,vP.xz*.09+uTime*.014).r,ns2=texture2D(uNoise,vP.xz*.37-uTime*.02).g;
  float fo=sst(.62,1.05,w.x/max(uSea,.2)*.62+ns*.75-.1)*sst(.75,1.25,uSea)*.8;
  float bz=-bl.y; // 배 뒤쪽이 양수
  float wk=0.; if(bz>-3.4&&bz<70.){ float wd=.75+max(bz,0.)*.1,ax=abs(bl.x); float eq=(ax-wd-.25*max(bz+3.,0.)*.55)/(.35+max(bz,0.)*.03),ed=exp(-eq*eq)*.8; wk=(sst(wd,wd*.2,ax)*.75*step(2.5,bz)+ed)*exp(-max(bz,0.)*.055)*sst(.22,.62,ns*.6+ns2*.55)*clamp(uBoatV/7.,0.,1.2); }
  float foam=clamp(fo+wk*1.25,0.,1.);
  vec3 fc=(uLightCol*.24+uSky1*.35);
  vec3 bio=vec3(.08,.85,1.)*uNight*(wk*wk*.9+(uGlowAll*.5+.012)*pow(ns2,3.)*sst(-.1,.7,w.x+ns*.5)*2.);
  for(int i=0;i<9;i++){ float q=distance(vP.xz,uSpots[i].xy)/uSpots[i].z; bio+=vec3(.12,.95,.82)*uSpots[i].w*exp(-q*q)*(.25+ns*ns2*2.4)*(.35+.9*uNight); }
  float pr=distance(vP,uPulse.xyz)-uPulse.w; bio+=vec3(.25,.9,.85)*uPulseA*exp(-pr*pr*.06)*.8;
  float far=sst(50.,230.,d); float al=F+(1.-F)*max(far,.12);
  vec3 c=rf*F+body*(al-F)+spec; c=mix(c,fc,foam*.85); al=max(al,foam*.85);
  float af=1.-exp(-d*d*uAirK); vec3 hz=skyBase(vec3(dir.x,abs(dir.y)*.3,dir.z)); c=mix(c,hz*al,af);
  gl_FragColor=vec4(sane(c+bio,24.),clamp(al,0.,1.));
}`);
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 5; return o;
}

// ── 빛줄기와 떠다니는 알갱이 ─────────────────────────────
export function makeShafts(n = 46) {
  const g = new THREE.InstancedBufferGeometry(), r = rng(5);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([r() * 90, r() * 90, 1.2 + r() * 4.2, r()], i * 4);
  g.setAttribute('aI', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const m = raw({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide },
    DECL + `attribute vec4 aI; varying vec2 vU; varying float vA; void main(){
  vec2 q=mod(aI.xy-cameraPosition.xz+45.,90.)-45.; vec3 top=vec3(cameraPosition.x+q.x,0.,cameraPosition.z+q.y);
  vec3 ax=normalize(vec3(-uLightDir.x*.55,-max(uLightDir.y,.35),-uLightDir.z*.55)); vec3 p=top+ax*position.y*62.;
  vec3 sd=normalize(cross(ax,p-cameraPosition)); p+=sd*position.x*aI.z*(1.+position.y*.8);
  float e=length(q)/45.; vA=(1.-sst(.55,1.,e))*sst(.06,.22,e)*(.35+.65*pow(.5+.5*sin(uTime*(.25+aI.w*.4)+aI.w*40.),2.));
  vU=vec2(position.x*2.,position.y); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    DECL + `varying vec2 vU; varying float vA; void main(){ float k=sst(0.,.1,vU.y)*pow(max(1.-abs(vU.x),0.),1.6)*pow(max(1.-vU.y,0.),1.5)*vA*dk(-cameraPosition.y*.03);
  gl_FragColor=vec4((uWLit*.7+uLightCol*.06)*k*.42*(.25+.75*uDay),1.); }`);
  const s = new THREE.Mesh(g, m); s.frustumCulled = false; s.renderOrder = 7; return s;
}
export function makeSnow(n = 1100) {
  const g = new THREE.BufferGeometry(), r = rng(9), p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { p.set([r() * 44, r() * 44, r() * 44], i * 3); s[i] = r(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aR', new THREE.BufferAttribute(s, 1));
  const m = raw({ uniforms: { ...U, uPx: u(1) }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending },
    DECL + `attribute float aR; varying vec3 vC; uniform float uPx; void main(){
  vec3 o=position+vec3(sin(uTime*.16+aR*30.)*1.6,-uTime*(.12+aR*.16),cos(uTime*.13+aR*50.)*1.6);
  vec3 p=mod(o-cameraPosition+22.,44.)-22.; float d=length(p); p+=cameraPosition;
  float gl=step(.72,aR); float dk=sst(12.,60.,-cameraPosition.y)*.8+uNight*.7+uGlowAll*.5;
  float pr=distance(p,uPulse.xyz)-uPulse.w; float ring=uPulseA*exp(-pr*pr*.12);
  vC=mix(uWLit*.5+.05,vec3(.2,.95,.9)*(.3+.7*sin(uTime*(.6+aR)+aR*99.)*.5+.35)*min(dk,1.4),gl)*(1.+ring*6.)*sst(22.,10.,d)*sst(.6,2.,d)*step(p.y,-.2);
  vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=uPx*(1.4+aR*2.4+gl*2.)*8./max(-mv.z,.5); }`,
    SAFE + `varying vec3 vC; void main(){ float k=sst(.5,.0,length(gl_PointCoord-.5)); gl_FragColor=vec4(vC*k,1.); }`);
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 8; return o;
}

/** 물보라, 물방울, 길잡이 빛 */
export class Particles {
  constructor(n = 900) {
    this.n = n; this.i = 0; this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.grav = new Float32Array(n); this.c0 = new Float32Array(n * 3); this.s0 = new Float32Array(n);
    const g = this.g = new THREE.BufferGeometry();
    for (const [k, s] of [['position', 3], ['aC', 3], ['aZ', 1]]) { g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s)); g.attributes[k].setUsage(THREE.DynamicDrawUsage); }
    this.mat = raw({ uniforms: { uPx: u(1) }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending },
      `attribute vec3 aC; attribute float aZ; varying vec3 vC; uniform float uPx; void main(){ vC=aC; vec4 mv=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min(aZ*uPx*620./max(-mv.z,.4),90.*uPx); }`,
      SAFE + `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vC*(sst(.5,.05,r)*.8+sst(.16,.0,r)*.9),1.); }`);
    this.obj = new THREE.Points(g, this.mat); this.obj.frustumCulled = false; this.obj.renderOrder = 9;
  }
  emit(x, y, z, vx, vy, vz, c, size, life, grav = 0) {
    const i = this.i = (this.i + 1) % this.n;
    this.g.attributes.position.array.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.c0.set(c, i * 3);
    this.s0[i] = size; this.life[i] = this.max[i] = life; this.grav[i] = grav;
  }
  burst(p, n, c, sp, size, life, grav, up = 0) {
    for (let k = 0; k < n; k++) { const a = Math.random() * TAU, e = Math.random() * 2 - 1, q = Math.sqrt(1 - e * e), s = sp * (.3 + Math.random()); this.emit(p.x, p.y, p.z, Math.cos(a) * q * s, e * s + up, Math.sin(a) * q * s, c, size * (.5 + Math.random()), life * (.6 + Math.random() * .6), grav); }
  }
  update(dt) {
    const p = this.g.attributes.position.array, c = this.g.attributes.aC.array, z = this.g.attributes.aZ.array, dr = Math.exp(-dt * .9);
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { z[i] = 0; continue; }
      this.life[i] -= dt; const k = i * 3, f = clamp(this.life[i] / this.max[i]);
      this.v[k + 1] -= this.grav[i] * dt; this.v[k] *= dr; this.v[k + 2] *= dr; if (!this.grav[i]) this.v[k + 1] *= dr;
      p[k] += this.v[k] * dt; p[k + 1] += this.v[k + 1] * dt; p[k + 2] += this.v[k + 2] * dt;
      const b = Math.min(1, f * 2.2); c[k] = this.c0[k] * b; c[k + 1] = this.c0[k + 1] * b; c[k + 2] = this.c0[k + 2] * b; z[i] = this.s0[i] * (.5 + .5 * f);
    }
    for (const k of ['position', 'aC', 'aZ']) this.g.attributes[k].needsUpdate = true;
  }
}

// ── 시간과 날씨 ─────────────────────────────────────────
const KEYS = [ // 해의 고도, 천정, 지평선, 노을, 빛의 색, 세기
  [-.32, '#040a1c', '#0f2444', '#0a1428', '#8fb2ee', .75], [-.14, '#0a1638', '#2b3f68', '#4a2f4a', '#8fb2ee', .5], [-.02, '#263a86', '#e88a72', '#f0592c', '#ff9a68', .8],
  [.1, '#3a6cc0', '#ffbd86', '#ff8436', '#ffb679', 2.4], [.28, '#2f78bd', '#cfe0dc', '#ffd9a0', '#ffe2bd', 3], [.6, '#1c66b4', '#b6dcea', '#fff0cf', '#fff3df', 3.4]
].map(k => [k[0], ...k.slice(1, 5).map(COL), k[5]]);
const tmp = COL('#000'), GREY = COL('#8fa3ad');
const cmix = (out, a, b, t) => out.copy(a).lerp(b, t);
/** tod 0..1 (0 = 자정). env: {cloud, fog} */
export function setSky(tod, env, tint, sun, hemi) {
  const a = (tod - .25) * TAU, e = Math.sin(a) * .85;
  U.uSunDir.value.set(Math.cos(a), e, .38).normalize(); U.uMoonDir.value.set(-Math.cos(a) * .8, Math.max(-e, -.9) * .9 + .05, -.42).normalize();
  let i = 0; while (i < KEYS.length - 2 && e > KEYS[i + 1][0]) i++;
  const A = KEYS[i], B = KEYS[i + 1], t = clamp((e - A[0]) / (B[0] - A[0]));
  const day = smooth(-.16, .3, e), grey = env.fog * .75 + Math.max(0, env.cloud - .6) * .9;
  cmix(U.uSky0.value, A[1], B[1], t); cmix(U.uSky1.value, A[2], B[2], t); cmix(U.uSkyS.value, A[3], B[3], t); cmix(U.uLightCol.value, A[4], B[4], t);
  tmp.copy(GREY).multiplyScalar(.06 + day * .8);
  U.uSky0.value.lerp(tmp, clamp(grey * .75)); U.uSky1.value.lerp(tmp, clamp(grey * .8)); U.uSkyS.value.multiplyScalar(1 - clamp(grey, 0, .85));
  const pw = lerp(A[5], B[5], t) * (1 - clamp(grey, 0, .7));
  const L = e > -.05 ? U.uSunDir.value : U.uMoonDir.value;
  U.uLightDir.value.copy(L); if (U.uLightDir.value.y < .12) { U.uLightDir.value.y = .12; U.uLightDir.value.normalize(); }
  sun.position.copy(U.uLightDir.value); sun.color.copy(U.uLightCol.value); sun.intensity = pw;
  U.uLightCol.value.multiplyScalar(pw / 3);
  hemi.color.copy(U.uSky0.value).lerp(U.uSky1.value, .55); hemi.groundColor.copy(U.uSky1.value).multiplyScalar(.45).lerp(COL('#c9b48a'), .12 * day); hemi.intensity = 2.1 + (1 - day) * 1.6;
  U.uNight.value = 1 - smooth(-.2, .06, e); U.uDay.value = day; U.uCloud.value = env.cloud; U.uAirK.value = lerp(2.4e-7, 6e-5, env.fog * env.fog);
  const k = lerp(.13, 1, day) * (1 - grey * .25);
  U.uWLit.value.copy(tint.lit).multiplyScalar(k); U.uWDeep.value.copy(tint.deep).multiplyScalar(lerp(.45, 1, Math.max(day, tint.dk)) * lerp(1, .62, tint.dk));
  U.uShallow.value.set('#2fbfae').multiplyScalar(k * .8); U.uBody.value.set('#07476f').multiplyScalar(lerp(.16, 1, day)).lerp(tmp, clamp(grey * .35));
}

// ── 후처리: 번짐, 색, 물결 왜곡 ─────────────────────────
const FS = `varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export class Post {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sc.add(this.quad);
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }); this.lv = []; this.up = [];
    for (let i = 0; i < 5; i++) { this.lv.push(new THREE.WebGLRenderTarget(4, 4, o)); this.up.push(new THREE.WebGLRenderTarget(4, 4, o)); }
    const q = { depthTest: false, depthWrite: false };
    this.down = raw({ ...q, uniforms: { t: u(null), px: u(new THREE.Vector2()), first: u(0) } }, FS, SAFE + `varying vec2 vU; uniform sampler2D t; uniform vec2 px; uniform float first;
void main(){ vec3 c=sane(texture2D(t,vU).rgb,12.)*4.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)*px; c+=sane(texture2D(t,vU+o).rgb,12.); } c/=8.;
 if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=sst(.55,1.5,l); } gl_FragColor=vec4(c,1.); }`);
    this.upm = raw({ ...q, uniforms: { t: u(null), b: u(null), px: u(new THREE.Vector2()) } }, FS, `varying vec2 vU; uniform sampler2D t,b; uniform vec2 px;
void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){ float w=(x==0?2.:1.)*(y==0?2.:1.); c+=texture2D(t,vU+vec2(x,y)*px).rgb*w; } gl_FragColor=vec4(c/16.*.85+texture2D(b,vU).rgb,1.); }`);
    this.raw = raw({ ...q, uniforms: { t: u(null) } }, FS, SAFE + `varying vec2 vU; uniform sampler2D t; void main(){ gl_FragColor=vec4(sane(texture2D(t,vU).rgb,4.)/4.,1.); }`);
    this.fin = raw({ ...q, uniforms: { t: u(null), b: u(null), a: u(null), glow: u(1), uTime: U.uTime, uUnder: U.uUnder, wet: u(0), fade: u(0), sat: u(1), calm: u(1), asp: u(1) } }, FS, SAFE + `varying vec2 vU; uniform sampler2D t,b,a; uniform float uTime,uUnder,wet,fade,sat,calm,asp,glow;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec2 q=vU; float w=(uUnder*.0011+wet*.012)*calm; q+=vec2(sin(q.y*17.+uTime*1.3)+sin(q.y*41.-uTime*2.1)*.4,cos(q.x*15.*asp+uTime*1.1))*w;
 // 화면 전체에 퍼진 빛의 평균. 넓은 면이 한꺼번에 밝아지면 눈이 적응하듯 낮춘다
 vec3 m=vec3(0.); for(int i=0;i<4;i++)for(int j=0;j<6;j++) m+=sane(texture2D(a,(vec2(i,j)+.5)/vec2(4.,6.)).rgb,12.); m/=24.; float av=max(m.r,max(m.g,m.b)),lim=1./(1.+max(av-mix(.6,.12,uUnder),0.)*mix(1.,2.6,uUnder));
 vec3 c0=texture2D(t,q).rgb,c=sane(c0,6e4); if(c!=c0){ vec3 e=vec3(0.); float n=0.; for(int i=0;i<8;i++){ float k=float(i)*.785; vec3 z=texture2D(t,q+vec2(cos(k),sin(k)*asp)*.006).rgb; if(sane(z,6e4)==z){ e+=z; n+=1.; } } c=n>0.?e/n:vec3(0.); }
 c=min(c,24.)*lim+sane(texture2D(b,q).rgb,24.)*.42*lim*lim*glow; vec2 v=(vU-.5)*vec2(min(asp,1.6),1.); c*=1.-dot(v,v)*mix(.38,.62,uUnder);
 c=aces(c*1.06); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.1*sat); c=pow(max(c,0.),vec3(1./2.2)); c=mix(c,vec3(.012,.05,.075),fade);
 c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/160.; gl_FragColor=vec4(c,1.); }`);
  }
  size(w, h, samples) {
    if (this.main.samples !== samples) { this.main.dispose(); this.main.samples = samples; }
    this.main.setSize(w, h); this.w = w; this.h = h;
    for (let i = 0; i < 5; i++) { const s = 2 << i; for (const a of [this.lv, this.up]) a[i].setSize(Math.max(2, w / s | 0), Math.max(2, h / s | 0)); }
    this.fin.uniforms.asp.value = w / h;
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.sc, this.cam); }
  /** out 을 주면 화면 대신 거기에 그린다 */
  render(scene, camera, out = null) {
    { const d = Math.max(0, -camera.position.y); U.uDeepK.value = Math.exp(-(90 * (1 - Math.exp(-d / 110)) + d * .05) * .021); }
    this.r.setRenderTarget(this.main); this.r.render(scene, camera);
    let src = this.main;
    for (let i = 0; i < 5; i++) { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.first.value = i ? 0 : 1; this.pass(this.down, this.lv[i]); src = this.lv[i]; }
    for (let i = 3; i >= 0; i--) { this.upm.uniforms.t.value = src.texture; this.upm.uniforms.px.value.set(1 / src.width, 1 / src.height); this.upm.uniforms.b.value = this.lv[i].texture; this.pass(this.upm, this.up[i]); src = this.up[i]; }
    this.fin.uniforms.t.value = this.main.texture; this.fin.uniforms.b.value = src.texture; this.fin.uniforms.a.value = this.lv[4].texture; this.pass(this.fin, out);
  }
}
