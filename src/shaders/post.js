/* 粒と仕上げ（ブルーム・トーンマップ・絞り） */
import { HEAD, NOISE } from './common.js';

/* 粒（しぶき・湯気・塵・泡・光） */
export const FX_V =
  HEAD +
  `
layout(location=0) in vec4 aP;layout(location=1) in vec4 aC;uniform vec4 uView;uniform float uPx;out vec4 vC;flat out float vK;
void main(){gl_Position=vec4((aP.xy-uView.xy)/uView.zw*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);gl_PointSize=max(aP.z*2.*uPx,1.);vC=aC;vK=aP.w;}`;
export const FX_F =
  HEAD +
  NOISE +
  `in vec4 vC;flat in float vK;out vec4 o;uniform float uT;
void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q);if(r>1.)discard;float a;
 if(vK<.5){a=exp(-r*r*3.5)*(1.-r);o=vec4(vC.rgb*a*vC.a,a*vC.a*.0);}
 else if(vK<1.5){float n=fbm3(q*1.7+vC.a*3.+vec2(0.,uT*.4));a=smoothstep(1.,.15,r+n*.55-.2)*vC.a;o=vec4(vC.rgb*a,a);}
 else if(vK<2.5){float ring=smoothstep(.98,.80,r)*smoothstep(.45,.88,r);float hl=smoothstep(.42,.12,length(q-vec2(-.38,-.42)));a=(ring*.42+hl*.95)*vC.a;o=vec4(vC.rgb*a,a*.18);}
 else if(vK<3.5){float ring=smoothstep(1.,.86,r)*smoothstep(.70,.86,r);a=ring*vC.a;o=vec4(vC.rgb*a,0.);}
 else{a=smoothstep(1.,.65,r)*vC.a;float hl=smoothstep(.5,.1,length(q-vec2(-.3,-.35)));o=vec4((vC.rgb*(.7+.5*(q.y*.5+.5))+hl*.6)*a,a);}}`;

export const BRIGHT =
  HEAD +
  `uniform sampler2D uTex;in vec2 vUv;out vec4 o;uniform vec2 uPxl;void main(){vec3 c=vec3(0.);for(int y=0;y<2;y++)for(int x=0;x<2;x++)c+=min(texture(uTex,vUv+(vec2(x,y)-.5)*uPxl*2.).rgb,vec3(6.));c*=.25;float l=max(c.r,max(c.g,c.b));c*=smoothstep(.55,1.5,l);o=vec4(c,1.);}`;
export const FINAL =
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
export const COPY = HEAD + `uniform sampler2D uTex;in vec2 vUv;out vec4 o;void main(){o=texture(uTex,vUv);}`;
