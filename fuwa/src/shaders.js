// 描画の中身。毛・地肌・編み糸・顔が、同じ光の計算（COMMON）を共有する。
import { BONES } from './dims.js';

export const NB = BONES.length;

export const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec3 uCam, uKeyDir, uKeyCol, uSH[9];
uniform mat3 uEnvRot;
uniform mat4 uShadowMat;
uniform sampler2D uShadow;
uniform float uShadowSoft, uShadowBias, uShadowAmt, uFrame;

float hash1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }

// まわりの白いスタジオから来る、やわらかい光
vec3 ambient(vec3 n){
  n=uEnvRot*n;
  return max(vec3(0.), uSH[0]+uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x+uSH[4]*(n.x*n.y)+uSH[5]*(n.y*n.z)+uSH[6]*(3.*n.z*n.z-1.)+uSH[7]*(n.x*n.z)+uSH[8]*(n.x*n.x-n.y*n.y));
}
// ふさがれた所は、黒くではなく「毛の色が濃くなる」方向に暗くする（毛どうしの照り返し）
vec3 bounceAO(float ao, vec3 a){
  ao=mix(.10,1.,clamp(ao,0.,1.));
  vec3 x=2.0404*a-.3324, y=-4.7951*a+.6417, z=2.7552*a+.6903;
  return pow(max(vec3(ao), ((ao*x+y)*ao+z)*ao), vec3(.82,1.,1.28));   // 影は少しあたたかい色に
}
float unpackD(vec4 c){ return c.r; }
#ifndef TAPS
#define TAPS 7
#endif
float shadowAt(vec3 wp, float rnd, int taps, float soft, float bias){
  vec4 s=uShadowMat*vec4(wp,1.); vec3 c=s.xyz*.5+.5;
  if(c.x<.01||c.x>.99||c.y<.01||c.y>.99) return 1.;
  float a=rnd*6.2831853, sum=0.;
  for(int i=0;i<taps;i++){ float r=sqrt((float(i)+.5)/float(taps))*soft; float t=a+float(i)*2.399963; float d=unpackD(texture(uShadow, c.xy+vec2(cos(t),sin(t))*r)); sum+=smoothstep(0.,.006, d-c.z+bias+.003); }
  return mix(1., sum/float(taps), uShadowAmt);
}
// 平方根にして書き出す。1色8ビットの軽い画像でも、段差が見えない
vec4 enc(vec3 c){ return vec4(sqrt(max(c,0.)*.8),1.); }
float wrapL(float d, float w){ return max(0.,(d+w)/((1.+w)*(1.+w*.5))); }
// ===== 部屋の中にいる時だけの光: 窓の日ざし、ランプやストーブ
#ifdef ROOM
#define RS 3.6
uniform vec3 uSunDir, uSunCol, uPtPos[4], uPtCol[4], uRoomLit, uHero; uniform vec4 uWin; // uRoomLit: ふわの場所の (明るさ, 日ざしの届き方, 影)
float winMask(vec3 p){ float t=(-RS-p.x)/uSunDir.x; vec2 h=p.zy+uSunDir.zy*t-uWin.xy; float s=.025+.03*max(t,0.); vec2 a=smoothstep(uWin.zw+s,uWin.zw-s,abs(h)); vec2 b=smoothstep(.02,.035+s,abs(h-vec2(0.,.12))); return t>0.?a.x*a.y*b.x*b.y:0.; }
vec3 points(vec3 p, vec3 n, float w){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ vec3 d=uPtPos[i]-p; float r=length(d); s+=uPtCol[i]*wrapL(dot(n,d/r),w)*smoothstep(i==3?2.9:8.5,0.,r)/(.9+.42*r*r); } return s; }
vec3 roomLight(vec3 p, vec3 n){ return uSunCol*winMask(p)*wrapL(dot(n,uSunDir),.35)*uRoomLit.y+points(p,n,.45)+uHero*(.75+.25*n.y); }   // uHero: 夜にふわだけ少し明るくする補助光
#define RAO uRoomLit.x
#define RKEY uRoomLit.z
#else
#define RAO 1.
#define RKEY 1.
#define roomLight(p,n) vec3(0.)
#endif
`;

const SKIN = /* glsl */`
uniform mat4 uBones[${NB}];
mat4 skinM(vec4 bi, vec4 bw){ return uBones[int(bi.x+.5)]*bw.x+uBones[int(bi.y+.5)]*bw.y+uBones[int(bi.z+.5)]*bw.z+uBones[int(bi.w+.5)]*bw.w; }
`;

// ===== 毛
export const furVert = /* glsl */`${COMMON}${SKIN}
in vec3 position; in float aId;
uniform sampler2D uData; uniform float uW, uWidth, uPix, uMinPx, uRoot, uSpec, uRim, uTrans, uLenMul, uFlat;
#ifdef SHADOW
#else
centroid out vec3 vCol; centroid out float vSide;
#endif
vec4 D(int k){ int i=int(aId+.5)*7+k; int w=int(uW); return texelFetch(uData, ivec2(i%w, i/w), 0); }
void main(){
  vec4 d0=D(0), d1=D(1), d2=D(2), d3=D(3), d4=D(4), d5=D(5), d6=D(6);
  float ib=d5.w; vec4 bi=vec4(mod(ib,32.), mod(floor(ib/32.),32.), mod(floor(ib/1024.),32.), floor(ib/32768.));
  mat4 M=skinM(bi, vec4(d6.xyz, max(0.,1.-d6.x-d6.y-d6.z)));
  float t=position.y, side=position.x, seed=d0.w;
  vec3 N=normalize(mat3(M)*d1.xyz), P=(M*vec4(d0.xyz,1.)).xyz, C=mat3(M)*d3.xyz*uLenMul, E=mat3(M)*d2.xyz*uLenMul;
  // 根元→制御点→毛先の曲線に、細かいちぢれを足す
  float ph=seed*61.7, amp=d1.w*uLenMul*(.045+.05*fract(seed*7.3))*(d4.w>.5?1.25:1.);
  vec3 A=normalize(cross(N, E+vec3(.001,.002,.003))), B=normalize(cross(A,E));
  float wv=d4.w>.5?9.:6.;
  vec3 p=P+2.*t*(1.-t)*C+t*t*E+(A*sin(wv*t+ph)+B*cos(wv*.8*t+ph*1.7))*amp*t;
  vec3 T=normalize(2.*(1.-2.*t)*C+2.*t*E+(A*cos(wv*t+ph)*wv-B*sin(wv*.8*t+ph*1.7)*wv*.8)*amp*t);
#ifdef SHADOW
  vec3 S=normalize(cross(T,uKeyDir)+vec3(1e-4)); p+=S*side*d2.w*uWidth*(1.-t*t*.85);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
#else
  vec3 V=uCam-p; float dist=length(V); V/=dist;
  vec3 S=normalize(cross(T,V)+vec3(1e-4,2e-4,1e-4));
  float w=d2.w*uWidth*(1.-pow(t,2.2)*.9); w=max(w, uPix*dist*uMinPx*(d4.w==1.?.45:1.)*(1.-.7*t));
  vec3 q=p+S*side*w;
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
  // ---- 光
  vec3 L=uKeyDir, alb=d4.rgb; float ao=d3.w; vec3 bent=normalize(mat3(M)*(d5.xyz+d1.xyz*.02));
  float occ=mix(uRoot,1.,smoothstep(0.,.95,pow(t,.75)));           // 毛の根元ほど暗い
  float sh=shadowAt(p+N*.012, fract(seed*13.7+uFrame*.618), TAPS, uShadowSoft, uShadowBias);
  vec3 Ns=normalize(N+ (cross(cross(T,L),T))*.38 + E/d1.w*.12);     // 毛並みで向きが少しばらつく
  sh=mix(sh,1.,.5*smoothstep(.12,.04,d0.y));                          // 足元はすそで真っ暗になるので、床の照り返しを足す
  float dif=wrapL(dot(Ns,L),.42);
  float kk=sqrt(max(0.,1.-dot(T,L)*dot(T,L)));
  vec3 H=normalize(L+V); float th=dot(T,H), sp=pow(max(0.,1.-th*th),18.);
  float nv=max(0.,dot(N,V)), rim=pow(clamp(1.-nv,0.,1.),3.);
  vec3 key=uKeyCol*dif*mix(1.,kk*1.2,.28)*sh;
  sh*=RKEY; key*=RKEY; vec3 amb=ambient(normalize(mix(N,bent,.6)+E/d1.w*.15))*bounceAO(ao,alb)*RAO+roomLight(p,Ns)*bounceAO(mix(1.,ao,.6),alb);
  vec3 c=alb*(key*bounceAO(mix(1.,ao,.5),alb)+amb)*bounceAO(occ,min(alb*1.04,vec3(.97)));
  c+=mix(alb,vec3(dot(alb,vec3(.4))),.45)*ambient(-V)*RAO*rim*uRim*(d4.w==1.?.5:1.)*smoothstep(.15,.9,t)*mix(.4,1.,ao);    // 縁の毛が後ろの光を透かす
  c+=alb*uKeyCol*pow(max(0.,dot(-V,L)),2.)*uTrans*t*sh;
  c+=uKeyCol*sp*uSpec*sh*smoothstep(.2,.8,t)*mix(alb,vec3(1.),.5);
  if(d4.w<.5) c*=mix(vec3(1.,.92,.83),vec3(1.),smoothstep(.0,.75,t)*mix(.55,1.,ao));   // 根元とすき間は、桃色がかった茶に
  vCol=c; vSide=side;
#endif
}`;
export const furFrag = /* glsl */`precision highp float;
centroid in vec3 vCol; centroid in float vSide; out vec4 o;
void main(){ o=vec4(sqrt(max(vCol,0.)*(1.03-.16*vSide*vSide)*.8),1.); }`;
export const depthFrag = /* glsl */`precision highp float; out vec4 o;
void main(){ o=vec4(1.); }`;

// ===== 地肌（毛の下の面）。毛の模様を描いて、すき間を目立たせない
export const skinVert = /* glsl */`${COMMON}${SKIN}
in vec3 position, normal, bent; in vec4 bi, bw; in float ao, len;
uniform float uPuff;
#ifndef SHADOW
centroid out vec3 vP,vN,vB,vW; centroid out float vAo,vLen;
#endif
#ifdef ROOM
uniform vec3 uOpen; // 左右の腕の開き、足の裏の見え方
#endif
void main(){ mat4 M=skinM(bi,bw); vec3 po=position, no=normal;
#ifdef ROOM
  { float sk=smoothstep(.09,.0,po.y)*uOpen.z; if(sk>0.){ vec2 e=vec2((abs(po.x)-.235)/.165*sign(po.x),po.z/.225); float r=min(1.3,length(e)); po.y+=sk*(.050*r*r*r-.042*max(0.,1.-r*r)); no=normalize(no+sk*vec3(e.x,0.,e.y)*r*r*1.3); } } // 足が床から離れている時は、足の裏を丸くふくらませる
#endif
#ifdef SHADOW
  vec4 w=M*vec4(po+no*uPuff,1.);
#else
  vec4 w=M*vec4(po,1.);
#endif
#ifndef SHADOW
  vP=position; vW=w.xyz; vN=mat3(M)*no; vB=mat3(M)*bent; vAo=ao; vLen=len;
#ifdef ROOM
  float k=smoothstep(.26,.42,abs(position.x))*smoothstep(1.24,1.13,position.y)*smoothstep(.10,.28,position.y)*(position.x>0.?uOpen.x:uOpen.y), f=smoothstep(.10,.02,position.y)*uOpen.z; vAo=mix(vAo,max(vAo,.88),max(k,f)); vB=mix(vB,vN,max(k,f)*.8);
#endif
#endif
  gl_Position=projectionMatrix*viewMatrix*w; }`;
// ウールのコート。毛は生やさず、繊維の模様と、ふちの毛羽立ちで見せる
export const feltFrag = /* glsl */`${COMMON}
centroid in vec3 vP,vN,vB,vW; centroid in float vAo,vLen; out vec4 o;
uniform sampler2D uFelt; uniform vec3 uAlb;
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 b=pow(abs(N),vec3(6.)); b/=b.x+b.y+b.z;
  vec3 q=vP*2.5;
  vec2 t=texture(uFelt,q.zy).rg*b.x+texture(uFelt,q.xz+.37).rg*b.y+texture(uFelt,q.xy+.11).rg*b.z;
#ifdef LITE
  vec2 m=t;
#else
  vec2 m=texture(uFelt,q.zy*.21+.2,1.).rg*b.x+texture(uFelt,q.xz*.21,1.).rg*b.y+texture(uFelt,q.xy*.21+.6,1.).rg*b.z;
#endif
  vec3 V=normalize(uCam-vW), L=uKeyDir;
  vec3 alb=uAlb*(1.+(t.r-.5)*.40+(m.r-.5)*.26)*mix(vec3(1.015,1.,.975),vec3(.985,1.,1.025),m.g);   // 繊維の濃淡と、ごく弱い色むら
  float occ=vAo*mix(.78,1.,smoothstep(.2,.6,t.r));
  float sh=shadowAt(vW+N*.012, hash1(gl_FragCoord.xy+uFrame*17.), TAPS, uShadowSoft*1.2, uShadowBias);
  vec3 Nd=normalize(N+(t.x-.5)*.6*vec3(.6,.5,-.4)+(t.y-.5)*.6*vec3(-.5,.6,.5));
  float nv=clamp(dot(N,V),0.,1.), fz=pow(1.-nv,3.);
  vec3 c=alb*(uKeyCol*wrapL(dot(Nd,L),.45)*sh*RKEY*bounceAO(mix(1.,vAo,.5),alb)+(ambient(normalize(Nd+vB*.8))*RAO+roomLight(vW,Nd))*bounceAO(occ,alb));
  c+=alb*fz*.10*mix(.4,1.,vAo)*(uSH[0]+uKeyCol*.4);                                           // 斜めから見ると、毛羽がうっすら光る
  o=enc(c);
}`;
export const skinFrag = /* glsl */`${COMMON}
centroid in vec3 vP,vN,vB,vW; centroid in float vAo,vLen; out vec4 o;
uniform sampler2D uTex; uniform vec3 uAlb; uniform float uTexScale, uBase;
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 b=pow(abs(N),vec3(5.)); b/=b.x+b.y+b.z;
  vec3 q=vP*uTexScale;
  vec2 t=texture(uTex,q.zy).rg*b.x+texture(uTex,q.xz+.37).rg*b.y+texture(uTex,q.xy+.11).rg*b.z;
#ifdef LITE
  vec2 t2=t;
#else
  vec2 t2=texture(uTex,q.zy*.43+.2).rg*b.x+texture(uTex,q.xz*.43).rg*b.y+texture(uTex,q.xy*.43+.6).rg*b.z;
#endif
  float f=t.r*.7+t2.r*.3;
  vec3 alb=uAlb*mix(.86,1.1,t.g);
  float occ=mix(uBase*.55,min(1.,uBase*1.5),f);
  float sh=shadowAt(vW+N*.012, hash1(gl_FragCoord.xy+uFrame*17.), TAPS, uShadowSoft, uShadowBias);
  vec3 c=alb*(uKeyCol*wrapL(dot(N,uKeyDir),.42)*sh*RKEY+(ambient(normalize(N+vB*.8))*RAO+roomLight(vW,N))*bounceAO(vAo,alb))*bounceAO(occ,alb);
  o=enc(c);
}`;

// ===== 編み糸
export const yarnVert = /* glsl */`${COMMON}${SKIN}
in vec3 position; in vec3 iPos,iDir,iNor,iBent; in vec4 iSize, bi, bw;
#ifndef SHADOW
centroid out vec3 vN,vW,vB,vD; centroid out vec2 vU; centroid out float vAo, vRnd, vT;
#endif
void main(){
  mat4 M=skinM(bi,bw); float s=position.y, a=position.x;
  vec3 D=normalize(iDir), N=normalize(iNor-D*dot(iNor,D)), S=cross(D,N);
  vec3 c=(M*vec4(iPos,1.)).xyz; if(dot(mat3(M)*N,normalize(uCam-c))<-.45){ gl_Position=vec4(2.,2.,2.,1.); return; }   // 裏側の編み目は描かない
  float r=iSize.y*pow(max(0.,1.-pow(abs(s),2.6)),.55), dr=-s*iSize.y/iSize.x*.75;
  vec3 rad=N*cos(a)+S*sin(a);
  vec3 p=iPos+D*iSize.x*s+N*iSize.z*(1.-s*s*1.6)+rad*r;
  vec4 w=M*vec4(p,1.);
#ifndef SHADOW
  vN=mat3(M)*normalize(rad-D*dr*2.+D*s*iSize.z/iSize.x*1.5); vD=mat3(M)*D; vB=mat3(M)*iBent; vW=w.xyz; vU=vec2(a,s*iSize.x); vT=s; vAo=iSize.w; vRnd=fract(sin(dot(iPos,vec3(127.1,311.7,74.7)))*43758.5);
#endif
  gl_Position=projectionMatrix*viewMatrix*w; }`;
export const yarnFrag = /* glsl */`${COMMON}
centroid in vec3 vN,vW,vB,vD; centroid in vec2 vU; centroid in float vAo,vRnd,vT; out vec4 o; uniform vec3 uAlb; uniform sampler2D uTex;
void main(){
  vec3 N=normalize(vN), D=normalize(vD); if(dot(N,uCam-vW)<0.) N=-N; vec3 S=cross(D,N);
  // 糸のより（ねじれ）と細かい繊維
  float tw=vU.x*2.2+vU.y*190.; float ply=sin(tw), pc=cos(tw);
  vec2 fb=texture(uTex, vec2(vU.x*.055+vU.y*1.6, vU.y*1.5)+vRnd*vec2(1.,3.7),-1.).rg;   // 糸に沿った細い繊維
  N=normalize(N+S*pc*.20+D*pc*.12+S*(fb.r-.45)*1.1+D*(fb.g-.5)*.35);
  vec3 alb=uAlb*(.95+.1*vRnd)*mix(.70,1.20,fb.r)*mix(.92,1.06,fb.g);
  float occ=vAo*mix(.26,1.,smoothstep(.12,.9,cos(vU.x)*.5+.5))*mix(.66,1.,smoothstep(-1.,.1,ply))*mix(.26,1.,smoothstep(1.02,.5,abs(vT)));   // 糸の合わせ目ほど暗い
  float sh=shadowAt(vW+N*.012, hash1(gl_FragCoord.xy+uFrame*17.), TAPS, uShadowSoft, uShadowBias);
  vec3 V=normalize(uCam-vW); float rim=pow(clamp(1.-dot(N,V),0.,1.),3.);
  vec3 c=alb*(uKeyCol*wrapL(dot(N,uKeyDir),.85)*sh*RKEY*bounceAO(mix(1.,occ,.5),alb)+(ambient(normalize(N+vB*.7))*RAO+roomLight(vW,N))*bounceAO(occ,alb));
  c*=mix(vec3(.72,.575,.455),vec3(1.),smoothstep(.02,.52,occ));       // すき間は、灰色でなく温かい茶色に沈む
  c+=alb*rim*.16*occ*(uSH[0]+uKeyCol*.4)*1.1;
  o=enc(c);
}`;

// ===== 顔（艶消し）
export const faceVert = /* glsl */`${COMMON}${SKIN}
in vec3 position, normal, bent; in float ao, q; uniform float uBone;
centroid out vec3 vP,vN,vB,vW; centroid out float vAo,vQ; out vec3 vF;
void main(){ mat4 M=uBones[int(uBone+.5)]; vF=mat3(M)*vec3(0.,.05,1.); vec4 w=M*vec4(position,1.); vP=position; vW=w.xyz; vN=mat3(M)*normal; vB=mat3(M)*bent; vAo=ao; vQ=q; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const faceFrag = /* glsl */`${COMMON}
centroid in vec3 vP,vN,vB,vW; centroid in float vAo,vQ; in vec3 vF; out vec4 o;
uniform vec3 uAlb, uBlush, uCheek; uniform vec4 uEye; uniform sampler2D uTex;
void main(){
  vec3 N=normalize(vN);
  vec2 n=texture(uTex,vP.xy*5.).rg-.5; N=normalize(N+vec3(n*.03,0.));
  vec2 d=vec2(abs(vP.x)-uCheek.x, vP.y-uCheek.y)/vec2(1.12,.95);
  float r2=dot(d,d)/(uCheek.z*uCheek.z), bl=exp(-r2*1.05)*.74;                  // ぼんやり広がるほっぺ
  vec3 alb=mix(uAlb, uBlush, bl); float mo=texture(uTex,vP.xy*.9+.3).g*.6+texture(uTex,vP.xy*2.3).g*.4; alb*=mix(vec3(.972,.965,.955),vec3(1.022,1.02,1.015),mo);
  float e=length((vec2(abs(vP.x),vP.y)-uEye.xy)/uEye.z);
  float occ=pow(vAo,.5)*mix(.7,1.,smoothstep(.95,1.4,e));
  float sh=shadowAt(vW+N*.01, hash1(gl_FragCoord.xy+uFrame*17.), 10, uShadowSoft*1.25, uShadowBias);
  N=normalize(mix(N,vF,.36));                                       // 平らめの、艶消しの肌に
  float nl=dot(N,uKeyDir);
  vec3 key=uKeyCol*vec3(wrapL(nl,.5),wrapL(nl,.4),wrapL(nl,.34))*mix(vec3(sh),vec3(1.,sh,sh),.06);   // 肌の内側に少し光がまわる
  vec3 c=alb*(key*RKEY+(ambient(normalize(N+vB*.6))*RAO+roomLight(vW,N))*bounceAO(occ,alb));
  float un=(texture(uTex,vP.xy*1.7).r-.45)*.05;
  c*=mix(vec3(.60,.43,.31),vec3(1.),smoothstep(.995,.86,vQ+un));   // 毛との境目の、細い茶色の線
  o=enc(c);
}`;

// ===== 目・口
export const propVert = /* glsl */`${COMMON}${SKIN}
in vec3 position, normal; in vec4 bi,bw; uniform mat4 modelMatrix;
#ifndef SHADOW
centroid out vec3 vN,vW,vL; centroid out vec3 vS;
#endif
void main(){ mat4 M=skinM(bi,bw)*modelMatrix; vec4 w=M*vec4(position,1.);
#ifndef SHADOW
  vN=mat3(M)*normal; vW=w.xyz; vL=position; vS=normalize(M[0].xyz)*position.x+normalize(M[1].xyz)*position.y+normalize(M[2].xyz)*position.z;
#endif
  gl_Position=projectionMatrix*viewMatrix*w; }`;
export const eyeFrag = /* glsl */`${COMMON}
centroid in vec3 vN,vW,vL,vS; out vec4 o; uniform vec3 uCamR,uCamU;
void main(){
  vec3 N=normalize(vS), V=normalize(uCam-vW), R=reflect(-V,N); float nv=max(0.,dot(N,V));
  float F=.012+.10*pow(clamp(1.-nv,0.,1.),5.);
  vec3 F0=cross(uCamU,uCamR); // 手前
  vec3 r=vec3(dot(R,uCamR),dot(R,uCamU),dot(R,-F0)); r.z=abs(r.z)<1e-4?1e-4:r.z;
  // 右上の、やわらかい窓あかり
  vec2 h=vec2(dot(N,uCamR),dot(N,uCamU));
  vec2 k=(mat2(.8,.6,-.6,.8)*(h-vec2(.36,.42)))/vec2(.27,.21); float win=smoothstep(1.2,.25,length(k));
  vec3 c=vec3(.0052,.0045,.0042)+win*vec3(.80,.80,.78)*mix(.35,1.,smoothstep(-.9,.9,k.y+k.x*.4))*min(vec3(1.),uSH[0]*1.1+uKeyCol*.7+.12);
  c+=ambient(R)*F*.55*smoothstep(-.7,.6,r.y);
  o=enc(c);
}`;
export const mouthFrag = /* glsl */`${COMMON}
centroid in vec3 vN,vW,vL; out vec4 o;
void main(){ vec3 N=normalize(vN), a=vec3(.052,.030,.021); o=enc(a*(uKeyCol*wrapL(dot(N,uKeyDir),.3)+ambient(N))); }`;
export const mouthInFrag = /* glsl */`${COMMON}
centroid in vec3 vN,vW,vL; out vec4 o;
void main(){ vec3 N=normalize(vN), a=mix(vec3(.20,.045,.035),vec3(.80,.30,.26),smoothstep(-.05,-.55,vL.y+.12*vL.x*vL.x)); o=enc(a*(uKeyCol*.7+ambient(N))); }`;
// ===== 床。背景と同じ色に、影だけ落とす
export const groundVert = /* glsl */`${COMMON}
in vec3 position; centroid out vec3 vW; void main(){ vW=vec3(position.x,0.,position.y); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
export const groundFrag = /* glsl */`${COMMON}
centroid in vec3 vW; out vec4 o; uniform vec3 uBg; uniform vec2 uShift; uniform sampler2D uAO; uniform float uGroundKey;
void main(){
  vec2 u=(vW.xz+uShift)/3.+.5; float ao=texture(uAO,u).r, a2=texture(uAO,vW.xz/3.+.5).g;
  float m=smoothstep(1.5,.9,length(vW.xz));
  ao=mix(1.,ao,m);
  float sh=shadowAt(vW,hash1(gl_FragCoord.xy+uFrame*17.),24,uShadowSoft*5.5,.004);
  float s=mix(1.,sh,uGroundKey*smoothstep(1.7,.3,length(vW.xz)));
  float dk=1.-.15*pow(1.-ao,2.2)-.42*smoothstep(.0,.75,a2);         // 広くて薄い影と、足のきわの接地影
  vec3 k=pow(vec3(dk),vec3(.90,1.,1.10))*s;
  o=enc(uBg*mix(vec3(1.),k,.92));
}`;

// ===== 画面全体
export const quadVert = `in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
export const accFrag = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uA,uB; uniform float uK; void main(){ o=mix(texture(uA,vUv),texture(uB,vUv),uK); }`;
export const outFrag = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uA; uniform float uExp;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec3 c=texture(uA,vUv).rgb; c*=c*uExp/.8;
  vec3 x=max(c-.80,0.); c=min(c,.80)+.20*(1.-exp(-x/.20));   // 明るい所だけ、やさしく丸める
  c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
  o=vec4(c+(h(gl_FragCoord.xy)-.5)/255.,1.); }`;
