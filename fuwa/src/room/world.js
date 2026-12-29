// 部屋の入れ物（床・壁・窓・カーテン）と、部屋の光。
import * as THREE from 'three';
import { COMMON } from '../shaders.js';
import { LIGHT, computeSH } from '../light.js';
import { SIZE } from './pose.js';
import { rng } from '../data.js';
import { span, mesh, Builder, T, box, cyl, lathe, ball, puff, sheet, CATALOG, bunny, pothos, vine, books, photo, starLamp, snowflake, leafAt, tube, MONITOR } from './furniture.js';

export const RS = 3.0, WALL_H = 4.1, WIN = { z: 1.6, y: 2.28, w: 1.02, h: 0.98 }, PIC_X = -0.5, BOARD_Z = -1.5, STAR_Z = BOARD_Z - 0.76; // RS: 部屋の広さの半分。床は 2RS 四方。BOARD_Z: 左の壁の棚のまん中, STAR_Z: その上の星のランプ
const VX = 64, VY = 36, VZ = 64; // まわりの暗さを入れておく、立体の升目（1升 12.5cm 相当）

// ---- シェーダー
// 部屋の光の計算。ふつうは画素ごと、毛の房は頂点ごとに使う
const ROOMFN = /* glsl */`precision highp sampler3D;
#ifdef LITE
#define RS_TAPS 3
#else
#define RS_TAPS 8
#endif
precision highp sampler2DShadow;
uniform sampler3D uVox; uniform sampler2DShadow uShadowR; uniform sampler2D uTex, uFelt, uAO, uBoucle, uKnit, uScreen; uniform mat4 uShadowRMat;
uniform vec3 uPal[10], uSkyA, uSkyB, uSnow; uniform mat4 uDesk; uniform float uDark, uGlow, uFloor, uBad, uPick, uTime, uPix, uFade; uniform vec2 uStar; uniform vec4 uMon; uniform vec4 uFuwa; uniform vec2 uFuwaRot;
float vox(vec3 p,float l){ return textureLod(uVox, vec3((p.x+4.)/8., p.y/4.5, (p.z+4.)/8.), l).r; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float shadowRoom(vec3 wp, float rnd){
  vec4 s=uShadowRMat*vec4(wp,1.); vec3 c=s.xyz*.5+.5; float a=rnd*6.2831853,sum=0.;
  for(int i=0;i<RS_TAPS;i++){ float r=sqrt((float(i)+.5)/float(RS_TAPS))*.0115, t=a+float(i)*2.399963; sum+=texture(uShadowR,vec3(c.xy+vec2(cos(t),sin(t))*r,c.z-.0036)); }
  return sum/float(RS_TAPS);
}
float shadowFuwa(vec3 wp, float rnd){
  vec4 s=uShadowMat*vec4(wp,1.); vec3 c=s.xyz*.5+.5; if(c.x<.02||c.x>.98||c.y<.02||c.y>.98) return 1.;
  vec2 q=wp.xz-uFuwa.xz-(uKeyDir.xz/uKeyDir.y)*(uFuwa.y-wp.y); if(dot(q-uKeyDir.xz*-1.1,q-uKeyDir.xz*-1.1)>5.5) return 1.;                // 影が届かない所は計算しない
  float a=rnd*6.2831853,sum=0.; for(int i=0;i<RT;i++){ float r=sqrt((float(i)+.5)/float(RT))*.03, t=a+float(i)*2.399963; sum+=smoothstep(0.,.006,texture(uShadow,c.xy+vec2(cos(t),sin(t))*r).r-c.z+.006); }
  return sum/float(RT);
}
float gAO=-1.; // 焼きこんだ明るさ（bake.js）。0より小さい時は、粗い升目から計算する
// 素材の色 alb を、その場所の光で照らす。ao と sh（影）も返す
vec3 roomShade(vec3 alb, vec3 N, vec3 vW, int ty, float rnd, out float ao, out float sh){
  // ---- まわりの暗さ（家具の升目から）と、壁や床のすみ
  float occ=0.; if(gAO<0.) occ=vox(vW+N*.15,.2)*.50+vox(vW+N*.36+vec3(0.,.04,0.),1.2)*.60+vox(vW+N*.8+vec3(0.,.12,0.),2.2)*.55;
  vec3 pd=vec3(vW.x+RS,vW.y,vW.z+RS), nf=1.-smoothstep(.3,.9,N); vec3 cr=1.-.34*nf*exp(-max(pd,0.)/.32)-.12*nf*exp(-max(pd,0.)/1.3);
  float corner=cr.x*cr.y*cr.z; ao=gAO<0.?clamp(1.-occ,.08,1.)*corner:clamp(pow(gAO/.85,uDark),.03,1.)*mix(1.,corner,.6); float foot=1.;
  if(vW.y<.12&&N.y>.5){ vec2 l=vW.xz-uFuwa.xz; l=vec2(l.x*uFuwaRot.x-l.y*uFuwaRot.y, l.x*uFuwaRot.y+l.y*uFuwaRot.x)/${SIZE}; if(max(abs(l.x),abs(l.y))<1.5){ vec2 a=texture(uAO,l/3.+.5).rg; float f=smoothstep(1.5,.8,length(l))*uFuwa.w; foot=1.-f*(.46*pow(1.-a.r,1.4)+.40*smoothstep(0.,.75,a.g)); } }
  ao*=foot;
  float nl=wrapL(dot(N,uKeyDir),ty==3?.6:.3); sh=nl<.01?0.:shadowRoom(vW+N*.02,rnd)*mix(1.,shadowFuwa(vW+N*.02,rnd),.85);
  vec3 c=alb*(uKeyCol*nl*mix(ty==7?.45:.04,1.,sh)*mix(1.,ao,.82)+ambient(N)*bounceAO(ao,alb));
  // ---- 窓の日ざし。家具とふわの影も落ちる
  float m=vW.y>3.2?0.:winMask(vW); if(m>.001){ float b=vox(vW+uSunDir*.3+N*.06,0.)+vox(vW+uSunDir*.65,.7)+vox(vW+uSunDir*1.15,1.2)*.9+vox(vW+uSunDir*1.8,1.6)*.7; vec3 z=vec3(.52,.98,.5)*float(${SIZE}), e=(vW-uFuwa.xyz-vec3(0.,${SIZE},0.))/z, s=uSunDir/z; float tt=max(0.,-dot(e,s)/dot(s,s)); float bf=smoothstep(.85,1.12,length(e+s*tt)); c+=alb*uSunCol*m*wrapL(dot(N,uSunDir),.1)*clamp(1.-b,0.,1.)*mix(1.,bf,uFuwa.w); }
  c+=alb*points(vW,N,.2)*mix(.12,1.,ao);
  return c;
}
`;
const AOFN = /* glsl */`in vec4 aAO; uniform float uOn[6]; uniform float uBaked;
float bakedAO(){ if(uBaked<.5) return -1.; int i=int(aAO.z*255.+.5); return aAO.w>.5?mix(.93,aAO.x,uOn[i]):min(1.,aAO.x+aAO.y*(1.-uOn[i])); } // uOn: 小物が元の場所にあるか
`;
// 布団の動き。uBed = (めくれ具合, 体のふくらみ, 息)
const BEDFN = /* glsl */`uniform vec3 uBed;
vec3 bedQ(vec3 p){ p.x*=1.-.26*uBed.y; p.y=mix(p.y,clamp(p.y,.44,.90),uBed.y); p.z=mix(p.z,min(p.z,1.46),uBed.y); // ブランケットを掛けた時は、下の布団を中におさめる
  float z0=.80; if(p.z<z0){ float d=z0-p.z; p.y+=uBed.x*.15*sin(min(1.,d/1.2)*3.1416)*smoothstep(.45,.75,p.y); p.z=mix(p.z,z0-d*.20,uBed.x); }
  return p; }
void bedDeform(inout vec3 p, inout vec3 n){ if(uBed.x+uBed.y<.001) return; vec3 t=normalize(abs(n.y)<.9?cross(n,vec3(0.,1.,0.)):cross(n,vec3(1.,0.,0.))), b=cross(n,t), q=bedQ(p); vec3 m=cross(bedQ(p+t*.03)-q,bedQ(p+b*.03)-q); p=q; n=normalize(m+n*1e-5); }`;
export const roomVert = /* glsl */`${COMMON}
in vec3 position, normal; in vec4 aMat; uniform mat4 modelMatrix;
#ifdef COVER
in vec2 aUv; in vec4 aFrom; uniform vec3 uBed;
#endif
#ifdef BED
${BEDFN}
#endif
#ifdef TUFT
in vec4 iA; in vec3 iB, iN; flat out vec3 vC; centroid out vec3 vU; uniform sampler2D uLight; uniform vec2 uSz;
#endif
#if !defined(SHADOW) && !defined(TUFT)
centroid out vec3 vO,vNo,vW,vN; flat out vec3 vM; centroid out float vT, vAO;
#ifndef COVER
${AOFN}
#endif
#endif
void main(){ vec3 po=position, no=normal; float tn=aMat.w;
#ifdef COVER
  { float k=clamp(uBed.y*1.3-.3*aFrom.w,0.,1.); k=k*k*(3.-2.*k); po=mix(aFrom.xyz,po,k); po.y+=.34*sin(k*3.1416)*aFrom.w+.014*uBed.z*k*smoothstep(1.2,.2,po.z)*smoothstep(1.05,.4,abs(po.x)); } // 足元から胸へ引き上げる。息で上下する
#endif
#if defined(BED) && !defined(TUFT)
  if(aMat.y>8.5&&aMat.y<10.5) bedDeform(po,no);
#endif
#ifdef TUFT
  { vec4 k=projectionMatrix*viewMatrix*modelMatrix*vec4(iA.xyz,1.); float g=.45*projectionMatrix[1][1]; if(k.w<-.45||abs(k.x)>k.w+.45*projectionMatrix[0][0]||abs(k.y)>k.w+g){ gl_Position=vec4(2.,2.,2.,1.); return; } } // 画面の外の房は、ここで終わり
  // 毛の房: 面の向きに立って、先は少しかたむく。根元は暗い
  vec3 ro=iA.xyz, rn=iN;
#ifdef BED
  bedDeform(ro,rn);
#endif
  vec3 z=normalize(rn), x=normalize(abs(z.y)<.95?cross(vec3(0.,1.,0.),z):cross(vec3(1.,0.,0.),z)), y=cross(z,x); float c=cos(iA.w), s=sin(iA.w), h=position.y; vec3 t=x*c+y*s, b=cross(z,t), q=position*iB.y*vec3(uSz.x,1.,uSz.x); q.x+=h*h*iB.x*.9*iB.y; po=t*q.x+z*q.y+b*q.z+ro; no=.46*(t*(normal.x+iB.x*h*6.)+b*normal.z);
#endif
  vec4 w=modelMatrix*vec4(po,1.);
#ifdef TUFT
  // 光は房ごとに計算ずみ（uLight）。ここでは、房の中の明暗だけを足す
  vec4 l=texelFetch(uLight,ivec2(gl_InstanceID%256,gl_InstanceID/256),0); vC=l.rgb*l.rgb*2.5; vU=vec3(position.xz*vec2(3.2)+position.y*vec2(1.7,2.3)+iA.xz*1.9+iA.w, mix(mix(.66,.92,uSz.y),mix(1.05,1.,uSz.y),smoothstep(-.004,.036,h))*(1.+mix(.42,.12,uSz.y)*dot(mat3(modelMatrix)*no,uKeyDir)));
#elif !defined(SHADOW)
#ifdef COVER
  vO=vec3(aUv,0.); vNo=vec3(0.,0.,1.);
#else
  vO=position; vNo=normal;
#endif
  vW=w.xyz; vN=mat3(modelMatrix)*no; vM=aMat.xyz; vT=tn;
#ifdef COVER
  vAO=-1.;
#else
  vAO=bakedAO();
#endif
#endif
  gl_Position=projectionMatrix*viewMatrix*w; }`;
const roomFragSrc = /* glsl */`${COMMON}
precision highp sampler3D;
centroid in vec3 vO,vNo,vW,vN; flat in vec3 vM; centroid in float vT, vAO; out vec4 o;
${ROOMFN}
/*ART*/
void main(){
  vec3 N=normalize(vN), No=normalize(vNo), V=normalize(uCam-vW); 
  if(!gl_FrontFacing){ N=-N; No=-No; }
#ifdef FADE
  if(ign(gl_FragCoord.xy)>uFade) discard;
#endif
  int ty=int(vM.y+.5); vec3 alb=uPal[int(vM.x+.5)]*vT; float meshHole=0., gloss=0., fuzz=0., rnd=ign(gl_FragCoord.xy);
  // 光っている部品・モニター・ガラスは、影も光も計算せずに終わる
  if(ty==8){ if(vM.z>.5){ vec3 n0=normalize(vNo); alb*=.44+.30*max(0.,n0.y)+.18*max(0.,-n0.y)+.24*max(0.,dot(n0,vec3(-.55,0.,.83)))+.20*abs(dot(N,V)); // ファンの光が、上下と前から当たる
    if(vM.z>1.5){ vec3 a0=abs(n0); vec2 g=(a0.x>.5?vO.zy:a0.y>.5?vO.xz:vO.xy)/.0125, c0=floor(g), f=fract(g)-.5; float r0=hash1(c0*1.37+3.), pw=uPix*length(uCam-vW)/.0125, d=r0<.36?abs(f.x):r0<.7?abs(f.y):abs(f.x+f.y)*.707; alb+=vec3(.055,.075,.115)*(smoothstep(.15+pw,.05,d)*step(.22,fract(r0*7.31))+1.6*smoothstep(.20+pw,.12,length(f))*step(.80,fract(r0*13.7)))*clamp(1.6-pw*2.,0.,1.); } } // vM.z=2: 基板の細い配線
    o=enc(alb*.98); return; }   // vM.z=1: 光を受けている部品（向きで明るさが変わる）
  if(ty==11){ vec3 c; vec2 u=(vO.xy-vec2(uMon.x,uMon.y))/uMon.zw; c=texture(uScreen,u+.5).rgb; c=c*c*2.; c+=.05*ambient(reflect(-V,N));  o=enc(c); return; }
  if(ty==12){ vec3 R=reflect(-V,N), H=normalize(uKeyDir+V); float nv=clamp(dot(N,V),0.,1.), fr=pow(1.-nv,5.); o=vec4(enc(ambient(R)*1.1+uKeyCol*pow(max(0.,dot(N,H)),60.)).rgb, .07+.5*fr+(vM.z>.5?.10+.5*pow(1.-nv,2.2):0.)); return; }
  vec3 q=vO, an=abs(No);
  if(ty==1){ // 木目
    float along=vM.z<.5?q.x:vM.z<1.5?q.y:q.z; vec2 r=vM.z<.5?q.yz:vM.z<1.5?q.xz:q.xy; vec2 n2=vM.z<.5?an.yz:vM.z<1.5?an.xz:an.xy; float ac=n2.x>n2.y?r.y:r.x;
    vec2 g=texture(uTex,vec2(ac*.9+.13,along*.13)).rg; float ring=texture(uTex,vec2(ac*.28,along*.03+.4)).r;
    alb*=mix(.80,1.10,g.r)*mix(.90,1.06,ring); gloss=.10;
  } else if(ty==2){ // 布
    vec3 b=pow(an,vec3(5.)); b/=b.x+b.y+b.z; vec3 u=q*2.6; float t=texture(uFelt,u.zy).r*b.x+texture(uFelt,u.xz).r*b.y+texture(uFelt,u.xy).r*b.z; alb*=1.+(t-.5)*.42; fuzz=.22;
  } else if(ty==6){ // 床
    if(uFloor<.5){ float w=.45, id=floor(vW.x/w), off=fract(sin(id*12.9898)*43758.5453), L=2.2, z=vW.z+off*L, k=floor(z/L), h=fract(sin(id*78.233+k*37.719)*43758.5453); vec2 f=vec2(fract(vW.x/w)*w,fract(z/L)*L); float e=min(min(f.x,w-f.x),min(f.y,L-f.y));
      float pw=uPix*length(uCam-vW); float g=texture(uTex,vec2(vW.x*.8+h*3.,vW.z*.11+h*5.)).r; alb*=mix(.86,1.09,h)*mix(.82,1.10,g)*mix(1.-.38*min(1.,.016/pw),1.,smoothstep(.002,.012+pw,e)); gloss=.16; }
    else if(uFloor<1.5){ float t=texture(uFelt,vW.xz*2.2).r; alb*=1.+(t-.5)*.5; fuzz=.2; }
    else { vec2 f=fract(vW.xz/.72)-.5, id=floor(vW.xz/.72); float ck=mod(id.x+id.y,2.), e=.5-max(abs(f.x),abs(f.y)); alb*=mix(.80,1.06,ck)*mix(.7,1.,smoothstep(.004,.016,e))*(.97+.06*texture(uFelt,vW.xz*.6).r); gloss=.28; }
  } else if(ty==7){ alb*=.975+.05*texture(uFelt,(an.x>.5?q.zy:q.xy)*.55).r; } // 壁
#ifdef COVER
  else if(ty==10){ vec2 u=vO.xy*1.35; vec3 k=texture(uKnit,u).rgb, a1=dFdx(vW), a2=dFdy(vW), p2=cross(a2,N), p1=cross(N,a1); vec2 d1=dFdx(vO.xy), d2=dFdy(vO.xy); vec3 tx=p2*d1.x+p1*d2.x, ty2=p2*d1.y+p1*d2.y; float iv=inversesqrt(max(max(dot(tx,tx),dot(ty2,ty2)),1e-12)); N=normalize(N-((k.g-.5)*tx+(k.b-.5)*ty2)*iv*1.5); alb*=mix(vec3(.62,.54,.47),vec3(1.07,1.06,1.05),smoothstep(.08,.8,k.r)); fuzz=.2; }
#endif
  else if(ty==9||ty==10){ // もこもこ・編み物: 凹凸の模様で、面の向きと明るさを変える
    vec3 b=pow(an,vec3(4.)); b/=b.x+b.y+b.z; vec3 u=vO*(ty==9?(vM.z<.5?1.55:vM.z<1.5?.62:1.5):(vM.z>2.5?1.85:vM.z<.5||vM.z>1.5?1.0:2.5)), hx,hy,hz; float fl=0.;
    if(ty==9){ vec4 X=texture(uBoucle,u.zy), Y=texture(uBoucle,u.xz), Z=texture(uBoucle,u.xy); hx=X.rgb; hy=Y.rgb; hz=Z.rgb; fl=X.a*b.x+Y.a*b.y+Z.a*b.z; } else { hx=texture(uKnit,u.zy).rgb; hy=vM.z>1.5?texture(uKnit,u.zx).rbg:texture(uKnit,u.xz).rgb; hz=texture(uKnit,u.xy).rgb; }
    float h=hx.r*b.x+hy.r*b.y+hz.r*b.z; vec3 g=vec3(0.,hx.b-.5,hx.g-.5)*b.x+vec3(hy.g-.5,0.,hy.b-.5)*b.y+vec3(hz.g-.5,hz.b-.5,0.)*b.z;
    bool plain=ty==9&&vM.z<.5; vec3 No2=normalize(No-g*(plain?.55:ty==9?1.5:1.6)); N=normalize(N+(No2-No)); alb*=plain?mix(vec3(.945,.915,.875),vec3(1.075,1.07,1.06),smoothstep(.04,.62,fl))*mix(.92,1.03,h):(ty==9?mix(vec3(.76,.66,.56),vec3(1.07,1.06,1.05),smoothstep(.12,.80,h)):mix(vM.z<.5||vM.z>1.5?vec3(.60,.52,.45):vec3(.80,.74,.69),vec3(1.08,1.07,1.06),smoothstep(.08,.8,h))); fuzz=.2; }
  else if(ty==3){ fuzz=.1; gloss=.20; } else if(ty==4) gloss=.5; else if(ty==0){ gloss=.12;
    if(vM.z>1.5){ // 網目: 穴の奥を、見る角度に合わせてずらすと、本当にあいているように見える
      vec3 vt=transpose(mat3(uDesk))*V; vec2 m=(an.y>.5?q.xz:an.x>.5?q.zy:q.xy)/.0145, vv=an.y>.5?vt.xz:an.x>.5?vt.zy:vt.xy; float vz=max(.35,an.y>.5?abs(vt.y):an.x>.5?abs(vt.x):abs(vt.z)); m.x+=.5*mod(floor(m.y),2.); vec2 f=fract(m)-.5; float pw=uPix*length(uCam-vW)/.0145/vz, h0=1.-smoothstep(.33-pw*.5,.38+pw*.5,length(f)), h1=1.-smoothstep(.26,.36,length(f-vv/vz*.24)), far=smoothstep(.20,.46,pw);
      meshHole=mix(h0*mix(.55,1.,h1),.38,far); alb*=1.-(vM.z>2.5?.30:.80)*meshHole; } }   // 網目のパネル
  gAO=vAO; float ao, sh; vec3 c=roomShade(alb,N,vW,ty,rnd,ao,sh);
  // ---- つや、布の毛羽
  vec3 H=normalize(uKeyDir+V), R=reflect(-V,N); float nv=clamp(dot(N,V),0.,1.), fr=pow(1.-nv,5.);
  if(gloss>.01) c+=gloss*(uKeyCol*sh*pow(max(0.,dot(N,H)),mix(24.,90.,gloss))*.7+ambient(R)*ao*(.10+.9*fr)*.55);
  c+=fuzz*alb*pow(1.-nv,3.)*ambient(N)*ao;
  if(ty==5){ float g=min(uGlow*1.25,1.); vec3 e=mix(vec3(1.05,.62,.30),vec3(1.40,1.14,.78),pow(nv,1.6))*mix(1.,vT,.6); if(vM.z>.5){ float s=exp(-dot(vO.yz-uStar.xy,vO.yz-uStar.xy)*34.); e=mix(vec3(1.0,.52,.14),vec3(1.5,1.22,.74),s)*mix(.80,1.04,nv); } c=mix(c,e,.25+.7*g); }   // 明かり: まん中は白く、ふちは橙。vM.z=1 は星
  if(vM.z>2.5&&ty==0) c=mix(c,uPal[3]*1.25,meshHole*.85);   // 奥のファンの光が、網の穴から見える
  c=mix(c,vec3(.90,.13,.08),uBad*.62); c+=uPick*vec3(.10,.075,.03)*(1.+2.*pow(1.-nv,2.));
  o=enc(c);
}`;
// 光のにじみ（いつもカメラを向く四角に、中心ほど明るい円を足す）
export const haloVert = /* glsl */`precision highp float; in vec3 position; in vec4 iP; in vec4 iC; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform vec3 uCam; out vec2 vU; out vec4 vC; out float vA; void main(){ vA=iC.a>=2.?(iP.w<.05?.95:.12):iP.w<.32?.15:.72; vec3 p=(modelMatrix*vec4(iP.xyz,1.)).xyz, d=normalize(uCam-p); vec4 v=viewMatrix*vec4(p+d*min(iP.w*.55,.35),1.); v.xy+=position.xy*iP.w; vU=position.xy; vC=iC; gl_Position=projectionMatrix*v; }`;
export const haloFrag = /* glsl */`precision highp float; in vec2 vU; in vec4 vC; in float vA; uniform vec2 uHalo; out vec4 o; void main(){ float d=dot(vU,vU); if(d>1.) discard; float g=pow(1.-d,2.)*(.35+.65*exp(-d*7.))*fract(vC.a)*(vC.a<1.?uHalo.x:vC.a<2.?uHalo.y:1.); o=vec4(vC.rgb*g,g*vA); }`; // 光源のそばは明るさを足し、まわりは明かりの色に近づける（白く飛ばさない）。vC.a: 整数部=種類（豆電球・ランプ・いつも）、小数部=強さ
export const floorShadowFrag = /* glsl */`precision highp float; in vec2 vU; out vec4 o; uniform float uK; float bx(vec2 p,vec2 c,vec2 h){ vec2 d=abs(p-c)-h; return length(max(d,0.))+min(max(d.x,d.y),0.); } void main(){ float a=.34*exp(-max(0.,bx(vU,vec2(-.12),vec2(${(RS - 0.1).toFixed(2)})))/.28)+.20*exp(-max(0.,bx(vU,vec2(-.9,.2),vec2(${(RS * 0.86).toFixed(2)},${(RS * 0.89).toFixed(2)})))/.85); o=vec4(vec3(.50,.36,.26),a*uK*smoothstep(7.5,4.5,max(abs(vU.x),abs(vU.y)))); }`;
export const floorShadowVert = /* glsl */`precision highp float; in vec3 position; uniform mat4 viewMatrix,projectionMatrix; out vec2 vU; void main(){ vU=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
// 雪景色の絵（窓の外と、モニターで共通）。house=1 で、明かりのついた家も描く
const ART = /* glsl */`
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(fract(sin(i*127.1)*43758.5),fract(sin((i+1.)*127.1)*43758.5),f); }
float fir(vec2 p){ if(p.y<0.||p.y>1.) return 0.; float s=fract(p.y*5.), w=(1.-p.y)*.34*mix(1.,.62,s)+.012; return smoothstep(w+.03,w-.02,abs(p.x)); }
vec3 art(vec2 p, vec3 A, vec3 B, vec3 S, float house){
  float y=p.y-1.6; vec3 c=mix(B,A,smoothstep(-.15,house>.5?.75:3.2,y));
  float h1=.35+.42*n1(p.x*.55+3.)+.1*n1(p.x*2.3); if(house>.5) h1=h1*.6-.12; c=mix(c,mix(B,S,house>.5?.7:.45),smoothstep(.05,-.05,y-h1));
  for(int i=0;i<5;i++){ float f=float(i), x=p.x-(-4.6+f*1.9+.6*sin(f*7.)), s=.9+.5*fract(sin(f*9.1)*7.3); vec2 q=vec2(x,(y+.35)/s)*vec2(1./s,1.); float t=fir(q); vec3 tc=mix(mix(S,A,.75)*vec3(.62,.80,.82),S*1.04,smoothstep(.45,.95,fract(q.y*5.))); c=mix(c,tc,t); }
  float h2=-.35+.3*n1(p.x*.8+9.); if(house>.5) h2=-.28+.16*n1(p.x*1.1+9.); return mix(c,S*(.96+.05*n1(p.x*3.+y*4.)),smoothstep(.06,-.06,y-h2));
}
vec3 flakes(vec3 c, vec2 b, vec2 par, vec3 S, float tm){ for(int l=0;l<3;l++){ float k=float(l), z=5.+k*3.; vec2 u=b*z+par*z*.5*(3.-k); u.y+=tm*(1.1+.35*k); u.x+=sin(tm*.4+u.y*.6+k)*.35; vec2 i=floor(u), f=fract(u)-.5; float r=hash1(i+k*17.); f-=(vec2(hash1(i+3.1),hash1(i+7.7))-.5)*.6; c=mix(c,S*1.12,step(.62,r)*smoothstep(.13,.04,length(f))*.85); } return c; }`;
// 毛の房の光。1つの房を1つの点として、小さな画像（横256）に書く。光か、ふわの位置が変わった時だけ使う
export const lightVert = /* glsl */`${COMMON}
${ROOMFN}
in vec4 position; in vec3 iB, iN; uniform mat4 modelMatrix; uniform float uRows, uSlot; flat out vec3 vC;
${AOFN}
#ifdef BED
${BEDFN}
#endif
void main(){ vec3 ro=position.xyz, rn=iN;
#ifdef BED
  bedDeform(ro,rn);
#endif
  vec3 N=normalize(mat3(modelMatrix)*rn), P=(modelMatrix*vec4(ro+rn*.03,1.)).xyz, alb=uPal[int(uSlot+.5)]*iB.z; gAO=bakedAO(); float ao, sh; vC=roomShade(alb,N,P,9,hash1(position.xz*37.),ao,sh); vC+=.05*alb*ambient(N)*ao;
  gl_Position=vec4((vec2(float(gl_VertexID%256),float(gl_VertexID/256))+.5)/vec2(256.,uRows)*2.-1.,0.,1.); gl_PointSize=1.; }`;
export const lightFrag = /* glsl */`precision highp float; flat in vec3 vC; out vec4 o; void main(){ o=vec4(sqrt(clamp(vC*.4,0.,1.)),1.); }`;
export const tuftFrag = /* glsl */`${COMMON}
flat in vec3 vC; centroid in vec3 vU; out vec4 o; uniform sampler2D uBoucle; uniform float uBad, uPick; void main(){ float h=texture(uBoucle,vU.xy).r; vec3 c=vC*clamp(vU.z,.5,1.3)*mix(vec3(.84,.77,.70),vec3(1.06,1.055,1.05),smoothstep(.2,.8,h)); o=enc(mix(c,vec3(.90,.13,.08),uBad*.62)+uPick*vec3(.10,.075,.03)); }`;
export const roomFrag = roomFragSrc.replace('/*ART*/', () => ART);
export const screenFrag = /* glsl */`precision highp float; in vec2 vU; out vec4 o;
float hash1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 flakes(vec3 c, vec2 b, vec2 par, vec3 S, float tm){ for(int l=0;l<3;l++){ float k=float(l), z=5.+k*3.; vec2 u=b*z+par*z*.5*(3.-k); u.y+=tm*(1.1+.35*k); u.x+=sin(tm*.4+u.y*.6+k)*.35; vec2 i=floor(u), f=fract(u)-.5; float r=hash1(i+k*17.); f-=(vec2(hash1(i+3.1),hash1(i+7.7))-.5)*.6; c=mix(c,S*1.12,step(.62,r)*smoothstep(.13,.04,length(f))*.85); } return c; }
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(fract(sin(i*127.1)*43758.5),fract(sin((i+1.)*127.1)*43758.5),f); }
float fir(vec2 p){ if(p.y<0.||p.y>1.) return 0.; float s=fract(p.y*5.), w=(1.-p.y)*.34*mix(1.,.62,s)+.012; return smoothstep(w+.03,w-.02,abs(p.x)); }
vec3 village(vec2 p){ // モニターの絵: 夕暮れの雪の村
  float y=p.y; vec3 c=mix(vec3(.95,.60,.44),vec3(.20,.36,.72),smoothstep(-.02,.50,y+.05*sin(p.x*4.))); c=mix(c,vec3(.72,.62,.80),.45*smoothstep(.10,.0,abs(y-.16-.05*n1(p.x*5.))));
  float hz=-.04+.09*n1(p.x*3.+2.); c=mix(c,vec3(.52,.58,.82),smoothstep(.02,-.02,y-hz));
  for(int i=0;i<11;i++){ float f=float(i), s=.20+.14*fract(sin(f*9.1)*7.3), x=p.x+.92-f*.185-.05*sin(f*5.); float t=fir(vec2(x/s,(y+.06)/s)); c=mix(c,mix(vec3(.24,.32,.50),vec3(.70,.76,.95),smoothstep(.5,1.,fract((y+.06)/s*5.))),t*.9); }
  c=mix(c,vec3(.60,.68,.92)*(.9+.12*n1(p.x*7.+y*9.)),smoothstep(.02,-.02,y+.10-.05*n1(p.x*2.5+4.)));
  for(int i=0;i<7;i++){ float f=float(i), a=(f<.5?-.10:f<1.5?.13:f<2.5?-.33:f<3.5?.36:f<4.5?-.55:f<5.5?.56:-.80), k=.17+.42*abs(a)*abs(a)+.10*abs(a); if(i==6) k=.40; vec2 q=(vec2(p.x,y)-vec2(a,-.105-.20*abs(a)))/k;
    float wall=step(abs(q.x),.36)*step(0.,q.y)*step(q.y,.46), ro=.98-abs(q.x)*1.15, roof=step(abs(q.x),.50)*step(.42,q.y)*step(q.y,ro), snow=roof*step(ro-.13,q.y);
    vec3 wc=vec3(.30,.18,.17)*(.8+.4*step(.5,fract(q.y*9.))); vec2 wq=vec2(abs(abs(q.x)-.17),abs(q.y-.24)); float lit=step(wq.x,.07)*step(wq.y,.10), at=step(abs(q.x),.055)*step(abs(q.y-.62),.08);
    c+=vec3(.50,.25,.08)*exp(-dot(q-vec2(0.,.2),q-vec2(0.,.2))*2.6)*.45; c=mix(c,wc,max(wall,roof)); c=mix(c,vec3(.80,.86,1.02),snow); c=mix(c,vec3(1.30,.82,.34),max(lit*wall,at*roof)); }
  c=mix(c,mix(vec3(.50,.60,.90),vec3(.82,.88,1.05),smoothstep(-.5,-.15,y+.06*sin(p.x*5.+y*8.))),smoothstep(.03,-.03,y+.19+.10*p.x*p.x-.05*n1(p.x*2.+7.)));
  float t=fir(vec2((p.x-.36)/.42,(y+.30)/.42)); c=mix(c,mix(vec3(.20,.30,.42),vec3(.86,.91,1.05),smoothstep(.45,.9,fract((y+.30)/.42*5.))),t); return c;
}
void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++) c+=village((vU+vec2(float(i%2),float(i/2))/vec2(1536.,896.)-.5)*vec2(1.72,1.)); c/=4.; vec2 u=vU-.5; c=mix(c,flakes(c,vec2(u.x*3.1,u.y*1.8),vec2(0.),vec3(.95),1.6),.55); o=vec4(sqrt(c*.5),1.); }`;
export const screenVert = `precision highp float; in vec3 position; out vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
export const viewFrag = /* glsl */`${COMMON}
centroid in vec3 vO,vNo,vW,vN; flat in vec3 vM; centroid in float vT; out vec4 o; uniform float uTime; uniform vec3 uSkyA,uSkyB,uSnow; uniform float uStars;
${ART}
#ifdef FADE
uniform float uFade; float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
#endif
void main(){
#ifdef FADE
  if(ign(gl_FragCoord.xy)>uFade) discard;
#endif
  vec3 V=normalize(vW-uCam); vec2 b=vec2(-vW.z+${(WIN.z - 0.72).toFixed(3)},vW.y), par=vec2(-V.z,V.y)/max(.15,-V.x), p=b+vec2(0.,.62)+par*1.05;
  vec3 c=art(p,uSkyA,uSkyB,uSnow,0.); vec2 g=floor(p*9.); c+=step(.955,hash1(g))*smoothstep(.45,.0,length(fract(p*9.)-.5))*uStars*smoothstep(2.0,3.6,p.y);
  o=enc(flakes(c,vW.zy,par*.5,uSnow,uTime));
}`;

// ---- 部屋の入れ物
export const STYLE = {
  wall: [['クリーム', '#f8eadf'], ['くも', '#f3efe6'], ['ミルクティー', '#e2cdb2'], ['さくら', '#f1d9cd'], ['みずいろ', '#d5e1e5'], ['もり', '#c6d1be']],
  floor: [['明るい木', '#d9a570', 0], ['白い木', '#e9dac3', 0], ['くるみ', '#a27a58', 0], ['じゅうたん', '#efe2ce', 1], ['タイル', '#e6ddcf', 2]],
  curtain: ['#fdf1e2', '#f0d2c2', '#d3decb', '#cddae8'],
};
// 色番号: 0 壁, 1 白, 2 床, 3 あわい青, 4 カーテン, 5 木, 6 明かり, 7 葉
// 裏に回った時に消せるように、床・左の壁・奥の壁を分けて返す
// 壁についている物（棚、窓台など）だけを取り出す。影を落とすために使う。カーテンは光を通すので入れない
export const wallThings = g => { const q = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'aMat']) q.setAttribute(n, g.attributes[n]); const M = g.attributes.aMat, I = g.index.array, o = []; for (let i = 0; i < I.length; i += 3) { const t = M.getY(I[i]); if (t !== T.WALL && t !== T.FLOOR && t !== T.GLOW && M.getX(I[i]) !== 4) o.push(I[i], I[i + 1], I[i + 2]); } q.setIndex(o); return q; };
// 左の壁。窓の所だけぬいた格子。となりの升目と点を共有するので、継ぎ目が出ない
function holeWall(t, z0, z1, y0, y1) { const P = [], N = [], I = [], Zs = [...span(-RS, z0, 0.14), ...span(z0, z1, 0.14).slice(1), ...span(z1, RS, 0.14).slice(1)], Ys = [...span(0, y0, 0.14), ...span(y0, y1, 0.14).slice(1), ...span(y1, WALL_H, 0.14).slice(1)], nz = Zs.length, inside = (z, y) => z > z0 && z < z1 && y > y0 && y < y1;
  for (const [x, s] of [[-RS, 1], [-RS - t, -1]]) { const o = P.length / 3; for (const y of Ys) for (const z of Zs) { P.push(x, y, z); N.push(s, 0, 0); } for (let j = 0; j < Ys.length - 1; j++) for (let i = 0; i < nz - 1; i++) { if (inside((Zs[i] + Zs[i + 1]) / 2, (Ys[j] + Ys[j + 1]) / 2)) continue; const A = o + j * nz + i, B = A + 1, C = A + nz, E = C + 1; s > 0 ? I.push(A, C, B, B, C, E) : I.push(A, B, C, B, E, C); } }
  const quad = (a, b, c, d, n) => { const o = P.length / 3; for (const p of [a, b, c, d]) { P.push(...p); N.push(...n); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); }, F = -RS, G = -RS - t; quad([F, WALL_H, -RS], [G, WALL_H, -RS], [G, WALL_H, RS], [F, WALL_H, RS], [0, 1, 0]); quad([F, 0, RS], [F, WALL_H, RS], [G, WALL_H, RS], [G, 0, RS], [0, 0, 1]); quad([F, 0, -RS], [G, 0, -RS], [G, WALL_H, -RS], [F, WALL_H, -RS], [0, 0, -1]); quad([F, y0, z0], [F, y0, z1], [G, y0, z1], [G, y0, z0], [0, 1, 0]); quad([F, y1, z0], [G, y1, z0], [G, y1, z1], [F, y1, z1], [0, -1, 0]); quad([F, y0, z0], [G, y0, z0], [G, y1, z0], [F, y1, z0], [0, 0, 1]); quad([F, y0, z1], [F, y1, z1], [G, y1, z1], [G, y0, z1], [0, 0, -1]); return mesh(P, N, I); }
export function shell() {
  const floor = new Builder(), back = new Builder(), b = new Builder(), t = 0.24, z0 = WIN.z - WIN.w, z1 = WIN.z + WIN.w, y0 = WIN.y - WIN.h, y1 = WIN.y + WIN.h, X = -RS, V2 = p => new THREE.Vector2(...p);
  floor.add(box(2 * RS + t, 0.3, 2 * RS + t, 0.05, 3, 0.16), 2, T.FLOOR, { at: [-t / 2, -0.15, -t / 2] });
  back.add(new THREE.BoxGeometry(2 * RS + t, WALL_H, t, 52, 28, 1), 0, T.WALL, { at: [-t / 2, WALL_H / 2, -RS - t / 2] });
  b.add(holeWall(t, z0, z1, y0, y1), 0, T.WALL); // 窓の穴あきの1枚板
  back.add(box(2 * RS, 0.2, 0.05, 0.015), 1, T.PAINT, { at: [0, 0.1, -RS + 0.025] }); b.add(box(0.05, 0.2, 2 * RS, 0.015), 1, T.PAINT, { at: [X + 0.025, 0.1, 0] });
  back.add(box(2 * RS + t, 0.05, t, 0.012), 1, T.PAINT, { at: [-t / 2, WALL_H + 0.02, -RS - t / 2] }); b.add(box(t, 0.05, 2 * RS + t, 0.012), 1, T.PAINT, { at: [-RS - t / 2, WALL_H + 0.02, -t / 2] });
  // 窓わくと、奥行きのある窓台
  const f = 0.1; for (const z of [z0, z1]) b.add(box(0.2, 2 * WIN.h + f, f, 0.025), 8, T.WOOD, { at: [X - 0.02, WIN.y, z], axis: 1, tint: 1.0 }); for (const y of [y0, y1]) b.add(box(0.2, f, 2 * WIN.w + f, 0.025), 8, T.WOOD, { at: [X - 0.02, y, WIN.z], axis: 2, tint: 1.0 });
  b.add(box(0.46, 0.1, 2 * WIN.w + 0.34, 0.035, 4), 8, T.WOOD, { at: [X + 0.17, y0 - 0.075, WIN.z], axis: 2, tint: 1.0 });
  // 片側だけのカーテン。棒に通して、下の方でしばる
  b.add(new THREE.CylinderGeometry(0.026, 0.026, 2 * WIN.w + 0.72, 14), 8, T.WOOD, { at: [X + 0.13, y1 + 0.2, WIN.z - 0.18], rot: [90, 0, 0], axis: 2, tint: 1.0 }); for (const z of [z1 + 0.2, z0 - 0.56]) b.add(ball(0.055, 16), 8, T.WOOD, { at: [X + 0.13, y1 + 0.2, z], tint: 1.0 });
  const cz = z0 - 0.2, cy = y1 + 0.24; b.add(sheet((u, v) => { const tie = Math.exp(-((v - 0.63) ** 2) / 0.010), w = (0.62 - 0.12 * v) * (1 - 0.62 * tie) + 0.1 * Math.max(0, v - 0.7), lean = -0.17 * Math.sin(Math.min(1, v / 0.63) * Math.PI / 2) - 0.02; const a = (0.5 - u); return [X + 0.15 + (0.05 + 0.03 * v) * Math.sin(a * 40 + 0.7 * Math.sin(v * 5)) * (1 - 0.35 * tie) + 0.05 * tie, cy - v * 2.98, cz + a * w + lean + 0.13 * (1 - v) ]; }, 84, 16), 4, T.CLOTH, { tint: 1.08 });
  const ty = cy - 0.63 * 2.98, tz = cz - 0.17 - 0.02 + 0.05; b.add(new THREE.TorusGeometry(0.15, 0.03, 10, 28), 1, T.KNIT, { at: [X + 0.18, ty, tz], rot: [90, 0, 0], scale: [0.9, 1.0, 1.2], axis: 1 });
  b.group({ at: [X + 0.33, ty - 0.27, tz], rot: [0, 90, 0] }, () => { b.add(tube([[0, 0.27, -0.02], [0, 0.20, 0]], 0.007, 4, 5), 1, T.CLOTH); snowflake(b, 1); });
  // 窓台: ひだのランプ、小さい鉢
  const sy = y0 - 0.025, r = rng(12);
  b.group({ at: [X + 0.2, sy, z1 - 0.14] }, () => { b.add(cyl(0.1, 0.085, 0.05, 28, 0.015), 1, T.GLAZE, { at: [0, 0.025, 0] }).add(lathe([[0.03, 0.04], [0.06, 0.08], [0.062, 0.13], [0.028, 0.19], [0.022, 0.3]], 24), 1, T.GLAZE); const g = lathe([[0.215, 0.27], [0.13, 0.62], [0.12, 0.625], [0.2, 0.27]], 72, false), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), k = 1 + 0.035 * Math.sin(a * 24); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); } g.computeVertexNormals(); b.add(g, 6, T.GLOW).add(ball(0.05, 14), 6, T.GLOW, { at: [0, 0.4, 0], tint: 1.4 }); });
  b.group({ at: [X + 0.2, sy, z0 + 0.16] }, () => { b.add(cyl(0.085, 0.105, 0.15, 28, 0.02), 1, T.GLAZE, { at: [0, 0.075, 0] }).add(cyl(0.092, 0.092, 0.01, 20, 0.003), 5, T.CLOTH, { at: [0, 0.148, 0], tint: 0.35 }); for (let i = 0; i < 26; i++) leafAt(b, [Math.sin(i * 2.4) * 0.03, 0.14, Math.cos(i * 2.4) * 0.03], i * 137.5, 12 + 58 * Math.sqrt(i / 26), 0.22, 7, 0.75 + r() * 0.4); });
  // 雪山と月の絵。奥の壁の、机と本だなの間
  (b => { b.group({ at: [PIC_X, 2.72, -RS + 0.035], rot: [0, 0, 0] }, () => { b.add(box(0.98, 1.24, 0.06, 0.02), 8, T.WOOD, { axis: 1 }).add(box(0.86, 1.12, 0.012, 0.003, 1), 1, T.PAINT, { at: [0, 0, 0.028] }).add(box(0.7, 0.94, 0.006, 0.002, 1), 3, T.PAINT, { at: [0, 0, 0.035] });
    const flat = (pts, s, z, tint = 1) => b.add(new THREE.ShapeGeometry(new THREE.Shape(pts.map(V2))), s, T.PAINT, { at: [0, 0, z], tint }); flat([[-0.35, -0.47], [0.35, -0.47], [0.35, -0.16], [0.12, -0.1], [-0.12, -0.14], [-0.35, -0.08]], 1, 0.0402); flat([[-0.3, -0.12], [-0.07, 0.13], [0.0, 0.08], [0.08, 0.13], [0.33, -0.13], [0.12, -0.12]], 1, 0.0398, 0.86); flat([[-0.14, 0.05], [-0.07, 0.13], [0.0, 0.05], [-0.04, 0.07], [-0.08, 0.03]], 1, 0.0406); for (const [x, y, h] of [[-0.26, -0.27, 0.26], [-0.16, -0.3, 0.19], [0.22, -0.24, 0.3], [0.31, -0.28, 0.22]]) for (let k = 0; k < 3; k++) { const w = 0.075 * (1 - k * 0.24) * h / 0.22; flat([[x - w, y + h * k * 0.27], [x + w, y + h * k * 0.27], [x, y + h * (k * 0.27 + 0.46)]], 3, 0.041 + k * 0.0004, 0.62 + k * 0.07); }
    const ink = (pts, r2 = 0.0035) => b.add(tube(pts.map(p => [p[0], p[1], 0.0425]), r2, pts.length * 4, 4), 5, T.PAINT, { tint: 0.42 }); ink([[-0.33, -0.15], [-0.2, 0.0], [-0.07, 0.13], [0.0, 0.07], [0.08, 0.13], [0.2, 0.0], [0.33, -0.14]]); ink([[-0.14, 0.05], [-0.1, 0.02], [-0.07, 0.06], [-0.03, 0.03], [0.0, 0.07]]); ink([[-0.3, -0.38], [-0.1, -0.33], [0.05, -0.36], [0.2, -0.32]], 0.0025); ink([[-0.12, -0.2], [0.0, -0.16], [0.08, -0.2]], 0.0025);
    const m = new THREE.Shape(); m.absarc(0, 0, 0.05, 0.9, 5.2, false); m.absarc(0.026, 0.012, 0.042, 5.0, 1.15, true); b.add(new THREE.ShapeGeometry(m, 20), 6, T.PAINT, { at: [0.2, 0.31, 0.0405] }); for (let i = 0; i < 16; i++) b.add(new THREE.CircleGeometry(0.005 + r() * 0.004, 8), 1, T.PAINT, { at: [-0.31 + r() * 0.62, 0.17 + r() * 0.27, 0.0405] }); }); })(back);
  // 壁の棚: 本、うさぎ、ふわの写真、星のランプ、つるの植物
  b.group({ at: [X + 0.24, 2.98, BOARD_Z], rot: [0, 90, 0] }, () => { b.add(box(2.7, 0.085, 0.46, 0.03, 4), 5, T.WOOD, { axis: 0 }); for (const x of [-1.05, 1.05]) b.add(box(0.06, 0.13, 0.3, 0.02), 5, T.WOOD, { at: [x, -0.09, -0.06], axis: 1, tint: 0.95 });
    b.group({ at: [0, 0.043, 0] }, () => { books(b, r, -0.98, -0.28, { h: 0.56, d: 0.32, slots: [1, 4, 8, 3, 4, 3], lean: false, ink: 5 }); b.group({ at: [0.02, 0, 0.02], rot: [0, -34, 0], scale: 0.64 }, () => bunny(b, { skin: 1, pink: 9, dark: 5 })); photo(b, { at: [0.4, 0, 0.0], rot: [-9, -14, 0] }, 0.32, 0.4, 5, 3, 1, 9, 5, 'bunny');
      b.group({ at: [0.76, 0, 0] }, () => starLamp(b, 5, 6, 1));
      b.group({ at: [1.12, 0, 0] }, () => { pothos(b, r, { pot: 1, R: 0.18, leaf: 7, n: 40, s: 0.145 }); vine(b, [[0.05, 0.24, 0.12], [0.1, 0.16, 0.27], [0.12, -0.1, 0.3], [0.09, -0.42, 0.3], [0.14, -0.78, 0.28]], 13, 0.13, 7, r); vine(b, [[-0.06, 0.24, 0.13], [-0.1, 0.14, 0.28], [-0.08, -0.12, 0.31], [-0.12, -0.44, 0.29]], 8, 0.12, 7, r); });
      b.group({ at: [-1.2, 0, 0.02] }, () => { pothos(b, r, { pot: 1, R: 0.14, leaf: 7, n: 28, s: 0.125 }); vine(b, [[0, 0.18, 0.1], [-0.02, 0.1, 0.24], [0.02, -0.14, 0.27], [-0.03, -0.46, 0.27], [0.05, -0.82, 0.25], [0.18, -1.0, 0.24]], 14, 0.125, 7, r); vine(b, [[0.08, 0.18, 0.09], [0.14, 0.08, 0.24], [0.16, -0.16, 0.26], [0.2, -0.42, 0.25]], 7, 0.115, 7, r); }); }); });
  return { floor: floor.build(), left: b.build(), back: back.build() };
}
// 窓まわりの豆電球
export function garland() {
  const b = new Builder(), spots = [], z0 = WIN.z - WIN.w, z1 = WIN.z + WIN.w, y0 = WIN.y - WIN.h, y1 = WIN.y + WIN.h, r = rng(3), X = -RS + 0.2, line = (pts, n) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))); b.add(new THREE.TubeGeometry(c, 60, 0.007, 3), 1, T.PAINT, { tint: 0.8 }); for (let i = 0; i < n; i++) { const p = c.getPointAt((i + 0.5) / n), q = [p.x + 0.02, p.y + (r() - 0.5) * 0.04, p.z + (r() - 0.5) * 0.05]; spots.push(q); b.add(ball(0.026, 7), 0, T.GLOW, { at: q, tint: 1.2 }); } };
  const wob = (z, n = 16) => Array.from({ length: n }, (_, i) => [X - 0.04 + 0.03 * Math.sin(i * 1.9), y1 + 0.2 - i / (n - 1) * (y1 - y0 + 0.2), z + 0.045 * Math.sin(i * 1.3 + z)]);
  line(wob(z1 + 0.12), 26); line([[X - 0.02, y1 + 0.22, z1 + 0.14], [X, y1 + 0.15, WIN.z + 0.5], [X, y1 + 0.17, WIN.z], [X, y1 + 0.13, z0 + 0.4], [X, y1 + 0.2, z0]], 15); line(wob(z0 + 0.02).slice(0, 14), 17); const g = b.build(); g.userData.spots = spots; return g;
}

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
  day: { sh: computeSH(tint(1.04, 0.955, 0.87)), key: new THREE.Vector3(0.58, 0.515, 0.435), sunDir: new THREE.Vector3(-0.70, 0.64, 0.30).normalize(), sun: new THREE.Vector3(1.0, 0.82, 0.57), hero: new THREE.Vector3(0, 0, 0), lamp: 0.55, bulbs: 0.75, sky: ['#9cc4e8', '#dcebf6', '#f7fafd'], stars: 0, bg: '#f8eadb' },
  dusk: { sh: computeSH(tint(0.91, 0.72, 0.575)), key: new THREE.Vector3(0.49, 0.35, 0.235), sunDir: new THREE.Vector3(-0.76, 0.42, 0.40).normalize(), sun: new THREE.Vector3(1.3, 0.62, 0.27), hero: new THREE.Vector3(0.04, 0.03, 0.02), lamp: 0.85, bulbs: 1.0, sky: ['#7f8fc0', '#ffc59a', '#f3cdbb'], stars: 0.15, bg: '#f3d6b8' },
  night: { sh: computeSH(tint(0.97, 0.785, 0.645)), key: new THREE.Vector3(0.545, 0.43, 0.33), sunDir: new THREE.Vector3(-0.70, 0.64, 0.30).normalize(), sun: new THREE.Vector3(0.02, 0.03, 0.06), hero: new THREE.Vector3(0.05, 0.055, 0.06), lamp: 1.0, bulbs: 1.0, sky: ['#1c2c66', '#4a64ad', '#8ea6dc'], stars: 1, bg: '#f7e5d2' },
};
for (const h of Object.values(HOURS)) { h.skyV = h.sky.map(c => col(c)); h.bgV = col(h.bg); }
// 仕上げの1枚。uAA=1 の時は、輪郭のギザギザをここでならす（FXAA）。細い毛と房には、描く時に4倍なめらかにするより、細かく描いてからならす方がずっと軽い
export const outFrag = /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uA; uniform float uExp, uAA;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
vec3 smoothEdge(vec2 u){ vec2 p=1./vec2(textureSize(uA,0)); vec3 m=texture(uA,u).rgb; float a=lum(texture(uA,u+p*vec2(-.5,-.5)).rgb), b=lum(texture(uA,u+p*vec2(.5,-.5)).rgb), c=lum(texture(uA,u+p*vec2(-.5,.5)).rgb), d=lum(texture(uA,u+p*vec2(.5,.5)).rgb), e=lum(m), lo=min(e,min(min(a,b),min(c,d))), hi=max(e,max(max(a,b),max(c,d)));
  if(hi-lo<max(.028,hi*.07)) return m; vec2 g=vec2((c+d)-(a+b),(a+c)-(b+d)); float k=max((a+b+c+d)*.25*.125,1./128.), r=1./(min(abs(g.x),abs(g.y))+k); g=clamp(g*r,-6.,6.)*p;
  vec3 A=.5*(texture(uA,u+g*(1./3.-.5)).rgb+texture(uA,u+g*(2./3.-.5)).rgb), B=A*.5+.25*(texture(uA,u-g*.5).rgb+texture(uA,u+g*.5).rgb); float l=lum(B); return l<lo||l>hi?A:B; }
void main(){ vec3 c=uAA>.5?smoothEdge(vUv):texture(uA,vUv).rgb; c*=c*uExp/.8;
  vec3 x=max(c-.80,0.); c=min(c,.80)+.20*(1.-exp(-x/.20));
  c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
  o=vec4(c+(h(gl_FragCoord.xy)-.5)/255.,1.); }`;
