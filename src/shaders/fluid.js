/* 流体: 粒子から場を作り、スライムと水の見た目にする */
import { HEAD, NOISE, PAL, SDF } from './common.js';

/* 流体: 粒子 → 場 */
export const SPLAT_V =
  HEAD +
  `
layout(location=0) in vec4 aP;layout(location=1) in float aT;uniform vec4 uView;uniform float uPx,uR;out vec4 vW;flat out vec4 vE;flat out vec2 vV;
void main(){float sp=length(aP.zw);int t=int(aT+.5);float k=t==1?clamp((sp-150.)*.0026,0.,1.7):clamp((sp-260.)*.0008,0.,.4);vec2 d=sp>1.?aP.zw/sp:vec2(1.,0.);vE=vec4(d,1./(1.+k),1.+k*(t==1?.55:.38));
 gl_Position=vec4((aP.xy-uView.xy)/uView.zw*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);gl_PointSize=uR*2.*(1.+k)*uPx;vV=t==1?aP.zw*.002:vec2(0.);
 vW=t==1?vec4(0.,1.,0.,clamp(max(aP.w,0.)*.0023+abs(aP.z)*.0005,0.,1.)):t==2?vec4(1.,0.,1.,0.):vec4(1.,0.,0.,0.);}`;
export const SPLAT_F =
  HEAD +
  `in vec4 vW;flat in vec4 vE;flat in vec2 vV;layout(location=0) out vec4 o;layout(location=1) out vec4 o1;void main(){vec2 q=(gl_PointCoord*2.-1.)/vE.z;vec2 z=vec2(dot(q,vE.xy)*vE.z,dot(q,vec2(-vE.y,vE.x))*vE.w);float r=dot(z,z);if(r>1.)discard;float w=(1.-r);o=vW*w*w;o1=vec4(vV*w*w,0.,0.);}`;
export const BLUR =
  HEAD +
  `
uniform sampler2D uTex;uniform vec2 uDir;in vec2 vUv;out vec4 o;
void main(){vec4 s=texture(uTex,vUv)*.1964;float w[4]=float[](.1747,.1210,.0655,.0406);for(int i=0;i<4;i++){vec2 d=uDir*(float(i)+1.);s+=(texture(uTex,vUv+d)+texture(uTex,vUv-d))*w[i];}o=s;}`;
export const MASK =
  HEAD +
  `
uniform sampler2D uTex;in vec2 vUv;out vec4 o;void main(){vec4 f=texture(uTex,vUv);float s=smoothstep(.45,1.15,f.r),w=smoothstep(.40,1.1,f.g);o=vec4(s,w,s*clamp(f.b/max(f.r,.001),0.,1.),clamp(f.a/max(f.g,.001),0.,1.)*w);}`;

/* 流体の見た目: 屈折・吸収・透過光・照り */
export const FLUID =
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
