/* 毎フレームの背景側: 画面合成・植物・ギミック */
import { HEAD, NOISE, PAL, SDF } from './common.js';

/* 画面合成: 背景＋岩 */
export const SCENE =
  HEAD +
  NOISE +
  PAL +
  SDF +
  `
in vec2 vP;out vec4 o;uniform sampler2D uBg,uMid,uFg,uVis;uniform vec2 uCam;uniform float uT;uniform vec4 uDrain;uniform vec2 uCoreP;uniform float uCoreG;
vec4 lay(sampler2D s,vec2 p){vec2 u=(p+PAD)/GRID;return texture(s,vec2(u.x,1.-u.y));}
void main(){vec2 off=uCam-vec2(640.,360.);
 vec3 c=lay(uBg,vP*.94+vec2(38.,20.)-off*.55).rgb;vec4 m=lay(uMid,vP*.97+vec2(19.,10.)-off*.28);c=c*(1.-m.a)+m.rgb;
 float d=sdRaw(vP);vec2 v=lay(uVis,vP).rg;
 /* 手前の空気: 岩のきわを少し沈めて奥行きを出す */
 c*=mix(.55,1.,smoothstep(0.,70.,d)*.6+.4*v.g);
 /* 天窓からの光柱（ゆっくり揺らぐ） */
 vec2 r=vP-uLight;float an=r.x/max(r.y+70.,8.);float ray=.62+.38*vn(vec2(an*9.+uT*.05,uT*.11))*1.4;ray*=.75+.5*vn(vec2(an*27.-uT*.08,uT*.07+5.));
 float sh=v.r*exp(-r.y/470.)*ray;c+=uSun*sh*.20*smoothstep(-2.,14.,d);
 float pu=.5+.5*sin(uT*1.6);if(uDrain.w>.5){vec2 q=vP-uDrain.xy;float gl=exp(-length(q*vec2(1.,.8)-vec2(0.,6.))/62.);c+=uGoal*gl*(.30+.12*pu+.6*uDrain.z);
  if(q.y>-2.&&q.y<230.&&abs(q.x)<uDrain.w*.5+110.){/* 岩の奥へ曲がって消える喉。濡れた壁に下からの灯が回り込む */
   vec2 sg=sdG(vP,3.);float wall_=exp(-max(d,0.)/9.);float deep=clamp(q.y/200.,0.,1.);float rk=fbm(vec2(vP.x*.05,vP.y*.035)+3.);float rib=.5+.5*sin((q.y+rk*46.)*.22);
   float z=.30+.10*pu+1.15*uDrain.z;vec3 th=uRockB*(.010+.05*rk*rk)+uGoal*z*(wall_*(.05+.13*rib)*(.25+.75*deep)+.10*pow(deep,2.)*(.4+.6*rk)+.10*exp(-max(q.y,0.)/12.));
   th+=uGoal*uDrain.z*.10*exp(-abs(q.x)/18.)*(1.-deep);th*=mix(1.,.12,smoothstep(.45,.95,deep));c=th;}}
 if(uDrain.w>.5){vec2 q=vP-uDrain.xy;if(q.y<6.){float w=uDrain.w*.5-4.+max(-q.y,0.)*.10;c+=uGoal*smoothstep(w,w*.35,abs(q.x))*exp(q.y/74.)*(.13+.05*sin(uT*1.6)+.30*uDrain.z)*(.7+.5*vn(vec2(q.x*.12,uT*.4)));}}
 vec4 f=lay(uFg,vP);if(f.a>0.){vec3 fc=f.rgb/max(f.a,.001);fc=fc*fc*4.;
  if(uDrain.w>.5){vec2 q=vP-uDrain.xy;fc+=fc*uGoal*18.*exp(-length(q)/56.)*(.34+.9*uDrain.z);}
  float gd=length(vP-uCoreP);fc+=fc*vec3(.30,1.,.12)*uCoreG*exp(-gd/66.)*3.2;
  c=mix(c,fc,f.a);}
 o=vec4(c,1.);}`;

/* 草・根・しだ */
export const PLANT_V =
  HEAD +
  PAL +
  SDF +
  `uniform vec2 uOcu;
layout(location=0) in vec4 aA;layout(location=1) in vec4 aB;uniform vec4 uView;uniform float uT;uniform sampler2D uVis;uniform vec4 uPush[3];
out vec3 vC;out vec2 vS;flat out float vK;flat out float vR;
void main(){int id=gl_VertexID;float t=float(id/2)/9.;float s=float(id&1)*2.-1.;
 vec2 b=aA.xy;float ang=aA.z,len=aA.w,wid=aB.x,k=aB.y,ph=aB.z,cur=aB.w;
 float wind=sin(uT*(.9+ph*.5)+ph*6.28+b.x*.013)*.5+sin(uT*2.3+b.x*.03+ph*9.)*.18;
 float bend=cur+wind*(k==1.?.07:.11);
 float push=0.;for(int i=0;i<3;i++){vec2 q=b+vec2(0.,k==1.?len*.6:-len*.5)-uPush[i].xy;float g=exp(-dot(q,q)/(uPush[i].z*uPush[i].z*1.7+1.));push+=g*(sign(q.x)*.9+clamp(uPush[i].w*.004,-1.2,1.2));}
 bend+=clamp(push,-1.5,1.5)*(k==1.?-1.:1.);
 vec2 p=b;float a=ang;const int N=9;float st=len/9.;vec2 dir=vec2(0.);for(int i=0;i<N;i++){dir=vec2(sin(a),-cos(a));if(float(i)<t*9.-.01)p+=dir*st;else break;a+=bend/9.*(k==1.?1.:1.6);}
 vec2 nn=vec2(-dir.y,dir.x);float w=wid*(k==0.?pow(1.-t,.8):k==1.?(1.-.75*t):1.);p+=nn*s*w;
 vec2 u=(b+vec2(0.,k==1.?14.:-10.)+PAD)/GRID;vec3 v=texture(uVis,vec2(u.x,1.-u.y)).rgb;float ll=length(uLight-b);float a2=1./(1.+pow(length(uOcu-b)/330.,2.));float at=1./(1.+pow(ll/540.,2.));
 vec3 base=k==1.?mix(uRockA,vec3(.36,.27,.17),.5)*(.6+.6*ph):uMoss*(k==2.?vec3(.75,1.,.62):vec3(1.05,1.05,.75))*(.45+.8*ph);
 vC=base*(uAmbT*(.4+.6*v.g)*.95+uSun*v.r*at*(k==1.?1.25:1.7)*(.35+.65*t)+mix(uSun,uAmbT*3.,.4)*v.b*a2*1.2*(.3+.7*t))*(k==1.?1.:.42+.75*t);
 vS=vec2(t,s);vK=k;vR=ph;gl_Position=vec4((p-uView.xy)/uView.zw*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);}`;
export const PLANT_F =
  HEAD +
  `
in vec3 vC;in vec2 vS;flat in float vK;flat in float vR;out vec4 o;
void main(){float a=1.,sh=1.;if(vK>1.5){float t=vS.x,x=abs(vS.y);float env=sin(min(t*1.15+.12,1.)*3.14159)*.95;float f=fract(t*13.-x*.9);float leaf=smoothstep(.0,.16,f)*smoothstep(1.,.62,f);a=max(smoothstep(env,env-.14,x)*leaf*step(.06,t),smoothstep(.09,.04,x)*step(t,.97));sh=.72+.5*f;}
 else{float x=abs(vS.y);a=smoothstep(1.,.55,x);sh=vK>.5?(.62+.65*(1.-x)+.08*sin(vS.x*31.+vR*20.)):(1.1-.35*vS.y);}
 if(a<.02)discard;o=vec4(vC*sh*a,a);}`;

/* ギミック（扉・石皿・格子・水車・焼け石） */
export const GADGET_V =
  HEAD +
  `
uniform vec4 uView,uRect;uniform float uRot;out vec2 vQ;out vec2 vP;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vQ=q*uRect.zw;float c=cos(uRot),s=sin(uRot);vP=uRect.xy+mat2(c,s,-s,c)*vQ;gl_Position=vec4((vP-uView.xy)/uView.zw*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);}`;
export const GADGET_F =
  HEAD +
  NOISE +
  PAL +
  SDF +
  `
in vec2 vQ;in vec2 vP;out vec4 o;uniform int uKind;uniform vec4 uA;uniform vec4 uRect;uniform float uT,uRot;uniform sampler2D uVis;
float box(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,c=b-a;return length(q-c*clamp(dot(q,c)/dot(c,c),0.,1.));}
float H(vec2 q,out float d,out float em,out vec3 alb,out float met){em=0.;met=0.;float h=0.;alb=mix(uRockA,uRockB,.6)*1.5;
 if(uKind==0){/* 石扉 */vec2 b=uRect.zw-6.;d=box(q,b,4.);float grain=fbm(vP*.09)*.0+fbm(q*.10+3.)*1.6;h=min(-d,5.)*.62+grain;
  float m=box(q,b-vec2(5.,7.),3.);h-=1.6*smoothstep(1.4,0.,abs(m));
  bool tall=b.y>b.x;vec2 c=tall?vec2(0.,clamp(q.y,-b.y+26.,b.y-26.)):vec2(0.);float per=34.;vec2 z=vec2(q.x,tall?mod(q.y+per*.5,per)-per*.5:q.y);if(tall&&abs(q.y)>b.y-16.)z=vec2(99.);
  float rr=length(z),an=atan(z.y,z.x);float sp=abs(fract(rr*.21-an*.159155)-.5);float cut=smoothstep(.17,.07,sp)*smoothstep(min(b.x,16.)-6.,min(b.x,16.)-8.,rr);h-=cut*1.7;em=cut*uA.x;}
 else if(uKind==1){/* 石皿 */vec2 b=vec2(uRect.z-10.,7.);vec2 z=q-vec2(0.,-2.);d=box(z,b,5.);float lip=smoothstep(-6.5,-2.,z.y);h=min(-d,5.)*.75+fbm(q*.13)*1.3;h-=1.2*smoothstep(1.,0.,abs(z.y+1.5));
  float n=uA.y,w=(b.x-12.)*2./n,ix=floor((z.x+(b.x-12.))/w);vec2 c=vec2(-(b.x-12.)+(ix+.5)*w,1.9);float dd=length((z-c)*vec2(1.,1.))-2.5;if(ix>=0.&&ix<n){h-=1.4*smoothstep(1.,-.6,dd);em=smoothstep(.7,-.5,dd)*(.10+.9*smoothstep(ix/n+.001,(ix+1.)/n,uA.x+.02));}em+=.10*smoothstep(1.4,0.,abs(z.y+6.));
  float st=box(q-vec2(0.,12.),vec2(b.x*.55,7.),2.);if(st<d){d=min(d,st);h=min(-st,3.)*.7+fbm(q*.15)*1.4;alb*=.86;}}
 else if(uKind==6){/* 扉のすべる溝 */vec2 b=uRect.zw-3.;d=box(q,b,3.);alb=mix(uRockA,uRockB,.7)*.8;h=-min(-d,4.)*.9+fbm(vP*.12)*1.2;if(abs(abs(q.x)-b.x*.55)<1.3)h-=1.6;}
 else if(uKind==2){/* 格子（青銅） */vec2 b=uRect.zw-4.;bool hor=b.x>b.y;vec2 z=hor?q:q.yx;vec2 bb=hor?b:b.yx;alb=vec3(.20,.165,.085);met=1.;
  float per=bb.x*2./floor(bb.x*2./12.5);float x=mod(z.x+bb.x,per)-per*.5;float bar=length(vec2(x,z.y*.55))-3.1;float rail=min(box(vec2(abs(z.x)-bb.x+1.5,z.y),vec2(3.5,bb.y+1.),2.),1e3);float cap=box(vec2(z.x,abs(z.y)-bb.y+.7),vec2(bb.x,1.35),1.);
  bar=max(bar,abs(z.y)-bb.y);d=min(bar,min(rail,cap));h=min(-d,3.2)*1.15+fbm(q*.25)*.7;alb=mix(alb,vec3(.09,.24,.19),smoothstep(.45,.7,fbm(q*.09+9.))*.75);em=uA.x*smoothstep(-1.,-2.6,d)*.5;}
 else if(uKind==3){/* 水車 */float R=uA.x,n=uA.y;float r=length(q),a=atan(q.y,q.x);float st=6.28318/n;float k=floor(a/st+.5);vec2 z=mat2(cos(k*st),-sin(k*st),sin(k*st),cos(k*st))*q;
  alb=vec3(.235,.135,.065);float bl=box(z-vec2(R*.56,0.),vec2(R*.47,3.7),1.6);float cup=box(z-vec2(R-3.,0.),vec2(4.6,7.5),2.5);float ring=abs(r-R*.60)-3.2;float hub=r-14.;
  d=min(min(bl,cup),min(ring,hub));h=min(-min(bl,cup),3.)*.9;if(ring<min(bl,cup)){h=min(-ring,3.)*.7;alb*=.8;}h+=fbm(vec2(z.x*.05,z.y*.5)+k*3.)*2.;
  float bolt=length(vec2(r-R*.60,(a-k*st)*r))-1.9;if(bolt<0.){met=1.;alb=vec3(.3,.23,.12);h+=1.2;}
  if(hub<0.){h=sqrt(max(0.,196.-r*r))*.4+2.;alb=vec3(.28,.2,.10);met=1.;float rg=abs(r-9.)-1.1;h-=smoothstep(1.,0.,rg)*1.;em=smoothstep(.8,-.4,rg)*step((a+3.14159)/6.28318,uA.z+.001);}}
 else if(uKind==5){/* ゴールの器の縁 */float W=uA.x;alb=vec3(.42,.27,.09);met=1.;vec2 z=vec2(abs(q.x)-W*.5-5.,q.y);float lip=box(z,vec2(8.5,5.),4.);d=lip;h=min(-lip,4.)*1.1;h-=smoothstep(.9,0.,abs(z.y-1.))*1.1;h+=fbm(q*.2)*.6;alb=mix(alb,vec3(.09,.24,.19),smoothstep(.5,.75,fbm(q*.07+2.))*.55);em=uA.y*.12;}
 return h;}
void main(){vec2 q=vQ;
 if(uKind==4){/* 焼け石 */float d=sdRaw(vP);float dep=-d;float n=fbm(vP*.05);float en=fbm(vP*vec2(.035,.05)+7.);float fx=smoothstep(-6.,64.,uRect.z-abs(q.x)+(en-.5)*70.);vec2 v=voro(vP*vec2(.040,.058)+n*1.1);float reach=8.+46.*fx*(.45+en);
  float cr=smoothstep(.12*(.4+fx),.0,v.y);float heat=uA.x;float fall=exp(-max(dep,0.)/ (reach*.42));
  float fl=.75+.25*sin(uT*1.3+n*14.)+.12*sin(uT*4.1+vP.x*.05);float a=fx*smoothstep(-2.,2.,dep)*smoothstep(reach*1.7,reach*.5,dep);
  vec3 c=vec3(2.6,.42,.045)*(cr*1.5*fall+.10*fall+.75*exp(-max(dep,0.)/4.5))*fl*heat*heat;c+=vec3(3.,1.5,.4)*pow(cr,4.)*heat*heat*fall;vec3 char_=vec3(.016,.013,.013)*(.6+2.2*n)*(1.-.5*smoothstep(.0,.2,v.y)*0.);
  float ax=smoothstep(0.,110.,uRect.z-abs(q.x));float wis=fbm3(vec2(vP.x*.03,vP.y*.025+uT*.7));vec3 air=vec3(1.5,.24,.03)*ax*heat*heat*exp(-max(d,0.)/17.)*(.12+.55*wis)*fl*step(0.,d);
  o=dep>0.?vec4(c*a+char_*a*.9,a*.9):vec4(air,0.);return;}
 float d,em,met;vec3 alb;float h=H(q,d,em,alb,met);float a=smoothstep(.8,-.8,d);if(a<=0.){discard;}
 float dd,ee,mm;vec3 aa;float hx=H(q+vec2(.9,0.),dd,ee,aa,mm),hy=H(q+vec2(0.,.9),dd,ee,aa,mm);
 vec2 g=vec2(h-hx,h-hy)/.9;float c0=cos(uRot),s0=sin(uRot);g=mat2(c0,s0,-s0,c0)*g;vec3 n=normalize(vec3(g,.85));
 vec2 u=(vP+PAD)/GRID;vec2 v=texture(uVis,vec2(u.x,1.-u.y)).rg;vec2 tl=uLight-vP;float ll=length(tl);vec3 L=normalize(vec3(tl/ll,.55));float at=1./(1.+pow(ll/560.,2.));
 float dif=clamp(dot(n,L),0.,1.);vec3 c=alb*(uAmbT*(.45+.7*clamp(-n.y*.5+.5,0.,1.))*(.45+.7*v.g)+uAmbB*.35*clamp(n.y*.5+.5,0.,1.)+uSun*dif*(v.r*.9+.10)*at*2.7);
 vec3 R=reflect(vec3(0.,0.,-1.),n);float sp=pow(clamp(dot(R,L),0.,1.),met>.5?22.:12.);c+=(met>.5?alb*4.:vec3(.25))*uSun*sp*(v.r*.9+.12)*at*1.2;c+=met*alb*uAmbT*pow(clamp(-R.y,0.,1.),2.)*1.6;
 c*=.55+.45*smoothstep(0.,-3.,d);if(uKind==6){c*=.6;a*=.8*smoothstep(1.,-7.,sdRaw(vP));}
 c+=uGoal*em*1.7;o=vec4(c*a,a);}`;
