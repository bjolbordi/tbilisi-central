// Draws the station with WebGL 2 and nothing else: photographed materials with normal maps,
// light baked in advance (tools/tour/bake.mjs), sunshine with a shadow map, true mirror images in the
// polished floors, reflections of the surroundings in glass and metal, and a camera-like finish
// (exposure, glow around lamps, filmic tone curve).

import { MATERIALS, MIRROR, LAMP, BELT, PAGE, STRIDE, TEXTURES } from './kit.js'

export const SUN = [-0.366, 0.7455, -0.556] // towards the sun
export const LIGHT_RANGE = 6

const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DArray;precision highp sampler2DShadow;precision highp samplerCube;\n'
const VERT = `
layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNrm;layout(location=2) in uint aMat;layout(location=3) in vec2 aUV;layout(location=4) in uvec4 aLight;layout(location=5) in vec4 aTint;
uniform mat4 uVP;uniform float uFlip,uTime;uniform vec4 uMa[64],uMb[64];uniform int uBase;uniform highp sampler2D uVLight;
out vec3 vP;out vec3 vN;out vec2 vUV;out vec3 vL;out vec4 vTint;flat out vec4 vA;flat out vec4 vB;
void main(){
 int m=int(aMat&127u);vA=uMa[m];vB=uMb[m];
 vec3 p=aPos;vN=aNrm;vUV=aUV;vTint=aTint;
 if(vB.w>.5){p+=vec3(0.,.1625,.28125)*(aTint.a<.001?uTime:1.-uTime);vTint.a=0.;} // the steps of an escalator, 32 to a flight
 vP=p;
 if(aMat>127u)vL=vec3(float(aLight.x+aLight.y*256u)/(8.*${PAGE}.),float(aLight.z+aLight.w*256u)/(4.*${PAGE}.),-1.);
 else{int i=uBase+gl_VertexID;vL=texelFetch(uVLight,ivec2(i&1023,i>>10),0).rgb;}
 if(uFlip>-900.)p.y=2.*uFlip-p.y;
 gl_Position=uVP*vec4(p,1.);
}`
const COMMON = `
in vec3 vP;in vec3 vN;in vec2 vUV;in vec3 vL;in vec4 vTint;flat in vec4 vA;flat in vec4 vB;
out vec4 frag;
uniform sampler2DArray uAlb,uNR,uPrints,uLight;uniform sampler2DShadow uSunMap;uniform samplerCube uEnv;uniform sampler2D uMirror,uSky;
uniform vec3 uEye,uSun,uSunColor,uProbe,uBox0,uBox1,uHaze;uniform vec2 uRes;uniform float uFlip,uMirrorY,uEnvOn,uLit,uSunOn,uHazeK,uMirrorOn,uGlow;uniform mat4 uSunVP;
const float PI=3.14159265;
vec3 baked(){
 if(uLit<.5)return vec3(.34,.33,.31)*(.62+.38*normalize(vN).y);
 vec3 e;
 if(vL.z<0.){float page=floor(vL.y);e=texture(uLight,vec3(vL.x,vL.y-page,page)).rgb;}else e=vL;
 return e*e*${LIGHT_RANGE}.;
}
float sunlight(vec3 p,vec3 n){
 if(uSunOn<.5)return 0.;
 vec3 q=(uSunVP*vec4(p+n*.05+uSun*.03,1.)).xyz*.5+.5;
 if(any(lessThan(q,vec3(.001)))||any(greaterThan(q,vec3(.999))))return 1.;
 float t=1./float(textureSize(uSunMap,0).x),s=0.;
 s+=texture(uSunMap,q+vec3(-.6,-.6,0.)*t);s+=texture(uSunMap,q+vec3(.7,-.5,0.)*t);s+=texture(uSunMap,q+vec3(-.5,.7,0.)*t);s+=texture(uSunMap,q+vec3(.6,.6,0.)*t);
 return s*.25;
}
vec3 skyAt(vec3 d){
 float az=atan(d.z,d.x)/(2.*PI);
 vec2 uv=vec2(az+uSkyTurn,1.-asin(clamp(d.y,-1.,1.))/(PI*.5));
 vec3 s=textureLod(uSky,vec2(uv.x,clamp(uv.y,.004,.985)),0.).rgb;
 return mix(uHaze,s*uSkyGain,smoothstep(-.01,.09,d.y));
}
// A reflected ray meets the walls of the room the surroundings were photographed in.
vec3 roomRay(vec3 p,vec3 r){
 if(uBox1.x<=uBox0.x)return r;
 vec3 a=(uBox0-p)/r,b=(uBox1-p)/r,m=max(a,b);float t=min(m.x,min(m.y,m.z));
 return t>0.?p+r*t-uProbe:r;
}
vec3 around(vec3 p,vec3 r,float rough){return textureLod(uEnv,roomRay(p,r),min(6.,rough*7.5)).rgb;}
vec2 brdf(float rough,float nv){vec4 r=rough*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;return vec2(-1.04,1.04)*a+r.zw;}
vec3 haze(vec3 c,float d){return mix(c,uHaze,(1.-exp(-max(0.,d-30.)*uHazeK)));}
`
const SKYU = 'uniform float uSkyTurn,uSkyGain;\n'
const SURFACE = `
void main(){
 if(uFlip>-900.&&vP.y<uFlip+.004)discard;
 vec3 V=uEye-vP;float dist=length(V);V/=dist;
 vec3 N=normalize(vN);float side=1.;
 #ifdef LEAF
 vec4 pic=texture(uPrints,vec3(vUV.x-floor(vUV.x),vUV.y,floor(vUV.x)));
 if(vA.z>1.5)pic.a*=smoothstep(.06,.34,abs(dot(normalize(cross(dFdx(vP),dFdy(vP))),V))); // a spray seen from its edge is not smeared
 float cut=max(fwidth(pic.a),.02);float cover=clamp((pic.a-.42)/cut+.5,0.,1.);if(cover<.35)discard;
 if(dot(N,V)<0.)N=-N;
 vec3 alb=pic.rgb*vTint.rgb*vTint.rgb;float rough=min(1.,.6*vA.z);float metal=0.;
 #elif defined(PRINT)
 vec3 alb=texture(uPrints,vec3(vUV.x-floor(vUV.x),vUV.y,floor(vUV.x))).rgb*vTint.rgb*vTint.rgb;float rough=.55*vA.z;float metal=0.;
 #else
 vec3 tx=texture(uAlb,vec3(vUV,vA.x)).rgb;
 vec3 nr=texture(uNR,vec3(vUV,vA.x)).rgb;
 vec3 alb=tx*vTint.rgb*vTint.rgb;float rough=clamp(nr.b*vA.z,.04,1.),metal=vA.w;
 if(vB.x>0.){
  vec3 dp1=dFdx(vP),dp2=dFdy(vP);vec2 du1=dFdx(vUV),du2=dFdy(vUV);
  vec3 p2=cross(dp2,N),p1=cross(N,dp1);vec3 T=p2*du1.x+p1*du2.x,B=p2*du1.y+p1*du2.y;
  float inv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));vec2 t=(nr.rg*2.-1.004)*vB.x;
  N=normalize(T*inv*t.x+B*inv*t.y+N*sqrt(max(.05,1.-dot(t,t))));
 }
 #endif
 vec3 L=baked();
 vec3 G=normalize(vN);if(dot(G,V)<0.)G=-G;
 float ndl=dot(N,uSun);
 float lit=ndl>0.&&dot(G,uSun)>0.?sunlight(vP,G)*ndl:0.;
 #ifdef LEAF
 lit=max(lit,.45*sunlight(vP,G)*abs(ndl));
 #endif
 vec3 c=alb*(1.-metal)*(L+uSunColor*lit/PI);
 // Reflections.
 float nv=clamp(dot(N,V),.001,1.);
 vec3 f0=mix(vec3(.04),alb,metal);vec2 ab=brdf(rough,nv);vec3 F=f0*ab.x+ab.y;
 if(uEnvOn>.5){
  vec3 R=reflect(-V,N);
  vec3 e=around(vP,R,rough);
  float here=dot(L,vec3(.3,.5,.2)),mean=dot(textureLod(uEnv,G,7.).rgb,vec3(.3,.5,.2));
  float open=clamp(here/max(mean*.55,.002),.06,1.15);
  #ifdef POLISH
  if(uMirrorOn>.5&&vB.y>.5&&abs(vP.y-uMirrorY)<.05){
   vec2 uv=gl_FragCoord.xy/uRes+(N.xz-G.xz)*.05;float lod=.6+rough*4.2;
   vec2 q=(1.+rough*9.)/vec2(textureSize(uMirror,0));
   e=(textureLod(uMirror,uv+q*vec2(.4,1.),lod).rgb+textureLod(uMirror,uv+q*vec2(-1.,.4),lod).rgb+textureLod(uMirror,uv+q*vec2(-.4,-1.),lod).rgb+textureLod(uMirror,uv+q*vec2(1.,-.4),lod).rgb)*.25;
   open=1.;F*=1.25;
  }
  #endif
  c+=e*F*open;
  if(lit>0.){vec3 H=normalize(V+uSun);float a=max(rough*rough,.012),nh=max(dot(N,H),0.),d=nh*nh*(a*a-1.)+1.;c+=uSunColor*lit*min(40.,a*a/(PI*d*d))*.25*f0/max(.12,nv*.5+.5);}
 }
 c+=(vB.z>.5?vTint.rgb:alb)*vTint.a*255./16.*uGlow;
 if(uHazeK>0.)c=haze(c,dist);
 frag=vec4(c,1.);
}`
const GLASS = `
void main(){
 if(uFlip>-900.&&vP.y<uFlip+.004)discard;
 vec3 V=uEye-vP;float dist=length(V);V/=dist;
 vec3 N=normalize(vN);if(dot(N,V)<0.)N=-N;
 float nv=clamp(dot(N,V),.001,1.),f=.045+.955*pow(1.-nv,5.);f=min(.9,f*1.8);
 vec3 e=uEnvOn>.5?around(vP,reflect(-V,N),.05):vec3(.3);
 vec3 L=baked();float mean=uEnvOn>.5?dot(textureLod(uEnv,N,7.).rgb,vec3(.3,.5,.2)):.3;
 float open=clamp(dot(L,vec3(.3,.5,.2))/max(mean*.4,.002),.25,1.2);
 vec3 t=vTint.rgb*vTint.rgb;float solid=vTint.a;
 float take=clamp((1.-dot(t,vec3(.33)))*(.55+.45*(1.-nv))+solid,0.,1.);
 float spark=0.;if(uSunOn>.5){vec3 H=normalize(V+uSun);spark=pow(max(dot(N,H),0.),900.)*30.*sunlight(vP,N);}
 vec3 c=e*f*open+t*L*take*.75+uSunColor*spark*.1;
 float a=1.-(1.-f)*(1.-take);
 if(uHazeK>0.){float h=1.-exp(-max(0.,dist-30.)*uHazeK);c=mix(c,uHaze*a,h);}
 frag=vec4(c,a);
}`
const SKY_V = 'out vec2 q;void main(){q=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2))*2.-1.;gl_Position=vec4(q,1.,1.);}'
const SKY_F = `in vec2 q;out vec4 frag;uniform mat4 uInv;uniform sampler2D uSky;uniform vec3 uHaze,uSun;uniform float uFlip;const float PI=3.14159265;
void main(){vec4 a=uInv*vec4(q,1.,1.);vec3 d=normalize(a.xyz/a.w);if(uFlip>-900.)d.y=-d.y;
 float az=atan(d.z,d.x)/(2.*PI);vec2 uv=vec2(az+uSkyTurn,1.-asin(clamp(d.y,-1.,1.))/(PI*.5));
 vec2 gx=dFdx(uv),gy=dFdy(uv);if(abs(gx.x)>.5)gx.x-=sign(gx.x);if(abs(gy.x)>.5)gy.x-=sign(gy.x);
 vec3 s=textureGrad(uSky,vec2(uv.x,clamp(uv.y,.002,.99)),gx,gy).rgb*uSkyGain;
 s=mix(uHaze,s,smoothstep(-.005,.10,d.y));float m=max(dot(d,uSun),0.);s+=vec3(9.,8.2,6.8)*smoothstep(.99985,.99995,m)+vec3(1.,.85,.6)*.5*pow(m,260.);
 frag=vec4(s,1.);}`
const PACK_F = 'in vec2 uv;out vec4 o;uniform sampler2D uSrc;void main(){ivec2 p=ivec2(gl_FragCoord.xy);int w=textureSize(uSrc,0).x/3;o=vec4(texelFetch(uSrc,p,0).r,texelFetch(uSrc,p+ivec2(w,0),0).r,texelFetch(uSrc,p+ivec2(2*w,0),0).r,1.);}'
// How bright the picture is, for the exposure: the logarithm of the light in 24 x 14 fields.
const METER_F = `in vec2 uv;out vec4 o;uniform sampler2D uSrc;void main(){float s=0.;vec2 c=1./vec2(24.,14.);for(int i=0;i<4;i++)for(int j=0;j<4;j++){vec3 l=texture(uSrc,uv+(vec2(float(i),float(j))/4.-.375)*c).rgb;s+=log2(clamp(dot(l,vec3(.25,.6,.15)),.002,3.));}s=clamp((s/16.+9.)/11.,0.,1.);o=vec4(s,fract(s*255.),0.,1.);}`
const QUAD_V = 'out vec2 uv;void main(){uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(uv*2.-1.,0.,1.);}'
const DOWN_F = `in vec2 uv;out vec4 frag;uniform sampler2D uSrc;uniform float uFirst;
void main(){vec2 t=1./vec2(textureSize(uSrc,0));vec3 c=vec3(0.);
 for(int i=0;i<4;i++){vec2 o=vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.);vec3 s=texture(uSrc,uv+o*t).rgb;if(uFirst>.5){float l=max(s.r,max(s.g,s.b));s*=clamp((l-1.6)/max(l,.001),0.,1.);s=min(s,vec3(14.));}c+=s;}
 frag=vec4(c*.25,1.);}`
const UP_F = `in vec2 uv;out vec4 frag;uniform sampler2D uSrc;uniform float uK;
void main(){vec2 t=1./vec2(textureSize(uSrc,0));vec3 c=texture(uSrc,uv).rgb*4.;
 c+=(texture(uSrc,uv+vec2(t.x,0.)).rgb+texture(uSrc,uv-vec2(t.x,0.)).rgb+texture(uSrc,uv+vec2(0.,t.y)).rgb+texture(uSrc,uv-vec2(0.,t.y)).rgb)*2.;
 c+=texture(uSrc,uv+t).rgb+texture(uSrc,uv-t).rgb+texture(uSrc,uv+vec2(t.x,-t.y)).rgb+texture(uSrc,uv+vec2(-t.x,t.y)).rgb;frag=vec4(c/16.*uK,1.);}`
const FINISH_F = `in vec2 uv;out vec4 frag;uniform sampler2D uSrc,uBloom;uniform float uExposure,uBloomK,uSharp;
vec3 curve(vec3 x){ // filmic curve that keeps hues (ACES fit, applied to a slightly desaturated input)
 x=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*x;
 x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);
 return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.);}
void main(){vec3 c=texture(uSrc,uv).rgb;
 if(uSharp>0.){vec2 t=1./vec2(textureSize(uSrc,0));vec3 b=(texture(uSrc,uv+vec2(t.x,0.)).rgb+texture(uSrc,uv-vec2(t.x,0.)).rgb+texture(uSrc,uv+vec2(0.,t.y)).rgb+texture(uSrc,uv-vec2(0.,t.y)).rgb)*.25;c=max(c+(c-b)*uSharp/(1.+dot(b,vec3(.6))),0.);}
 c+=texture(uBloom,uv).rgb*uBloomK;
 vec2 q=uv-.5;c*=1.-.34*dot(q,q);
 c=curve(c*uExposure);c=mix(12.92*c,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
 float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);frag=vec4(c+(n-.5)/200.,1.);}`

const mul = (a, b) => { const r = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; r[i * 4 + j] = s } return r }
export function invert(m) {
  const r = new Float32Array(16), a = Array.from({ length: 4 }, (_, i) => [m[i], m[4 + i], m[8 + i], m[12 + i], ...[0, 1, 2, 3].map((j) => (i === j ? 1 : 0))])
  for (let i = 0; i < 4; i++) { let p = i; for (let j = i + 1; j < 4; j++) if (Math.abs(a[j][i]) > Math.abs(a[p][i])) p = j;[a[i], a[p]] = [a[p], a[i]]; const d = a[i][i]; for (let k = 0; k < 8; k++) a[i][k] /= d; for (let j = 0; j < 4; j++) if (j !== i) { const f = a[j][i]; for (let k = 0; k < 8; k++) a[j][k] -= f * a[i][k] } }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) r[j * 4 + i] = a[i][4 + j]
  return r
}
// right, up, ahead -> clip space. The world is left-handed, so depth simply grows ahead.
export function camera(eye, right, up, ahead, fx, fy, near = 0.07, far = 1200) {
  const A = (far + near) / (far - near), B = (-2 * far * near) / (far - near), d = (v) => -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2])
  const view = [right[0], up[0], ahead[0], 0, right[1], up[1], ahead[1], 0, right[2], up[2], ahead[2], 0, d(right), d(up), d(ahead), 1]
  return mul([fx, 0, 0, 0, 0, fy, 0, 0, 0, 0, A, 1, 0, 0, B, 0], view)
}
const planes = (m) => [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 1], [2, -1]].map(([a, b], i) => { const row = i < 2 ? 0 : i < 4 ? 1 : 2, s = i % 2 ? -1 : 1; return [0, 1, 2, 3].map((k) => m[k * 4 + 3] + s * m[k * 4 + row]) })

export class Renderer {
  constructor(canvas, options = {}) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!options.keep })
    if (!gl) throw new Error('WebGL 2 is not available')
    this.canvas = canvas; this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear')
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic')
    const info = gl.getExtension('WEBGL_debug_renderer_info'); this.name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
    this.programs = {}
    for (const [name, defs] of [['solid', ''], ['polish', '#define POLISH\n'], ['print', '#define PRINT\n'], ['leaf', '#define LEAF\n']]) this.programs[name] = this.program(HEAD + VERT, HEAD + defs + SKYU + COMMON + SURFACE)
    this.programs.glass = this.program(HEAD + VERT, HEAD + SKYU + COMMON + GLASS)
    this.programs.depth = this.program(HEAD + VERT, HEAD + 'in vec2 vUV;out vec4 o;void main(){o=vec4(1.);}')
    this.programs.depthLeaf = this.program(HEAD + VERT, HEAD + 'in vec2 vUV;out vec4 o;uniform sampler2DArray uPrints;void main(){if(texture(uPrints,vec3(vUV.x-floor(vUV.x),vUV.y,floor(vUV.x))).a<.45)discard;o=vec4(1.);}')
    this.programs.sky = this.program(HEAD + SKY_V, HEAD + SKYU + SKY_F)
    for (const [k, f] of [['down', DOWN_F], ['up', UP_F], ['finish', FINISH_F], ['pack', PACK_F], ['meter', METER_F]]) this.programs[k] = this.program(HEAD + QUAD_V, HEAD + f)
    this.empty = gl.createVertexArray(); this.targets = {}; this.probes = new Map(); this.lit = 0; this.time = 0
    this.look = { sunColor: [4.5, 4.4, 4.0], haze: [0.62, 0.72, 0.86], skyTurn: 0, skyGain: 1.15 }
    this.stats = { draws: 0, triangles: 0 }
    gl.disable(gl.DITHER); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    const one = (target, make) => { const t = gl.createTexture(); gl.bindTexture(target, t); make(); return t }, px = new Uint8Array([160, 160, 160, 255])
    this.blank = { array: one(gl.TEXTURE_2D_ARRAY, () => gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px)), flat: one(gl.TEXTURE_2D, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px)), cube: one(gl.TEXTURE_CUBE_MAP, () => { for (let i = 0; i < 6; i++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px) }) }
    this.tex = { alb: this.blank.array, nr: this.blank.array, prints: this.blank.array, light: this.blank.array, vlight: this.blank.flat, sky: this.blank.flat, sun: null }
  }
  program(v, f) {
    const gl = this.gl, p = gl.createProgram(), sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x }
    const a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f); gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error([gl.getShaderInfoLog(a), gl.getShaderInfoLog(b), gl.getProgramInfoLog(p)].filter(Boolean).join('\n'))
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[q] = gl.getUniformLocation(p, q) }
    return { p, u }
  }
  // ---- content
  upload(kit) {
    const gl = this.gl; let base = 0
    this.chunks = [...kit.chunks.values()].filter((c) => c.count).map((c) => {
      const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(), lists = ['solid', 'print', 'leaf', 'glass'], ranges = {}
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, c.b.subarray(0, c.count * STRIDE), gl.STATIC_DRAW)
      const attr = (i, n, t, norm, off, int) => { gl.enableVertexAttribArray(i); if (int) gl.vertexAttribIPointer(i, n, t, STRIDE, off); else gl.vertexAttribPointer(i, n, t, norm, STRIDE, off) }
      attr(0, 3, gl.FLOAT, false, 0); attr(1, 3, gl.BYTE, true, 12); attr(2, 1, gl.UNSIGNED_BYTE, false, 15, true); attr(3, 2, gl.FLOAT, false, 16); attr(4, 4, gl.UNSIGNED_BYTE, false, 24, true); attr(5, 4, gl.UNSIGNED_BYTE, true, 28)
      let n = 0; for (const l of lists) { ranges[l] = [n, c.index[l].length]; n += c.index[l].length }
      const all = c.count > 65535 ? new Uint32Array(n) : new Uint16Array(n); n = 0; for (const l of lists) { all.set(c.index[l], n); n += c.index[l].length }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, all, gl.STATIC_DRAW); gl.bindVertexArray(null)
      const from = base; base += c.count; let belt = false; for (let i = 0; i < c.count && !belt; i++) belt = (c.b[i * STRIDE + 15] & 127) === MATERIALS.find((m) => m.name === 'belt').index
      return { zone: c.zone, vao, base: from, belt, ranges, type: c.count > 65535 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, size: c.count > 65535 ? 4 : 2, min: c.min, max: c.max }
    })
    const a = new Float32Array(256), b = new Float32Array(256)
    for (const m of MATERIALS) { a.set([Math.max(0, TEXTURES.indexOf(m.tex)), 1, m.rough, m.metal], m.index * 4); b.set([m.normal, m.flags & MIRROR ? 1 : 0, m.flags & LAMP ? 1 : 0, m.flags & BELT ? 1 : 0], m.index * 4) }
    this.ma = a; this.mb = b
    this.rooms = kit.probes
    this.bounds = { min: [-64, -8, -66], max: [142, 34, 84] }
  }
  // Baked light of the vertices: a picture 1024 wide, one pixel for each, in the order of the chunks.
  lightVertices(img) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, img.width, img.height); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, img)
    for (const k of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl.NEAREST); this.tex.vlight = t
  }
  // Three grey pictures side by side (slope x, slope y, roughness) become one layer of colour.
  pack(slot, layer, img, size) {
    const gl = this.gl, t = gl.createTexture(), fb = gl.createFramebuffer(), { p, u } = this.programs.pack; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); for (const k of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl.NEAREST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.tex[slot], 0, layer); gl.viewport(0, 0, size, size); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.useProgram(p); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(u.uSrc, 0); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(t)
  }
  layers(slot, w, h, count, { srgb = false, mips = true, aniso = 0, wrap = 'REPEAT' } = {}) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t)
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h, count)
    for (const [k, v] of [['MIN_FILTER', mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl[wrap]], ['WRAP_T', gl[wrap]]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl['TEXTURE_' + k], v)
    if (aniso && this.aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
    this.tex[slot] = t; return { put: (i, src) => { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); if (src instanceof Uint8Array) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, src) }, done: () => { if (mips) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY) } } }
  }
  sky(img) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D)
    for (const [k, v] of [['MIN_FILTER', gl.LINEAR_MIPMAP_LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.REPEAT], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], v)
    this.tex.sky = t
  }
  target(name, w, h, { samples = 0, depth = false, mips = false, bytes = false } = {}) {
    const gl = this.gl, old = this.targets[name]; w = Math.max(1, w | 0); h = Math.max(1, h | 0)
    if (old && old.w === w && old.h === h && old.samples === samples) return old
    if (old) { gl.deleteFramebuffer(old.fb); old.tex && gl.deleteTexture(old.tex); old.rb && gl.deleteRenderbuffer(old.rb); old.db && gl.deleteRenderbuffer(old.db) }
    const fmt = this.hdr && !bytes ? gl.R11F_G11F_B10F : gl.RGBA8, fb = gl.createFramebuffer(), t = { w, h, samples, fb }; gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    if (samples) { t.rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, t.rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, t.rb) } else {
      t.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t.tex); t.levels = mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1; gl.texStorage2D(gl.TEXTURE_2D, t.levels, fmt, w, h)
      for (const [k, v] of [['MIN_FILTER', mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], v)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0)
    }
    if (depth) { t.db = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, t.db); if (samples) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h); else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.db) }
    return (this.targets[name] = t)
  }
  // ---- passes
  use(name, vp, view) {
    const gl = this.gl, { p, u } = this.programs[name]; gl.useProgram(p)
    const L = this.look, T = this.tex, set = (k, f, ...v) => { if (u[k]) gl[f](u[k], ...v) }
    set('uVP', 'uniformMatrix4fv', false, vp); set('uFlip', 'uniform1f', view.flip ?? -1000); set('uTime', 'uniform1f', this.time); set('uMa', 'uniform4fv', this.ma); set('uMb', 'uniform4fv', this.mb)
    if (u.uEye) {
      set('uEye', 'uniform3fv', view.eye); set('uSun', 'uniform3fv', SUN); set('uSunColor', 'uniform3fv', L.sunColor); set('uHaze', 'uniform3fv', L.haze); set('uRes', 'uniform2f', view.w || 1, view.h || 1); set('uSkyTurn', 'uniform1f', L.skyTurn); set('uSkyGain', 'uniform1f', L.skyGain)
      set('uMirrorY', 'uniform1f', view.mirrorY ?? -1000); set('uMirrorOn', 'uniform1f', view.mirror ? 1 : 0); set('uLit', 'uniform1f', this.lit); set('uSunOn', 'uniform1f', T.sun && !view.noSun ? 1 : 0); set('uHazeK', 'uniform1f', view.haze ?? 0); set('uGlow', 'uniform1f', view.glow ?? 1); if (T.sun) set('uSunVP', 'uniformMatrix4fv', false, this.sunVP)
    }
    const bind = (unit, kind, tex, k) => { if (!u[k]) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, tex); gl.uniform1i(u[k], unit) }
    bind(0, gl.TEXTURE_2D_ARRAY, T.alb, 'uAlb'); bind(1, gl.TEXTURE_2D_ARRAY, T.nr, 'uNR'); bind(2, gl.TEXTURE_2D_ARRAY, T.prints, 'uPrints'); bind(3, gl.TEXTURE_2D_ARRAY, T.light, 'uLight'); bind(4, gl.TEXTURE_2D, T.sun || this.noShadow(), 'uSunMap'); bind(5, gl.TEXTURE_CUBE_MAP, this.blank.cube, 'uEnv'); bind(6, gl.TEXTURE_2D, view.mirror || this.blank.flat, 'uMirror'); bind(7, gl.TEXTURE_2D, T.sky, 'uSky'); bind(8, gl.TEXTURE_2D, T.vlight, 'uVLight')
    gl.activeTexture(gl.TEXTURE5); this.room = this.open = undefined
    return u
  }
  noShadow() {
    if (this._none) return this._none
    const gl = this.gl, t = this._none = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, 1, 1); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); return t
  }
  roomFor(u, zone, view) {
    if (!u.uEnvOn) return
    const open = /^(out|far|P)/.test(zone); if (open !== this.open) { this.open = open; this.gl.uniform1f(u.uHazeK, open ? view.haze ?? 0 : 0) }
    const gl = this.gl, r = view.noEnv ? null : this.probes.get(zone) || this.probes.get(zone.slice(0, -1)) || this.probes.get('out')
    if (r === this.room) return
    this.room = r; gl.uniform1f(u.uEnvOn, r ? 1 : 0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, r ? r.tex : this.blank.cube)
    if (r) { gl.uniform3fv(u.uProbe, r.p); gl.uniform3fv(u.uBox0, r.box ? r.box[0] : [0, 0, 0]); gl.uniform3fv(u.uBox1, r.box ? r.box[1] : [0, 0, 0]) }
  }
  visible(vp, view) {
    const ps = planes(vp), out = [], e = view.eye
    for (const c of this.chunks) {
      if (view.sees && !view.sees(c.zone)) continue
      let { min, max } = c; if (view.flip > -900) { min = [min[0], 2 * view.flip - c.max[1], min[2]]; max = [max[0], 2 * view.flip - c.min[1], max[2]]; if (c.max[1] < view.flip + 0.01) continue }
      if (ps.some((p) => p[0] * (p[0] > 0 ? max[0] : min[0]) + p[1] * (p[1] > 0 ? max[1] : min[1]) + p[2] * (p[2] > 0 ? max[2] : min[2]) + p[3] < 0)) continue
      const d = [0, 1, 2].reduce((s, k) => s + Math.max(min[k] - e[k], 0, e[k] - max[k]) ** 2, 0); out.push({ c, d })
    }
    return out.sort((a, b) => a.d - b.d).map((q) => q.c)
  }
  pass(vp, view) {
    const gl = this.gl, list = this.visible(vp, view); this.lastVisible = list
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(view.flip > -900 ? gl.CCW : gl.CW)
    const run = (pipe, prog) => {
      const some = list.filter((c) => c.ranges[pipe][1]); if (!some.length) return
      const u = this.use(prog, vp, view)
      for (const c of pipe === 'glass' ? some.reverse() : some) { this.roomFor(u, c.zone, view); if (u.uBase) gl.uniform1i(u.uBase, c.base); const [o, n] = c.ranges[pipe]; gl.bindVertexArray(c.vao); gl.drawElements(gl.TRIANGLES, n, c.type, o * c.size); this.stats.draws++; this.stats.triangles += n / 3 }
    }
    run('solid', view.mirror ? 'polish' : 'solid'); run('print', 'print')
    gl.disable(gl.CULL_FACE); run('leaf', 'leaf')
    if (!view.noSky) { const { p, u } = this.programs.sky; gl.useProgram(p); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.bindVertexArray(this.empty); gl.uniformMatrix4fv(u.uInv, false, invert(view.turn)); gl.uniform3fv(u.uHaze, this.look.haze); gl.uniform3fv(u.uSun, SUN); gl.uniform1f(u.uSkyTurn, this.look.skyTurn); gl.uniform1f(u.uSkyGain, this.look.skyGain); gl.uniform1f(u.uFlip, view.flip ?? -1000); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, this.tex.sky); gl.uniform1i(u.uSky, 7); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS) }
    if (!view.noGlass) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); run('glass', 'glass'); gl.disable(gl.BLEND); gl.depthMask(true) }
    gl.bindVertexArray(null)
  }
  // The sun's own view of the whole place, drawn once.
  castSun(size = 4096) {
    const gl = this.gl, up = [0, 1, 0], a = SUN.map((v) => -v), n = (v) => { const l = Math.hypot(...v); return v.map((q) => q / l) }, X = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
    const right = n(X(up, a)), top = X(a, right), { min, max } = this.bounds, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
    for (let i = 0; i < 8; i++) { const p = [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]];[right, top, a].forEach((v, k) => { const d = v[0] * p[0] + v[1] * p[1] + v[2] * p[2]; lo[k] = Math.min(lo[k], d); hi[k] = Math.max(hi[k], d) }) }
    const m = new Float32Array(16);[right, top, a].forEach((v, k) => { const s = 2 / (hi[k] - lo[k]); m[k] = v[0] * s; m[4 + k] = v[1] * s; m[8 + k] = v[2] * s; m[12 + k] = -1 - lo[k] * s }); m[15] = 1; this.sunVP = m
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size)
    for (const [k, v] of [['COMPARE_MODE', gl.COMPARE_REF_TO_TEXTURE], ['COMPARE_FUNC', gl.LEQUAL], ['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], v)
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE)
    gl.viewport(0, 0, size, size); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2)
    for (const [prog, pipes] of [['depth', ['solid', 'print']], ['depthLeaf', ['leaf']]]) { const { p, u } = this.programs[prog]; gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, m); gl.uniform1f(u.uFlip, -1000); if (u.uVLight) { gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, this.tex.vlight); gl.uniform1i(u.uVLight, 8) } if (u.uPrints) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex.prints); gl.uniform1i(u.uPrints, 2) } for (const c of this.chunks) for (const k of pipes) { const [o, q] = c.ranges[k]; if (q) { gl.bindVertexArray(c.vao); gl.drawElements(gl.TRIANGLES, q, c.type, o * c.size) } } }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); if (this.tex.sun) gl.deleteTexture(this.tex.sun); this.tex.sun = t
  }
  // The surroundings seen from the middle of a room, for reflections in metal, glass and polish.
  shootRoom(room, size = 128, sees) {
    const gl = this.gl, t = gl.createTexture(), fmt = this.hdr ? gl.R11F_G11F_B10F : gl.RGBA8, fb = gl.createFramebuffer(), db = gl.createRenderbuffer()
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, Math.log2(size) + 1, fmt, size, size); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.bindRenderbuffer(gl.RENDERBUFFER, db); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, size, size); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, db)
    // Cube faces: ahead, s and t of each face as OpenGL lays them out.
    const faces = [[[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]]]
    faces.forEach(([a, s, tt], i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, t, 0); gl.viewport(0, 0, size, size); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      const vp = camera(room.p, s, tt, a, 1, 1), view = { eye: room.p, turn: camera([0, 0, 0], s, tt, a, 1, 1), noEnv: true, w: size, h: size, sees, haze: room.haze || 0 }
      // s, t, ahead is a right-handed set on some faces, so the turning direction of a face differs.
      const d = s[0] * (tt[1] * a[2] - tt[2] * a[1]) + s[1] * (tt[2] * a[0] - tt[0] * a[2]) + s[2] * (tt[0] * a[1] - tt[1] * a[0]); this.cubePass(vp, view, d > 0)
    })
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(db)
    this.probes.set(room.name, { ...room, tex: t })
  }
  cubePass(vp, view, same) {
    const gl = this.gl, ff = gl.frontFace.bind(gl), swap = !same; if (swap) gl.frontFace = (m) => ff(m === gl.CW ? gl.CCW : gl.CW)
    try { this.pass(vp, view) } finally { delete gl.frontFace }
  }
  // The brightness arrives a frame or two later, so the picture never waits for it.
  readMeter(m) {
    const gl = this.gl; if (this.waiting) return
    const b = this.pbo ||= gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, m.w * m.h * 4, gl.STREAM_READ); gl.readPixels(0, 0, m.w, m.h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    this.waiting = { sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), w: m.w, h: m.h }; gl.flush()
  }
  // Mean of the middle of the picture, on the logarithmic scale; null while there is nothing new.
  brightness(wait = false) {
    const gl = this.gl, q = this.waiting; if (!q) return null
    const s = wait ? (gl.finish(), gl.CONDITION_SATISFIED) : gl.clientWaitSync(q.sync, 0, 0); if (s === gl.TIMEOUT_EXPIRED || s === gl.WAIT_FAILED) return null
    const d = this.bytes ||= new Uint8Array(q.w * q.h * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteSync(q.sync); this.waiting = null
    let sum = 0, n = 0; for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) { const dx = (x + 0.5) / q.w * 2 - 1, dy = (y + 0.5) / q.h * 2 - 1, k = Math.exp(-1.6 * dx * dx - 1.8 * dy * dy), o = (y * q.w + x) * 4; sum += k * d[o]; n += k }
    return 2 ** ((sum / n / 255) * 11 - 9)
  }
  // The exposure for such a brightness: dark rooms are lifted and bright ones held back, but not all the way, as the eye does it.
  auto(lum) { return Math.min(3, Math.max(0.75, 1.5 * (0.24 / Math.max(lum, 0.004)) ** 0.62)) }
  frame(cam, q) {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height, { eye, yaw, pitch } = cam, sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch)
    const right = [cy, 0, -sy], ahead = [sy * cp, sp, cy * cp], up = [-sy * sp, cp, -cy * sp], f = cam.zoom, j = cam.jitter || [0, 0]
    const vp = camera(eye, right, up, ahead, f / (W / H), f), turn = camera([0, 0, 0], right, up, ahead, f / (W / H), f)
    if (j[0] || j[1]) for (let i = 0; i < 4; i++) { vp[i * 4] += vp[i * 4 + 3] * j[0] / W * 2; vp[i * 4 + 1] += vp[i * 4 + 3] * j[1] / H * 2 }
    this.stats = { draws: 0, triangles: 0 }
    const base = { eye, turn, w: W, h: H, sees: cam.sees, haze: cam.haze }
    let mirror = null
    if (q.mirror && cam.floor != null) {
      const m = this.target('mirror', W * q.mirror, H * q.mirror, { depth: true, mips: true }); gl.bindFramebuffer(gl.FRAMEBUFFER, m.fb); gl.viewport(0, 0, m.w, m.h); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      this.pass(vp, { ...base, eye: [eye[0], 2 * cam.floor - eye[1], eye[2]], flip: cam.floor, noGlass: !q.glassInMirror, w: m.w, h: m.h })
      gl.bindTexture(gl.TEXTURE_2D, m.tex); gl.generateMipmap(gl.TEXTURE_2D); mirror = m.tex
    }
    const ms = q.samples && this.hdr ? Math.min(q.samples, gl.getParameter(gl.MAX_SAMPLES)) : 0, main = this.target('main', W, H, { samples: ms, depth: true })
    gl.bindFramebuffer(gl.FRAMEBUFFER, main.fb); gl.viewport(0, 0, W, H); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    this.pass(vp, { ...base, mirror, mirrorY: cam.floor })
    let src = main
    if (ms) { src = this.target('flat', W, H); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, main.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, src.fb); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST) }
    this.belts = this.lastVisible.some((c) => c.belt)
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindVertexArray(this.empty); gl.activeTexture(gl.TEXTURE0)
    const quad = (prog, tex, to, set) => { const { p, u } = this.programs[prog]; gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.viewport(0, 0, to ? to.w : W, to ? to.h : H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u.uSrc, 0); set?.(u); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    if (q.meter) { const m = this.target('meter', 24, 14, { bytes: true }); quad('meter', src.tex, m); this.readMeter(m) }
    const steps = q.bloom ? 5 : 0, chain = []
    for (let i = 0, w = W >> 1, h = H >> 1; i < steps; i++, w >>= 1, h >>= 1) { const t = this.target('b' + i, w, h); quad('down', i ? chain[i - 1].tex : src.tex, t, (u) => gl.uniform1f(u.uFirst, i ? 0 : 1)); chain.push(t) }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    for (let i = steps - 1; i > 0; i--) quad('up', chain[i].tex, chain[i - 1], (u) => gl.uniform1f(u.uK, 0.85))
    gl.disable(gl.BLEND)
    quad('finish', src.tex, null, (u) => { gl.uniform1f(u.uExposure, cam.exposure); gl.uniform1f(u.uSharp, q.sharp ?? 0.25); gl.uniform1f(u.uBloomK, steps ? 0.16 : 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, steps ? chain[0].tex : this.blank.flat); gl.uniform1i(u.uBloom, 1) })
    gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST)
  }
}
