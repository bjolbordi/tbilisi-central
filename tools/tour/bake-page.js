// Computes the light of the station by following light paths on the graphics card: lamps, sky and
// sunshine with up to four reflections. Runs in the lab page (bake.mjs). The result is
//   light/N.webp   light map pages, colour = sqrt(light / LIGHT_RANGE)
//   light/v.webp   the same for every vertex outside the light map, one pixel each, lossless
// Direct sunshine is not in it: the browser adds that itself, with a sharp shadow.
import { STRIDE, PAGE, MATERIALS } from '/tour/kit.js'
import { build } from '/tour/build.js'
import { SUN, LIGHT_RANGE } from '/tour/render.js'

const W = 2048 // width of the data textures
// Warm lamps look nearly white to a visitor, whose eyes are used to them: most of their colour is taken out.
const balance = (v) => v * 0.4 + 0.58
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
// ---- a bounding volume tree over all triangles (binned surface area heuristic)
function tree(tri, n) {
  const c = new Float32Array(n * 3), lo = new Float32Array(n * 3), hi = new Float32Array(n * 3), id = new Uint32Array(n)
  for (let i = 0; i < n; i++) { id[i] = i; for (let k = 0; k < 3; k++) { const a = tri[i * 9 + k], b = tri[i * 9 + 3 + k], d = tri[i * 9 + 6 + k]; lo[i * 3 + k] = Math.min(a, b, d); hi[i * 3 + k] = Math.max(a, b, d); c[i * 3 + k] = (lo[i * 3 + k] + hi[i * 3 + k]) / 2 } }
  const nodes = [], B = 16, stack = [[0, n, -1, 0]]
  while (stack.length) {
    const [s, e, parent, side] = stack.pop(), node = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], s, n: 0, l: 0, r: 0 }, me = nodes.push(node) - 1; if (parent >= 0) nodes[parent][side ? 'r' : 'l'] = me
    const cl = [1e9, 1e9, 1e9], ch = [-1e9, -1e9, -1e9]
    for (let i = s; i < e; i++) { const t = id[i] * 3; for (let k = 0; k < 3; k++) { if (lo[t + k] < node.min[k]) node.min[k] = lo[t + k]; if (hi[t + k] > node.max[k]) node.max[k] = hi[t + k]; if (c[t + k] < cl[k]) cl[k] = c[t + k]; if (c[t + k] > ch[k]) ch[k] = c[t + k] } }
    const count = e - s; let best = Infinity, axis = -1, cut = 0
    if (count > 2) for (let k = 0; k < 3; k++) {
      const w = ch[k] - cl[k]; if (w < 1e-6) continue
      const cnt = new Uint32Array(B), bl = new Float32Array(B * 3).fill(1e9), bh = new Float32Array(B * 3).fill(-1e9), f = (B * 0.9999) / w
      for (let i = s; i < e; i++) { const t = id[i] * 3, b = ((c[t + k] - cl[k]) * f) | 0; cnt[b]++; for (let q = 0; q < 3; q++) { if (lo[t + q] < bl[b * 3 + q]) bl[b * 3 + q] = lo[t + q]; if (hi[t + q] > bh[b * 3 + q]) bh[b * 3 + q] = hi[t + q] } }
      const area = (l, h) => { const x = h[0] - l[0], y = h[1] - l[1], z = h[2] - l[2]; return x < 0 ? 0 : x * y + y * z + z * x }, L = [], l = [1e9, 1e9, 1e9], h = [-1e9, -1e9, -1e9]; let m = 0
      for (let b = 0; b < B - 1; b++) { m += cnt[b]; for (let q = 0; q < 3; q++) { l[q] = Math.min(l[q], bl[b * 3 + q]); h[q] = Math.max(h[q], bh[b * 3 + q]) } L.push(m * area(l, h)) } l.fill(1e9); h.fill(-1e9); m = 0
      for (let b = B - 1; b > 0; b--) { m += cnt[b]; for (let q = 0; q < 3; q++) { l[q] = Math.min(l[q], bl[b * 3 + q]); h[q] = Math.max(h[q], bh[b * 3 + q]) } const cost = L[b - 1] + m * area(l, h); if (cost < best) { best = cost; axis = k; cut = b } }
    }
    const full = (() => { const x = node.max[0] - node.min[0], y = node.max[1] - node.min[1], z = node.max[2] - node.min[2]; return x * y + y * z + z * x })()
    if (axis < 0 || (count <= 4 && best + full >= count * full)) { if (count <= 8 || axis < 0) { node.n = count; continue } }
    const f = (B * 0.9999) / (ch[axis] - cl[axis]); let i = s, j = e - 1
    while (i <= j) { if ((((c[id[i] * 3 + axis] - cl[axis]) * f) | 0) < cut) i++; else { const t = id[i]; id[i] = id[j]; id[j--] = t } }
    if (i === s || i === e) { node.n = count; continue }
    stack.push([i, e, me, 1], [s, i, me, 0])
  }
  return { nodes, id }
}
// Nearest thing a ray meets, on the processor: used only to choose lamps for each part of the space.
function blocked(T, tri, o, d, far) {
  const st = [0], inv = d.map((v) => 1 / (Math.abs(v) < 1e-9 ? 1e-9 : v))
  while (st.length) { const n = T.nodes[st.pop()]; let a = 0, b = far; for (let k = 0; k < 3; k++) { const p = (n.min[k] - o[k]) * inv[k], q = (n.max[k] - o[k]) * inv[k]; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)) } if (a > b) continue
    if (!n.n) { st.push(n.l, n.r); continue }
    for (let i = n.s; i < n.s + n.n; i++) { const t = T.id[i] * 9, e1 = [tri[t + 3] - tri[t], tri[t + 4] - tri[t + 1], tri[t + 5] - tri[t + 2]], e2 = [tri[t + 6] - tri[t], tri[t + 7] - tri[t + 1], tri[t + 8] - tri[t + 2]], p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (Math.abs(det) < 1e-10) continue; const s = [o[0] - tri[t], o[1] - tri[t + 1], o[2] - tri[t + 2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det; if (u < 0 || u > 1) continue; const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) continue; const h = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det; if (h > 1e-3 && h < far - 2e-2) return true } }
  return false
}

const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp usampler2D;\n'
const TRACE = (o) => HEAD + `
uniform sampler2D uNodes,uTris,uLights,uCells,uSky,uCharts,uIds,uPos,uNrm,uMid;uniform float uSkyTurn,uSkyGain;uniform vec3 uSun,uSunColor,uHaze,uCell0;uniform ivec3 uCellN;uniform float uCellSize;uniform int uSeed,uMode;
layout(location=0) out vec4 sum;layout(location=1) out vec4 aux;
const float PI=3.14159265;
ivec2 at(int i){return ivec2(i&${W - 1},i>>${Math.log2(W)});}
uvec4 S;
uint rn(){S.x+=S.w;S.y^=S.x<<5u;S.y=S.y*1664525u+1013904223u;S.z^=S.y>>16u;S.w=S.w*69069u+S.z+1u;uint r=S.x^S.y^S.z^S.w;r^=r>>16u;r*=0x7feb352du;r^=r>>15u;r*=0x846ca68bu;r^=r>>16u;return r;}
float rnd(){return float(rn()>>8u)/16777216.;}
struct Hit{float t;int tri;bool front;};
bool boxHit(vec3 a,vec3 b,vec3 o,vec3 inv,float far,out float t0){vec3 p=(a-o)*inv,q=(b-o)*inv,m=min(p,q),M=max(p,q);t0=max(max(m.x,m.y),max(m.z,0.));return t0<=min(min(M.x,M.y),min(M.z,far));}
// any: stop at the first thing in the way.
Hit trace(vec3 o,vec3 d,float far,bool any){
 Hit h=Hit(far,-1,true);vec3 inv=1./mix(d,vec3(1e-9),lessThan(abs(d),vec3(1e-9)));int st[30];int sp=0,n=0;
 for(int g=0;g<900;g++){
  vec4 A=texelFetch(uNodes,at(n*2),0),B=texelFetch(uNodes,at(n*2+1),0);int cnt=int(B.w);
  if(cnt>0){int s=int(A.w);
   for(int i=s;i<s+cnt;i++){vec4 v0=texelFetch(uTris,at(i*4),0);vec3 e1=texelFetch(uTris,at(i*4+1),0).xyz,e2=texelFetch(uTris,at(i*4+2),0).xyz;
    vec3 p=cross(d,e2);float det=dot(e1,p);if(abs(det)<1e-11)continue;float id=1./det;vec3 q=o-v0.xyz;float u=dot(q,p)*id;if(u<0.||u>1.)continue;vec3 r=cross(q,e1);float v=dot(d,r)*id;if(v<0.||u+v>1.)continue;float t=dot(e2,r)*id;
    if(t<1e-4||t>=h.t)continue;int kind=int(v0.w);if((kind&1)==1&&rnd()<.5)continue;
    h.t=t;h.tri=i;h.front=(kind&2)==2||dot(cross(e1,e2),d)<0.;if(any)return h;}
   if(sp==0)break;n=st[--sp];continue;}
  int l=int(A.w),r=-cnt;float tl,tr;vec4 a0=texelFetch(uNodes,at(l*2),0),a1=texelFetch(uNodes,at(l*2+1),0),b0=texelFetch(uNodes,at(r*2),0),b1=texelFetch(uNodes,at(r*2+1),0);
  bool hl=boxHit(a0.xyz,a1.xyz,o,inv,h.t,tl),hr=boxHit(b0.xyz,b1.xyz,o,inv,h.t,tr);
  if(hl&&hr){if(tl<tr){if(sp<30)st[sp++]=r;n=l;}else{if(sp<30)st[sp++]=l;n=r;}}else if(hl)n=l;else if(hr)n=r;else{if(sp==0)break;n=st[--sp];}
 }
 return h;}
vec3 sky(vec3 d){float az=atan(d.z,d.x)/(2.*PI);vec3 s=textureLod(uSky,vec2(az+uSkyTurn,clamp(1.-asin(clamp(d.y,-1.,1.))/(PI*.5),.004,.985)),3.).rgb*uSkyGain;return mix(uHaze*.55,s,smoothstep(-.01,.09,d.y));}
mat3 frame(vec3 n){float s=n.z>=0.?1.:-1.,a=-1./(s+n.z),b=n.x*n.y*a;return mat3(vec3(1.+s*n.x*n.x*a,s*b,-s*n.x),vec3(b,s+n.y*n.y*a,-n.y),n);}
// Light arriving straight from one lamp, chosen by how much each could give at this place.
vec3 lamps(vec3 p,vec3 n){
 ivec3 c=ivec3(floor((p-uCell0)/uCellSize));if(any(lessThan(c,ivec3(0)))||any(greaterThanEqual(c,uCellN)))return vec3(0.);
 int cell=c.x+uCellN.x*(c.z+uCellN.z*c.y);float u=rnd(),lo=0.;
 for(int i=0;i<32;i++){vec2 e=texelFetch(uCells,ivec2(i,cell),0).xy;if(e.x<0.)return vec3(0.);if(u<=e.y||i==31){float prob=e.y-lo;if(prob<=0.)return vec3(0.);int L=int(e.x);vec4 a=texelFetch(uLights,ivec2(0,L),0),b=texelFetch(uLights,ivec2(1,L),0),t=texelFetch(uLights,ivec2(2,L),0);
   vec3 q=a.xyz+vec3((rnd()-.5)*b.x,-.012,(rnd()-.5)*b.y),d=q-p;float r2=dot(d,d),r=sqrt(r2);d/=r;float cs=dot(n,d),cl=d.y;if(cs<=0.||cl<=0.)return vec3(0.);
   if(trace(p,d,r-.015,true).tri>=0)return vec3(0.);return t.rgb*b.z*min(cs*cl*b.x*b.y/(PI*max(r2,.02)),6.)/prob;}
  lo=e.y;}
 return vec3(0.);}
void main(){
 ivec2 px=ivec2(gl_FragCoord.xy);vec3 p,n;S=uvec4(px.x,px.y,uSeed*7919+13,px.x*1973+px.y*9277+uSeed*26699);rn();rn();
 if(uMode==0){float id=texelFetch(uIds,px,0).r;if(id<.5)discard;int k=int(id)-1;vec4 A=texelFetch(uCharts,at(k*5),0),B=texelFetch(uCharts,at(k*5+1),0),C=texelFetch(uCharts,at(k*5+2),0),D=texelFetch(uCharts,at(k*5+3),0),N=texelFetch(uCharts,at(k*5+4),0);
  vec2 q=clamp((vec2(px)+vec2(rnd(),rnd())-.5-vec2(A.w,B.w)-.0)/max(vec2(C.w,D.w)-1.,vec2(1.)),.004,.996);p=mix(mix(A.xyz,B.xyz,q.x),mix(D.xyz,C.xyz,q.x),q.y);n=N.xyz;
 }else{vec4 a=texelFetch(uPos,px,0);if(a.w<.5)discard;n=texelFetch(uNrm,px,0).xyz;vec3 m=texelFetch(uMid,px,0).xyz;p=mix(a.xyz,m,.06+.4*rnd());}
 p+=n*.004;vec3 L=vec3(0.),T=vec3(1.);float bad=0.;
 L+=lamps(p,n);
 for(int b=0;b<${o.bounces};b++){
  float r=sqrt(rnd()),f=6.2831853*rnd();vec3 d=normalize(frame(n)*vec3(r*cos(f),r*sin(f),sqrt(max(0.,1.-r*r))));
  Hit h=trace(p,d,1e6,false);
  if(h.tri<0){L+=T*min(sky(d),vec3(6.));break;}
  if(!h.front){if(b==0)bad=1.;break;}
  vec4 v0=texelFetch(uTris,at(h.tri*4),0);vec3 e1=texelFetch(uTris,at(h.tri*4+1),0).xyz,e2=texelFetch(uTris,at(h.tri*4+2),0).xyz;vec4 al=texelFetch(uTris,at(h.tri*4+3),0);
  vec3 g=normalize(cross(e1,e2));if(dot(g,d)>0.)g=-g;p=p+d*h.t+g*.003;n=g;T*=al.rgb;L+=T*al.w;
  vec3 e=lamps(p,n);float s=dot(n,uSun);if(s>0.&&trace(p,uSun,1e6,true).tri<0)e+=uSunColor*s/PI;
  L+=T*min(e,vec3(8.));
  float q=max(T.r,max(T.g,T.b));if(b>1){if(rnd()>q)break;T/=max(q,.05);}
 }
 if(bad>.5){sum=vec4(0.);aux=vec4(0.,1.,0.,0.);return;}
 L=min(L,vec3(12.));float y=dot(L,vec3(.3,.55,.15));sum=vec4(L,1.);aux=vec4(y*y,0.,0.,0.);
}`
const FULL = '#version 300 es\nvoid main(){gl_Position=vec4(vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2))*2.-1.,0.,1.);}'
// Smooths what is left of the noise, never across the edge of a surface.
const CLEAN = HEAD + `uniform sampler2D uSrc,uIds;uniform int uStep;out vec4 o;
void main(){ivec2 p=ivec2(gl_FragCoord.xy);float id=texelFetch(uIds,p,0).r;vec4 c=texelFetch(uSrc,p,0);if(id<.5){o=vec4(0.,0.,0.,-1.);return;}
 bool ok=c.a>=0.;float y=dot(c.rgb,vec3(.3,.55,.15));vec3 s=vec3(0.);float w=0.,v=0.;
 const float K[3]=float[3](.375,.25,.0625);
 for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){ivec2 q=p+ivec2(i,j)*uStep;if(any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,textureSize(uSrc,0))))continue;if(texelFetch(uIds,q,0).r!=id)continue;vec4 e=texelFetch(uSrc,q,0);if(e.a<0.)continue;
  float d=dot(e.rgb,vec3(.3,.55,.15))-y,k=K[abs(i)]*K[abs(j)]*(ok?exp(-d*d/(12.*max(c.a,1e-6)+.0004*y*y+1e-7)):1.);s+=e.rgb*k;v+=e.a*k*k;w+=k;}
 o=w>0.?vec4(s/w,v/(w*w)):vec4(c.rgb,-1.);}`
// First the uncertainty itself is evened out: with few samples a dark place would call itself certain.
const EVEN = HEAD + `uniform sampler2D uSrc,uIds;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 c=texelFetch(uSrc,p,0);float id=texelFetch(uIds,p,0).r;o=c;if(id<.5||c.a<0.)return;float s=0.,w=0.;for(int i=-3;i<=3;i++)for(int j=-3;j<=3;j++){ivec2 q=p+ivec2(i,j);if(any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,textureSize(uSrc,0))))continue;if(texelFetch(uIds,q,0).r!=id)continue;float a=texelFetch(uSrc,q,0).a;if(a<0.)continue;s+=a;w+=1.;}o.a=max(s/w,c.a*.5);}`
// Fills the places inside walls and furniture, and a border round each surface, from their neighbours.
const GROW = HEAD + `uniform sampler2D uSrc;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 c=texelFetch(uSrc,p,0);if(c.a>=0.){o=c;return;}vec3 s=vec3(0.);float w=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ivec2 q=clamp(p+ivec2(i,j),ivec2(0),textureSize(uSrc,0)-1);vec4 e=texelFetch(uSrc,q,0);if(e.a>=0.){s+=e.rgb;w+=1.;}}o=w>0.?vec4(s/w,0.):vec4(0.,0.,0.,-1.);}`

export async function bake({ samples = 128, bounces = 4, sky: skyUrl, prints, skyTurn, skyGain, sunColor, haze, albedo, gain = {} }, say) {
  const t0 = performance.now(), k = build(), chunks = [...k.chunks.values()].filter((c) => c.count), stats = k.stats()
  const gl = document.createElement('canvas').getContext('webgl2'); if (!gl.getExtension('EXT_color_buffer_float') || !gl.getExtension('EXT_float_blend')) throw new Error('float targets missing'); gl.getExtension('OES_texture_float_linear')
  const load = async (u) => createImageBitmap(await (await fetch(u)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  // small copies of the print sheets give the average colour of a sign
  const small = await Promise.all(prints.map(async (u) => { const c = new OffscreenCanvas(256, 256).getContext('2d'); c.drawImage(await load(u), 0, 0, 256, 256); return c.getImageData(0, 0, 256, 256).data }))
  const average = (layer, u0, v0, u1, v1) => { const d = small[layer], x0 = Math.floor(u0 * 256), x1 = Math.max(x0 + 1, Math.ceil(u1 * 256)), y0 = Math.floor(v0 * 256), y1 = Math.max(y0 + 1, Math.ceil(v1 * 256)); const s = [0, 0, 0]; let n = 0; for (let y = y0; y < Math.min(256, y1); y += 2) for (let x = x0; x < Math.min(256, x1); x += 2) { const q = (y * 256 + x) * 4; if (d[q + 3] < 40) continue; for (let e = 0; e < 3; e++) s[e] += linear(d[q + e] / 255); n++ } return n ? s.map((v) => v / n) : [0.3, 0.3, 0.3] }
  // ---- triangles
  let count = 0; for (const c of chunks) for (const l of ['solid', 'print', 'leaf']) count += c.index[l].length / 3
  const tri = new Float32Array(count * 9), col = new Float32Array(count * 4), kind = new Uint8Array(count); let n = 0
  for (const c of chunks) for (const l of ['solid', 'print', 'leaf']) { const ix = c.index[l]; for (let i = 0; i < ix.length; i += 3) {
    if (ix[i + 1] > ix[i + 2]) { kind[n - 1] |= 2; kind[n - 2] |= 2; continue } // the back of a two-sided face
    const o = ix[i] * STRIDE, m = MATERIALS[c.b[o + 15] & 127]; for (let v = 0; v < 3; v++) for (let q = 0; q < 3; q++) tri[n * 9 + v * 3 + q] = c.f[(ix[i + v] * STRIDE) / 4 + q]
    let a; if (l === 'solid') a = albedo[m.tex].map((v) => linear(v / 255)); else { const U = [], V = []; for (let v = 0; v < 3; v++) { U.push(c.f[(ix[i + v] * STRIDE) / 4 + 4]); V.push(c.f[(ix[i + v] * STRIDE) / 4 + 5]) } const L = Math.floor(Math.min(...U)); a = average(L, Math.min(...U) - L, Math.min(...V), Math.max(...U) - L, Math.max(...V)) }
    const glow = m.name === 'belt' ? 0 : c.b[o + 31] / 16, own = m.name === 'lamp' || m.name === 'glow'; for (let q = 0; q < 3; q++) { const t = c.b[o + 28 + q] / 255; col[n * 4 + q] = own ? 0.7 : Math.min(0.86, a[q] * t * t) * (m.metal > 0.5 ? 0.75 : 1) } col[n * 4 + 3] = own ? 0 : glow; kind[n] = l === 'leaf' ? 3 : 0; n++ } }
  const T = tree(tri, n); say(`${n} triangles, ${T.nodes.length} nodes, ${stats.lights} lamps, ${stats.charts} surfaces on ${stats.pages} pages, ${stats.vertices} vertices, ${((performance.now() - t0) / 1000).toFixed(1)} s`)
  const tex = (w, h, data, fmt = [gl.RGBA32F, gl.RGBA, gl.FLOAT]) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, fmt[0], w, h, 0, fmt[1], fmt[2], data); for (const [p, v] of [['MIN_FILTER', gl.NEAREST], ['MAG_FILTER', gl.NEAREST], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + p], v); return t }
  const table = (len, fill) => { const h = Math.ceil(len / W), d = new Float32Array(W * h * 4); fill(d); return tex(W, h, d) }
  const nodes = table(T.nodes.length * 2, (d) => T.nodes.forEach((q, i) => { d.set(q.min, i * 8); d.set(q.max, i * 8 + 4); d[i * 8 + 3] = q.n ? q.s : q.l; d[i * 8 + 7] = q.n ? q.n : -q.r }))
  const tris = table(n * 4, (d) => { for (let i = 0; i < n; i++) { const t = T.id[i] * 9, o = i * 16; for (let q = 0; q < 3; q++) { d[o + q] = tri[t + q]; d[o + 4 + q] = tri[t + 3 + q] - tri[t + q]; d[o + 8 + q] = tri[t + 6 + q] - tri[t + q]; d[o + 12 + q] = col[T.id[i] * 4 + q] } d[o + 3] = kind[T.id[i]]; d[o + 15] = col[T.id[i] * 4 + 3] } })
  // ---- lamps, and for every cell of the space the ones that matter there
  for (const l of k.lights) l.power *= gain[Object.keys(gain).filter((p) => l.zone.startsWith(p)).sort((a, b) => b.length - a.length)[0]] ?? 1
  const LN = k.lights.length, ld = new Float32Array(LN * 16); k.lights.forEach((l, i) => { ld.set([...l.p, 0, l.w, l.d, l.power, 0, ...l.tint.map((v) => balance(linear(v / 255))), 0], i * 16) }); const lights = tex(4, LN, ld)
  const size = 3.2, C0 = [-64, -5.4, -64], CN = [66, 12, 47], cells = CN[0] * CN[1] * CN[2], cd = new Float32Array(cells * 32 * 2).fill(-1); let seed = 1; const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }
  for (let y = 0; y < CN[1]; y++) for (let z = 0; z < CN[2]; z++) for (let x = 0; x < CN[0]; x++) {
    const m = [C0[0] + (x + 0.5) * size, C0[1] + (y + 0.5) * size, C0[2] + (z + 0.5) * size], list = []
    for (let i = 0; i < LN; i++) { const l = k.lights[i], dy = l.p[1] - m[1]; if (dy < -size * 0.5) continue; const r2 = (l.p[0] - m[0]) ** 2 + dy * dy + (l.p[2] - m[2]) ** 2; if (r2 > 1600) continue; const w = (l.power * l.w * l.d * Math.max(0.15, (dy + size * 0.4) / Math.sqrt(r2 + 1))) / (r2 + 2); if (w > 0.002) list.push([i, w]) }
    list.sort((a, b) => b[1] - a[1]); const top = list.slice(0, 40)
    for (const e of top) { const l = k.lights[e[0]]; let seen = 0; for (let q = 0; q < 5; q++) { const o = m.map((v) => v + (rand() - 0.5) * size * 0.96), t = [l.p[0] + (rand() - 0.5) * l.w * 0.9, l.p[1] - 0.02, l.p[2] + (rand() - 0.5) * l.d * 0.9], d = t.map((v, a) => v - o[a]), L = Math.hypot(...d); if (d[1] > 0 && !blocked(T, tri, o, d.map((v) => v / L), L)) seen++ } e[1] *= 0.04 + seen / 5 }
    top.sort((a, b) => b[1] - a[1]); top.length = Math.min(32, top.length); const s = top.reduce((a, e) => a + e[1], 0); let c = 0; const o = (x + CN[0] * (z + CN[2] * y)) * 64; top.forEach((e, i) => { c += e[1] / s; cd[o + i * 2] = e[0]; cd[o + i * 2 + 1] = i === top.length - 1 ? 1 : c })
  }
  if (cells > gl.getParameter(gl.MAX_TEXTURE_SIZE) * 4) throw new Error('too many cells')
  const CW = 32, CH = cells, cols = Math.ceil(CH / 16384), cellTex = tex(CW * cols, Math.min(CH, 16384), (() => { const d = new Float32Array(CW * cols * Math.min(CH, 16384) * 2).fill(-1); for (let i = 0; i < cells; i++) d.set(cd.subarray(i * 64, i * 64 + 64), ((i % 16384) * CW * cols + ((i / 16384) | 0) * CW) * 2); return d })(), [gl.RG32F, gl.RG, gl.FLOAT]); say(`lamps chosen, ${((performance.now() - t0) / 1000).toFixed(1)} s`)
  const skyT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, skyT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, await load(skyUrl)); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  // ---- receivers
  const pos = (c, i) => [c.f[(i * STRIDE) / 4], c.f[(i * STRIDE) / 4 + 1], c.f[(i * STRIDE) / 4 + 2]], nrm = (c, i) => { const o = i * STRIDE + 12, v = [c.i8[o], c.i8[o + 1], c.i8[o + 2]], l = Math.hypot(...v) || 1; return v.map((q) => q / l) }
  const charts = table(k.charts.length * 5, (d) => k.charts.forEach((c, i) => { const o = i * 20; for (let q = 0; q < 4; q++) d.set(c.P ? c.P[q] : pos(c.chunk, c.base + q), o + q * 4); d.set(c.N || nrm(c.chunk, c.base), o + 16); d[o + 3] = c.x; d[o + 7] = c.y; d[o + 11] = c.w; d[o + 15] = c.h }))
  const idPages = Array.from({ length: stats.pages }, (_, p) => { const d = new Float32Array(PAGE * PAGE); k.charts.forEach((c, i) => { if (c.page !== p) return; for (let y = c.y; y < c.y + c.h; y++) d.fill(i + 1, y * PAGE + c.x, y * PAGE + c.x + c.w) }); return tex(PAGE, PAGE, d, [gl.R32F, gl.RED, gl.FLOAT]) })
  const VN = stats.vertices, VW = 1024, VH = Math.ceil(VN / VW), vp = new Float32Array(VW * VH * 4), vn = new Float32Array(VW * VH * 4), vm = new Float32Array(VW * VH * 4); let v = 0
  for (const c of chunks) { const mid = new Float32Array(c.count * 3), seen = new Uint8Array(c.count); for (const l of ['solid', 'print', 'leaf', 'glass']) { const ix = c.index[l]; for (let i = 0; i < ix.length; i += 3) { const q = [ix[i], ix[i + 1], ix[i + 2]]; if (q[1] > q[2]) continue; const m = [0, 1, 2].map((a) => (pos(c, q[0])[a] + pos(c, q[1])[a] + pos(c, q[2])[a]) / 3); for (const e of q) { if (!seen[e]) mid.set(m, e * 3); seen[e] = 1 } } } for (let i = 0; i < c.count; i++, v++) { if (c.b[i * STRIDE + 15] > 127) continue; vp.set([...pos(c, i), 1], v * 4); vn.set(nrm(c, i), v * 4); vm.set(mid.subarray(i * 3, i * 3 + 3), v * 4) } }
  const vt = [tex(VW, VH, vp), tex(VW, VH, vn), tex(VW, VH, vm)]
  const program = (f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, FULL], [gl.FRAGMENT_SHADER, f]]) { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(q)); gl.attachShader(p, q) } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p }
  const fix = (s) => s.replace('texelFetch(uCells,ivec2(i,cell),0)', `texelFetch(uCells,ivec2(i+${CW}*(cell>>14),cell&16383),0)`)
  const pt = program(fix(TRACE({ bounces }))), clean = program(CLEAN), even = program(EVEN), grow = program(GROW), u = (p, s) => gl.getUniformLocation(p, s), bind = (p, name, t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u(p, name), i) }
  const target = (w, h, m = 1) => { const f = gl.createFramebuffer(), t = Array.from({ length: m }, () => tex(w, h, null)); gl.bindFramebuffer(gl.FRAMEBUFFER, f); t.forEach((q, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, q, 0)); gl.drawBuffers(t.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return { f, t, w, h } }
  gl.bindVertexArray(gl.createVertexArray())
  const run = async (mode, w, h, ids, spp, tile) => {
    const out = target(w, h, 2); gl.useProgram(pt); bind(pt, 'uNodes', nodes, 0); bind(pt, 'uTris', tris, 1); bind(pt, 'uLights', lights, 2); bind(pt, 'uCells', cellTex, 3); bind(pt, 'uSky', skyT, 4); if (mode) { bind(pt, 'uPos', vt[0], 5); bind(pt, 'uNrm', vt[1], 6); bind(pt, 'uMid', vt[2], 7) } else { bind(pt, 'uCharts', charts, 5); bind(pt, 'uIds', ids, 6) }
    for (const [q, f, a] of [['uSkyTurn', '1f', [skyTurn]], ['uSkyGain', '1f', [skyGain]], ['uSun', '3f', SUN], ['uSunColor', '3f', sunColor], ['uHaze', '3f', haze], ['uCell0', '3f', C0], ['uCellN', '3i', CN], ['uCellSize', '1f', [size]], ['uMode', '1i', [mode]]]) gl['uniform' + f](u(pt, q), ...a)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.enable(gl.SCISSOR_TEST); const px = new Float32Array(4), t1 = performance.now()
    for (let s = 0; s < spp; s++) { gl.uniform1i(u(pt, 'uSeed'), s + 1); for (let y = 0; y < h; y += tile) for (let x = 0; x < w; x += tile) { gl.scissor(x, y, tile, tile); gl.drawArrays(gl.TRIANGLES, 0, 3) } gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, px); if (s % 16 === 15) { say(`${mode ? 'vertices' : 'surfaces'} ${s + 1}/${spp}, ${((performance.now() - t1) / 1000).toFixed(1)} s`); await new Promise((r) => setTimeout(r)) } }
    gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); const a = new Float32Array(w * h * 4), b = new Float32Array(w * h * 4); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, a); gl.readBuffer(gl.COLOR_ATTACHMENT1); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, b); if (gl.getError()) throw new Error('graphics error'); gl.deleteFramebuffer(out.f); out.t.forEach((t) => gl.deleteTexture(t))
    // mean, and its own uncertainty; -1 marks a place that lies inside something
    for (let i = 0; i < w * h; i++) { const m = a[i * 4 + 3], q = i * 4, bad = b[q + 1]; if (m + bad === 0) { a[q + 3] = -2; continue } if (bad > (m + bad) * 0.3) { a[q] = a[q + 1] = a[q + 2] = 0; a[q + 3] = -1; continue } const y = (a[q] * 0.3 + a[q + 1] * 0.55 + a[q + 2] * 0.15) / m, va = Math.max(0, b[q] / m - y * y) / m; a[q] /= m; a[q + 1] /= m; a[q + 2] /= m; a[q + 3] = va }
    return a
  }
  const save = async (name, blob) => { const r = await fetch('/out/' + name, { method: 'POST', body: blob }); if (!r.ok) throw new Error('not saved: ' + name) }, code = (x) => Math.max(0, Math.min(255, Math.round(255 * Math.sqrt(Math.max(0, x) / LIGHT_RANGE))))
  const report = { pages: [], vertices: {} }
  for (let p = 0; p < stats.pages; p++) {
    let cur = tex(PAGE, PAGE, await run(0, PAGE, PAGE, idPages[p], samples, 1024)); const pass = (prog, step) => { const o = target(PAGE, PAGE); gl.useProgram(prog); bind(prog, 'uSrc', cur, 0); if (step) { bind(prog, 'uIds', idPages[p], 1); if (prog === clean) gl.uniform1i(u(prog, 'uStep'), step) } gl.drawArrays(gl.TRIANGLES, 0, 3); gl.deleteTexture(cur); cur = o.t[0]; return o }
    let o = pass(even, 1); for (const s of [1, 2, 4, 1]) o = pass(clean, s); for (let i = 0; i < 6; i++) o = pass(grow, 0)
    const d = new Float32Array(PAGE * PAGE * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, o.f); gl.readPixels(0, 0, PAGE, PAGE, gl.RGBA, gl.FLOAT, d); const c = new OffscreenCanvas(PAGE, PAGE), g = c.getContext('2d'), im = g.createImageData(PAGE, PAGE); let sum = 0, m = 0; for (let i = 0; i < PAGE * PAGE; i++) { for (let q = 0; q < 3; q++) im.data[i * 4 + q] = code(d[i * 4 + q]); im.data[i * 4 + 3] = 255; if (d[i * 4 + 3] >= 0) { sum += d[i * 4 + 1]; m++ } } g.putImageData(im, 0, 0); await save(`light/${p}.webp`, await c.convertToBlob({ type: 'image/webp', quality: 0.96 })); report.pages.push({ mean: sum / m, filled: m / (PAGE * PAGE) })
  }
  // vertices: corners that share a place and a direction share their light
  { const a = await run(1, VW, VH, null, samples, 1024), key = new Map(), group = new Int32Array(VN).fill(-1), acc = []; for (let i = 0; i < VN; i++) { if (vp[i * 4 + 3] < 0.5) continue; const q = [0, 1, 2].map((e) => Math.round(vp[i * 4 + e] * 200)).join() + '|' + [0, 1, 2].map((e) => Math.round(vn[i * 4 + e] * 6)).join(); let g = key.get(q); if (g === undefined) { g = acc.length; key.set(q, g); acc.push([0, 0, 0, 0]) } group[i] = g; if (a[i * 4 + 3] >= 0) { const s = acc[g]; s[0] += a[i * 4]; s[1] += a[i * 4 + 1]; s[2] += a[i * 4 + 2]; s[3]++ } }
    const bytes = new Uint8Array(VN * 3); let blind = 0, sum = 0, m = 0, start = 0
    for (const c of chunks) { // a corner hidden inside something takes the light of the other corners of its face
      const val = (i) => { const g = group[start + i]; return g >= 0 && acc[g][3] ? [0, 1, 2].map((q) => acc[g][q] / acc[g][3]) : null }, fallback = new Map(); for (const l of ['solid', 'print', 'leaf', 'glass']) { const ix = c.index[l]; for (let i = 0; i < ix.length; i += 3) { const own = [ix[i], ix[i + 1], ix[i + 2]], ok = own.map(val).filter(Boolean); if (ok.length && ok.length < 3) for (const e of own) if (!val(e) && !fallback.has(e)) fallback.set(e, [0, 1, 2].map((q) => ok.reduce((s, o) => s + o[q], 0) / ok.length)) } }
      for (let i = 0; i < c.count; i++) { if (group[start + i] < 0) continue; let q = val(i) || fallback.get(i); if (!q) { blind++; q = [0.02, 0.02, 0.02] } sum += q[1]; m++; for (let e = 0; e < 3; e++) bytes[(start + i) * 3 + e] = code(q[e]) } start += c.count }
    { const h = Math.ceil(VN / 1024), c = new OffscreenCanvas(1024, h), g = c.getContext('2d'), im = g.createImageData(1024, h); for (let i = 0; i < 1024 * h; i++) { for (let q = 0; q < 3; q++) im.data[i * 4 + q] = bytes[i * 3 + q] || 0; im.data[i * 4 + 3] = 255 } g.putImageData(im, 0, 0)
      const blob = await c.convertToBlob({ type: 'image/webp', quality: 1 }), back = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); g.drawImage(back, 0, 0); const d = g.getImageData(0, 0, 1024, h).data; let off = 0; for (let i = 0; i < d.length; i++) off = Math.max(off, Math.abs(d[i] - im.data[i])); if (off > 1) throw new Error(`the light of the vertices was changed by the picture format (${off})`)
      await save('light/v.webp', blob) }
     report.vertices = { mean: sum / m, blind, count: m } }
  return { ...report, stats, signature: k.signature(), seconds: (performance.now() - t0) / 1000 }
}
