/* ぬるり — シェーダー集（WebGL2）。色はすべてリニアで計算し、最後にトーンマップする。 */
(function (root) {
  'use strict';
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;
  const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h22(vec2 p){float n=h21(p);return vec2(n,h21(p+n*17.3+3.1));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(.8,.6,-.6,.8);for(int i=0;i<5;i++){s+=a*vn(p);p=m*p*2.03+11.7;a*=.5;}return s;}
float fbm3(vec2 p){float a=.5,s=0.;mat2 m=mat2(.8,.6,-.6,.8);for(int i=0;i<3;i++){s+=a*vn(p);p=m*p*2.03+11.7;a*=.5;}return s;}
vec2 voro(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=h22(i+g);float d=length(g+o-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return vec2(a,b-a);}
`;
  const BED = `
float bed(vec2 p,out float id){
 /* 大きな棚（まばら・不均一）＋塊の起伏＋ところどころで途切れる層理 */
 float w=(fbm3(p*vec2(.0042,.008)+uSeed)-.5)*110.;float Y=(p.y+w)*.0125+.55*vn(vec2(p.y*.006+uSeed,3.));float K=floor(Y),F=fract(Y);float has=smoothstep(.30,.62,vn(vec2(p.x*.0052+K*7.3,K*3.1+uSeed)));id=h21(vec2(K+uSeed,2.));
 float shelf=mix(.5,smoothstep(0.,.07,F)*(1.-.75*pow(F,1.5)),has);
 float y=(p.y+w*.7)*.046+.5*sin(p.y*.021+uSeed)+(fbm3(p*vec2(.013,.02)+8.)-.5)*1.3;float k=floor(y),f=fract(y);float brk=smoothstep(.50,.78,vn(vec2(p.x*.012+k*5.7,k*1.9))+.12*h21(vec2(k,9.)));float seam=1.-brk*(1.-smoothstep(0.,.16,f)*smoothstep(1.,.90,f));
 float lump=fbm(p*vec2(.013,.019)+uSeed*2.);float grit=fbm(p*vec2(.052,.066)+uSeed);float pit=smoothstep(.57,.76,fbm3(p*vec2(.036,.050)+9.+uSeed));
 return shelf*.46+(seam-1.)*.26+lump*.78+grit*.40-pit*.42;}
`;
  const PAL = `
uniform vec3 uSun,uAmbT,uAmbB,uRockA,uRockB,uMoss,uFog,uFogB,uGoal;uniform vec2 uLight;uniform float uSeed;
`;
  const SDF = `
uniform sampler2D uSdf;
const vec2 PAD=vec2(40.,80.),GRID=vec2(1360.,880.);
float sdRaw(vec2 p){vec2 u=(p+PAD)/GRID;vec2 c=clamp(u,vec2(.002),vec2(.998));return texture(uSdf,c).r-length((u-c)*GRID)*.6;}
vec2 sdG(vec2 p,float e){return vec2(sdRaw(p+vec2(e,0))-sdRaw(p-vec2(e,0)),sdRaw(p+vec2(0,e))-sdRaw(p-vec2(0,e)))/(2.*e);}
`;
  const FS_VERT =
    HEAD +
    `
uniform vec4 uView;out vec2 vP;out vec2 vUv;
void main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=q;vP=uView.xy+vec2(q.x,1.-q.y)*uView.zw;gl_Position=vec4(q*2.-1.,0,1);}`;

  /* 光の届き具合（天窓からのソフトシャドウ）を焼く */
  const BAKE_VIS =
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
  const BAKE_BG =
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
  const BAKE_MID =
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
  const BAKE_FG =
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

  /* 画面合成: 背景＋岩 */
  const SCENE =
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
  const PLANT_V =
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
  const PLANT_F =
    HEAD +
    `
in vec3 vC;in vec2 vS;flat in float vK;flat in float vR;out vec4 o;
void main(){float a=1.,sh=1.;if(vK>1.5){float t=vS.x,x=abs(vS.y);float env=sin(min(t*1.15+.12,1.)*3.14159)*.95;float f=fract(t*13.-x*.9);float leaf=smoothstep(.0,.16,f)*smoothstep(1.,.62,f);a=max(smoothstep(env,env-.14,x)*leaf*step(.06,t),smoothstep(.09,.04,x)*step(t,.97));sh=.72+.5*f;}
 else{float x=abs(vS.y);a=smoothstep(1.,.55,x);sh=vK>.5?(.62+.65*(1.-x)+.08*sin(vS.x*31.+vR*20.)):(1.1-.35*vS.y);}
 if(a<.02)discard;o=vec4(vC*sh*a,a);}`;

  /* ギミック（扉・石皿・格子・水車・焼け石） */
  const GADGET_V =
    HEAD +
    `
uniform vec4 uView,uRect;uniform float uRot;out vec2 vQ;out vec2 vP;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vQ=q*uRect.zw;float c=cos(uRot),s=sin(uRot);vP=uRect.xy+mat2(c,s,-s,c)*vQ;gl_Position=vec4((vP-uView.xy)/uView.zw*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);}`;
  const GADGET_F =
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

  /* 流体: 粒子 → 場 */
  const SPLAT_V =
    HEAD +
    `
layout(location=0) in vec4 aP;layout(location=1) in float aT;uniform vec4 uView;uniform float uPx,uR;out vec4 vW;flat out vec4 vE;flat out vec2 vV;
void main(){float sp=length(aP.zw);int t=int(aT+.5);float k=t==1?clamp((sp-150.)*.0026,0.,1.7):clamp((sp-260.)*.0008,0.,.4);vec2 d=sp>1.?aP.zw/sp:vec2(1.,0.);vE=vec4(d,1./(1.+k),1.+k*(t==1?.55:.38));
 gl_Position=vec4((aP.xy-uView.xy)/uView.zw*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);gl_PointSize=uR*2.*(1.+k)*uPx;vV=t==1?aP.zw*.002:vec2(0.);
 vW=t==1?vec4(0.,1.,0.,clamp(max(aP.w,0.)*.0023+abs(aP.z)*.0005,0.,1.)):t==2?vec4(1.,0.,1.,0.):vec4(1.,0.,0.,0.);}`;
  const SPLAT_F =
    HEAD +
    `in vec4 vW;flat in vec4 vE;flat in vec2 vV;layout(location=0) out vec4 o;layout(location=1) out vec4 o1;void main(){vec2 q=(gl_PointCoord*2.-1.)/vE.z;vec2 z=vec2(dot(q,vE.xy)*vE.z,dot(q,vec2(-vE.y,vE.x))*vE.w);float r=dot(z,z);if(r>1.)discard;float w=(1.-r);o=vW*w*w;o1=vec4(vV*w*w,0.,0.);}`;
  const BLUR =
    HEAD +
    `
uniform sampler2D uTex;uniform vec2 uDir;in vec2 vUv;out vec4 o;
void main(){vec4 s=texture(uTex,vUv)*.1964;float w[4]=float[](.1747,.1210,.0655,.0406);for(int i=0;i<4;i++){vec2 d=uDir*(float(i)+1.);s+=(texture(uTex,vUv+d)+texture(uTex,vUv-d))*w[i];}o=s;}`;
  const MASK =
    HEAD +
    `
uniform sampler2D uTex;in vec2 vUv;out vec4 o;void main(){vec4 f=texture(uTex,vUv);float s=smoothstep(.45,1.15,f.r),w=smoothstep(.40,1.1,f.g);o=vec4(s,w,s*clamp(f.b/max(f.r,.001),0.,1.),clamp(f.a/max(f.g,.001),0.,1.)*w);}`;

  /* 流体の見た目: 屈折・吸収・透過光・照り */
  const FLUID =
    HEAD +
    NOISE +
    PAL +
    SDF +
    `
in vec2 vP;in vec2 vUv;out vec4 o;
uniform sampler2D uScene,uField,uVel,uB1,uB2,uVis;uniform vec4 uView;uniform float uT,uMelt;uniform vec2 uPxl;uniform vec3 uCore;
uniform vec4 uFace[8];uniform vec4 uFace2[8];uniform int uNF;uniform vec4 uAim[24];uniform int uNAim;
vec2 w2u(vec2 p){vec2 u=(p-uView.xy)/uView.zw;return vec2(u.x,1.-u.y);}
vec4 F(vec2 u){return texture(uField,u);}
float dome(float b){float t=b-.5;float s=.5*(t+sqrt(t*t+.012))-.012;float e=clamp(1.-2.*s,0.,1.);return sqrt(max(1.-e*e,0.)+.0004);}
float hS(vec2 u){float f=texture(uField,u).r;float b1=texture(uB1,u).r,b2=texture(uB2,u).r;float thin=smoothstep(.10,.62,b2);return (.16+.14*thin)*dome(smoothstep(.45,3.4,f)*.5+.5)+.44*dome(b1)+.60*dome(b2*1.05);}
float hW(vec2 u){float f=texture(uField,u).g;return .5*dome(smoothstep(.4,3.4,f)*.5+.5)+.5*dome(texture(uB1,u).g);}
float ell(vec2 p,vec2 r){float k=length(p/r);return (k-1.)*min(r.x,r.y);}
float caust(vec2 p){vec2 q=p*.034+(vec2(vn(p*.03+uT*.2),vn(p*.03+7.-uT*.2))-.5)*1.1;float a=voro(q+vec2(uT*.22,uT*.13)).y,b=voro(q*1.37-vec2(uT*.17,-uT*.2)+4.).y;float m=fbm3(p*.012+uT*.05);return pow(1.-clamp(min(a,b)*1.35,0.,1.),4.)*smoothstep(.38,.72,m);}
void main(){vec2 u=vUv;vec4 f=F(u);vec3 bg=texture(uScene,u).rgb;float d=sdRaw(vP);
 vec4 b1=texture(uB1,u),b2=texture(uB2,u);vec2 vv=(vP+PAD)/GRID;vec2 vis=texture(uVis,vec2(vv.x,1.-vv.y)).rg;
 vec2 tl=uLight-vP;float ll=length(tl);vec2 ld=tl/ll;float at=1./(1.+pow(ll/560.,2.));vec3 sun=uSun*(vis.r*at+.06);
 float clipT=smoothstep(-2.2,.6,d);
 float aS=smoothstep(.55,.95,f.r)*clipT,aW=smoothstep(.50,.90,f.g)*clipT;
 /* 影と、からだを抜けて落ちる緑の光 */
 vec2 off=vec2(ld.x*13.,ld.y*15.)/uView.zw*vec2(1.,-1.);vec4 sh=texture(uB2,u+off);float shd=clamp(sh.r*1.25,0.,1.)*(1.-aS);
 vec3 c=bg*(1.-shd*vec3(.62,.30,.68));c+=bg*vec3(.35,1.1,.12)*b2.r*.55*(1.-aS);
 if(d<8.&&b1.g>.02)c+=(bg*3.+.01)*uSun*caust(vP)*b1.g*smoothstep(-14.,1.,d)*(vis.r*.5+.22)*.9;
 /* 水 */
 if(aW>.003){vec2 e=uPxl*1.6;float h=hW(u),hx=hW(u+vec2(e.x,0.))-hW(u-vec2(e.x,0.)),hy=hW(u+vec2(0.,e.y))-hW(u-vec2(0.,e.y));
  float rip=fbm3(vP*.035+vec2(uT*.25,uT*.18));float rp2=fbm3(vP*.035+vec2(uT*.25,uT*.18)+vec2(.06,0.)),rp3=fbm3(vP*.035+vec2(uT*.25,uT*.18)+vec2(0.,.06));
  vec2 gr=vec2(-hx,hy)*2.3;vec3 n=normalize(vec3(gr+vec2(rip-rp2,rip-rp3)*1.1,.72));
  vec2 ru=u+n.xy*vec2(-1.,1.)*13./uView.zw;vec3 rf=texture(uScene,ru).rgb;float da=(texture(uB2,u+vec2(0.,18.)/uView.zw).g+texture(uB2,u+vec2(0.,46.)/uView.zw).g+texture(uB2,u+vec2(0.,86.)/uView.zw).g+texture(uB2,u+vec2(0.,130.)/uView.zw).g)*.25;float th=.14+(.42+1.15*da)*b2.g*b1.g;vec2 vel=texture(uVel,u).xy/max(f.g,.05)*500.;float spd=length(vel);float mv=smoothstep(60.,320.,spd);
  vec3 abs_=exp(-vec3(2.6,.62,.42)*th*1.15);vec3 w=rf*abs_*1.12+uFogB*vec3(.50,1.25,1.35)*(1.-abs_)*(.55+.75*vis.r*at+.25*vis.g);
  w+=uFogB*vec3(.7,1.5,1.5)*caust(vP+n.xy*20.)*(.10+.42*vis.r)*b1.g;
  float upE=clamp(-gr.y*1.,0.,1.);float edge=smoothstep(2.6,.7,f.g);
  vec3 L=normalize(vec3(ld,.5));float sp=pow(clamp(dot(reflect(vec3(0.,0.,-1.),n),L),0.,1.),36.);
  float bulk=smoothstep(.12,.55,b2.g);w+=(uAmbT*1.3+uSun*vis.r*.8)*(edge*(.05+(.10+.16*bulk+.50*mv)*upE)+smoothstep(1.9,1.25,f.g)*smoothstep(.75,1.15,f.g)*upE*(.16+.45*mv));w+=uSun*sp*(.25+vis.r)*.9;
  /* 流れの向きに沿って引き伸ばした筋。二相で送り、つなぎ目を消す */
  vec2 vd=spd>1.?vel/spd:vec2(0.,1.);float ph=uT*2.2,p0=fract(ph),p1=fract(ph+.5),st=0.;for(int i=-5;i<=5;i++){vec2 lp=vP+vd*float(i)*2.6;st+=mix(vn((lp-vd*p0*46.)*.27+floor(ph)*3.7),vn((lp-vd*p1*46.)*.27+floor(ph+.5)*5.3+9.),abs(p0-.5)*2.);}st=smoothstep(.40,.66,st/11.);
  float fast=smoothstep(210.,620.,spd);float foam=fast*(.06+.56*st)+mv*edge*(.06+.22*bulk);foam*=.62+.38*bulk;w=mix(w,(uAmbT*1.35+uFogB*.6+uSun*(vis.r+.16)*.75),clamp(foam,0.,.62));
  c=mix(c,w,aW);}
 /* スライム */
 if(aS>.003){vec2 e=uPxl*1.8;float h=hS(u),hx=hS(u+vec2(e.x,0.))-hS(u-vec2(e.x,0.)),hy=hS(u+vec2(0.,e.y))-hS(u-vec2(0.,e.y));
  float sl=clamp(f.b/max(f.r,.01),0.,1.);
  float tk=smoothstep(.08,.5,b2.r);vec3 n=normalize(vec3(vec2(-hx,hy)*mix(2.1,3.3,tk),.62));float th=clamp(h*1.02,0.,1.3);
  vec2 ru=u+n.xy*vec2(-1.,1.)*(6.+14.*tk+10.*th)/uView.zw;vec3 rf=vec3(texture(uScene,ru*1.).r,texture(uScene,ru+n.xy*vec2(-1.,1.)*1.5/uView.zw).g,texture(uScene,ru+n.xy*vec2(-1.,1.)*3./uView.zw).b);
  /* 薄い所は黄緑、厚い所は深い緑（実物のスライムの写真に合わせた吸収係数） */
  vec3 ab=mix(vec3(1.55,.17,3.6),vec3(2.3,.62,2.7),sl);ab=mix(ab,ab*.70,uMelt);float bigB=clamp((uCore.z-40.)/36.,0.,1.)*(1.-sl);ab*=1.-.45*bigB;
  vec3 tr=exp(-ab*(th*1.55+.06));
  /* 内部散乱: 光源の反対側に光が溜まる */
  vec3 L=normalize(vec3(ld,.55));float back=clamp(dot(n.xy,-ld)*.5+.5,0.,1.);float inner=pow(back,2.4);
  vec3 scat=mix(vec3(.30,.74,.020),vec3(.13,.40,.085),sl);
  float cl=fbm3(vP*.045+vec2(uT*.05,-uT*.04)+n.xy*.8);cl=.70+.62*cl;
  vec3 lit=uAmbT*.66*(.6+.6*vis.g)+uAmbB*.30+uSun*(vis.r*at*1.15+.13);
  vec3 s=rf*tr*vec3(1.55,1.75,1.3)+scat*lit*(1.-exp(-th*1.5))*(.20+.90*inner)*cl*(1.-.38*bigB);
  /* 集光: 透けた光が底の反対側に小さな溜まりをつくる */
  float foc=smoothstep(.35,.95,back)*smoothstep(.15,.75,th)*(1.-smoothstep(.9,1.15,th)*.4);s+=vec3(.62,1.0,.10)*lit*foc*foc*(.35+.9*cl)*.62*(1.-sl*.5);
  {vec2 rc=(vP-uCore.xy)/max(uCore.z,1.);float near_=smoothstep(2.2,1.1,length(rc))*(1.-sl);float big=clamp((uCore.z-34.)/40.,0.,1.);s*=mix(1.,mix(.60,1.12,smoothstep(-.85,.95,rc.y+.25*rc.x*sign(-ld.x)))*(1.-.10*big),near_);}
  /* 縁の暗がり＋フレネル */
  float fres=pow(1.-n.z,3.);float rim=smoothstep(2.5,.75,f.r);
  s*=1.-.40*rim*(1.-back*.85);
  float env=smoothstep(.1,.9,-n.y*.5+.5)*.8+.2;s+=(uAmbT*1.15+uSun*.22*vis.r)*fres*env*.62;
  /* 顔 */
  for(int i=0;i<uNF;i++){vec4 A=uFace[i],B=uFace2[i];vec2 q=vP-A.xy;float R=A.z;if(abs(q.x)>R*1.3||abs(q.y)>R*1.3)continue;float cs=cos(B.z),sn=sin(B.z);q=mat2(cs,-sn,sn,cs)*q;q-=n.xy*2.;
   float op=A.w;float gap=R*.30;float er=R*.115;float px=1.2;
   for(int k=0;k<2;k++){float sg=k==0?-1.:1.;vec2 ec=vec2(sg*gap+B.x*R*.30,-R*.06+B.y*R*.22);ec.x*=1.-.12*sg*B.x;vec2 z=q-ec;float wx=er*(1.-.14*sg*sign(B.x)*min(abs(B.x),1.));
    if(op>.12){float ed=ell(z,vec2(wx,er*1.55*op));float ea=smoothstep(px,-px*.6,ed);vec3 ey=vec3(.006,.022,.012)+vec3(.02,.10,.03)*smoothstep(-er*.2,er*1.4,z.y);
      float hl=smoothstep(.6,-.6,ell(z-vec2(-wx*.30,-er*.62*op),vec2(er*.36,er*.42*op)));float h2=smoothstep(.6,-.6,ell(z-vec2(wx*.32,er*.66*op),vec2(er*.17,er*.2*op)));ey+=(vec3(1.7,1.9,1.7)*hl+vec3(.25,.5,.3)*h2)*smoothstep(.35,.85,op);s=mix(s,ey*(.55+.6*vis.g),ea*.97);}
    else{float ar=abs(length(z-vec2(0.,-er*.9))-er*1.25)-max(.9,er*.17);ar=max(ar,-z.y+er*.02);float ea=smoothstep(px,-px*.5,ar);s=mix(s,vec3(.01,.045,.018),ea*.9);}
   }
   float mo=B.w;vec2 mc=vec2(B.x*R*.34,R*.17+B.y*R*.2);vec2 z=q-mc;if(op>.12){if(mo>.05){float md=ell(z-vec2(0.,mo*er*.4),vec2(er*(.55+.25*mo),er*(.25+.95*mo)));float ma=smoothstep(px,-px*.6,md);s=mix(s,mix(vec3(.015,.05,.02),vec3(.45,.10,.07),smoothstep(0.,er*.9,z.y-mo*er*.35)),ma*.95);}
    else{float ar=abs(length(z-vec2(0.,-er*.55))-er*.8)-max(.8,er*.13);ar=max(ar,-z.y+er*.0);s=mix(s,vec3(.012,.05,.02),smoothstep(px,-px*.5,ar)*.85);}
    for(int k=0;k<2;k++){float sg=k==0?-1.:1.;vec2 cc=vec2(sg*gap*1.72+B.x*R*.26,R*.13+B.y*R*.2);float cd=length((q-cc)/vec2(1.5,1.));s=mix(s,vec3(.95,.60,.12)*lit,exp(-pow(cd/(er*.85),2.))*.30);}}
  }
  /* 小さく鋭い窓の映り込み */
  vec3 H=reflect(vec3(0.,0.,-1.),n);float sp=smoothstep(.975,.992,dot(normalize(H),normalize(vec3(ld*.92,.55))));vec3 L2=normalize(vec3(ld.x*1.25-.18,ld.y*.8,.62));float sp2=smoothstep(.988,.996,dot(H,L2));
  float soft=pow(clamp(dot(H,normalize(vec3(ld,.45))),0.,1.),9.);
  s+=(uAmbT*1.2+uSun*(.35+vis.r)*1.25)*(sp*1.05+sp2*.6)+(uAmbT*.55+uSun*vis.r*.55)*soft*.20;
  float bl=pow(clamp(dot(n,normalize(vec3(-ld.x*.7,.86,.35))),0.,1.),7.);s+=uAmbB*vec3(.7,1.,.55)*bl*.30;
  c=mix(c,s,aS);}
 /* 吐く軌道 */
 for(int i=0;i<uNAim;i++){vec4 A=uAim[i];float dd=length(vP-A.xy)-A.z;if(A.w<0.){/* 着地する体の実寸 */float g=length((vP-A.xy)*vec2(.86,1.12))-A.z;float da=smoothstep(.0,.25,sin(atan(vP.y-A.y,vP.x-A.x)*11.+uT*2.)+.35);c=mix(c,vec3(.02,.06,.02),smoothstep(3.6,1.8,abs(g))*.55*da);c=mix(c,vec3(.95,1.5,.45)*(-A.w),smoothstep(2.1,.8,abs(g))*da);c+=vec3(.12,.30,.03)*smoothstep(1.,-3.,g)*(-A.w);}
  else{c=mix(c,vec3(.015,.05,.02),smoothstep(2.6,.4,dd)*.62*A.w);c=mix(c,vec3(1.15,1.75,.55),smoothstep(.7,-.7,dd)*A.w);}}
 o=vec4(c,1.);}`;

  /* 粒（しぶき・湯気・塵・泡・光） */
  const FX_V =
    HEAD +
    `
layout(location=0) in vec4 aP;layout(location=1) in vec4 aC;uniform vec4 uView;uniform float uPx;out vec4 vC;flat out float vK;
void main(){gl_Position=vec4((aP.xy-uView.xy)/uView.zw*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);gl_PointSize=max(aP.z*2.*uPx,1.);vC=aC;vK=aP.w;}`;
  const FX_F =
    HEAD +
    NOISE +
    `in vec4 vC;flat in float vK;out vec4 o;uniform float uT;
void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q);if(r>1.)discard;float a;
 if(vK<.5){a=exp(-r*r*3.5)*(1.-r);o=vec4(vC.rgb*a*vC.a,a*vC.a*.0);}
 else if(vK<1.5){float n=fbm3(q*1.7+vC.a*3.+vec2(0.,uT*.4));a=smoothstep(1.,.15,r+n*.55-.2)*vC.a;o=vec4(vC.rgb*a,a);}
 else if(vK<2.5){float ring=smoothstep(.98,.80,r)*smoothstep(.45,.88,r);float hl=smoothstep(.42,.12,length(q-vec2(-.38,-.42)));a=(ring*.42+hl*.95)*vC.a;o=vec4(vC.rgb*a,a*.18);}
 else if(vK<3.5){float ring=smoothstep(1.,.86,r)*smoothstep(.70,.86,r);a=ring*vC.a;o=vec4(vC.rgb*a,0.);}
 else{a=smoothstep(1.,.65,r)*vC.a;float hl=smoothstep(.5,.1,length(q-vec2(-.3,-.35)));o=vec4((vC.rgb*(.7+.5*(q.y*.5+.5))+hl*.6)*a,a);}}`;

  const BRIGHT =
    HEAD +
    `uniform sampler2D uTex;in vec2 vUv;out vec4 o;uniform vec2 uPxl;void main(){vec3 c=vec3(0.);for(int y=0;y<2;y++)for(int x=0;x<2;x++)c+=min(texture(uTex,vUv+(vec2(x,y)-.5)*uPxl*2.).rgb,vec3(6.));c*=.25;float l=max(c.r,max(c.g,c.b));c*=smoothstep(.55,1.5,l);o=vec4(c,1.);}`;
  const FINAL =
    HEAD +
    NOISE +
    `
uniform sampler2D uTex,uBloom,uBloom2;in vec2 vUv;in vec2 vP;out vec4 o;uniform float uT,uFade,uExp;uniform vec4 uIris;uniform vec2 uRes;
vec3 tm(vec3 x){x*=uExp;vec3 a=x*(2.43*x+.03),b=x*(2.36*x+.62)+.14;return clamp(a/b,0.,1.);}
void main(){vec3 c=texture(uTex,vUv).rgb;c+=texture(uBloom,vUv).rgb*.42+texture(uBloom2,vUv).rgb*.40;
 vec2 q=vUv-.5;float vg=1.-dot(q,q)*vec2(.92).x;c*=mix(.62,1.,clamp(vg,0.,1.));
 c=tm(c);c=pow(c,vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.22);
 float g=h21(gl_FragCoord.xy+fract(uT)*61.)-.5;c+=g*.018;
 if(uIris.w>0.){vec2 z=(vUv-vec2(uIris.x,1.-uIris.y))*vec2(uRes.x/uRes.y,1.);float an=atan(z.y,z.x);float wob=sin(an*5.+uT*2.)*.012+sin(an*9.-uT*3.)*.006;float r=length(z)+wob*smoothstep(0.,.2,uIris.z);float a=smoothstep(uIris.z-.004,uIris.z+.004,r);float rim=smoothstep(uIris.z+.05,uIris.z,r)*a*smoothstep(0.,.08,uIris.z);a=max(a,1.-smoothstep(0.,.004,uIris.z));c=mix(c,vec3(.012,.045,.038)+vec3(.20,.42,.05)*rim*rim,a);}
 o=vec4(c*uFade,1.);}`;
  const COPY = HEAD + `uniform sampler2D uTex;in vec2 vUv;out vec4 o;void main(){o=texture(uTex,vUv);}`;

  root.NURURI = Object.assign(root.NURURI || {}, {
    SH: {
      FS_VERT,
      BAKE_VIS,
      BAKE_BG,
      BAKE_MID,
      BAKE_FG,
      SCENE,
      PLANT_V,
      PLANT_F,
      GADGET_V,
      GADGET_F,
      SPLAT_V,
      SPLAT_F,
      BLUR,
      MASK,
      FLUID,
      FX_V,
      FX_F,
      BRIGHT,
      FINAL,
      COPY,
    },
  });
})(self);
