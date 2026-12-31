/* シェーダーの共通部品。色はすべてリニアで計算し、最後にトーンマップする */
export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;
export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h22(vec2 p){float n=h21(p);return vec2(n,h21(p+n*17.3+3.1));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(.8,.6,-.6,.8);for(int i=0;i<5;i++){s+=a*vn(p);p=m*p*2.03+11.7;a*=.5;}return s;}
float fbm3(vec2 p){float a=.5,s=0.;mat2 m=mat2(.8,.6,-.6,.8);for(int i=0;i<3;i++){s+=a*vn(p);p=m*p*2.03+11.7;a*=.5;}return s;}
vec2 voro(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=h22(i+g);float d=length(g+o-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return vec2(a,b-a);}
`;
export const BED = `
float bed(vec2 p,out float id){
 /* 大きな棚（まばら・不均一）＋塊の起伏＋ところどころで途切れる層理 */
 float w=(fbm3(p*vec2(.0042,.008)+uSeed)-.5)*110.;float Y=(p.y+w)*.0125+.55*vn(vec2(p.y*.006+uSeed,3.));float K=floor(Y),F=fract(Y);float has=smoothstep(.30,.62,vn(vec2(p.x*.0052+K*7.3,K*3.1+uSeed)));id=h21(vec2(K+uSeed,2.));
 float shelf=mix(.5,smoothstep(0.,.07,F)*(1.-.75*pow(F,1.5)),has);
 float y=(p.y+w*.7)*.046+.5*sin(p.y*.021+uSeed)+(fbm3(p*vec2(.013,.02)+8.)-.5)*1.3;float k=floor(y),f=fract(y);float brk=smoothstep(.50,.78,vn(vec2(p.x*.012+k*5.7,k*1.9))+.12*h21(vec2(k,9.)));float seam=1.-brk*(1.-smoothstep(0.,.16,f)*smoothstep(1.,.90,f));
 float lump=fbm(p*vec2(.013,.019)+uSeed*2.);float grit=fbm(p*vec2(.052,.066)+uSeed);float pit=smoothstep(.57,.76,fbm3(p*vec2(.036,.050)+9.+uSeed));
 return shelf*.46+(seam-1.)*.26+lump*.78+grit*.40-pit*.42;}
`;
export const PAL = `
uniform vec3 uSun,uAmbT,uAmbB,uRockA,uRockB,uMoss,uFog,uFogB,uGoal;uniform vec2 uLight;uniform float uSeed;
`;
export const SDF = `
uniform sampler2D uSdf;
const vec2 PAD=vec2(40.,80.),GRID=vec2(1360.,880.);
float sdRaw(vec2 p){vec2 u=(p+PAD)/GRID;vec2 c=clamp(u,vec2(.002),vec2(.998));return texture(uSdf,c).r-length((u-c)*GRID)*.6;}
vec2 sdG(vec2 p,float e){return vec2(sdRaw(p+vec2(e,0))-sdRaw(p-vec2(e,0)),sdRaw(p+vec2(0,e))-sdRaw(p-vec2(0,e)))/(2.*e);}
`;
export const FS_VERT =
  HEAD +
  `
uniform vec4 uView;out vec2 vP;out vec2 vUv;
void main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=q;vP=uView.xy+vec2(q.x,1.-q.y)*uView.zw;gl_Position=vec4(q*2.-1.,0,1);}`;
