/* ステージに入るときに一度だけ焼くもの: 光の届き具合・遠景・中景・近景の岩 */
import { HEAD, NOISE, BED, PAL, SDF } from './common.js';

/* 光の届き具合（天窓からのソフトシャドウ）を焼く */
export const BAKE_VIS =
  HEAD +
  SDF +
  NOISE +
  `
uniform vec2 uLight,uOcu;uniform float uOs;in vec2 vP;out vec4 o;
float trace(vec2 p,vec2 l){vec2 d=l-p;float L=length(d);d/=L;float t=4.,r=1.;for(int i=0;i<56;i++){if(t>=L)break;float s=sdRaw(p+d*t);r=min(r,.5+.5*s/(t*.055+2.));if(r<=0.)break;t+=clamp(s,3.,34.);}return smoothstep(0.,1.,clamp(r,0.,1.));}
void main(){vec2 p=vP;float d=sdRaw(p);vec2 g=sdG(p,3.);if(d<3.)p+=normalize(g+1e-5)*(3.5-d);
 float v=0.;for(int i=0;i<5;i++)v+=trace(p,uLight+vec2((float(i)-2.)*15.,0.));v/=5.;
 float ao=0.;for(int i=0;i<10;i++){float a=float(i)*.628+h21(vP)*.6;vec2 e=vec2(cos(a),sin(a));for(int k=1;k<=3;k++){float r=float(k)*22.;ao+=clamp(sdRaw(p+e*r)/r,0.,1.);}}
 float v2=0.;for(int i=0;i<3;i++)v2+=trace(p,uOcu+vec2((float(i)-1.)*60.,60.));o=vec4(v,ao/30.,v2/3.*min(1.,.25+.75*uOs),1.);}`;

/* 遠景: セノーテの奥壁、天窓、根、水面 */
export const BAKE_BG =
  HEAD +
  NOISE +
  PAL +
  BED +
  `
in vec2 vP;out vec4 o;uniform vec2 uOcu;uniform float uHorizon,uMood;uniform vec4 uBgP;
vec3 wall(vec2 p,out float hgt){
 vec2 c=(p-vec2(640.,300.))/vec2(760.,430.);vec2 q=vec2(p.x,p.y-(c.x*c.x)*(p.y-330.)*.34);float id;float b=bed(q*vec2(.62,.74)+vec2(uSeed*90.,0.),id);
 float st=fbm(vec2(p.x*.0030+uSeed,q.y*.0085));float blot=fbm(q*vec2(.0085,.0068)+uSeed*3.);
 float dn=vn(vec2(p.x*.018+uSeed,2.));float drape=smoothstep(.50,.82,fbm(vec2(p.x*.046+uSeed*3.,q.y*.0050)))*smoothstep(.3,.65,dn);
 float pit=smoothstep(.55,.72,fbm(q*vec2(.015,.021)+3.+uSeed));float g=fbm(q*.075);
 hgt=b*.86+drape*.60-pit*.85+g*.30;
 vec3 pale=uRockA*vec3(1.45,1.42,1.35)+.02,damp=mix(uRockB,uFogB*1.6,.42);
 vec3 a=mix(damp,pale,smoothstep(.36,.64,blot*.62+st*.38+(b-.9)*.12));
 a=mix(a,uMoss*.55,smoothstep(.50,.70,fbm(p*.0085+20.+uSeed))*.55);a=mix(a,damp*.8,drape*.55);
 a*=.42+.42*b+.26*g;a*=1.-.80*pit;return a;}
void main(){vec2 p=vP;float hz=uHorizon;bool wet=p.y>hz;float dep=(p.y-hz);vec2 q=p;
 if(wet){float k=dep/220.;q.y=hz-dep*1.5;q.x+=(vn(vec2(p.x*.02,p.y*.16+uSeed))-.5)*(10.+dep*.35)+(vn(vec2(p.x*.006,p.y*.35))-.5)*16.;}
 float h,h1,h2;vec3 a=wall(q,h);vec2 e=vec2(2.2,0.);wall(q+e,h1);wall(q+e.yx,h2);
 vec3 n=normalize(vec3((h-h1)*7.5,(h-h2)*7.5,1.));
 vec2 toO=uOcu-q;float lo=length(toO*vec2(1.,1.15));vec3 L=normalize(vec3(toO/ max(lo,1.),.42));
 float dif=clamp(dot(n,L),0.,1.);float os=uBgP.x;float fall=1./(1.+pow(lo/(70.+145.*os),2.1));
 vec3 c=a*(uAmbT*.55*(1.15-clamp(q.y/760.,0.,1.))+uAmbB*.42*clamp(q.y/560.,0.,1.));
 c+=a*uSun*dif*fall*2.1;
 /* 天窓: 天井にあいた不規則な穴。縁に葉と逆光の岩、奥に空 */
 vec2 oq=(q-uOcu)/(vec2(112.,50.)*os);float oa=atan(oq.y,oq.x);float jag=(fbm(vec2(oa*1.7+uSeed*5.,length(oq)*.8))-.5)*.75+(fbm(q*.045+uSeed)-.5)*.34;float on=length(oq)+jag;
 float hole=smoothstep(1.03,.97,on);float thick=smoothstep(1.50,1.0,on)*(1.-hole);float lipn=fbm(q*vec2(.05,.09)+uSeed);
 c=mix(c,(uRockA*1.2+.02)*uSun*(1.1+2.0*lipn)*(.55+.9*smoothstep(-.2,.9,oq.y)),thick*(.18+.5*smoothstep(.35,.7,lipn)));
 vec3 sky=mix(vec3(1.05,1.55,1.75),uSun*2.5,smoothstep(-.9,.7,oq.y+.5*oq.x));float lf=fbm(q*vec2(.085,.10)+uSeed*2.);float edge=smoothstep(.40,.98,on);
 sky=mix(sky,vec3(.34,.72,.12)*uSun*(.9+1.4*lf),smoothstep(.50,.60,lf+edge*.30-.12)*smoothstep(.3,.75,on)*.85);sky=mix(sky,uMoss*.35,smoothstep(.60,.68,lf+edge*.22-.04)*smoothstep(.55,.9,on)*.8);
 c=mix(c,sky*1.15,hole);
 /* 光の筋 */
 vec2 r=q-uOcu;float an=r.x/max(r.y+70.,1.);float beam=smoothstep(.64,.05,abs(an-.06))*smoothstep(-20.,60.,r.y)*exp(-max(r.y,0.)/620.)*min(os*1.15,1.)*1.55;
 float ray=.55+.45*vn(vec2(an*15.+uSeed*9.,1.));ray*=.7+.3*vn(vec2(an*41.,4.));c+=uSun*beam*ray*.24;
  c+=uSun*.20*exp(-lo/(20.+120.*os));
 /* 天窓から垂れる根の束（セノーテの目印） */
 if(uBgP.y>0.){float ry=q.y-uOcu.y+(26.-20.*vn(vec2(q.x*.06,uSeed)))*os;float wb=(vn(vec2(q.y*.016,uSeed*3.))-.5)*16.+(vn(vec2(q.y*.05,uSeed))-.5)*5.;float rx=q.x-uOcu.x-14.+wb*smoothstep(0.,120.,ry);float cover=0.,shd=0.;
  for(int i=0;i<3;i++){float pw=5.5+2.*float(i);float xx=rx+float(i)*2.7+(vn(vec2(q.y*.022+float(i)*7.,floor(rx/pw)))-.5)*3.;float k=floor(xx/pw);float f=fract(xx/pw)-.5;float h=h21(vec2(k,float(i)+uSeed));float prof=exp(-pow(k*pw/(42.*os+8.),2.));float len=(60.+250.*h*prof)*uBgP.y*step(.12,prof);float wd=(.30-.12*clamp(ry/max(len,1.),0.,1.))*step(ry,len)*step(0.,ry);float m=smoothstep(wd,wd-.12,abs(f));if(m>cover){cover=m;shd=.45+.75*smoothstep(-.3,.25,f)+.25*(vn(vec2(q.y*.2,k))-.5);}}
  vec3 rc=mix(uRockA*1.3+.05,vec3(.62,.50,.33),.5)*(uSun*(1.7*exp(-max(ry,0.)/(190.*os+30.))+.22)+uAmbT*.7)*shd;rc=mix(rc,uRockB*.35+vec3(.05,.045,.02),hole*.88);c=mix(c,rc,cover*smoothstep(-4.,10.,ry+10.*vn(vec2(q.x*.2,1.)))*.96);}
 /* 底から立ちのぼる光（最下層） */
 if(uBgP.z>0.){float up=exp(-max(hz-q.y,0.)/210.);c+=a*uBgP.z*vec3(.95,1.9,1.15)*up*(.55+.9*clamp(n.y*.8+.4,0.,1.));c+=uBgP.z*vec3(.10,.26,.17)*up*up;}
 /* かすみ */
 float fogk=.36+.20*fbm3(q*.004+uSeed);vec3 fg=mix(uFog,uFogB,clamp(q.y/620.,0.,1.));c=mix(c,fg,fogk*(1.-hole*.8));
 if(wet){float dp=clamp(dep/170.,0.,1.);vec3 deep=mix(uFogB*1.5,uFogB*.55,dp);float fr=mix(.62,.16,dp);
  c=mix(deep,c,fr);float gl=vn(vec2(p.x*.045,p.y*.75+uSeed));float path=exp(-pow((p.x-uOcu.x-14.)/ (70.+dep*.7),2.));
  c+=uSun*path*smoothstep(.62,.9,gl)*.55*exp(-dep/120.);c+=uFogB*vec3(.6,1.25,1.3)*exp(-pow((p.x-uOcu.x-14.)/210.,2.))*.9*smoothstep(0.,40.,dep)*os;c+=uBgP.z*vec3(.42,1.15,.62)*(.35+.65*smoothstep(0.,150.,dep))*(.75+.5*vn(vec2(p.x*.02,p.y*.12)));
 }
 c+=uFog*.5*exp(-abs(dep)/9.);
 o=vec4(max(c,0.),1.);}`;

/* 中景: 霞んだ石柱と鍾乳石のシルエット */
export const BAKE_MID =
  HEAD +
  NOISE +
  PAL +
  BED +
  `
in vec2 vP;out vec4 o;uniform vec2 uOcu;
float curtain(float x,float s,float f){float c=0.;for(int i=-1;i<=1;i++){float k=floor(x*f)+float(i);float r=h21(vec2(k,s));float cx=(k+.25+.5*h21(vec2(k,s+3.)))/f;float w=(.30+.55*r)/f;float u=abs(x-cx)/w;c=max(c,(.15+.85*r*r)*pow(max(1.-u,0.),2.1));}return c;}
void main(){vec2 p=vP;float w=(fbm(p*.02+uSeed)-.5)*22.;float op=smoothstep(70.,210.,abs(p.x-uOcu.x));
 float grp=smoothstep(.34,.66,vn(vec2(p.x*.0058+uSeed*2.,4.)));float x=p.x+(vn(vec2(p.y*.045,uSeed))-.5)*7.;
 float top=(58.+88.*fbm3(vec2(p.x*.0032+uSeed*2.,2.)))*(.35+.65*op)+(.06+.94*op)*(grp*(178.*curtain(x,uSeed+1.,.0125)+120.*curtain(x,uSeed+5.,.030))+44.*curtain(x,uSeed+9.,.075));
 /* 水ぎわの崩れた岩棚: 平たい上面と欠けた角 */
 float bx=p.x*.0062+uSeed*5.;float bk=floor(bx),bf=fract(bx);float bh=mix(h21(vec2(bk,9.)),h21(vec2(bk+1.,9.)),smoothstep(.12,.88,bf+(vn(vec2(p.x*.022,5.))-.5)*.5));float rub=vn(vec2(p.x*.045,7.+uSeed));bh=smoothstep(.35,1.,bh);
 float bot=600.-74.*bh-30.*rub*rub-7.*vn(vec2(p.x*.17,3.));
 float dt=top-p.y,db=p.y-bot;float d=max(dt,db)+w*.16;
 float a=smoothstep(-.9,.9,d);if(a<=0.){o=vec4(0.);return;}
 bool up_=db>dt;float e=1.5;float id;
 float gx=0.,gy=1.;float n;if(up_){n=bed(p*1.1,id);gx=n-bed((p+vec2(e,0.))*1.1,id);gy=n-bed((p+vec2(0.,e))*1.1,id);}else{n=.35+.8*fbm(vec2(x*.13,p.y*.010)+uSeed);gx=n-(.35+.8*fbm(vec2((x+e)*.13,p.y*.010)+uSeed));gy=0.;}
 vec2 t=uOcu-p;float lo=length(t);vec3 L=normalize(vec3(t/max(lo,1.),.45));vec3 nn=normalize(vec3(vec2(gx,gy)*6.5,1.));float dif=clamp(dot(nn,L),0.,1.);
 vec3 al=mix(uRockA*1.2,uRockB,smoothstep(.4,.7,fbm3(p*.012+uSeed)))*(.30+.62*n);if(up_)al=mix(al,uMoss*.6,smoothstep(26.,2.,db)*smoothstep(.35,.6,fbm3(p*.03)));
 float fall=1./(1.+pow(lo/290.,2.));float edge=exp(-max(d,0.)/5.5);
 vec3 c=al*(uAmbT*.62+uAmbB*.34)+al*uSun*fall*(dif*1.35+edge*1.5);
 if(up_)c*=mix(.42,1.,smoothstep(612.,570.,p.y));
 c=mix(c,mix(uFog,uFogB,clamp(p.y/620.,0.,1.))*.60,.34);
 o=vec4(c*a,a);}`;

/* 近景の岩。断面は暗く、光の当たる縁と苔で足場を読ませる */
export const BAKE_FG =
  HEAD +
  SDF +
  NOISE +
  PAL +
  BED +
  `
uniform sampler2D uVis;uniform vec4 uStal[40];uniform int uNStal;uniform vec2 uOcu;in vec2 vP;out vec4 o;
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float shape(vec2 p){float d=sdRaw(p);
 for(int i=0;i<uNStal;i++){vec4 s=uStal[i];float t=clamp((p.y-s.y)/s.w,0.,1.);if(p.y<s.y-26.||p.y>s.y+s.w+10.||abs(p.x-s.x)>s.z*2.6)continue;float wob=(vn(vec2(p.y*.07+s.x,s.x))-.5)*s.z*.5;float r=s.z*(pow(1.-t,1.25)*.92+.05)*(1.+.13*sin(p.y*.42+s.x));float k=abs(p.x-s.x-wob)-r;k=max(k,max(s.y-22.-p.y,p.y-s.y-s.w));d=smin(d,k,9.);}
 return d;}
float relief(vec2 p,float d){float id;return bed(p,id)*1.02+.26*fbm(p*vec2(.12,.16));}
void main(){vec2 p=vP;float base=shape(p);
 vec2 g=normalize(vec2(shape(p+vec2(4.,0.))-shape(p-vec2(4.,0.)),shape(p+vec2(0.,4.))-shape(p-vec2(0.,4.)))+1e-5);
 float up=smoothstep(.35,.85,-g.y),down=smoothstep(.3,.9,g.y);
 float rough=(fbm(p*.075+uSeed)-.5)*5.2*(1.-up*.72);
 float d=base+rough;
 float mossN=fbm3(p*vec2(.017,.02)+uSeed*7.);float mossy=up*smoothstep(.36,.56,mossN+.14);
 float blades=(vn(vec2(p.x*.62,uSeed))*.6+vn(vec2(p.x*.27,p.y*.1))*.9)*5.*mossy;float dm=d-blades*.85;
 float cov=smoothstep(.8,-.8,min(d,dm));if(cov<=0.){o=vec4(0.);return;}
 float dep=max(-d,0.);
 float r0=relief(p,d);vec2 e=vec2(1.3,0.);float rx=relief(p+e,d),ry=relief(p+e.yx,d);
 float bev=exp(-dep/9.)*1.15+exp(-dep/30.)*.38;
 vec3 n=normalize(vec3((r0-rx)*8.5+g.x*bev,(r0-ry)*8.5+g.y*bev,.82));
 vec2 qs=p+g*(max(-base,0.)+5.);vec3 vis=texture(uVis,(qs+PAD)/GRID*vec2(1.,-1.)+vec2(0.,1.)).rgb*vec3(1.);
 vec2 tl=uLight-p;float ll=length(tl);vec3 L=normalize(vec3(tl/ll,.36));
 float at=1./(1.+pow(ll/540.,2.));float pen=exp(-dep/17.);
 float dif=clamp(dot(n,L),0.,1.);
 float y2=p.y+(fbm3(p*.012+uSeed)-.5)*46.;float lay=fbm(vec2(p.x*.004+uSeed,y2*.028));
 vec3 alb=mix(uRockA,uRockB,smoothstep(.32,.68,lay));alb*=.62+.75*r0;alb=mix(alb,alb*vec3(.75,.95,.72),smoothstep(.5,.75,fbm3(p*.02+31.)));
 float inner=mix(.17,1.,exp(-dep/36.));inner=max(inner,.055+.06*r0);
 vec3 c=alb*(uAmbT*(.30+.70*clamp(-n.y*.5+.5,0.,1.))*(.35+.8*vis.g)*.75+uAmbB*clamp(n.y*.5+.5,0.,1.)*.42)*inner;
 c+=alb*uSun*dif*vis.r*at*pen*3.3;
 vec2 to=uOcu-p;float lo=length(to);float ao2=1./(1.+pow(lo/330.,2.));vec3 Lo=normalize(vec3(to/lo,.16));float d2=clamp(dot(n,Lo),0.,1.);float rm=exp(-dep/13.);vec3 sk=mix(uSun,uAmbT*3.,.45);c+=alb*sk*d2*vis.b*ao2*(rm*3.0+pen*.7);
 /* 濡れた照り返し */
 float sp=pow(clamp(dot(reflect(-L,n),vec3(0.,0.,1.)),0.,1.),26.);c+=uSun*sp*vis.r*at*pen*.34*smoothstep(.35,.7,fbm3(p*.03));
 /* 苔 */
 float md=smoothstep(11.+7.*mossN,1.5,-dm)*mossy;float tuft=.45+.9*vn(vec2(p.x*.55,p.y*.42))*vn(p*.21+4.);
 vec3 mc=uMoss*tuft*(uAmbT*.9*(.4+.7*vis.g)+uAmbB*.25+(uSun*vis.r*at*1.75+sk*vis.b*ao2*1.1)*(.45+.55*smoothstep(8.,0.,-dm)));
 c=mix(c,mc,md*.94);
 /* 天井ぎわの滲み出し */
 float seep=down*smoothstep(.5,.72,fbm(vec2(p.x*.06,p.y*.012)+uSeed))*exp(-dep/16.);c+=uMoss*uAmbT*seep*.16;
 c+=uGoal*0.;
 c*=1.+.10*(vn(p*1.7)-.5);
 o=vec4(sqrt(clamp(c,0.,4.)*.25)*cov,cov);}`;
