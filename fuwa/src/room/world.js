// 部屋の入れ物（床・壁・窓・カーテン）と、部屋の光。
import * as THREE from 'three';
import { COMMON } from '../shaders.js';
import { LIGHT, computeSH } from '../light.js';
import { Builder, T, box, CATALOG, geometryOf, paletteOf } from './furniture.js';

export const RS = 3.6, WALL_H = 4.1, WIN = { x: -0.75, y: 2.2, w: 1.02, h: 0.9 };
const VX = 64, VY = 36, VZ = 64; // まわりの暗さを入れておく、立体の升目（1升 12.5cm 相当）

// ---- シェーダー
export const roomVert = /* glsl */`${COMMON}
in vec3 position, normal; in vec4 aMat; uniform mat4 modelMatrix;
#ifndef SHADOW
out vec3 vO,vNo,vW,vN; flat out vec3 vM; out float vT;
#endif
void main(){ vec4 w=modelMatrix*vec4(position,1.);
#ifndef SHADOW
  vO=position; vNo=normal; vW=w.xyz; vN=mat3(modelMatrix)*normal; vM=aMat.xyz; vT=aMat.w;
#endif
  gl_Position=projectionMatrix*viewMatrix*w; }`;
export const roomFrag = /* glsl */`${COMMON}
precision highp sampler3D;
in vec3 vO,vNo,vW,vN; flat in vec3 vM; in float vT; out vec4 o;
uniform sampler3D uVox; uniform sampler2D uShadowR, uTex, uFelt, uAO; uniform mat4 uShadowRMat;
uniform vec3 uPal[6]; uniform float uGlow, uFloor, uBad, uPick, uTime; uniform vec4 uFuwa; uniform vec2 uFuwaRot;
float vox(vec3 p,float l){ return textureLod(uVox, vec3((p.x+4.)/8., p.y/4.5, (p.z+4.)/8.), l).r; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float shadowRoom(vec3 wp, float rnd){
  vec4 s=uShadowRMat*vec4(wp,1.); vec3 c=s.xyz*.5+.5; float a=rnd*6.2831853,sum=0.;
  for(int i=0;i<RT;i++){ float r=sqrt((float(i)+.5)/float(RT))*.0085, t=a+float(i)*2.399963; float d=texture(uShadowR,c.xy+vec2(cos(t),sin(t))*r).r; sum+=smoothstep(-.0015,.0045,d-c.z+.004); }
  return sum/float(RT);
}
float shadowFuwa(vec3 wp, float rnd){
  vec4 s=uShadowMat*vec4(wp,1.); vec3 c=s.xyz*.5+.5; if(c.x<.02||c.x>.98||c.y<.02||c.y>.98) return 1.;
  vec2 q=wp.xz-uFuwa.xz-(uKeyDir.xz/uKeyDir.y)*(uFuwa.y-wp.y); if(dot(q-uKeyDir.xz*-1.1,q-uKeyDir.xz*-1.1)>5.5) return 1.;                // 影が届かない所は計算しない
  float a=rnd*6.2831853,sum=0.; for(int i=0;i<RT;i++){ float r=sqrt((float(i)+.5)/float(RT))*.03, t=a+float(i)*2.399963; sum+=smoothstep(0.,.006,texture(uShadow,c.xy+vec2(cos(t),sin(t))*r).r-c.z+.006); }
  return sum/float(RT);
}
void main(){
  vec3 N=normalize(vN), No=normalize(vNo), V=normalize(uCam-vW); if(!gl_FrontFacing){ N=-N; No=-No; }
  int ty=int(vM.y+.5); vec3 alb=uPal[int(vM.x+.5)]*vT; float gloss=0., fuzz=0., rnd=ign(gl_FragCoord.xy);
  vec3 q=vO, an=abs(No);
  if(ty==1){ // 木目
    float along=vM.z<.5?q.x:vM.z<1.5?q.y:q.z; vec2 r=vM.z<.5?q.yz:vM.z<1.5?q.xz:q.xy; vec2 n2=vM.z<.5?an.yz:vM.z<1.5?an.xz:an.xy; float ac=n2.x>n2.y?r.y:r.x;
    vec2 g=texture(uTex,vec2(ac*.9+.13,along*.13)).rg; float ring=texture(uTex,vec2(ac*.28,along*.03+.4)).r;
    alb*=mix(.80,1.10,g.r)*mix(.90,1.06,ring); gloss=.10;
  } else if(ty==2){ // 布
    vec3 b=pow(an,vec3(5.)); b/=b.x+b.y+b.z; vec3 u=q*2.6; float t=texture(uFelt,u.zy).r*b.x+texture(uFelt,u.xz).r*b.y+texture(uFelt,u.xy).r*b.z; alb*=1.+(t-.5)*.42; fuzz=.22;
  } else if(ty==6){ // 床
    if(uFloor<.5){ float w=.36, id=floor(vW.x/w), off=fract(sin(id*12.9898)*43758.5453), L=2.2, z=vW.z+off*L, k=floor(z/L), h=fract(sin(id*78.233+k*37.719)*43758.5453); vec2 f=vec2(fract(vW.x/w)*w,fract(z/L)*L); float e=min(min(f.x,w-f.x),min(f.y,L-f.y));
      float g=texture(uTex,vec2(vW.x*.8+h*3.,vW.z*.11+h*5.)).r; alb*=mix(.86,1.09,h)*mix(.82,1.10,g)*mix(.55,1.,smoothstep(.002,.012,e)); gloss=.16; }
    else if(uFloor<1.5){ float t=texture(uFelt,vW.xz*2.2).r; alb*=1.+(t-.5)*.5; fuzz=.2; }
    else { vec2 f=fract(vW.xz/.72)-.5, id=floor(vW.xz/.72); float ck=mod(id.x+id.y,2.), e=.5-max(abs(f.x),abs(f.y)); alb*=mix(.80,1.06,ck)*mix(.7,1.,smoothstep(.004,.016,e))*(.97+.06*texture(uFelt,vW.xz*.6).r); gloss=.28; }
  } else if(ty==7){ alb*=.975+.05*texture(uFelt,(an.x>.5?q.zy:q.xy)*.55).r; } // 壁
  else if(ty==3){ fuzz=.1; gloss=.05; } else if(ty==4) gloss=.5; else if(ty==0) gloss=.12;
  // ---- まわりの暗さ（家具の升目から）と、壁や床のすみ
  #ifdef LITE
  float occ=vox(vW+N*.22,.7)*.95+vox(vW+N*.6+vec3(0.,.08,0.),1.8)*.72;
#else
  float occ=vox(vW+N*.15,.2)*.50+vox(vW+N*.36+vec3(0.,.04,0.),1.2)*.60+vox(vW+N*.8+vec3(0.,.12,0.),2.2)*.55;
#endif
  vec3 pd=vec3(vW.x+RS,vW.y,vW.z+RS), nf=1.-smoothstep(.3,.9,N); vec3 cr=1.-.34*nf*exp(-max(pd,0.)/.32)-.12*nf*exp(-max(pd,0.)/1.3);
  float ao=clamp(1.-occ,.08,1.)*cr.x*cr.y*cr.z, foot=1.;
  if(vW.y<.12&&N.y>.5){ vec2 l=vW.xz-uFuwa.xz; l=vec2(l.x*uFuwaRot.x-l.y*uFuwaRot.y, l.x*uFuwaRot.y+l.y*uFuwaRot.x); if(max(abs(l.x),abs(l.y))<1.5){ vec2 a=texture(uAO,l/3.+.5).rg; float f=smoothstep(1.5,.8,length(l))*uFuwa.w; foot=1.-f*(.46*pow(1.-a.r,1.4)+.40*smoothstep(0.,.75,a.g)); } }
  ao*=foot;
  float nl=wrapL(dot(N,uKeyDir),ty==3?.6:.3), sh=nl<.01?0.:shadowRoom(vW+N*.02,rnd)*mix(1.,shadowFuwa(vW+N*.02,rnd),.85);
  vec3 c=alb*(uKeyCol*nl*mix(.16,1.,sh)*mix(1.,ao,.35)+ambient(N)*bounceAO(ao,alb));
  // ---- 窓の日ざし。家具とふわの影も落ちる
  float m=vW.y>3.2?0.:winMask(vW); if(m>.001){ float b=vox(vW+uSunDir*.3+N*.06,0.)+vox(vW+uSunDir*.65,.7)+vox(vW+uSunDir*1.15,1.2)*.9+vox(vW+uSunDir*1.8,1.6)*.7; vec3 e=(vW-uFuwa.xyz-vec3(0.,1.,0.))/vec3(.52,.98,.5), s=uSunDir/vec3(.52,.98,.5); float tt=max(0.,-dot(e,s)/dot(s,s)); float bf=smoothstep(.85,1.12,length(e+s*tt)); c+=alb*uSunCol*m*wrapL(dot(N,uSunDir),.1)*clamp(1.-b,0.,1.)*mix(1.,bf,uFuwa.w); }
  c+=alb*points(vW,N,.2)*mix(.35,1.,ao);
  // ---- つや、布の毛羽
  vec3 H=normalize(uKeyDir+V), R=reflect(-V,N); float nv=clamp(dot(N,V),0.,1.), fr=pow(1.-nv,5.);
  if(gloss>.01) c+=gloss*(uKeyCol*sh*pow(max(0.,dot(N,H)),mix(24.,90.,gloss))*.7+ambient(R)*ao*(.10+.9*fr)*.55);
  c+=fuzz*alb*pow(1.-nv,3.)*ambient(N)*ao;
  if(ty==5) c=mix(c,uPal[int(vM.x+.5)]*vT,.12+.5*min(uGlow,1.))+uPal[int(vM.x+.5)]*vT*uGlow*vec3(1.,.66,.36)*.62;
  if(ty==8){ // ストーブの火
    vec2 u=vec2(vO.x*5.2,(vO.y-.5)*3.4); float n=0.,am=.6; vec2 w=u*vec2(1.3,.9)-vec2(0.,uTime*1.5); for(int i=0;i<3;i++){ vec2 i2=floor(w),f=fract(w); f=f*f*(3.-2.*f); n+=am*mix(mix(hash1(i2),hash1(i2+vec2(1.,0.)),f.x),mix(hash1(i2+vec2(0.,1.)),hash1(i2+vec2(1.,1.)),f.x),f.y); w=w*2.1+3.7; am*=.5; }
    float fl=smoothstep(.12,.75,n+.62-u.y*.85-abs(u.x)*.16); c=mix(vec3(.10,.028,.012),mix(vec3(.80,.16,.02),mix(vec3(1.05,.42,.07),vec3(1.15,.86,.42),smoothstep(.72,1.,fl)),smoothstep(.25,.75,fl)),smoothstep(0.,.35,fl)); }
  c=mix(c,vec3(.95,.25,.18),uBad*.45); c+=uPick*vec3(.10,.075,.03)*(1.+2.*pow(1.-nv,2.));
  o=enc(c);
}`;
// 窓の外: 雪の丘ともみの木
export const viewFrag = /* glsl */`${COMMON}
in vec3 vO,vNo,vW,vN; flat in vec3 vM; in float vT; out vec4 o; uniform float uTime; uniform vec3 uSkyA,uSkyB,uSnow; uniform float uStars;
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(fract(sin(i*127.1)*43758.5),fract(sin((i+1.)*127.1)*43758.5),f); }
float fir(vec2 p){ if(p.y<0.||p.y>1.) return 0.; float s=fract(p.y*5.), w=(1.-p.y)*.34*mix(1.,.62,s)+.012; return smoothstep(w+.03,w-.02,abs(p.x)); }
void main(){
  vec3 V=normalize(vW-uCam); vec2 p=vW.xy+V.xy/max(.15,-V.z)*2.6; float y=p.y-1.6;
  vec3 c=mix(uSkyB,uSkyA,smoothstep(-.4,3.2,y));
  vec2 g=floor(p*9.); float st=step(.955,hash1(g))*smoothstep(.45,.0,length(fract(p*9.)-.5)); c+=st*uStars*smoothstep(.4,2.,y);
  float h1=.35+.42*n1(p.x*.55+3.)+.1*n1(p.x*2.3); c=mix(c,mix(uSkyB,uSnow,.45),smoothstep(.05,-.05,y-h1));
  for(int i=0;i<5;i++){ float f=float(i), x=p.x-(-4.6+f*1.9+.6*sin(f*7.)), s=.9+.5*fract(sin(f*9.1)*7.3); vec2 q=vec2(x,(y+.35)/s)*vec2(1./s,1.); float t=fir(q); vec3 tc=mix(uSnow*vec3(.42,.55,.56),uSnow,.35+.45*smoothstep(.55,1.,fract(q.y*5.))); c=mix(c,mix(tc,uSkyB,.25),t); }
  float h2=-.35+.3*n1(p.x*.8+9.); c=mix(c,uSnow*(.96+.05*n1(p.x*3.+y*4.)),smoothstep(.06,-.06,y-h2));
  for(int l=0;l<3;l++){ float k=float(l), z=5.+k*3.; vec2 u=vW.xy*z+V.xy/max(.15,-V.z)*z*.5*(3.-k); u.y+=uTime*(1.1+.35*k); u.x+=sin(uTime*.4+u.y*.6+k)*.35; vec2 i=floor(u), f=fract(u)-.5; float r=hash1(i+k*17.); f-=(vec2(hash1(i+3.1),hash1(i+7.7))-.5)*.6; c=mix(c,uSnow*1.12,step(.62,r)*smoothstep(.13,.04,length(f))*.85); }
  o=enc(c);
}`;

// ---- 部屋の入れ物
export const STYLE = {
  wall: [['くも', '#f1e9dd'], ['ミルクティー', '#dcc6ac'], ['さくら', '#eed3c8'], ['みずいろ', '#cfdde3'], ['もり', '#bccab5'], ['よぞら', '#6f7a95']],
  floor: [['オーク', '#d2b08a', 0], ['白い木', '#e6d3b8', 0], ['くるみ', '#94694c', 0], ['じゅうたん', '#e9dcc8', 1], ['タイル', '#dfd6c8', 2]],
  curtain: ['#f4ead8', '#e9c9b8', '#c9d6c4', '#c3d0df'],
};
export function shell() {
  const b = new Builder(), t = 0.22, W = RS + t, x0 = WIN.x - WIN.w, x1 = WIN.x + WIN.w, y0 = WIN.y - WIN.h, y1 = WIN.y + WIN.h;
  b.add(box(2 * RS + t, 0.3, 2 * RS + t, 0.05, 3), 2, T.FLOOR, { at: [-t / 2, -0.15, -t / 2] });
  // 後ろの壁（窓の穴あき）と左の壁
  const sh = new THREE.Shape([[-RS, 0], [RS, 0], [RS, WALL_H], [-RS, WALL_H]].map(p => new THREE.Vector2(...p))); sh.holes.push(new THREE.Path([[x0, y0], [x0, y1], [x1, y1], [x1, y0]].map(p => new THREE.Vector2(...p)))); // 継ぎ目が出ないよう、穴あきの1枚板で作る
  b.add(new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }), 0, T.WALL, { at: [0, 0, -RS - t] });
  b.add(new THREE.BoxGeometry(t, WALL_H, 2 * RS + t), 0, T.WALL, { at: [-RS - t / 2, WALL_H / 2, -t / 2] });
  // 巾木と、壁の上のふち
  b.add(box(2 * RS, 0.2, 0.05, 0.015), 1, T.PAINT, { at: [0, 0.1, -RS + 0.025] }).add(box(0.05, 0.2, 2 * RS, 0.015), 1, T.PAINT, { at: [-RS + 0.025, 0.1, 0] });
  b.add(box(2 * RS + t + 0.04, 0.07, t + 0.05, 0.02), 1, T.PAINT, { at: [-t / 2, WALL_H + 0.02, -RS - t / 2] }).add(box(t + 0.05, 0.07, 2 * RS + t + 0.04, 0.02), 1, T.PAINT, { at: [-RS - t / 2, WALL_H + 0.02, -t / 2] });
  // 窓わく
  const f = 0.09, z = -RS - 0.02; for (const x of [x0, x1]) b.add(box(f, 2 * WIN.h + f, 0.2, 0.02), 5, T.WOOD, { at: [x, WIN.y, z], axis: 1 }); for (const y of [y0, y1]) b.add(box(2 * WIN.w + f, f, 0.2, 0.02), 5, T.WOOD, { at: [WIN.x, y, z], axis: 0 });
  b.add(box(0.05, 2 * WIN.h, 0.06, 0.015), 5, T.WOOD, { at: [WIN.x, WIN.y, z - 0.05], axis: 1 }).add(box(2 * WIN.w, 0.05, 0.06, 0.015), 5, T.WOOD, { at: [WIN.x, WIN.y + 0.12, z - 0.05], axis: 0 }).add(box(2 * WIN.w + 0.42, 0.06, 0.34, 0.025), 5, T.WOOD, { at: [WIN.x, y0 - 0.06, -RS + 0.13], axis: 0 });
  // カーテン（上は棒に通し、ひだは下ほど広がる）
  b.add(new THREE.CylinderGeometry(0.024, 0.024, 2 * WIN.w + 1.3, 12), 5, T.WOOD, { at: [WIN.x, y1 + 0.24, -RS + 0.14], rot: [0, 0, 90], axis: 1 });
  for (const s of [-1, 1]) { b.add(new THREE.SphereGeometry(0.055, 16, 12), 5, T.WOOD, { at: [WIN.x + s * (WIN.w + 0.67), y1 + 0.24, -RS + 0.14] });
    const g = new THREE.PlaneGeometry(1, 1, 72, 26), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i), v = 0.5 - P.getY(i), pinch = 1 - 0.42 * Math.exp(-((v - 0.66) ** 2) / 0.012), w = 0.62 * (0.93 + 0.14 * v) * pinch; P.setXYZ(i, s * (WIN.w + 0.33) + u * w + s * (1 - pinch) * 0.17, -v * 2.42, (0.045 + 0.03 * v) * Math.sin(u * 40 + 0.6 * Math.sin(v * 5)) * (0.5 + 0.5 * pinch) + 0.02 * Math.sin(v * 9 + u * 5)); } g.computeVertexNormals(); b.add(g, 4, T.CLOTH, { at: [WIN.x, y1 + 0.24, -RS + 0.14] });
    b.add(new THREE.TorusGeometry(0.17, 0.028, 10, 30), 1, T.CLOTH, { at: [WIN.x + s * (WIN.w + 0.42), y1 + 0.24 - 2.42 * 0.66, -RS + 0.14], rot: [90, 0, 0], scale: [1.05, 0.5, 1] }); }
  // 左の壁の額
  const pic = (y, zc, w, h, s) => { b.add(box(0.06, h, w, 0.02), 5, T.WOOD, { at: [-RS + 0.03, y, zc], axis: 1 }).add(box(0.02, h - 0.12, w - 0.12, 0.005), 1, T.PAINT, { at: [-RS + 0.062, y, zc] }); };
  pic(2.55, 0.42, 0.74, 0.92); pic(2.3, 1.28, 0.6, 0.6);
  b.add(new THREE.SphereGeometry(0.15, 24, 16), 4, T.PAINT, { at: [-RS + 0.072, 2.48, 0.42], scale: [0.05, 1, 1], tint: 0.86 }).add(new THREE.SphereGeometry(0.2, 24, 16), 0, T.PAINT, { at: [-RS + 0.072, 2.27, 0.42], scale: [0.05, 0.62, 1.2], tint: 0.82 }).add(new THREE.ConeGeometry(0.16, 0.34, 3), 0, T.PAINT, { at: [-RS + 0.075, 2.28, 1.28], scale: [0.04, 1, 1], tint: 0.72 });
  return b.build();
}
// 本物の時刻で動く、壁の時計
export const CLOCK = [2.25, 2.95, -RS];
export function clockFace() { const b = new Builder(); b.add(new THREE.TorusGeometry(0.36, 0.045, 14, 56), 5, T.WOOD, { at: [0, 0, 0.05], axis: 0 }).add(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 56), 1, T.PAINT, { at: [0, 0, 0.025], rot: [90, 0, 0] }); for (let i = 0; i < 12; i++) { const a = i * 30 * Math.PI / 180, l = i % 3 ? 0.035 : 0.065; b.add(box(0.014, l, 0.008, 0.003, 1), 5, T.PAINT, { at: [Math.sin(a) * 0.285, Math.cos(a) * 0.285, 0.05], rot: [0, 0, -i * 30], tint: 0.6 }); } return b.build(); }
export function clockHand(l, w) { const b = new Builder(); b.add(box(w, l, 0.012, 0.005, 2), 5, T.PAINT, { at: [0, l / 2 - 0.03, 0], tint: 0.42 }); return b.build(); }
// 壁にたらす豆電球
export function garland() { const b = new Builder(), pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40; pts.push(new THREE.Vector3(-RS + 0.06, 3.62 - 0.42 * Math.sin(Math.PI * ((u * 3) % 1)) * 1, -RS + 0.35 + u * (2 * RS - 0.7))); }
  b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.008, 5), 1, T.PAINT, { tint: 0.7 }); for (let i = 1; i < 40; i += 2) b.add(new THREE.SphereGeometry(0.038, 12, 9), 0, T.GLOW, { at: [pts[i].x + 0.02, pts[i].y - 0.05, pts[i].z], tint: 1.25 }); return b.build(); }

// ---- 家具のまわりの暗さを、立体の升目に焼いておく（家具を動かした時だけ計算）
export function makeVoxels() { const d = new Uint8Array(VX * VY * VZ), t = new THREE.Data3DTexture(d, VX, VY, VZ); t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t; }
export function bakeVoxels(tex, items) {
  const d = tex.image.data; d.fill(0); const c = 0.125;
  for (const it of items) { const co = Math.cos(it.rot), si = Math.sin(it.rot); for (const [ox, oy, oz, hx, hy, hz] of CATALOG[it.id].occ) {
    const wx = it.x + ox * co + oz * si, wz = it.z - ox * si + oz * co, R = Math.hypot(hx, hz) + c, lim = (v, n) => Math.max(0, Math.min(n - 1, v)), i0 = lim(Math.floor((wx - R + 4) / c), VX), i1 = lim(Math.ceil((wx + R + 4) / c), VX), k0 = lim(Math.floor((wz - R + 4) / c), VZ), k1 = lim(Math.ceil((wz + R + 4) / c), VZ), j0 = lim(Math.floor((oy - hy - c) / c), VY), j1 = lim(Math.ceil((oy + hy + c) / c), VY);
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const X = (i + 0.5) * c - 4 - wx, Y = (j + 0.5) * c - oy, Z = (k + 0.5) * c - 4 - wz, lx = X * co - Z * si, lz = X * si + Z * co, q = Math.max(Math.abs(lx) - hx, Math.abs(Y) - hy, Math.abs(lz) - hz), v = Math.max(0, Math.min(1, 0.5 - q / c)) * 255, o = i + VX * (j + VY * k); if (v > d[o]) d[o] = v; } } }
  tex.needsUpdate = true;
}
export function voxAt(tex, x, y, z) { const i = Math.floor((x + 4) / 0.125), j = Math.floor(y / 0.125), k = Math.floor((z + 4) / 0.125); return i < 0 || j < 0 || k < 0 || i >= VX || j >= VY || k >= VZ ? 0 : tex.image.data[i + VX * (j + VY * k)] / 255; }

// ---- 時間帯ごとの光
const tint = (r, g, b) => (x, y, z) => { const e = LIGHT.env(x, y, z); return [e[0] * r, e[1] * g, e[2] * b]; };
const col = (h, k = 1) => { const c = new THREE.Color(h); return new THREE.Vector3(c.r * k, c.g * k, c.b * k); };
export const HOURS = {
  day: { sh: computeSH(tint(1.0, 0.98, 0.95)), key: new THREE.Vector3(0.54, 0.51, 0.465), sunDir: new THREE.Vector3(-0.42, 0.66, -0.62).normalize(), sun: new THREE.Vector3(1.5, 1.2, 0.8), hero: new THREE.Vector3(0, 0, 0), lamp: 0.1, stove: 0.35, bulbs: 0.05, sky: ['#9cc4e8', '#dcebf6', '#f7fafd'], stars: 0, bg: '#e9e2d6' },
  dusk: { sh: computeSH(tint(0.66, 0.53, 0.48)), key: new THREE.Vector3(0.36, 0.25, 0.18), sunDir: new THREE.Vector3(-0.52, 0.42, -0.74).normalize(), sun: new THREE.Vector3(1.35, 0.62, 0.26), hero: new THREE.Vector3(0.09, 0.065, 0.045), lamp: 0.7, stove: 0.75, bulbs: 0.3, sky: ['#7f8fc0', '#ffc59a', '#f3cdbb'], stars: 0.15, bg: '#dcbfa6' },
  night: { sh: computeSH(tint(0.25, 0.225, 0.27)), key: new THREE.Vector3(0.10, 0.10, 0.14), sunDir: new THREE.Vector3(-0.42, 0.66, -0.62).normalize(), sun: new THREE.Vector3(0.10, 0.15, 0.28), hero: new THREE.Vector3(0.17, 0.118, 0.07), lamp: 1.35, stove: 1.25, bulbs: 0.75, sky: ['#131b38', '#33436f', '#7f8fb8'], stars: 1, bg: '#262b3d' },
};
for (const h of Object.values(HOURS)) { h.skyV = h.sky.map(c => col(c)); h.bgV = col(h.bg); }
