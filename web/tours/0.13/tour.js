// A local, illustrative walkable section. Coordinates are design units, not survey data.
(()=>{
const tour=$('#tour'),canvas=$('canvas'),stick=$('#stick'),guide=$('#guide')
const {mark}=tourUI
const stops=['მოედანი','მაღაზიები','ესკალატორი','დარბაზი','ბაქანი']
const targets=[-31,3,9,29,46]
const actions=['შესვლა','ესკალატორთან','ასვლა','ბაქნის ხედი','დაბრუნება']
const {sin,cos,PI,abs,min,max}=Math
const batches=[]
let gl,program,count,eye,angles,aspect,dirty=true
let mapUniform,doorUniform
function build(){
 gl=canvas.getContext('webgl',{alpha:true,antialias:true})
 if(!gl)throw Error('WebGL')
 program=gl.createProgram()
 function shader(type,src){
 const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s)
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
 gl.attachShader(program,s)
 }
 shader(gl.VERTEX_SHADER,`
 attribute vec3 pos,col;attribute vec2 uv;
 uniform vec3 eye;uniform vec2 angles;uniform float aspect;uniform float pass;uniform float mapped;uniform vec4 doorway;
 varying vec3 color,world;varying vec2 tex;
 void main(){
 vec3 p=pos-eye;vec2 s=sin(angles),c=cos(angles);
 float d=p.z*c.x+p.x*s.x;
 vec3 v=vec3(p.x*c.x-p.z*s.x,p.y*c.y-d*s.y,d*c.y+p.y*s.y);
 float viewZ=doorway.w>0.?doorway.z:eye.z;
 float f=mix(min(1.36,aspect*1.38),min(1.47,aspect*.724),smoothstep(12.,31.,-viewZ)*(doorway.w>0.?1.:1.-mapped));
 gl_Position=vec4(v.x*f/aspect,v.y*f,v.z*1.0003-.09,v.z);
 if(pass>.5)gl_Position=vec4((pos.x-.92*pos.z)/85.,(pos.y-.485*pos.z)/39.,-(pos.z+9.)/64.,1.);
 color=col;tex=uv;world=pos;
 }`)
 shader(gl.FRAGMENT_SHADER,`
 precision highp float;
 varying vec3 color,world;varying vec2 tex;
 uniform sampler2D shadows,wayfinding,brands;uniform float mapped;uniform vec4 doorway;
 uniform vec2 angles;
 vec3 viewVector(vec3 v){
 vec2 s=sin(angles),c=cos(angles);
 float d=v.z*c.x+v.x*s.x;
 return vec3(v.x*c.x-v.z*s.x,v.y*c.y-d*s.y,d*c.y+v.y*s.y);
 }
 uniform float pass;
 const vec3 sun=vec3(.92,.485,1.);
 float cloudHash(vec2 v){return fract(sin(dot(v,vec2(77.43,159.31)))*43758.54);}
 float noise2(vec2 p){
 vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(cloudHash(i),cloudHash(i+vec2(1,0)),u.x),mix(cloudHash(i+vec2(0,1)),cloudHash(i+1.),u.x),u.y);
 }
 vec3 atmosphere(vec3 v){
 float t=max(v.y,0.);
 vec3 sky=mix(vec3(.99,.89,.75),vec3(.21,.52,.82),1.-exp(-4.6*t));
 vec2 p=v.xz/(t+.085)*1.9;
 float n=.55*noise2(p)+.26*noise2(p*2.16)+.13*noise2(p*4.55)+.06*noise2(p*9.1);
 sky=mix(sky,vec3(1.,.964,.893),smoothstep(.54,.79,n)*.69*smoothstep(.02,.18,t));
 vec3 center=viewVector(normalize(sun)),sampleRay=viewVector(v);
 float d=distance(v,normalize(sun));
 float rim=center.z>.12?distance(center.xy/center.z,sampleRay.xy/max(.001,sampleRay.z))*center.z:1.;
 sky+=vec3(1.,.69,.32)*(.6*exp(-6.*d)+.45*exp(-24.*d));
 return mix(sky,vec3(1.,1.,.955),1.-smoothstep(.026,.029,rim));
 }
 uniform sampler2D atlas,details;uniform vec3 eye;
 void main(){
 vec3 p=world;float d=distance(eye,p);
 if(pass>.5){
 if(tex.x< -8.5)discard;
 float high=(p.z+55.)/128.;
 gl_FragColor=vec4(floor(high*255.)/255.,fract(high*255.),0.,1.);return;
 }
 // Match exterior rays to the same camera inside the entrance plane.
 // Keep the frame and handles in front of the opening in the depth buffer.
 if(doorway.w>0.){
  vec3 ray=p-eye;
  bool through=false;
  if(ray.z>0. && ray.z>=-doorway.z){
   vec2 hit=doorway.xy-ray.xy*(doorway.z/ray.z);
   through=abs(hit.x)<2.50 && hit.y>=0. && hit.y<3.09;
  }
  if(through!=(mapped>.5))discard;
 }
 if(tex.x< -8.5){gl_FragColor=vec4(atmosphere(normalize(p-eye)),1.);return;}
 vec3 c=color;
 if(mapped>.5){
  if(tex.x>5.){gl_FragColor=vec4(texture2D(brands,vec2(gl_FrontFacing?tex.x-6.:floor((tex.x-6.)*5.)*.4+.2-(tex.x-6.),tex.y)).rgb,1.);return;}
  if(tex.x>3.){gl_FragColor=vec4(texture2D(wayfinding,vec2(gl_FrontFacing?tex.x-4.:floor((tex.x-4.)*4.)*.5+.25-(tex.x-4.),tex.y)).rgb,1.);return;}
  float pool=pow(max(0.,cos((p.x-1.)*2.094)*cos((p.z-2.)*1.571)),4.);
  float fleck=fract(sin(dot(floor(p*82.),vec3(31.3,57.71,22.9)))*21358.32);
  c*=.976+.044*fleck;
  if(p.y<.03){
   vec2 seam=abs(fract(p.xz*.8)-.5);
   c*=1.-.16*smoothstep(.485,.5,max(seam.x,seam.y))*(1.-smoothstep(5.,23.,d));
   c*=.89+.045*sin(p.x*.9+p.z*.18);
   c+=.09*pool+.037*noise2(p.xz*4.);
  }else{
   c*=.73+.27*smoothstep(.0,1.25,p.y);
   c*=.90+.10*cos(p.z*1.57+p.x*.46);
   if(p.y>4.8)c*=.88+.12*pool;
   if(c.b>c.r*1.29)c+=.07*sin(p.x*1.85+p.z*1.1+p.y*.5);
   if(color.r>color.b*1.3&&color.g>.4)c+=.032*sin(p.y*64.+sin(p.x*6.));
  }
  c=mix(c,vec3(.72,.79,.85),smoothstep(8.,100.,d)*.68);
  gl_FragColor=vec4(c,1.);return;
 }
 if(tex.x>=0.&&tex.x<1.5)c*=texture2D(atlas,tex).rgb;
 if(tex.x< -1.5){
 vec2 grid=abs(fract(p.xz*.8)-.5);
 c*=1.-.12*smoothstep(.486,.499,max(grid.x,grid.y))*max(0.,1.-d/26.);
 c+=.023*sin(p.x*37.+sin(p.z*22.))*sin(p.z*37.);
 if(p.z>0.&&p.z<44.){
 c*=.79+.21*smoothstep(0.,2.,abs(abs(p.x)-8.));
 if(p.x<7.8)c+=.115*pow(max(0.,cos(p.x*1.57)*cos(p.z*1.57)),5.);
 if(p.z<12.&&p.x<7.8)c+=.14*vec3(1.,.95,.78)*smoothstep(.0,.12,fract((p.x+p.z*.48)*.35));
 }
 }
 if(tex.x< -2.5)c*=.65+.35*smoothstep(.0,.09,fract(p.z*2.5));

 if(tex.x<0.&&tex.x> -1.5){
 float h=p.y-(p.z>20.?5.:0.);
 c*=.74+.26*smoothstep(0.,1.4,h);
 c*=.84+.16*smoothstep(0.,1.2,abs(p.z-10.));
 if(color.b>color.r*1.28&&color.g>.28){
 float t=sin(p.x*1.2+p.z*.31+p.y*.23);
 c=mix(c,vec3(.66,.82,.89),.08+.13*t+.24*smoothstep(3.,10.,p.y));
 c+=.09*smoothstep(.93,.98,sin(p.x*.43+p.y*.31+p.z*.14));
 }
 if(p.z>0.&&p.z<44.){
 c*=vec3(1.,.974,.915)*(.83+.17*cos(p.z*1.42+p.x*.48));
 c+=vec3(.15,.103,.042)*pow(max(0.,cos(p.z*1.57)*cos(p.x*1.57)),3.);
 }
 }
 if(p.z>20.&&p.z<44.&&tex.x< -1.5){
 c*=.82+.15*smoothstep(0.,2.,abs(p.z-44.));
 c+=.16*vec3(1.,.90,.66)*pow(max(0.,cos(p.x*1.57)*cos((p.z-23.)*1.256)),2.);
 }
 if(p.z<0.&&p.y>0.)c*=.96+.04*sin(p.x*12.8)*sin(p.y*17.);
 if(tex.x>1.5)c*=texture2D(details,vec2(tex.x-2.,tex.y)).rgb;
 if(tex.x<0.){
 float grain=fract(sin(dot(floor(p*92.),vec3(12.9898,78.233,41.3)))*43758.5453);
 c*=.977+.046*grain;
 if(p.z<0.&&p.y>.02){
 c*=.89+.11*smoothstep(0.,.3,abs(p.y-8.25));
 c+=.019*sin(18.*p.x+sin(12.*p.y))*sin(46.*p.y+p.z);
 }
 }
 if(p.x>7.8&&p.z>0.&&p.z<10.&&p.y<4.85){
 vec2 spot=vec2((p.x-9.6)/3.,(p.z-2.)/3.);
 float pool=pow(max(0.,cos(spot.x*6.283)*cos(spot.y*6.283)),4.);
 if(tex.x<0.)c*=vec3(1.04,1.,.97)*(.94+.12*pool);
 if(p.y<.04){
 vec2 q=abs(fract(p.xz*1.25)-.5);
 c=vec3(.86,.83,.76)*(.96+.04*sin(p.x*15.+sin(p.z*21.)));
 c*=1.-.23*smoothstep(.49,.5,max(q.x,q.y));
 vec3 v=normalize(p-eye);vec2 reflected=p.xz+v.xz*4.4/max(.05,-v.y);
 vec2 r=abs(fract((reflected-vec2(9.6,2.))/3.+.5)-.5);
 c+=.24*exp(-25.*length(r))+.04*pool;
 vec2 b=abs(vec2(mod(p.x+.5,5.)-2.5,abs(p.z-5.)-2.15))-vec2(.68,1.42);
 if(p.x>10.&&p.x<20.)c*=.49+.51*smoothstep(-.18,.66,max(b.x,b.y));
 c*=.72+.28*smoothstep(0.,1.3,min(23.-p.x,min(p.z,10.-p.z)));
 }
 }
 if(p.y<.02&&p.z<0.){
 c*=.91+.09*smoothstep(0.,.65,abs(fract(p.z*.125)-.5));
 
 c*=.84+.16*smoothstep(2.,6.,-p.z);
 }
 // Stone seams, brushed metal, sky reflections and cast shadows in world coordinates.
 if(tex.x<0.){
 vec3 ray=normalize(p-eye);
 if(p.z<0.||abs(p.x)>23.||p.z>43.){
 float noise=fract(sin(dot(floor(p*35.),vec3(29.12,41.71,19.3)))*1453.51);
 c*=.94+.1*noise;
 if(p.y<.035||p.z>44.&&p.y<=2.62){
 vec2 cell=abs(fract(vec2(p.x*.66+floor(p.z*1.32)*.5,p.z*1.32))-.5);
 c*=1.-.24*smoothstep(.481,.5,max(cell.x,cell.y));
 if(abs(p.x)>24.)c*=.78+.22*smoothstep(0.,3.,abs(p.x)-24.);
 if(p.z>44.)c*=.72+.28*smoothstep(46.,47.8,p.z);
 }
 if(color.b>color.r*1.24&&p.y>1.){
 float haze=smoothstep(-.59,.28,ray.y+.13*cos(ray.x*5.6+ray.z*4.));
 c=mix(c,vec3(.57,.76,.84),.08+.41*haze);
 c+=.13*pow(abs(sin(p.x*.48+p.z*.63+p.y*.8)),14.);
 }
 if(p.z>48.4&&p.y>1.8){
 c+=.075*sin(3.1416*p.y)+.017*sin(107.*p.y);
 c*=.79+.21*smoothstep(4.2,5.3,p.y);
 }
 }
 if(p.z>10.&&p.z<27.&&p.x>3.4&&p.y<4.4){
 c*=.81+.19*smoothstep(.0,.64,p.y);
 if(p.y<.04&&p.x<7.8)c+=.23*pow(abs(cos((p.z-10.5)*2.094)),24.);
 }
 }
 if(tex.x< -6.5){
 float g=cloudHash(floor(p.xz*71.));
 c=vec3(.39,.405,.425)*(.89+g*.19+noise2(p.xz*1.4)*.08);
 }
 if(p.z<.05||abs(p.x)>23.5){
 vec2 uv=vec2(p.x-.92*p.z,p.y-.485*p.z)/vec2(170.,78.)+.5;
 float lit=0.;
 if(uv.x>.003&&uv.y>.003&&uv.x<.997&&uv.y<.997){
 for(int j=0;j<4;j++){
 vec2 o=vec2(mod(float(j),2.),floor(float(j)*.5))-.5;
 vec2 rg=texture2D(shadows,uv+o*.00061).rg;
 float dep=rg.x+rg.y/255.;
 lit+=.25*step(dep, (p.z+55.)/128.+.00195);
 }
 }else lit=1.;
 c*=mix(vec3(.71,.794,.90),vec3(1.11,1.04,.92),lit);
 if(color.g>color.r*1.1&&color.g>color.b*1.15&&p.y>.4){
 vec2 leaf=p.xy*7.4+p.z*vec2(-4.3,5.2);
 c*=.68+.43*noise2(leaf)+.35*noise2(leaf*3.);
 c+=vec3(.32,.24,.03)*smoothstep(.61,.97,noise2(leaf*1.7));
 }
 if(p.y>.5&&p.z<0.&&tex.x<0.)c*=vec3(.97,.96,.945);
 if(p.y<.12&&p.z<0.)c*=.93+.07*noise2(p.xz*2.);
 }
 c=mix(c,vec3(.795,.847,.885),smoothstep(20.,143.,d)*.81);
 gl_FragColor=vec4(c,1.);
 }`)
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program);gl.enable(gl.DEPTH_TEST)
 eye=gl.getUniformLocation(program,'eye');angles=gl.getUniformLocation(program,'angles');aspect=gl.getUniformLocation(program,'aspect')
 const atlas=document.createElement('canvas');atlas.width=atlas.height=2048
 const ctx=atlas.getContext('2d')
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 const ext=gl.getExtension("EXT_texture_filter_anisotropic")
 if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
 function upload(){
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas)
 gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);dirty=true
 }
 ctx.fillStyle='#36485a';ctx.fillRect(0,0,2048,2048)
 ;['თბილისი ცენტრალი','TBILISI CENTRAL','↑   რკინიგზა   •   RAILWAY','შესვლა   /   ENTRY','ბაქანი   /   PLATFORM   ↑','სალარო   •   TICKETS','თბილისი   /   TBILISI','↓   გამოსვლა    EXIT','01','02'].forEach((t,i)=>{
 const x=((6+i)%4)*512,y=Math.floor((6+i)/4)*512
 ctx.fillStyle=i===0?'#203643':'#102638';ctx.fillRect(x,y,512,512)
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=i%2?'white':'#ffdc61'
 ctx.save();ctx.translate(x+256,y+256);ctx.scale(1,4.6);ctx.font='bold 48px sans-serif';ctx.fillText(t,0,0,475);ctx.restore()
 })
 upload()
 Promise.all(windowsArchive.map(async(src,i)=>{
 if(i!==1)return
 const img=new Image();img.src=src;await img.decode()
 ctx.drawImage(img,i%4*512,Math.floor(i/4)*512,512,512)
 })).then(upload)
 // Separate photographic and detail atlas. Keep full-width facade samples.
 const material=document.createElement('canvas')
 material.width=material.height=2048
 const m=material.getContext('2d')
 gl.activeTexture(gl.TEXTURE1)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 gl.uniform1i(gl.getUniformLocation(program,'details'),1)
 function refresh(){
 gl.activeTexture(gl.TEXTURE1)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,material)
 gl.generateMipmap(gl.TEXTURE_2D)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
 if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,min(8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
 gl.activeTexture(gl.TEXTURE0);dirty=true
 }
 m.fillStyle='#c5bbae';m.fillRect(0,0,2048,2048)
 function tile(i,fn){
 m.save();m.translate(i%4*512,1024+Math.floor(i/4)*512)
 m.beginPath();m.rect(0,0,512,512);m.clip();fn();m.restore()
 }
 function label(i,t,bg,fg,sy){
 tile(i,()=>{
 m.fillStyle=bg;m.fillRect(0,0,512,512)
 m.translate(256,256);m.scale(1,sy);m.textAlign='center';m.textBaseline='middle';m.fillStyle=fg;m.font='bold 66px sans-serif';m.fillText(t,0,0,466)
 })
 }
 label(0,'ალტაოქეი  ◈  ALTAOKAY','#fff9ed','#aa1841',3.65)
 label(1,'COMPUTERS  /  კომპიუტერები','#162234','#ffffff',4)
 for(let i=2;i<5;i++)tile(i,()=>{
 const g=m.createLinearGradient(0,0,470,450)
 const palette=[['#071838','#37d8ff','#6523d8'],['#381355','#fe535c','#f9b342'],['#042935','#24c0ba','#223280']][i-2]
 palette.forEach((c,j)=>g.addColorStop(j/2,c))
 m.fillStyle=g;m.fillRect(0,0,512,512)
 for(let j=0;j<42;j++){
 m.strokeStyle='rgba(255,255,255,.26)';m.lineWidth=2;m.beginPath()
 m.ellipse(290,275,275-j*3,117-j*1.8,j*.052+i,0,PI*2);m.stroke()
 }
 m.fillStyle='#102138bb';m.fillRect(0,486,512,26)
 for(let k=0;k<10;k++){m.fillStyle=['#58d3ff','#ffe575','white','#ff7474'][k%4];m.fillRect(161+20*k,491,11,15)}
 })
 tile(5,()=>{
 m.fillStyle='#141c27';m.fillRect(0,0,512,512)
 for(let r=0;r<6;r++)for(let j=0;j<16;j++){
 m.fillStyle='#48515a';m.fillRect(j*32+2,r*84+5,28,74)
 m.fillStyle='#252d37';m.fillRect(j*32+2,r*84+8,28,69)
 m.fillStyle='white';m.font='14px monospace';m.fillText('1234567890QWERTYUIOPASDFGHJKLZXCVBNM'[(j+r*16)%36],j*32+9,r*84+36)
 }
 m.fillStyle='#373c42';m.fillRect(117,424,213,72)
 })
 label(6,'altaokay','#ffffff','#b10044',1.45)
 label(7,'←  გასასვლელი   EXIT','#006251','#ffffff',4)
 refresh()
 Promise.all(localMaterials.map(async src=>{const img=new Image();img.src=src;await img.decode();return img})).then(([exterior,alta,tower])=>{
 m.drawImage(exterior,0,815,2400,433,0,0,2048,512)
 m.drawImage(tower,275,180,1500,490,0,512,2048,512)
 tile(6,()=>m.drawImage(alta,560,188,334,375,0,0,512,512))
 refresh()
 })
 const data=[]
 const white='faf6e9',stone='ded7c6',steel='51606b',glass='50818a',ink='172936',gold='ffbd42',light='fffbe2'
 function quad(a,b,c,d,hex,t=-1,k=1){
 const rgb=[0,2,4].map(j=>parseInt(hex.slice(j,j+2),16)/255*k)
 function v(p,u,w){data.push(...p,...rgb,t<0?t:(t%4+.006+.988*u)/4,t<0?0:(Math.floor(t/4)+.006+.988*w)/4)}
 v(a,0,1);v(b,1,1);v(c,1,0);v(a,0,1);v(c,1,0);v(d,0,0)
 }
 function front(x,y,z,w,h,col,t=-1){quad([x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z],col,t)}
 function side(x,y,z,w,h,col,t=-1){const a=x>0?-w/2:w/2;quad([x,y,z-a],[x,y,z+a],[x,y+h,z+a],[x,y+h,z-a],col,t)}
 function floor(x,y,z,w,l,col,t=-1){quad([x-w/2,y,z-l/2],[x+w/2,y,z-l/2],[x+w/2,y,z+l/2],[x-w/2,y,z+l/2],col,t)}
 function box(x,y,z,w,h,l,col){
 const a=x-w/2,b=x+w/2,c=z-l/2,d=z+l/2
 front(x,y,c,w,h,col);front(x,y,d,w,h,col)
 for(const i of [a,b])quad([i,y,c],[i,y,d],[i,y+h,d],[i,y+h,c],col,-1,.79)
 floor(x,y+h,z,w,l,col);quad([a,y,c],[b,y,c],[b,y,d],[a,y,d],col,-1,.64)
 }
 function disc(x,y,z,r,col){
 for(let i=0;i<32;i++){
 const point=j=>[x+r*cos(j*PI/16),y,z+r*sin(j*PI/16)]
 quad([x,y,z],point(i),point(i+1),[x,y,z],col)
 }}
 // Stepped concrete tower and deep ribbed canopy
 floor(0,0,-22,130,44,'d7cbb5',-2)
 box(0,4.1,.1,46,5,.2,glass)
 for(let j=0;j<3;j++){
 box(-2,10+j*2,6,22-j,2,10,ink)
 box(-2,9.75+j*2,5,25-j,1.56,13,white)
 for(let x=-12;x<9;x++)box(x,10+j*2,.91,.09,1.9,.2,steel)
 }
 for(let x of [-9,5]){box(x,15,6,3,1.3,3,stone);box(x,16,6,.09,2,.09,steel)}
 front(-2,9.83,-1.53,17,1.41,'ffffff',6)
 for(let x=-22;x<=22;x++){
 box(x,8.35,.5,.945,1.08,9,stone)
 box(x,8.48,-4.05,.945,1.12,.28,white)
 box(x,4,0,.06,4.4,.14,steel)
 }
 box(0,3.9,-1.25,46,.48,2.5,stone)
 for(const s of [-1,1]){
 box(s*12.5,0,.1,20,3.96,.3,ink)
 for(let j=3;j<=22;j++){
 box(j*s,0,-.12,.1,4,.16,steel)
 if(j%4===0)box(j*s,0,-1,.65,4,.65,stone)
 }
 }
 front(0,3.08,-.25,5,.84,'ffffff',9)
 for(let x=-20;x<=20;x+=4)box(x,8.29,-2,1.8,.06,.3,light)
 
 // Window transoms, a projecting entrance frame and tower details.
 for(let j=0;j<3;j++){
 box(-2,11.39+j*2,-.1,22-j,.14,2,steel)
 }
 for(let j=-21;j<=21;j+=2){
 box(j,6.8,-.11,1.94,.075,.13,steel)
 box(j,5.05,-.11,1.94,.055,.13,steel)
 if(abs(j)>2){
 box(j,2.77,-.24,2,.09,.13,steel)
 box(j,1.32,-.24,.08,.41,.09,stone)
 }
 }
 for(let s of [-1,1]){
 box(s*2.55,0,-.38,.26,3.84,.65,steel)
 box(s*2.35,0,-.45,.06,3.15,.12,light)
 for(let j=0;j<3;j++){
 const x=s*(4.5+3*j)
 box(x,0,-3,.12,8.3,.12,steel)
 box(x+.42,6.45,-3,.85,.62,.04,white)
 box(x+.42,6.73,-3.03,.85,.09,.04,'c12735')
 box(x+.42,6.45,-3.04,.09,.62,.04,'c12735')
 }
 }
 box(0,3.94,-.9,5.6,.12,2.3,steel)
 // Retail bays flank a central stair and two escalators.
 floor(0,0,10,24,20,'d5c4a8',-2)
 floor(0,10,11,24,23,'e9dfcf')
 floor(0,9.96,11,12,18,'c7e7f2')
 for(let i=-6;i<=6;i++)box(i,9.77,11,.08,.21,18,steel)
 for(let j=2;j<=20;j+=1.5)box(0,9.74,j,12,.23,.09,steel)
 for(const s of [-1,1]){
 side(s*11,4.9,11,22,5.1,stone)
 box(s*8.6,4.9,11,5.2,.42,22,white)
 box(s*7,5.32,11,1.9,3.8,22,glass)
 box(s*6,8.95,11,.45,.75,22,white)
 box(s*5.8,8.9,11,.09,.09,21,'ffe098')
 for(let j=0;j<4;j++){
 const z=2.5+j*5
 if(s<0||j===0)box(s*9.5,0,j*5,3,.16+4.75,.32,stone)
 if(s<0||j===0)box(s*8,0,j*5,.48,5,.54,white)
 box(s*8,4.25,z,.38,.55,4.65,ink)
 box(s*8,4.16,z,.22,.075,4.6,light)
 box(s*6,5.3,z,.09,3.66,.12,steel)
 box(s*5.8,5.36,z,.09,.12,5,steel)
 box(s*5.8,6.24,z,.09,.08,5,steel)
 box(s*5.8,5.35,z,.08,1,.07,steel)
 box(s*6.8,4.82,z,.28,.06,2,light)
 }
 if(s<0)box(s*5.65,0,16.9,4.7,5,6.2,stone)
 }
 for(let j=0;j<25;j++){
 const z=10+j*.4,y=j*.2
 box(0,y,z+.2,3,.2,.4,'b18561')
 box(0,y+.18,z,3,.025,.045,white)
 for(let s of [-1,1]){
 box(2.35*s,y,z+.2,1.54,.2,.4,steel)
 box(2.35*s,y+.18,z,1.54,.024,.05,gold)
 }
 }
 for(let x of [-3.2,-1.55,1.55,3.2]){
 for(let h of [0,.92])quad([x-.082,h,10],[x+.082,h,10],[x+.082,h+5,20],[x-.082,h+5,20],ink)
 quad([x,0,10],[x,.92,10],[x,5.92,20],[x,5,20],'749ba0')
 }
 front(0,7.2,20,7,1,'ffffff',8)
 box(0,8.22,20,22,2,.3,stone)

 for(const s of [-1,1]){
 for(let j=0;j<10;j++){
 box(s*3.27,5.04,10.5+j,.09,.95,.06,steel)
 box(s*3.3,6,10.5+j,.14,.075,1,steel)
 box(s*3.31,4.7,10.5+j,.09,.22,.96,light)
 }
 for(let j=1;j<24;j+=3){
 for(let a of [1.55,3.2])box(s*a,j*.2,10+j*.4,.06,.91,.06,steel)
 }
 for(let j=0;j<2;j++){
 if(s<0&&j===0)box(s*8.06,0,2.5+5*j,.11,4.27,.075,steel)
 if(s<0)box(s*8,3.45,2.5+5*j,.14,.065,4.7,steel)
 }
 }
 // Hall ring lights, mezzanine, ticket desks and seating.
 floor(0,5,29,24,18,'bdb2a3',-2)
 floor(0,13,32,24,24,'e9d7c0')
 for(let x=-8;x<=8;x+=4)for(let z=23;z<44;z+=5){
 disc(x,12.98,z,1.51,light);disc(x,12.96,z,1.42,'c6b8a9')
 for(let i of [-1,1])disc(x+i*1.78,12.92,z+1.87,.14,'fffde9')
 }
 for(const s of [-1,1]){
 if(s<0)side(12*s,5,32,24,8,stone);else side(12,5,36,16,8,stone)
 box(10*s,8.2,32,4,1.3,24,white)
 box(10*s,9.5,32,3,2.35,24,'47635e')
 for(let z=21;z<=43;z+=2){
 box(8.43*s,9.5,z,.12,2.4,.09,steel)
 if(s>0&&z<=27)continue
 box(9.8*s,5,z,1,2.65,1.93,glass)
 box(9.25*s,5,z,.65,1,2,steel)
 box(8*s,8.1,z,.4,.07,1,light)
 }
 for(let z of (s<0?[25,33,41]:[33,41]))side(7.95*s,8.38,z,4.8,.92,'ffffff',11)
 for(let z of [27,36])for(let j=0;j<5;j++){
 box(6*s,5.43,z+j*.69,.65,.12,.62,ink)
 box(6.31*s,5.46,z+j*.69,.13,.69,.62,steel)
 box(6*s,5,z+j*.69,.09,.43,.1,steel)
 }
 box(7.4*s,5,44,9.2,8,.3,glass)
 }
 front(0,8.35,43.8,6,1,'ffffff',10)
 box(0,9.38,44,6,3.65,.4,stone)

 for(let s of [-1,1]){
 for(let j=0;j<6;j++){
 box(s*(3+j*1.6),5,43.78,.09,8,.15,ink)
 box(s*7.98,9.45,22+j*4,.12,.1,4,steel)
 box(s*7.98,10.62,22+j*4,.12,.1,4,steel)
 box(s*7.98,9.5,22+j*4,.1,1.18,.1,steel)
 }
 box(s*7.3,8.18,43.8,9,.14,.21,ink)
 }
 for(let s of [-1,1]){
 floor(s*7.33,5,41,9.34,6,'bdb2a3',-2)
 box(2.58*s,2.6,41,.17,3.34,6,steel)
 box(2.58*s,5.94,41,.21,.075,6,'ad8249')
 }

 for(let j=0;j<15;j++){
 const h=5-.16*(j+1),d=38+j*.4
 box(0,h-.2,d+.2,5,.2,.4,stone)
 box(0,h,d+.39,5,.012,.025,gold)
 }
 for(let s of [-1,1]){
 const a=2.26*s
 quad([a-.05,5.9,38],[a+.05,5.9,38],[a+.05,3.5,44],[a-.05,3.5,44],steel)
 for(let i=0;i<6;i++)box(a,4.9-i*.4,38+i,.06,1,.06,steel)
 }
 function lowerMesh(start){
 for(let i=start+1;i<data.length;i+=8)data[i]-=2.4
 }
 const trackStart=data.length
 // Schematic track overlook, no claim to train type or track count.
 floor(0,3.8,64,160,42,'747374',-2)
 box(0,4,46,90,.99,4,stone)
 box(0,5,47.55,80,.06,.22,gold)
 for(let z of [50,55,60]){
 for(let i=-45;i<=45;i++)box(i,3.81,z,.3,.14,2.8,'594a41')
 for(let i of [-1,1])box(0,3.94,z+i*.78,110,.19,.1,steel)
 }
 for(let i=-4;i<=4;i++){
 let x=i*10
 box(x,4,60,9.9,3.8,3.5,white);box(x,5.35,58.2,9.85,.32,.12,'af3a38')
 for(let j=-3;j<=3;j+=1.5)box(x+j,5.75,58.2,1.28,1.15,.1,ink)
 box(x+4.2,4.36,58.2,1,2.72,.15,'bd4138')

 for(let wheel of [-3,3]){
 box(x+wheel,3.87,58.5,2.3,.52,1.3,ink)
 }
 box(x,7.8,60,8.9,.28,2.8,steel)
 box(x,4,54,.23,5,.23,steel);box(x,8.85,52,10,.2,4,stone)
 box(x,10,56,10,.04,.04,ink)
 }
 front(0,7.5,51.8,5,.88,'ffffff',12);lowerMesh(trackStart)
 for(let j=-25;j<=25;j++)box(j*4,3,80,4,6+3*sin(j*.5)+2*cos(j*1.8),5,'78959a')
 // Independent UV ranges for archival cladding and counter graphics.
 function panel(a,b,c,d,t,u=0,v=0,w=1,h=1){
 const x=t>=0?(t%4+u)*.25:u,y=t>=0?.5+(Math.floor(t/4)+v)*.25:v
 const du=t>=0?w*.25:w,dv=t>=0?h*.25:h
 const put=(p,i,j)=>data.push(...p,1,1,1,2+x+du*(.005+i*.99),y+dv*(.005+j*.99))
 put(a,0,1);put(b,1,1);put(c,1,0);put(a,0,1);put(c,1,0);put(d,0,0)
 }
 function sign(x,y,z,w,h,t){
 panel([x,y,z+w/2],[x,y,z-w/2],[x,y+h,z-w/2],[x,y+h,z+w/2],t)
 }
 // Real glazing from the wide archive photograph behind the window mullions.
 panel([-23,4.39,-.016],[23,4.39,-.016],[23,8.34,-.016],[-23,8.34,-.016],-1,0,.118,1,.118)
 panel([-14.5,9.77,-1.55],[10.5,9.77,-1.55],[10.5,11.3,-1.55],[-14.5,11.3,-1.55],-1,.105,.423,.808,.076)
 // Upper slab faces and the recessed strips from the same archival tower frame.
 panel([-14,11.76,-1.54],[10,11.76,-1.54],[10,13.30,-1.54],[-14,13.30,-1.54],-1,.083,.355,.842,.039)
 panel([-13.5,13.76,-1.54],[9.5,13.76,-1.54],[9.5,15.30,-1.54],[-13.5,15.30,-1.54],-1,.096,.292,.786,.033)
 for(let j=0;j<2;j++){
 const y=11.32+2*j
 panel([-13+j*.5,y,-1.12],[9-j*.5,y,-1.12],[9-j*.5,y+.42,-1.12],[-13+j*.5,y+.42,-1.12],-1,.115,.342,.76,.011)
 }
 for(let s of [-1,1]){
 for(let i=0;i<10;i++){
 const a=3.5+i*2
 box(s*a,0,-.31,1.75,.12,.16,steel)
 box(s*a,2.98,-.27,1.75,.14,.13,steel)
 box(s*a,1.08,-.32,.035,.52,.06,white)
 }
 for(let j=0;j<6;j++){
 const x=s*(3.5+j*2.3)
 box(x,0,-6,.16,.86,.16,steel)
 box(x,.72,-6,.17,.09,.17,gold)
 box(x,.86,-6,.16,.04,.16,stone)
 box(x+.22,.008,-6.18,.63,.007,.19,'968d80')
 }
 for(let j=0;j<9;j++){
 box(s*(5+j*2),.01,-10,1.2,.01,.12,white)
 box(s*(5+j*2),.01,-17,1.2,.01,.12,white)
 }
 for(let j=0;j<3;j++){
 const x=s*(4.5+3*j)+.42
 for(let a of [-1,1])for(let b of [-1,1]){
 box(x+a*.22,6.72+b*.145,-3.065,.035,.14,.011,'c12735')
 box(x+a*.22,6.78+b*.145,-3.065,.13,.035,.011,'c12735')
 }
 }
 for(let x of [12,18]){
 box(x*s,0,-9,.17,9,.17,steel)
 box(x*s,9,-9,.17,.13,2.8,steel)
 box(x*s,8.87,-10.2,.47,.13,.83,light)
 }
 }
 for(let j=0;j<10;j++)box(0,.006,-11-j*.56,4,.012,.3,'f3efe0')
 for(let i=-8;i<=8;i++)box(i*.22,.02,-4,.11,.018,2.6,steel)
 // Alta: open front, lit fascia, shelving and freestanding hardware.
 const red='b10c36',metal='acb4bd',graphite='202531'
 floor(15.5,.012,5,15,10,'efe4ca',-2)
 floor(15.5,4.55,5,15,10,'fff5e4')
 box(23.1,0,5,.2,4.6,10,white)
 for(let z of [.25,9.75]){
 box(15.5,0,z,15,4.6,.26,white)
 box(15.5,.05,z,15,.14,.35,steel)
 }
 for(let z of [.65,9.35]){
 box(8,0,z,.43,4.5,.52,red)
 box(8.38,0,z,.14,4.5,.56,'f75037')
 }
 box(8,3.42,5,.29,.84,8.6,white)
 sign(7.84,3.44,5,8.38,.79,0)
 box(8,3.37,5,.33,.05,8.6,red)
 box(8,0,1.75,.32,3.4,2.16,white)
 sign(7.817,.28,1.75,2,2.94,6)
 box(8,0,1.75,.38,.27,2.2,red)
 for(let z of [3.16,7.42]){
 box(8.35,0,z,.12,2.95,.11,metal)
 box(8.35,.9,z,.19,.72,.08,ink)
 }
 for(let x=9.6;x<23;x+=3)for(let z of [2,5,8]){
 disc(x,4.53,z,.29,metal);disc(x,4.51,z,.24,'fffef6')
 box(x+1,4.5,z,.06,.04,1.85,light)
 }
 for(let z of [1.85,5,8.15]){
 box(22.55,0,z,.89,1.03,2.88,stone)
 box(22.5,1.03,z,.98,.095,2.95,white)
 if(z===5)sign(22.94,1.34,z,2.47,2.29,6);else sign(22.94,1.45,z,2.85,1.65,z>5?2:3)
 }
 sign(22.92,3.26,5,8.7,.7,1)
 for(let j=0;j<2;j++)for(let k=0;k<2;k++){
 const x=12+5*j,z=2.85+k*4.3
 box(x,.05,z,1.09,.76,2.5,white)
 box(x,.03,z,1,.1,2.4,graphite)
 box(x,.79,z,1.36,.1,2.84,metal)
 box(x,.89,z,1.36,.045,2.84,white)
 box(x-.56,.61,z,.024,.044,2.45,red)
 for(let n=-1;n<=1;n++){
 const b=z+n*.89,t=2+((n+1+j+k)%3)
 const laptop=j===0&&k===1||j===1&&n===0
 const y=laptop?.966:1.15,w=laptop?.53:.695,h=w*.57
 if(!laptop){
 box(x,.94,b,.26,.032,.32,graphite)
 box(x+.036,.97,b,.065,.31,.055,steel)
 }
 box(x,y,b,.039,h+.034,w+.04,graphite)
 sign(x-.021,y+.018,b,w,h,t)
 box(x-.022,y+.005,b,.004,.005,.025,metal);box(x-.022,y+h+.025,b,.004,.006,.007,steel)
 box(x-.26,.937,b,laptop?.46:.185,.027,.49,laptop?metal:graphite)
 const a=x-(laptop?.11:.17)
 panel([a-.17,.965,b+.232],[a-.17,.965,b-.232],[a,.965,b-.232],[a,.965,b+.232],5)
 if(laptop)box(x-.402,.965,b,.1,.003,.17,'919ba6')
 else {
 const mouse=(a,t)=>[x-.29+.067*cos(t)*cos(a),.938+.044*sin(t),b-.325+.037*cos(t)*sin(a)]
 for(let i=0;i<12;i++)for(let j=0;j<4;j++){
 const a=PI*i/6,t=j*PI/8
 quad(mouse(a,t),mouse(a+.524,t),mouse(a+.524,t+PI/8),mouse(a,t+PI/8),i<6?'34373e':'222532')
 }
 box(x-.266,.978,b-.325,.022,.007,.009,metal)
 }
 box(x-.54,.936,b+.18,.095,.01,.145,white)
 for(let r=0;r<4;r++)box(x-.57+r*.019,.947,b+.18,.007,.002,.096,steel)
 }
 }
 for(let s of [-1,1]){
 const z=5+s*4.22
 for(let h of [.32,1.03,1.74,2.45]){
 box(15.8,h,z,12,.052,.68,white)
 box(15.8,h-.042,z-s*.31,12,.035,.047,light)
 for(let i=0;i<29;i++){
 const x=10.23+i*.395
 box(x,h+.055,z,.35,.44,.35,[white,metal,graphite,'58677d'][i%4])
 const face=z-s*.19
 box(x,h+.135,z-s*.18,.235,.266,.013,[ink,glass,red][i%3])
 if(i%3!==1)panel([x-.098,h+.145,face],[x+.098,h+.145,face],[x+.098,h+.389,face],[x-.098,h+.389,face],2+i%3)
 box(x,h+.444,z-s*.18,.16,.021,.016,metal)
 }
 }
 }
 // Additional AV bay opposite the archive-inspired store.
 floor(-12.5,.015,7.5,9,5,'a99d90',-2)
 floor(-12.5,4,7.5,9,5,stone)
 for(let z of [5.13,9.87])box(-12.55,0,z,9,.1+4,.21,ink)
 side(-16.98,0,7.5,4.95,4,'ffffff',1)
 for(let z of [5.35,9.65]){
 for(let j=0;j<3;j++){
 const x=-9.82-2.54*j
 box(x,.04,z,2.47,.59,.48,steel)
 box(x,.63,z,2.5,.06,.59,white)
 box(x,1.13,z,2.27,1.32,.13,graphite)
 const f=z+(z<7?.07:-.07)
 panel([x-1.09,1.18,f],[x+1.09,1.18,f],[x+1.09,2.41,f],[x-1.09,2.41,f],2+j)
 box(x,3.94,z,1.95,.04,.24,light)
 }
 }
 for(let x of [-10.5,-14]){
 disc(x,3.976,7.5,.25,light)
 box(x,0,7.5,.97,.86,1.49,white)
 box(x,.85,7.5,1.12,.067,1.63,graphite)
 for(let j=-1;j<2;j++){
 const z=7.5+j*.48
 box(x,.92,z,.26,.04,.32,metal);box(x,1,z,.06,.23,.035,metal)
 box(x,1.06,z,.03,.38,.27,ink)
 panel([x+.017,1.08,z-.12],[x+.017,1.08,z+.12],[x+.017,1.42,z+.12],[x+.017,1.42,z-.12],3+j)
 }
 }
 // Deskside systems, fans, front grilles, and illuminated floor trims.
 for(let z of [1.8,3.2,6.8,8.2]){
 const a=22.37
 box(a,1.135,z,.44,.64,.3,graphite)
 for(let j=0;j<3;j++){
 const h=1.25+.184*j
 for(let i=0;i<42;i++){
 const u=PI*2*i/42,v=PI*2*(i+1)/42
 const pt=(r,t)=>[a-.223,h+r*sin(t),z+r*cos(t)]
 if(i%6===0)quad(pt(.015,u),pt(.061,u+.39),pt(.062,u+.93),pt(.018,u+.53),'455368')
 quad(pt(0,u),pt(.014,u),pt(.014,v),pt(0,v),'8796a6')
 quad(pt(.065,u),pt(.082,u),pt(.082,v),pt(.065,v),['6ed2eb','cb64fc','ff738a'][j])
 }
 }
 box(a-.223,1.731,z,.012,.008,.12,light)
 for(let s of [-1,1]){
 box(a-.224,1.735,z+s*.098,.012,.021,.03,steel)
 box(a-.13,1.134,z+s*.12,.08,.024,.03,ink)
 for(let i=0;i<14;i++)box(a-.13+i*.02,1.776,z+s*.054,.011,.006,.072,steel)
 }
 }
 for(let z of [1.16,8.84]){
 box(15.9,.07,z,12,.028,.04,'fff6df')
 box(15.9,3.19,z,12,.13,.08,'e5b85d')
 }
 for(let x of [10.2,15.2,20.2]){
 box(x,4.43,5,1,.075,.68,white)
 for(let j=-4;j<=4;j++)box(x+j*.088,4.42,5,.04,.02,.54,steel)
 }
 // Roof service silhouettes, upper mullions, and entrance door hardware.
 for(let a of [-9,5]){
 for(let j=-1;j<=1;j++){
 box(a+j*.57,16.08,3,.048,1.9-j*.31,.06,steel)
 box(a+j*.57,17.1,3,.17,.39,.16,stone)
 }
 }
 for(let s of [-1,1]){
 box(1.9*s,0,-.18,.067,3.1,.14,metal)
 box(1.8*s,1,-.26,.041,.73,.05,white)
 for(let j=0;j<2;j++)box(1.85*s,1+j*.68,-.26,.17,.04,.05,white)
 box(2.2*s,0,-.38,.68,.055,.32,steel)
 for(let i=0;i<3;i++){
 const x=s*(5.5+i*4)
 box(x,0,-1.39,1.3,.39,.51,'786b60')
 box(x,.39,-1.39,1.41,.09,.62,'ae8664')
 }
 }
 const kit={box,quad,front,floor,side,disc,sign,panel,ctx}
 stationSquare(kit);buildExtension(kit);buildRail6({...kit,index:()=>data.length,lowerMesh});upload()
 const original=data.length/8
 mapUniform=gl.getUniformLocation(program,'mapped')
 doorUniform=gl.getUniformLocation(program,'doorway')
 buildMapped({...kit,data,gl,program,invalidate:()=>dirty=true})
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW)
 for(let [name,n,offset] of [['pos',3,0],['col',3,12],['uv',2,24]]){
 const i=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,32,offset)
 }
 count=original
 // Bake one directional depth map, shared by every frame and camera position.
 const size=2048,fb=gl.createFramebuffer(),tex=gl.createTexture(),depth=gl.createRenderbuffer()
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
 gl.activeTexture(gl.TEXTURE2)
 gl.bindTexture(gl.TEXTURE_2D,tex)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0)
 gl.bindRenderbuffer(gl.RENDERBUFFER,depth)
 gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,size,size)
 gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth)
 const pass=gl.getUniformLocation(program,'pass')
 gl.viewport(0,0,size,size);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 gl.uniform1f(pass,1);gl.drawArrays(gl.TRIANGLES,0,count);gl.uniform1f(pass,0)
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fb);gl.deleteRenderbuffer(depth)
 gl.uniform1i(gl.getUniformLocation(program,'shadows'),2);gl.activeTexture(gl.TEXTURE0)

 // Batch adjacent faces. Conservative spheres skip off-camera groups before upload to the rasterizer.
 for(let first=0;first<count;first+=288){
 const end=Math.min(count,first+288)
 let ax=Infinity,ay=Infinity,az=Infinity,bx=-Infinity,by=-Infinity,bz=-Infinity
 for(let i=first*8;i<end*8;i+=8){
 ax=min(ax,data[i]);ay=min(ay,data[i+1]);az=min(az,data[i+2])
 bx=max(bx,data[i]);by=max(by,data[i+1]);bz=max(bz,data[i+2])
 }
 batches.push({first,end,x:(ax+bx)/2,y:(ay+by)/2,z:(az+bz)/2,r:Math.hypot(bx-ax,by-ay,bz-az)/2+.02})
 }
}
let x,z,yaw,pitch,zone,flight,last,raf,drag,joy,dx=0,dz=0
const keys=new Set()
const {levels,nodes}=stationPlan
let plate=null,legacy=false,action=null,selected=null,transfer=null,offset=0
const plan=$('#mini'),chooser=$('#choices'),other=$('#otherRide')
const floors=['-1','0','1','3','4','5','6','P1','P2','P3','P4','P5']
const caption=id=>id==='out'?'მოედანი':String(id).startsWith('P')?id:'რუკა '+id
const relation='სამი მთავარი დონე პირობითად შეესაბამება რუკის 0, 1 და 3 ნიშნულებს. „მეორე“ აქ არის 1. ქვედა დონეა −1. ოფიციალური ნუმერაცია დასაზუსტებელია.'
const plateName=id=>({'-1':'ქვედა',0:'I დონე',1:'II დონე',3:'III დონე'})[id]||levels[id].name
function clearPlan(old=false){
 belt=null
 canvas.style.opacity=''
 legacy=old;plate=null;transfer=null;offset=0;selected=null;action=null
 tour.removeAttribute('data-floor')
 plan.hidden=true;other.hidden=true;chooser.hidden=true;$('#detail').hidden=true;zone=-1;dirty=true
 $('.hud span').textContent=old?'0.9 · ძველი მოდელი':'3D · პირობითი მოდელი'
}
function setPlate(id,spot,poi,walking=false){
 belt=null
 canvas.style.opacity=''
 if(id==='out'){clearPlan();jump(0);return}
 const L=levels[id]
 plate=L;legacy=false;upper=false;flight=null;transfer=null;offset=0;if(!walking)reset()
 ;[x,z,yaw]=spot||L.at
 if(!walking)pitch=.035
 selected=poi;zone=-1;dirty=true;action=null
 tour.dataset.floor=L.id
 $('#detail').hidden=true;chooser.hidden=true;guide.hidden=true;closeRoutes()
 $('.hud span').textContent=L.id===5||L.id===6?'მხოლოდ სართულის ნიშანი':'ძველი რუკა · დასაზუსტებელი'
 $('#alta').setAttribute('aria-pressed',poi?.name==='Alta')
 plan.hidden=false
 plan.innerHTML='<strong>'+caption(id)+'</strong><span>'+plateName(L.id)+'</span>'+diagram(L,true)
 canvas.focus();if(!walking)draw()
}
function diagram(L,live){
 const h=Math.max(L.d,13)
 return `<svg viewBox="${L.x-1} -1 ${L.w+2} ${h+2}" aria-hidden="true"><rect x="${L.x}" y="0" width="${L.w}" height="${L.d}" fill="#dce5ec"/>${[...L.bands,...L.items].map(n=>`<rect x="${n.a}" y="${L.d-n.d}" width="${n.b-n.a}" height="${n.d-n.c}" fill="#${n.color}" stroke="#142436" stroke-width=".14"/>`).join('')}${live?'<g id="marker"><path d="M0 -2.9L1.9 2 0 1 -1.9 2Z" fill="white" stroke="#091932" stroke-width=".55"/></g>':''}</svg>`
}
const veil=$('#veil')
let panelOpener=null
function showSheet(panel){
 reset()
 panelOpener=tour.contains(document.activeElement)?document.activeElement:canvas
 for(const p of [guide,chooser,routes])p.hidden=p!==panel
 veil.hidden=false
 for(const el of tour.children)el.inert=el!==panel&&el!==veil
 panel.scrollTop=0
 panel.querySelector('[data-dismiss]').focus({preventScroll:true})
 toggle.setAttribute('aria-expanded',panel===routes)
 $('[data-help]').setAttribute('aria-expanded',panel===guide)
}
function dismiss(restore=true){
 if(veil.hidden)return
 for(const el of tour.children)el.inert=false
 veil.hidden=guide.hidden=routes.hidden=chooser.hidden=true
 toggle.setAttribute('aria-expanded','false')
 $('[data-help]').setAttribute('aria-expanded','false')
 if(restore&&tour.open)(panelOpener?.isConnected&&!panelOpener.hidden?panelOpener:canvas).focus({preventScroll:true})
 panelOpener=null
}
veil.onclick=()=>dismiss()
tour.addEventListener('click',e=>{if(e.target.closest('[data-dismiss]'))dismiss()})
function routeList(id){
 const L=levels[id]
 const group=list=>list.map(n=>`<button class="tcPlace" data-node="${n.id}"><i style="--tone:#${n.color}">${mark(tourUI.node(n))}</i><span>${n.name}${n.note&&!n.to.length?'<em>'+n.note+'</em>':''}</span>${mark('next')}</button>`).join('')
 const points=L.items.filter(n=>!n.extension)
 const paths=points.filter(n=>n.to.length).sort((a,b)=>Number(!!b.run)-Number(!!a.run)||Number(!!b.up)-Number(!!a.up))
 const bays=points.filter(n=>!n.to.length)
 routes.innerHTML=tourUI.head('სივრცეები','layers')+`
 <div class="floorTabs" role="group" aria-label="სართულები და ბაქნები">${floors.map(f=>`<button data-level="${f}" aria-label="${caption(f)}" aria-pressed="${f===String(id)}">${f}</button>`).join('')}</div>
 <div class="tcBody">
 <button class="tcFloor" data-land="${id}"><span>${mark('map')}${L.name}</span>${diagram(L,false)}<em>ძველი რუკა · ადგილები დასაზუსტებელია</em></button>
 ${paths.length?'<h3>გადასასვლელები</h3><p class="routeHint">კავშირები და მიმართულებები დასაზუსტებელია.</p>'+group(paths):''}
 ${bays.length?'<h3>ობიექტები</h3>'+group(bays):''}
 <button class="tcPlace" data-square><i>${mark('square')}</i><span>მოედანი</span>${mark('next')}</button>
 <p>${relation}</p>
 <p>Vestel აღარ არის. Manamo და re:invent ძველ ადგილზე აღარ არიან. Daiso, მერაბის დარბაზი და გადატანილი ობიექტები რუკაზე დასაზუსტებელია.</p>
 <details><summary>0.9 · ძველი ხედები</summary>${rooms6.map(([label],i)=>`<button data-place="${i}">${mark('locate')}${label}</button>`).join('')}</details></div>`
 routes.scrollTop=0
}
function openMap(){
 routeList(plate?.id??0);showSheet(routes)
}
function at(n){
 setPlate(n.level,planSpot(n),n)
}
// Linked geometry is registered in a shared world. The camera stays on the
// same physical line through the opening, even when the active plate changes.
let belt=null
function startBelt(n,button=false){
 const [a,b,h]=planSpot(n)
 if(button){
  canvas.focus();reset()
  if(Math.abs(x-n.x)>n.run.width*.46||Math.abs(z-n.near)>2.5){x=a;z=b}
  yaw=h;pitch=.035
 }
 const side=max(-.48,min(.48,x-n.x))
 belt={n,side,distance:min(0,(z-n.near)*n.heading),sign:1,baseX:x,baseZ:z}
 flight=null;transfer=null;selected=null;chooser.hidden=true;dirty=true
 if(button&&reduced.matches){landBelt(true);draw()}
}
function landBelt(across){
 const {n,side}=belt
 const dst=across?n.run.ends.find(m=>m!==n):n
 const keep=Math.abs(side)<.48?side:0
 const target=[dst.x+keep,dst.near-dst.heading*.12,yaw]
 if(!planFree(levels[dst.level],target[0],target[1]))target.splice(0,2,...planSpot(dst).slice(0,2))
 const look=pitch
 belt=null;offset=0
 setPlate(dst.level,target,null,true)
 pitch=look;dirty=true
}
function travelBelt(dt,held){
 const {n,side}=belt
 const along=((dz+held('KeyW')+held('ArrowUp')-held('KeyS')-held('ArrowDown'))*cos(yaw)-
 (dx+held('KeyD')-held('KeyA'))*sin(yaw))*n.heading
 yaw+=(held('ArrowRight')-held('ArrowLeft'))*dt*1.9
 pitch=max(-1.32,min(1.32,pitch+(held('KeyQ')-held('KeyE'))*dt))
 if(abs(along)>.5&&!belt.manual)belt.sign=Math.sign(along)
 if(abs(along)<.2)belt.manual=false
 const span=abs(n.far-n.near)
 belt.distance+=dt*belt.sign*(2.22+abs(along)*.83)
 const t=clamp(belt.distance/span)
 x=n.x+side+(belt.baseX-n.x-side)*clamp(-belt.distance/max(.001,abs(n.near-belt.baseZ)))
 z=n.near+n.heading*belt.distance
 offset=(n.up?1:-1)*stationPlan.rise*t
 if(belt.distance>=span)landBelt(true)
 else if(belt.sign<0&&belt.distance<=0)landBelt(false)
 dirty=true
}
function walkOn(nx,nz){
 if(!plate)return false
 const link=plate.links.find(n=>abs(nx-n.x)<n.run.width/2-.1&&
 (z-n.near)*n.heading<=.025&&(nz-n.near)*n.heading>=-.03&&(nz-z)*n.heading>0)
 if(!link)return false
 startBelt(link);return true
}
function drawStack(base=plate,cx=x,cy=1.62+offset,cz=z){
 const linked=base.origin
 const slope=belt&&!reduced.matches?(.54*(belt.n.up?1:-1)*belt.n.heading*cos(yaw)*sin(PI*clamp(belt.distance/abs(belt.n.far-belt.n.near)))):0
 gl.uniform2f(angles,yaw,max(-1.38,min(1.38,pitch+slope)))
 const drawLayer=L=>{
  const delta=i=>linked?linked[i]-L.origin[i]:0
  gl.uniform3f(eye,cx+delta(0),cy+delta(1),cz+delta(2))
  gl.drawArrays(gl.TRIANGLES,L.start,L.count)
 }
 drawLayer(base)
 if(linked){
  const ids=new Set(base.links.map(n=>n.to[0]))
  // The stairwell on the intermediate landing also opens onto the hall.
  if(base.id===0&&abs(cx-base.at[0])<5)ids.add(3)
  if(base.id===3&&cz<12)ids.add(0)
  for(const id of ids)drawLayer(levels[id])
 }
}

function transferTo(n,id){
 chooser.hidden=true
 const L=levels[id]
 let target
 if(L)target=L.items.find(m=>m.type===n.type&&m.name===n.name&&m.to.includes(n.level))||
  L.items.find(m=>m.type===n.type&&m.to.includes(n.level))||
  L.items.find(m=>m.to.includes(n.level))
 let pos=target?planSpot(target):L?.at
 if(n.run)return startBelt(n,true)
 if(target&&pos)pos=[pos[0],pos[1],pos[2]+PI]
 if(n.type==='steps'&&id===3)pos=L.at
 const done=()=>setPlate(id,pos)
 if(reduced.matches||legacy||!['steps','ride','lift','red','hotel'].includes(n.type))return done()
 const climb=n.type==='steps'
 const down=+id<+n.level
 transfer={start:performance.now(),done,duration:climb?2150:1050,from:[x,z,yaw,pitch],n,down,climb}
 reset();canvas.focus()
}
function animateRide(now){
 const {done,start,duration,from,n,down,climb}=transfer
 const t=clamp((now-start)/duration),u=t*t*(3-2*t),v=clamp(t*4)
 const height=2.3
 if(climb){
  
  const back=down?1:-1
  x=from[0]*(1-v)+n.x*v
  z=from[1]*(1-v)+(n.z+back*(.5-u)*(n.d-n.c))*v
  offset=height*(down?1-u:u)*v*.95
  yaw=from[2]+Math.atan2(sin((down?PI:0)-from[2]),cos((down?PI:0)-from[2]))*v
  pitch=from[3]*(1-v)+(down?-.54:.29)*v
 }else offset=(down?-1:1)*.76*u
 canvas.style.opacity=String(1-clamp((t-.77)/.23))
 if(t>=1){canvas.style.opacity='';done()}
 dirty=true
}
function use(n){
 if(!n)return openMap()
 if(!n.to.length)return at(n)
 if(n.to.length===1&&!['steps','lift','hotel','red'].includes(n.type))return transferTo(n,n.to[0])
 chooser.innerHTML=tourUI.head(n.name,tourUI.node(n))+'<div class="tcBody"><h3>პირობითი კავშირები</h3>'+n.to.map((id,i)=>'<button class="tcPlace" data-choice="'+i+'"><i>'+mark(String(id).startsWith('P')?'train':id>n.level?'up':'down')+'</i><span>'+caption(id)+'</span>'+mark('next')+'</button>').join('')+'</div>'
 showSheet(chooser)
 chooser.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  dismiss(false);canvas.focus()
  if(b.dataset.choice!=null)transferTo(n,n.to[b.dataset.choice])
 }
 chooser.querySelector('[data-choice]').focus()
}
function mapHud(){
 const forward=plate.links.find(m=>abs(m.x-x)<m.run.width/2&&
   (m.near-z)*m.heading>=0&&abs(m.near-z)<2.65&&cos(yaw)*m.heading>.3)
 const n=forward||nearby(plate,x,z)
 const lookingAway=n&&Math.atan2(n.x-x,n.z-z)
 const behind=n&&Math.cos(yaw-lookingAway)<-.3&&!selected&&!(n.run&&Math.abs(n.near-z)<.65)
 
 action=belt?.n||(n?.to.length&&!behind?n:null)
 if(selected&&!selected.to.length&&Math.hypot(x-planSpot(selected)[0],z-planSpot(selected)[1])<.6)action=null
 const display=action||(selected&&Math.hypot(x-selected.x,z-selected.z)<Math.max(selected.b-selected.a,selected.d-selected.c)/2+3?selected:n)
 const alternate=!belt&&!transfer&&action?.run&&plate.links.find(m=>m!==action&&m.run.bank===action.run.bank&&Math.hypot(m.x-x,m.near-z)<3.5)
 other.hidden=!alternate
 if(alternate){
  tourUI.action(other,(alternate.up?'ასვლა':'ჩასვლა')+' · '+caption(alternate.to[0]),tourUI.node(alternate))
  other.onclick=()=>startBelt(alternate,true)
 }
 const text=plate.id+' · '+(belt?'ესკალატორი · '+caption(belt.sign>0?belt.n.to[0]:plate.id):
  behind?plate.name:display?.run?'ესკალატორი '+display.run.bank:display?.name||plate.name)
 if($('#zone').textContent!==text)$('#zone').textContent=text
 const button=belt?'მიმართულების შეცვლა':action?action.run?(action.up?'ასვლა':'ჩასვლა')+' · '+caption(action.to[0]):action.type==='gate'?'შესვლა':action.to[0]==='out'?'მოედანზე დაბრუნება':action.name:'სივრცეები'
 canvas.dataset.height=(offset+(plate.origin?.[1]||0)).toFixed(3)
 canvas.dataset.belt=belt?String(belt.n.to[0]):''
 tourUI.action($('#advance'),button,belt?'flip':action?tourUI.node(action):'map')
 $('#marker').setAttribute('transform',`translate(${x} ${plate.d-z}) rotate(${yaw*180/PI}) scale(${Math.max(.65,plate.w/74)})`)
 canvas.dataset.level=plate.id;canvas.dataset.position=[x,z,yaw,pitch].map(v=>v.toFixed(2)).join(',')
 canvas.dataset.action=action?.id??''
 selectStop(typeof plate.id==='string'?4:belt||selected?.run?2:plate.id===3?3:1)
}
function mappedStop(i){
 closeRoutes();canvas.style.opacity=''
 if(i===0){clearPlan();return jump(0)}
 if(i===1)return setPlate(0)
 if(i===2)return at(levels[0].items.find(m=>m.run?.bank==='A'&&m.up))
 if(i===3)return setPlate(3)
 setPlate('P1')
}

let detailIndex=0
const closeViews=[
 ['კომპიუტერი',10.94,2.85,PI/2,-.38],
 ['ლეპტოპი',10.98,7.15,PI/2,-.49],
 ['სისტემური ბლოკი',21.25,3.2,PI/2,-.22],
 ['ვიტრინა',14.65,2.22,PI,-.04],
 ['ტელევიზორები',-12.35,7.51,PI,.04]
]
function setDetail(){
 const b=$('#detail')
 b.hidden=zone!==5&&zone!==6
 if(!b.hidden)b.innerHTML=icon('search')+closeViews[detailIndex][0]
}
$('#detail').onclick=()=>{
 const [,a,b,c,d]=closeViews[detailIndex]
 upper=false;x=a;z=b;yaw=c;pitch=d;flight=null;dirty=true
 detailIndex=(detailIndex+1)%closeViews.length
 setDetail();canvas.focus()
}
let upper=false,lastDescent=false
function setView(i){
 upper=i===3||i===4
 x=i===2?2.35:i===4?-14:0;z=targets[i];yaw=i===4?1.2:0;pitch=[.025,.24,.31,.15,-.12][i];dirty=true
}
function jump(i){
 flight=null;setView(i);canvas.focus()
}
function resize(){
 const scale=min(devicePixelRatio,1.6,1750/innerWidth)
 canvas.width=innerWidth*scale;canvas.height=innerHeight*scale;dirty=true
}
function draw(){
 gl.viewport(0,0,canvas.width,canvas.height)
 gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 gl.uniform3f(eye,x,1.62+elevation(x,z),z)
 gl.uniform2f(angles,yaw,pitch);gl.uniform1f(aspect,canvas.width/canvas.height)
 const outside=!legacy&&!plate&&z<=0
 gl.uniform4f(doorUniform,x,1.62+elevation(x,z),z,outside?1:0)
 gl.uniform1f(mapUniform,plate?1:0)
 if(plate){
  drawStack()
  mapHud();dirty=false;return
 }
 const sy=sin(yaw),cy=cos(yaw),sp=sin(pitch),cp=cos(pitch)
 const ar=canvas.width/canvas.height,blend=clamp((-z-12)/19),ty=1/(min(1.36,ar*1.38)+(min(1.47,ar*.724)-min(1.36,ar*1.38))*blend*blend*(3-2*blend)),tx=ty*ar
 const sx=Math.hypot(1,tx),sv=Math.hypot(1,ty)
 const height=1.62+elevation(x,z)
 let start=-1,end=0
 for(const g of batches){
 const a=g.x-x,b=g.y-height,c=g.z-z
 const h=a*sy+c*cy,d=h*cp+b*sp
 if(d+g.r<0||abs(a*cy-c*sy)>d*tx+sx*g.r||abs(b*cp-h*sp)>d*ty+sv*g.r)continue
 if(start>=0&&g.first!==end){gl.drawArrays(gl.TRIANGLES,start,end-start);start=-1}
 if(start<0)start=g.first
 end=g.end
 }
 if(start>=0)gl.drawArrays(gl.TRIANGLES,start,end-start)
 if(outside){
  const lobby=levels[0]
  gl.uniform1f(mapUniform,1)
  drawStack(lobby,x+lobby.at[0],height,z+lobby.at[1])
 }
 const i=part6(x,z)
 if(i===3&&zone===3&&lastDescent!==(z<27))zone=-1
 lastDescent=z<27
 canvas.dataset.action='';canvas.dataset.level=elevation(x,z).toFixed(2)
 if(zone!==i){
 zone=i;if(zone===5&&detailIndex===4)detailIndex=0;setDetail();$('#zone').textContent=i>=8?['გალერეა','LC Waikiki','Terranova','ესკალატორი','ქვედა გალერეა','Biblusi'][i-8]:i===6?'ტექნიკა':i===5?'Alta · ალტა':stops[i];$('#alta').setAttribute('aria-pressed',i===5)
 const label=(i===11||i===12?(z>=36.9?'ასვლა':'ჩასვლა'):i===8?'მაღაზიები':i>=5?'გასვლა':i===3&&z<27?'ჩასვლა':actions[i])
 tourUI.action($('#advance'),label,({'შესვლა':'enter','მაღაზიები':'shops','გასვლა':'leave','ჩასვლა':'down','ასვლა':'up','ესკალატორთან':'escalator','ბაქნის ხედი':'train'})[label]||'flip')
 selectStop(i)
 }
 canvas.dataset.position=[x,z,yaw,pitch].map(v=>v.toFixed(2)).join(',')
 dirty=false
}
function part6(a,b){
 if(upper)return b>=44?4:a>9.1?13:b<20?2:3
 if(b<0||abs(a)>23)return 0
 if(b>=37)return 12
 if(b>=26)return 11
 if(b>=10&&a>3.25)return a<8?8:b<18?9:10
 if(a< -7.6&&b>5.94&&b<9.06)return 6
 if(a>7.6&&b>.45&&b<9.68)return 5
 return b<8?1:2
}
function elevation(a,b){
 if(plate)return offset
 if(upper)return 5-2.4*(b>=44?1:abs(a)<2.58?clamp((b-38)/6):0)
 if(b<0)return 5.6*clamp((-b-13)/18)
 if(abs(a)>23)return 0
 if(b>=26)return -5*clamp((b-27)/10)
 return abs(a)<3.25?5*clamp((b-10)/10):0
}
function free(a,b){
 if(plate)return planFree(plate,a,b)
 if(upper){
 if(b<20.3)return abs(a)<3&&abs(abs(a)-1.55)>.19
 if(b>47.01)return false
 if(b>=44.32)return abs(a)<25&&!(b<44.93&&abs(a)>1&&abs(a-4.6*Math.round(a/4.6))<.36)
 if(b>43.5)return abs(a)<1.91
 if(b>37.65&&abs(a)>1.91&&abs(a)<2.94)return false
 if(a>8.12&&b>21.96&&b<26.04){
 return a<12||a<22.55&&!(abs(b-24)<1.52&&[14.5,19].some(c=>abs(a-c)<1.18))
 }
 if(a>12&&a<22.55&&abs(b-24)<3.02&&abs(b-24)>2.02)return true
 return abs(a)<8.12&&!(abs(a)>5.35&&abs(a)<6.8&&((b>26.35&&b<30.4)||(b>35.35&&b<39.4)))
 }
 if(b< -38||b>47.3)return false
 if(abs(a)>35.25&&abs(a)<43&&b>=-2&&b<43){
 return !(abs(abs(a)-38)<.48&&abs((b-1)/8-Math.round((b-1)/8))<.06)&&!(abs(abs(a)-40)<1&&abs((b-1)/8-Math.round((b-1)/8))<.23)
 }
 if(b>37.25)return a> -1&&a<21&&b<46.42&&!([1,10,16].some(n=>abs(a-n)<1.41)&&[40,44].some(n=>abs(b-n)<.94))
 if(b>=26.7)return a>4&&a<7.17&&abs(a-5.6)>.21
 if(b>=9.68&&a>3.3){
 if(a<3.92||b>26.69&&a>7.2)return false
 if(a<7.4)return true
 const dz=abs(b-(b<18?14:22))
 if(a<8.65)return dz<2.15
 if(b>=18)return a<20.8&&dz<2.47&&![11,16,19].some(n=>abs(a-n)<1.28&&abs(b-22-(n===16?-1.57:1.57))<.81)
 return a<20.8&&dz<2.47&&!(dz<1.39&&[12,17].some(n=>abs(a-n)<1.15))
 }
 if(a< -3.7&&b>9.68)return b<9.92&&a> -7.55
 if(b>=9.68)return b<20.3&&abs(a)<3&&abs(abs(a)-1.55)>.19
 if(b< -2){
 if(abs(b+8.25)<1.32&&abs(a)>6.34&&abs(a)<34.9)return false
 if(abs(a)>36&&b< -17)return false
 if(abs(b+6.5)<.44&&(abs(abs(a)-22)<.43||abs(abs(a)-32)<.43))return false
 if(abs(b+6)<.35&&abs(a)>3.18&&abs(a)<15.36&&abs((abs(a)-3.5)/2.3-Math.round((abs(a)-3.5)/2.3))<.15)return false
 if(abs(b+9)<.4&&abs(abs(a)-12)<.4)return false
 if(abs(b+3)<.36&&abs(a)>4.1&&abs(a)<11&&abs((abs(a)-4.5)/3-Math.round((abs(a)-4.5)/3))<.13)return false
 return abs(a)<43
 }
 if(b<.45)return abs(a)<2.16
 if(a< -7.54&&b>5.94&&b<9.06){
 return a> -16.56&&!(abs(b-7.5)<1.08&&[10.5,14].some(c=>abs(a+c)<.83))
 }
 if(a< -7.54&&b>=5&&b<10)return false
 if(b<9.68&&a>7.54){
 if(a>21.7||b<1.43||b>8.57||a<8.8&&(b<3.5||b>7.08))return false
 return !([12,17].some(c=>abs(a-c)<.96)&&abs(abs(b-5)-2.15)<1.7)
 }
 if(b<9.68)return abs(a)<7.55||(abs(a)<9.54&&b%5>.55&&b%5<4.45&&(a< -8.4||abs(b%5-2.5)>.22))
 return false
}
function frame(now){
 if(!tour.open)return
 const dt=min(.05,(now-last)/1000);last=now
 const held=k=>+keys.has(k)
 if(!veil.hidden){if(dirty)draw();raf=requestAnimationFrame(frame);return}
 if(belt)travelBelt(dt,held)
 else if(transfer)animateRide(now)
 else if(flight){
 const f=flight,t=clamp((now-f.start)/f.duration),u=t*t*(3-2*t)
 x=f.x*(1-clamp(t*4))+f.tx*clamp(t*4);z=f.z+(f.tz-f.z)*u
 if(f.shop){x=f.x+(f.tx-f.x)*clamp((t-.21)/.79);yaw=PI/2}else yaw=f.yaw*(1-clamp(t*3))+(f.platform?1.2*clamp((t-.84)/.16):0);pitch=f.pitch*(1-t)+f.end*t
 if(f.vertical){
 x=f.tx;z=f.z+(f.tz-f.z)*u;yaw=f.yaw;pitch=f.pitch
 }
 if(f.main)upper=z>=20
 if(t>=1){flight=null;if(f.platform)yaw=1.2;if(f.enter)setPlate(0,null,null,true)}
 dirty=true
 }else{
 let a=dx+held('KeyD')-held('KeyA'),b=dz+held('KeyW')+held('ArrowUp')-held('KeyS')-held('ArrowDown')
 const turn=held('ArrowRight')-held('ArrowLeft'),tilt=held('KeyQ')-held('KeyE')
 const riding=!plate&&!reduced.matches&&(z>10&&z<20&&abs(x)>1.7&&abs(x)<3.1?Math.sign(x):!upper&&z>27&&z<37?(x<5.6?1:-1):0)
 if(a||b||turn||tilt||riding){
 if(plate&&(a||b||turn)&&selected)selected=null
 yaw+=turn*dt*1.9;pitch=max(-1.32,min(1.32,pitch+tilt*dt))
 const speed=dt*(plate?(plate.id===1&&abs(x-4.42)<2&&z>8&&z<10.4?3.1:5.4):abs(x)>7&&z>0?2.85:4.9)/max(1,Math.hypot(a,b))
 const nx=x+(a*cos(yaw)+b*sin(yaw))*speed,nz=z+(b*cos(yaw)-a*sin(yaw))*speed+riding*dt*1.85
 if(!walkOn(nx,nz)){
 if(free(nx,z))x=nx
 if(!legacy&&!plate&&z<=0&&nz>0&&abs(x)<2.16){
  const [entryX,entryZ]=levels[0].at
  setPlate(0,[entryX+x,entryZ+nz,yaw],null,true)
 }
 else if(free(x,nz)){z=nz;if(!plate&&abs(x)<3.1&&z>=19.7&&z<=20.3)upper=z>=20}
 }
 dirty=true
 }
 }
 if(dirty)draw()
 raf=requestAnimationFrame(frame)
}
function reset(){keys.clear();joy=drag=null;dx=dz=0;stick.firstChild.style.transform=''}
function start(){
 if(dialog.open)dialog.close()
 tour.showModal();guide.hidden=true;closeRoutes()
 if(!program)try{build()}catch(e){guide.hidden=false;guide.textContent='3D ტურისთვის საჭიროა WebGL.';console.error(e);return}
 resize();mappedStop(0);last=performance.now();frame(last)
}
document.addEventListener('click',e=>{if(e.target.closest('[data-tour]'))start()})
for(const b of all('#tour [data-icon]'))b.innerHTML=icon(b.dataset.icon)
tourUI.decorate()
const dock=$('#stops')
dock.innerHTML=stops.map((s,i)=>`<button data-stop="${i}">${mark(tourUI.stops[i])}<span>${s}</span></button>`).join('')
function selectStop(i){
 const index=i>=0&&i<5?i:1
 if(dock.dataset.active===String(index))return
 dock.dataset.active=index
 dock.style.setProperty('--current',index)
 Array.from(dock.children).forEach((el,j)=>el.setAttribute('aria-current',j===index))
}
dock.onclick=e=>{const b=e.target.closest('[data-stop]');if(b){mappedStop(+b.dataset.stop);b.focus({preventScroll:true})}}
dock.onkeydown=e=>{
 if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return
 e.preventDefault();e.stopPropagation()
 const i=Number(e.target.dataset.stop)
 dock.children[e.key==='Home'?0:e.key==='End'?4:(i+(e.key==='ArrowRight'?1:4))%5].focus()
}
function visitAlta(){
 if(zone===5)return jump(1)
 upper=false;detailIndex=0;flight=null;x=1.1;z=5;yaw=PI/2;pitch=.095;dirty=true;canvas.focus()
 if(reduced.matches){x=9.7;pitch=-.11;return}
 flight={start:performance.now(),duration:3000,x,z,yaw,pitch,tx:9.7,tz:5,end:-.11,shop:true}
}
$('#alta').onclick=()=>{if(legacy)visitAlta();else at(levels[0].items.find(n=>n.name==='Alta'))}
const routes=$('#routes'),toggle=$('#mapToggle')
function closeRoutes(){dismiss(false)}
toggle.onclick=()=>routes.hidden?openMap():closeRoutes();plan.onclick=openMap
function routeTo(i){
 const [,a,b,c,d,up]=rooms6[i]
 flight=null;upper=!!up;x=a;z=b;yaw=c;pitch=d;dirty=true;zone=-1;closeRoutes();canvas.focus()
}
routes.onclick=e=>{
 const b=e.target.closest('button')?.dataset
 if(!b)return
 if('place'in b){dismiss(false);clearPlan(true);routeTo(+b.place)}
 if('level'in b){routeList(b.level);routes.querySelector('[aria-pressed=true]').focus({preventScroll:true})}
 if('node'in b)at(nodes[b.node])
 if('land'in b)setPlate(b.land)
 if('square'in b)mappedStop(0)
}
function ride(i){
 routeTo([3,5,9][i])
 flight={vertical:true,main:i===2,start:performance.now(),duration:reduced.matches?1:3600,x,z,tx:x,tz:[39,25,8][i],yaw,pitch,end:pitch}
}

$('#advance').onclick=()=>{
 if(transfer)return
 if(plate){
  if(action?.type==='gate'){
   const dir=(action.dir+2)*PI/2
   for(const r of [1.6,1,.45])if(planFree(plate,x+sin(dir)*r,z+cos(dir)*r))return setPlate(plate.id,[x+sin(dir)*r,z+cos(dir)*r,dir])
   return setPlate(plate.id,[x,z,dir])
  }
  if(belt){belt.sign*=-1;belt.manual=true;canvas.focus();return}
  return use(action)
 }
 if(!legacy){
  if(reduced.matches||abs(x)>2.16||z>-.5)return setPlate(0)
  flight={start:performance.now(),duration:Math.min(1650,Math.max(450,-z*58)),x,z,yaw:Math.atan2(sin(yaw),cos(yaw)),pitch,tx:0,tz:0,end:.035,enter:true}
  canvas.focus();return
 }
 if(zone===8)return routeTo(1)
 if(zone===11||zone===12)return ride(z>=36.9?1:0)
 if(zone===3&&z<27)return ride(2)
 if(zone===13)return jump(3)
 if(zone>=5)return jump(1)
 const i=(zone+1)%5
 if(i===4&&z>37&&abs(x)>1.92)return jump(4)
 if(!i||reduced.matches||abs(x)>3.1&&zone!==0)return jump(i)
 flight={main:true,platform:i===4,start:performance.now(),duration:[0,3800,1600,3900,3200][i],x,z,yaw:Math.atan2(sin(yaw),cos(yaw)),pitch,tx:i===2||i===3?2.35:0,tz:targets[i],end:[0,.24,.31,.12,-.12][i]}
 canvas.focus()
}
$('[data-exit]').onclick=()=>tour.close()
$('[data-help]').onclick=()=>showSheet(guide)
tour.onclose=()=>{dismiss(false);clearPlan();canvas.style.opacity='';cancelAnimationFrame(raf);reset();flight=null}
window.addEventListener('resize',()=>{if(tour.open)resize()})
window.addEventListener('blur',reset)
tour.onkeydown=e=>{
 if(!veil.hidden){
  if(e.key==='Escape'){e.preventDefault();dismiss()}
  return
 }
 if(transfer)return
 if(e.code==='Enter'&&e.target===canvas){e.preventDefault();$('#advance').click();return}
 if(!/^(Key[WASDQE]|Arrow(Left|Right|Up|Down))$/.test(e.code))return
 e.preventDefault();flight=null;keys.add(e.code)
}
window.addEventListener('keyup',e=>keys.delete(e.code))
canvas.onpointerdown=e=>{if(e.button!==0||drag)return;flight=null;canvas.focus();canvas.setPointerCapture(e.pointerId);drag=e}
canvas.onpointermove=e=>{
 if(drag?.pointerId!==e.pointerId)return
 const gain=e.pointerType==="touch"?-.005:.0038
 yaw+=(e.clientX-drag.clientX)*gain
 pitch=max(-1.32,min(1.32,pitch-(e.clientY-drag.clientY)*gain))
 drag=e;dirty=true
}
canvas.onpointerup=e=>{
 if(drag?.pointerId===e.pointerId){canvas.onpointermove(e);drag=null}
}
canvas.onlostpointercapture=()=>drag=null
stick.onpointerdown=e=>{flight=null;stick.setPointerCapture(e.pointerId);joy=e.pointerId;stick.onpointermove(e)}
stick.onpointermove=e=>{
 if(e.pointerId!==joy)return
 const r=stick.getBoundingClientRect(),a=e.clientX-r.left-r.width/2,b=r.top+r.height/2-e.clientY,m=max(34,Math.hypot(a,b))
 dx=a/m;dz=b/m;stick.firstChild.style.transform=`translate(${dx*31}px,${-dz*31}px)`
}
stick.onlostpointercapture=()=>{joy=null;dx=dz=0;stick.firstChild.style.transform=''}
})()
