// All geometry on each plate uses the same coordinates as collision and the inset.
function buildMapped({box,quad,floor,data,gl,program,invalidate}){
 const {levels}=stationPlan
 const ink='12283d',metal='89969f',light='fff6d7',stone='e4dfd6',oak='bb8755',white='fcfcfa'
 const atlas=document.createElement('canvas')
 atlas.width=atlas.height=2048
 const ctx=atlas.getContext('2d'),tiles=new Map()
 function tile(text,col){
  const key=text+col
  if(tiles.has(key))return tiles.get(key)
  const i=tiles.size
  if(i>=128)throw Error('Sign atlas full')
  tiles.set(key,i)
  ctx.save();ctx.translate(i%4*512,Math.floor(i/4)*64)
  ctx.fillStyle='#'+ink;ctx.fillRect(0,0,512,64)
  ctx.fillStyle='#'+col;ctx.fillRect(0,56,512,8)
  ctx.textBaseline='middle';ctx.textAlign='center';ctx.font='bold 41px sans-serif'
  ctx.fillStyle='#fff';ctx.fillText(text,256,27,480);ctx.restore()
  return i
 }
 // dir 0 faces the visitor looking along +z, then clockwise.
 function sign(text,x,y,z,w,dir,col,h=.68){
  const t=tile(text,col),u=t%4*.25,v=Math.floor(t/4)/32
  const a=[1,0,-1,0][dir]*w/2,b=[0,-1,0,1][dir]*w/2
  function put(s,r){data.push(x+s*a,y+r*h,z+s*b,1,1,1,4+u+(s===1?.248:.002),v+(r?.0006:.0307))}
  put(-1,0);put(1,0);put(1,1);put(-1,0);put(1,1);put(-1,1)
 }
 // Facing an x-min edge means looking right. Plan uses 1 for x-max frontage.
 const signs=typeof planSigns==='undefined'?{}:planSigns
 const brands=Object.keys(signs)
 function badge(n){
  const key=n.name.split(' · ')[0],i=brands.indexOf(key)
  if(i<0||n.extension)return
  const u=i%5/5,v=Math.floor(i/5)/4
  const dir=n.dir,x=n.x+sx[dir]*((dir%2?n.b-n.a:n.d-n.c)/2+.08),z=n.z+sz[dir]*((dir%2?n.b-n.a:n.d-n.c)/2+.08)
  const A=sz[dir]*.93,B=-sx[dir]*.93
  function point(s,h){data.push(x+s*A,3.43+1.4*h,z+s*B,1,1,1,6+u+(s>0?.198:.002),v+(h?.003:.247))}
  point(-1,0);point(1,0);point(1,1);point(-1,0);point(1,1);point(-1,1)
 }
 const view=[0,3,2,1],sx=[0,1,0,-1],sz=[-1,0,1,0]
 for(const L of Object.values(levels)){
  const start=data.length/8
  const {x:left,w,d}=L,right=left+w,mid=left+w/2,platform=String(L.id).startsWith('P')
  function solid(x,y,z,w,h,l,c){
   box(x,y,z,w,h,l,c)
   L.walls.push([x-w/2-.19,x+w/2+.19,z-l/2-.19,z+l/2+.19])
  }
  function stripe(x,z,w,l,c){floor(x,.016,z,w,l,c)}
  // Split each slab, beam, light and skylight around the same openings that
  // drive navigation. Never draw a second solid slab across the other end.
  function parts(X,Z,W,D,top,paint){
   let strips=[[X-W/2,X+W/2,Z-D/2,Z+D/2]]
   for(const hole of L.links.filter(n=>n.up===top)){
    const {a,b,c,d}=hole
    strips=strips.flatMap(([l,r,f,t])=>{
     if(b<=l||a>=r||d<=f||c>=t)return [[l,r,f,t]]
     const lo=Math.max(l,a),hi=Math.min(r,b)
     return [[l,lo,f,t],[hi,r,f,t],[lo,hi,f,c],[lo,hi,d,t]].filter(([u,v,s,e])=>v-u>.001&&e-s>.001)
    })
   }
   for(const [l,r,f,t] of strips)paint((l+r)/2,(f+t)/2,r-l,t-f)
  }
  function roof(X,Y,Z,W,H,D,C){
   parts(X,Z,W,D,true,(x,z,w,d)=>box(x,Y,z,w,H,d,C))
  }
  parts(mid,d/2,w,d,false,(x,z,W,D)=>floor(x,0,z,W,D,platform?'acaeb0':'e5e0d5',-2))
  parts(mid,d/2,w,d,true,(x,z,W,D)=>floor(x,5.19,z,W,D,'d7d8d7'))
  for(let x=left+1;x<right;x+=3){
   roof(x,5.02,d/2,.12,.18,d,'a7afb3')
   for(let z=2;z<d;z+=4)roof(x,4.96,z,1.8,.06,.27,light)
  }
  for(let z=0;z<d;z+=4)roof(mid,5,z,w,.19,.08,'adb4b3')
  for(let side=0;side<4;side++){
   const vert=side%2,len=vert?d:w
   const edge=side===0?0:side===1?right:side===2?d:left
   for(let k=0;k<len;k+=2){
    const x=vert?edge:left+k+1,z=vert?k+1:edge
    box(x,0,z,vert?.1:2,5.2,vert?2:.1,'537187')
    box(x,.05,z,vert?.2:2,1,vert?2:.2,stone)
    box(x-(vert?0:1),0,z-(vert?1:0),.18,5.2,.18,metal)
    box(x,3.5,z,vert?.17:2,.12,vert?2:.17,metal)
   }
  }
  const retail=['tech','fashion','gold','old','food','service']
  // Linear recessed luminaires and warm stone perimeter bands
  for(const Z of [.18,d-.18]){
   box(mid,1.03,Z,w,.08,.15,metal)
   box(mid,3.91,Z,w,.2,.28,ink)
   box(mid,3.86,Z,w,.035,.3,light)
   for(let X=left+2;X<right;X+=6){
    box(X,0,Z,.46,5.1,.39,stone)
    box(X,.06,Z,.5,.23,.42,metal)
    box(X,3.67,Z,.53,.07,.48,light)
   }
  }
  for(let Z=1;Z<d;Z+=4){
   roof(mid,4.91,Z,w,.09,.31,metal)
   roof(mid,4.89,Z,w,.035,.19,light)
  }
  if(L.id===3){
   for(let Z=2;Z<49;Z+=4){
    roof(0,4.82,Z,15,.14,3.76,'90adbe')
    for(let X=-7;X<=7;X+=2)roof(X,4.74,Z,.08,.13,4,white)
    roof(0,4.64,Z-2,15,.21,.16,white)
   }
  }
  for(const {a,b,c,d,color} of L.bands){
   floor((a+b)/2,.008,(c+d)/2,b-a,d-c,'dad7cb',-2)
   floor((a+b)/2,.012,c,b-a,.045,color)
  }
  for(const n of L.items){
   const {a,b,c,d:e,x,z,type:t,color:C,dir:i,name}=n,W=b-a,D=e-c,vert=i%2
   const post=(X,Z,h=3.4)=>box(X,0,Z,.12,h,.12,metal)
   const portal=['exit','gate','rail'].includes(t)
   const lift=['red','hotel','lift'].includes(t)
   const esc=t==='ride',stair=t==='steps'
   let fx=x+sx[i]*(vert?W:D)/2,fz=z+sz[i]*(vert?W:D)/2
   if(portal){fx=x-sx[i]*.21;fz=z-sz[i]*.21}
   if(t==='train'){
    for(let k=0;k<3;k++){
     const X=-24+24*k
     solid(X,.4,8,23.8,3.6,3.55,'eceeed')
     box(X,3.96,8,23.5,.3,3.3,metal)
     box(X,1.2,6.16,23.8,.34,.18,'b72337')
     box(X,1.68,6.17,23.8,1.63,.16,ink)
     for(let j=-10;j<=10;j+=2){
      if(Math.abs(j)===8){
       box(X+j,.53,6.06,1.8,2.89,.12,'b62236')
       for(const s of [-1,1])box(X+j+s*.42,1.8,5.98,.62,1.25,.06,ink)
       box(X+j,.54,5.97,.035,2.8,.04,metal)
      }else{
       box(X+j,1.8,6.04,1.8,1.36,.08,'456581')
       box(X+j,2.79,5.99,1.76,.05,.05,'94b3c8')
      }
      box(X+j,.13,6.7,1,.4,.4,'212937')
     }
     sign(name,X,3.62,3.4,3,0,C)
     sign(name,X,3.62,3.42,3,2,C)
    }
    stripe(0,5.48,72,.34,'ffcb36')
    for(let k=-35;k<36;k++)stripe(k,5.18,.5,.09,white)
    continue
   }
   if(t==='food'){
    solid(-2,0,11.1,15,1.05,1.16,oak)
    box(-2,1.05,11.1,15.18,.12,1.24,stone)
    box(-2,3.12,11.1,15,.19,1.24,oak)
    sign(name,-2,2.35,10.46,6.2,0,C,.73)
    for(let X=-9;X<6;X+=2.8){
     box(X,1.19,11.1,1.4,.41,.46,metal)
     box(X,1.66,11.1,1.45,.11,.52,white)
     box(X,1.17,11.5,.07,1.94,.08,metal)
     solid(X,0,8.55,1.28,.79,.91,metal)
     box(X,.79,8.55,1.28,.11,.91,oak)
    }
   }
   if(t==='seat'){
    solid(x,.32,z,W,.13,.64,'455965')
    for(let j=-2;j<=2;j++){
     box(x+j,.47,z+.3,.88,.53,.12,'435868')
     box(x+j,0,z,.09,.36,.38,metal)
     box(x+j+.43,.51,z,.06,.17,.56,metal)
    }
    continue
   }
   if(esc){
    const {near,far,heading,up}=n
    const rise=stationPlan.rise
    // A landing can only be entered from its open end, never through a side rail.
    L.walls.push([a-.12,b+.12,c-.015,e+.015])
    const end=near-heading*.16
    for(let j=0;j<4;j++)stripe(x,end-heading*.052*j,W-.16,.031,j?'7e8786':'ffcc38')
    const route=(up?'↑  ':'↓  ')+n.to[0]
    // Side marker sits on the landing, outside the walking path.
    const right=n.bank==='A'&&n.level===0&&!up?-1:1
    const sx=x+right*(W/2-.09)
    box(sx,0,near,.17,1.09,.21,ink)
    box(sx,1.09,near,.17,.05,.21,up?'26c59a':'ffce47')
    if(!up){
     box(x,0,far,W,1.03,.1,'48677c')
     box(x,1.03,far,W,.09,.14,ink)
     for(const xx of [a,b]){
      box(xx,0,z,.09,.91,D,'6d8a98')
      box(xx,.91,z,.1,.09,D,metal)
      box(xx,1,z,.15,.09,D,ink)
     }
     sign(route,x,.33,far-heading*.07,W*.8,heading>0?0:2,'ffcf32',.53)
     continue
    }
    const steps=32,len=D/steps
    for(let j=0;j<steps;j++){
     const Z=near+heading*len*(j+.5),Y=rise*(j+1)/steps
     box(x,Y-rise/steps-.12,Z,W,rise/steps+.12,len+.002,'465768')
     box(x,Y,Z-heading*len*.43,W,.012,.026,'ffce32')
     for(let k=0;k<3;k++)box(x,Y+.002,Z+heading*len*(k*.27-.16),W,.007,.012,metal)
    }
    for(const X of [a,b]){
     const pt=(dx,h,top)=>[X+dx,(top?rise:0)+h,top?far:near]
     for(const s of [-.07,.07])for(const [h,H,C] of [[-.24,.04,'374557'],[.04,.86,'7396a4'],[.86,.93,metal],[.93,1.04,ink]]){
      quad(pt(s,h,0),pt(s,h,1),pt(s,H,1),pt(s,H,0),C)
     }
     quad(pt(-.07,1.04,0),pt(.07,1.04,0),pt(.07,1.04,1),pt(-.07,1.04,1),ink)
     for(let j=0;j<=6;j++)box(X,rise*j/6,near+(far-near)*j/6,.15,.92,.04,metal)
    }
    sign(route,x,2.28,near+.08*heading,W*.8,heading>0?0:2,'ffcd38',.44)
    for(const X of [x-W*.34,x+W*.34])box(X,2.72,near+.08*heading,.035,2.36,.035,ink)
    continue
   }
   if(stair){
    const rise=2.3
    for(let j=0;j<22;j++){
     const Z=c+D*(j+.5)/22,Y=rise*(j+1)/22
     box(x,0,Z,W,Y,D/22+.002,'c6bfb2')
     box(x,Y,Z-D/44,W,.026,.035,'f6efe0')
    }
    for(const X of [a,b]){
     for(let k=0;k<=4;k++)box(X,rise*k/4,c+D*k/4,.08,1,.08,metal)
     for(const s of [-.066,.066])quad([X+s,0,c],[X+s,rise,e],[X+s,rise+.92,e],[X+s,.92,c],'68899b')
     for(const s of [-.085,.085]){
      quad([X+s,.89,c],[X+s,rise+.89,e],[X+s,rise+1.02,e],[X+s,1.02,c],ink)
      quad([X+s,.83,c],[X+s,rise+.83,e],[X+s,rise+.89,e],[X+s,.89,c],metal)
     }
     quad([X-.085,1.02,c],[X-.085,rise+1.02,e],[X+.085,rise+1.02,e],[X+.085,1.02,c],ink)
     for(const Z of [c,e])box(X,Z===c?0:rise,Z,.17,1.02,.13,ink)
    }
    L.walls.push([a-.13,b+.13,c+.32,e+.1])
    sign(name,x,3.35,c+.92,Math.min(4.5,W+1.1),0,'ffd358')
    for(const s of [-1,1])box(x+s*W*.34,4.03,c+.92,.035,1.16,.035,ink)
    if(stair){
     box(x,2.24,e+.41,W,.15,.79,metal)
     box(x,2.41,e+.85,W,2.49,.09,'3a5263')
     box(x,4.76,e+.77,W,.08,.11,light)
    }
    continue
   }
   if(lift){
    solid(x,0,z,W,4.96,D,C)
    for(let q of [-1,1]){
     box(x+q*.415,0,c-.04,.81,2.6,.07,'abb5bb')
     box(x+q*.92,0,c-.06,.09,2.67,.11,ink)
    }
    box(x+.991,1.1,c-.1,.14,.35,.09,ink)
    box(x+.991,1.23,c-.16,.08,.06,.02,light)
    sign(name,x,2.67,c-.06,Math.min(W,4.5),0,C,.54)
    continue
   }
   if(portal){
    const width=vert?D:W
    for(const s of [-1,1]){
     post(x+s*sz[i]*width/2,z+s*sx[i]*width/2)
     box(x+s*sz[i]*width*.35,0,z+s*sx[i]*width*.35,vert?.2:.48,2.8,vert?.48:.2,'96b3bb')
    }
    stripe(x,z,W,D,C)
    for(const s of [-1,1]){
     const X=x+s*sz[i]*width*.19-sx[i]*.16,Z=z+s*sx[i]*width*.19-sz[i]*.16
     box(X,0,Z,vert?.08:width*.36,2.74,vert?width*.36:.08,'294354')
     box(X,1.13,Z,vert?.12:width*.36,.075,vert?width*.36:.12,light)
    }
    sign(name,fx,2.8,fz,Math.max(3,width),i,C)
    continue
   }
   if(!retail.includes(t))continue
   badge(n)
   const small=W<4||D<2.9,old=t==='old'
   const span=vert?D:W
   stripe(x,z,W,D,old?'aaa8a3':t==='gold'?'d9d1aa':t==='fashion'?'e1d0c5':'d3d6d8')
   for(const s of [-1,1]){
    box(x,3.35,z+s*(D/2-.06),W,.54,.11,ink)
    box(x,3.32,z+s*(D/2-.06),W,.06,.13,C)
    box(x+s*(W/2-.06),3.35,z,.11,.54,D,ink)
    box(x+s*(W/2-.06),3.32,z,.13,.06,D,C)
    for(const q of [-1,1])post(x+s*(W/2-.11),z+q*(D/2-.11))
   }
   // Open fronts avoid claiming precise door and partition positions.
   for(let j=0;j<4;j++){
    if(j!==i&&(small||j===(i+2)%4))continue
    const len=j%2?D:W
    if(len<2&&j!==i)continue
    sign(name,x+sx[j]*((j%2?W:D)/2+.04),j===i?2.63:2.66,z+sz[j]*((j%2?W:D)/2+.04),Math.min(5.6,Math.max(2.2,len-.16)),view[j],C,.65)
   }
   if(!old&&!small){
    for(const S of [-1,1]){
     for(let X=a+1;X<b;X+=2){
      box(X,3.97,z+S*(D/2-.1),.09,.83,.09,metal)
      box(X,3.24,z+S*(D/2-.15),1.15,.06,.22,light)
     }
     for(let Z=c+.55;Z<e-.3;Z+=.9)box(x+S*(W/2-.16),3.18,Z,.19,.075,.28,light)
    }
   }
   if(old){
    for(let j=a+.12;j<b;j+=.34)box(j,0,z,.29,3.27,.14,'85888b')
    solid(x,0,z,W,3.2,.08,'989b9d')
    continue
   }
   if(t==='service'||small){
    if(name.startsWith('WC')){
     solid(x,0,z,vert?.74:W*.81,2.6,vert?D*.8:.64,'384b61')
     sign('WC',x+sx[i]*.42,1.64,z+sz[i]*.42,1.3,view[i],C,.52)
     continue
    }
    if(name.includes('სალარო')){
     for(let k=-2;k<=2;k++){
      box(x,1,z+k*1.38,.08,1.66,.075,metal)
      if(k<2){
       box(x,1.2,z+k*1.38+.69,.07,1.12,1.18,'618497')
       box(x,1.08,z+k*1.38+.69,.7,.28,.58,ink)
       sign('TICKETS',x+sx[i]*.12,1.82,z+k*1.38+.69,1.1,view[i],C,.24)
      }
     }
    }
    solid(x,0,z,vert?.85:W*.77,1.04,vert?D*.73:.74,oak)
    box(x,1.04,z,vert?1:W*.81,.09,vert?D*.77:.86,stone)
    if(name.includes('ATM')||name.includes('WC')){
     box(x,1,z,W*.67,1.35,.55,metal)
     sign(name,x,1.6,z-.3,Math.min(W,2),0,C,.47)
    }else if(name==='Biblusi'){
     for(let k=0;k<4;k++){
      box(a+1,1+k*.42,z,1,.05,D,oak)
      for(let j=0;j<14;j++)box(a+1,1+k*.42,c+.12+j*.19,.75,.28+(j%3)*.04,.16,[ink,C,light,'c34f35'][j%4])
     }
    }else box(x,1.12,z,.58,.38,.16,ink)
    continue
   }
   for(let X=a+2.4;X<b-1.6;X+=4.8)for(let Z=c+1.75;Z<e-1.2;Z+=5){
    if(L.d===16&&Z>3&&Z<5.2)continue
    if(t==='food'){
     if(Math.abs(X)<1.4)continue
     solid(X,0,Z,.28,.79,.28,metal);box(X,.79,Z,1.55,.12,1.05,oak)
     for(let s of [-1,1])box(X,.25,Z+s*.86,.55,.26,.52,ink)
    }else if(t==='fashion'){
     solid(X,.12,Z,2.4,.12,.82,metal)
     box(X,1.67,Z,2.34,.06,.05,metal)
     for(let j=-5;j<=5;j++)box(X+j*.2,.58,Z,.15,1.04,.63,[ink,C,white,oak][(j+5)%4])
    }else{
     solid(X,0,Z,2.42,.87,1.08,t==='gold'?'946931':oak)
     box(X,.87,Z,2.55,.08,1.15,white)
     for(const s of [-1,1]){
      if(t==='gold'){box(X+s*.52,.96,Z,.89,.05,.68,ink);for(let j=-2;j<=2;j++)box(X+s*.52+j*.15,1.02,Z,.08,.04,.22,'f0bc42')}
      else{
       box(X+s*.58,.95,Z,.14,.27,.13,metal)
       box(X+s*.58,1.15,Z,.87,.55,.08,ink)
       box(X+s*.58,1.18,Z,.82,.48,.09,s===1?'4672a8':'37999d')
       box(X+s*.58,.96,Z-.35,.66,.04,.21,ink)
       for(let row=0;row<4;row++)box(X+s*.58,1.005,Z-.43+row*.05,.61,.012,.02,metal)
       for(let j=0;j<3;j++)box(X+s*.58-.23,1.54-j*.06,Z-.056,.25,.021,.016,light)
       box(X+s*.58,.05,Z-.55,.94,.69,.025,'ca9967')
      }
     }
    }
   }
  }
  L.start=start;L.count=data.length/8-start
 }
 const brandAtlas=document.createElement('canvas')
 brandAtlas.width=brandAtlas.height=1024
 const bc=brandAtlas.getContext('2d')
 bc.fillStyle='white';bc.fillRect(0,0,1024,1024)
 const brandTexture=gl.createTexture()
 function uploadBrands(){
  gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,brandTexture)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,brandAtlas)
  gl.generateMipmap(gl.TEXTURE_2D);gl.activeTexture(gl.TEXTURE0)
 }
 uploadBrands()
 gl.uniform1i(gl.getUniformLocation(program,'brands'),4)
 if(brands.length)Promise.all(brands.map(async (name,i)=>{
  const im=new Image();im.src=signs[name];await im.decode()
  const h=['Zoommer','Megatechnica','Elit Electronics','TBC Bank','Lotus','Biblusi'].includes(name)?135:182
  bc.save();bc.beginPath();bc.rect(i%5*204.8,Math.floor(i/5)*256,204.8,256);bc.clip()
  bc.drawImage(im,i%5*204.8+(204.8-h)/2,Math.floor(i/5)*256+(256-h*1.66)/2,h,h*1.66);bc.restore()
 })).then(()=>{uploadBrands();invalidate()})
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas)
 gl.generateMipmap(gl.TEXTURE_2D)
 gl.uniform1i(gl.getUniformLocation(program,'wayfinding'),3)
 gl.activeTexture(gl.TEXTURE0)
}
