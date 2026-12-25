// Photographs inform motifs only. All coordinates are illustrative design units.
const rooms6=[
 ['მარჯვენა გალერეა',5.6,9,0,.03],['LC Waikiki',8.7,14,Math.PI/2,0],
 ['Terranova',8.7,22,Math.PI/2,0],['ქვედა სართული',4.7,26,0,-.4],
 ['ქვედა გალერეა',5.6,40,Math.PI/2,0],['ზემოთ ასვლა',6.5,38,Math.PI,.3],
 ['Biblusi',12.7,24,Math.PI/2,0,true],['სალაროები',5.6,33,Math.PI/2,.08,true],
 ['ბაქანი',-14,46,1.2,.02,true],['ქვემოთ დაბრუნება',-2.35,21,Math.PI,-.4,true],
 ['გვერდითი ფასადი',41,4,-1.02,.18],['მოედანი',0,-31,0,.025],['ქუჩის ხედი',-5,-15,.32,.3],['პანორამა მარცხნიდან',-28,-29,.66,.04],['პანორამა მარჯვნიდან',28,-29,-.66,.04]
]
function buildExtension({box,quad,front,floor,side,disc,sign,panel,ctx}){
 const ivory='f7efe2',bronze='ad7841',dark='172e40',white='ffffff',lamp='fffbcd',steel='68808c',red='bc3442',blue='064cc3',glass='326174',amber='ffca57'
 const {cos,sin,PI}=Math
 // Reuse unused label slots of the sign atlas. Keep all live textures local.
 const labels=[[7,'LC WAIKIKI',blue,white],[13,'TERRANOVA',white,'b51a35'],[14,'ბიბლუსი   BOOKS',white,'18488d'],[15,'↓  გალერეა  /  GALLERY',amber,dark]]
 for(const [i,name,fg,bg] of labels){
 ctx.save();ctx.translate(i%4*512,Math.floor(i/4)*512)
 ctx.fillStyle='#'+bg;ctx.fillRect(0,0,512,512)
 ctx.fillStyle='#'+fg;ctx.translate(256,256);ctx.scale(1,4.6);ctx.font='bold 65px Arial';ctx.fillText(name,0,0,475);ctx.restore()
 }
 // Hand-drawn information displays, textile prints and retail signage.
 function artwork(i,bg,paint){
 ctx.save();ctx.translate((i%4)*512,Math.floor(i/4)*512)
 ctx.beginPath();ctx.rect(0,0,512,512);ctx.clip()
 ctx.fillStyle=bg;ctx.fillRect(0,0,512,512);paint(ctx);ctx.restore()
 }
 artwork(2,'#0a2237',c=>{
 c.fillStyle='#00b4b4';c.fillRect(0,0,512,118)
 c.font='bold 51px sans-serif';c.fillStyle='white';c.fillText('რკინიგზა',256,56)
 c.font='bold 42px sans-serif';c.fillStyle='#ffce5a';c.fillText('TBILISI',256,186)
 for(let j=0;j<4;j++){
 c.fillStyle=j%2?'#143856':'#285374';c.fillRect(20,244+j*61,472,52)
 c.fillStyle='#bcd4dc';c.fillRect(48,263+j*61,120+j*28,11)
 c.fillStyle='#ffcf67';c.fillRect(411,263+j*61,55,11)
 }
 })
 for(let i of [0,3,4,5])artwork(i,['#08336c','','','#bb3242','#135049','#ad6337'][i],c=>{
 const swatches=['#f1c890','#e7a258','#bd5548','#328793','#123851']
 for(let j=0;j<5;j++){
 c.beginPath();c.fillStyle=swatches[(j+i)%5];c.arc(292,387,268-43*j,Math.PI,2*Math.PI);c.fill()
 }
 c.fillStyle='#fff2d9';c.font='bold 42px sans-serif'
 c.fillText(['TBILISI','','','TERRANOVA','წიგნები','BIBLUSI'][i],256,63)
 c.fillRect(46,431,420,3);c.font='23px sans-serif';c.fillText('თ ბ ი ლ ი ს ი   •   CENTRAL',256,468)
 })
 // Recessed entrance on the left and detailed window displays.
 box(-5.62,3.52,10.12,4.83,.78,.3,bronze)
 front(-5.62,3.59,9.94,4.51,.63,white,12)
 for(let k=0;k<4;k++){
 const x=-4.06-k*1.05
 box(x,.06,10.55,.95,.78,.65,bronze)
 for(let j=0;j<5;j++){
 box(x,.87+j*.405,10.55,1.02,.04,.53,bronze)
 for(let n=0;n<6;n++)box(x-.39+n*.156,.91+j*.405,10.53,.13,.26+.025*(n%3),.37,[amber,ivory,glass,red][(n+j)%4])
 }
 }
 for(let i=0;i<3;i++){
 const z=1.16+i*1.34
 box(-10.71,0,z,.34,3.1,1.25,dark)
 side(-10.52,.94,z,1.15,1.57,white,[0,3,4][i])
 box(-10.35,.08,z,.82,.73,1.3,bronze)
 box(-10.35,.83,z,.87,.07,1.33,ivory)
 }
 // Right gallery has a real open throat alongside the main escalator.
 floor(5.65,.018,18.5,4.76,17,'dbcec0',-2)
 floor(5.65,4.45,18.5,4.76,17,ivory)
 box(3.31,0,18.5,.14,4.6,17,steel)
 for(let z=10.5;z<27;z+=1.5){
 box(3.45,0,z,.18,4.4,.15,bronze)
 box(5.65,4.4,z,3.68,.05,.11,lamp)
 box(3.45,.1,z,.03,.07,1.5,lamp)
 }
 for(let z of [14,22]){
 const fashion=z===14,accent=fashion?blue:red
 floor(14.6,.02,z,13.6,7.94,fashion?'bd926c':'b6b2ad',-2)
 floor(14.6,4.28,z,13.6,7.94,fashion?ivory:dark)
 for(let s of [-1,1]){
 box(14.7,0,z+s*3.92,13.7,4.32,.16,ivory)
 box(8,0,z+s*3.27,.48,4.4,1.45,accent)
 box(7.73,0,z+s*2.51,.08,3.3,.055,lamp)
 for(let j=0;j<4;j++){
 const x=10.3+j*2.78
 box(x,.08,z+s*3.22,2.55,.24,.77,bronze)
 box(x,2.25,z+s*3.22,2.62,.055,.08,steel)
 box(x,2.6,z+s*3.22,2.74,.11,.78,ivory)
 box(x,2.52,z+s*2.88,2.63,.065,.05,lamp)
 box(x,4.15,z+s*1.82,1.94,.045,.18,lamp)
 for(let k=0;k<6;k++){
 const a=x-1.03+k*.41,b=z+s*3.18
 const cloth=[dark,'c37d65','e1bb77','638eb4','9c364f',ivory][(j*3+k+(fashion?0:2))%6]
 box(a,2.02,b,.028,.24,.03,steel)
 box(a,1.91,b,.37,.14,.16,cloth)
 box(a,fashion?.93:.54,b,.31,fashion?1.02:1.41,.14,cloth)
 for(let g of [-1,1])box(a+g*.18,1.76,b,.058,.217,.153,cloth)
 box(a,1.06,b-s*.078,.29,.016,.025,ivory)
 box(a,1.8,b-s*.078,.022,.16,.01,ivory)
 }
 }
 }
 side(7.71,3.21,z,5.98,.94,white,fashion?7:13)
 box(21.42,0,z,.12,4.3,8,bronze)
 for(let j=-2;j<=2;j++)box(21.28,.22,z+j*1.44,.14,3.58,1.33,j%2===0?glass:dark)
 for(let j=0;j<3;j++)side(21.15,.81,z+2.79*(j-1),2.31,2.89,white,fashion?0:3)
 if(!fashion){
 for(let a of [11,16,19]){
 const b=z+(a===16?-1.57:1.57)
 box(a,.02,b,2,.21,1.05,dark)
 box(a,.24,b,.33,1.4,.3,ivory)
 box(a,1.48,b,.54,.82,.41,a===16?red:dark)
 box(a,2.29,b,.23,.28,.21,ivory)
 for(let k of [-1,1]){
 box(a+k*.39,1.65,b,.19,.59,.23,a===16?red:dark)
 box(a+k*.15,.27,b,.19,1.22,.24,steel)
 }
 box(a,3.77,b,1.65,.046,.086,lamp)
 }
 }
 if(fashion)for(let x of [12,17]){
 box(x,.06,z,1.55,.84,2,bronze)
 box(x,.9,z,1.68,.09,2.14,ivory)
 for(let k=-1;k<=1;k++)for(let j=0;j<4;j++)
 box(x,1+.09*j,z+.59*k,1.04,.085,.48,[red,ivory,steel,dark][(k+1+j)%4])
 }
 }
 // Separate descending and returning lanes under the upper concourse.
 front(5.6,3.12,26.84,4.6,.79,white,15)
 for(let x of [4.7,6.5])for(let j=0;j<25;j++){
 const y=-.2*(j+1),z=27+j*.4
 box(x,y-.14,z+.2,1.68,.14,.4,steel)
 box(x,y,z+.38,1.66,.018,.04,amber)
 }
 for(let x of [3.8,5.6,7.4]){
 quad([x,0,27],[x,1,27],[x,-4,37],[x,-5,37],glass)
 quad([x-.075,1,27],[x+.075,1,27],[x+.075,-4,37],[x-.075,-4,37],dark)
 }
 for(let x of [3.64,7.55]){
 box(x,-5,32,.18,9.5,10,ivory)
 for(let j=0;j<10;j++)box(x,-.6-j*.5,27.55+j,.26,.095,.78,lamp)
 }
 floor(10,-5,42.5,23,11,'c1ad96',-2)
 floor(10,-.61,42.5,23,11,ivory)
 for(let x of [-1.5,21.5])box(x,-5,42.5,.12,4.5,11,bronze)
 for(let z of [37,48]){
 if(z===48)box(10,-5,z,23,4.5,.12,ivory)
 else for(let x of [1,14.5])box(x,-5,z,x===1?5:14,4.5,.14,ivory)
 }
 for(let j=0;j<7;j++){
 const x=.45+3.07*j
 for(let z of [39,42,45])disc(x,-.64,z,.36,lamp)
 box(x,-5,47.55,2.93,3.45,.6,dark)
 for(let h=0;h<4;h++){
 box(x,-4.68+h*.7,47.11,2.91,.065,.54,bronze)
 for(let k=0;k<7;k++)box(x-1.14+k*.38,-4.61+h*.7,47.03,.26,.4,.21,[amber,ivory,red,steel][(h+k)%4])
 }
 }
 for(let x of [1,10,16])for(let z of [40,44]){
 box(x,-5,z,2.2,.96,1.25,bronze)
 box(x,-4.04,z,2.26,.06,1.31,dark)
 for(let j=-2;j<=2;j++){
 box(x+j*.39,-3.98,z,.28,.06,.64,amber)
 box(x+j*.39,-3.92,z,.22,.11,.29,ivory)
 }
 }
 // Upper bookshop, reached through a break in the ticket counters.
 floor(17,5,24,12,8,'c39e78',-2);floor(17,9.08,24,12,8,ivory)
 side(8.18,7.96,24,4.9,.81,white,14)
 for(let s of [-1,1]){
 box(10,5,24+s*2.5,4,3.25,.2,bronze)
 box(17.5,5,24+s*3.9,11,4.1,.16,dark)
 for(let j=0;j<5;j++){
 const x=13+j*2.15
 box(x,8.96,24+s*1.75,1.36,.08,.13,lamp)
 for(let h=0;h<6;h++){
 box(x,5.15+h*.5,24+s*3.55,2.1,.055,.59,bronze)
 for(let k=0;k<12;k++)box(x-.93+k*.164,5.21+h*.5,24+s*3.57,.146,.29+.035*((k+j)%4),.4,[red,steel,ivory,amber,glass][(j+k+h)%5])
 }
 }
 }
 box(23,5,24,.2,4.1,8,bronze)
 for(let x of [14.5,19]){
 box(x,5,24,1.71,.9,2.34,bronze)
 for(let i=-1;i<=1;i++)for(let j=0;j<4;j++)box(x,5.92+j*.075,24+i*.65,.74,.07,.53,[dark,red,ivory,amber][j])
 }
 // Upper labels, paper edges, joinery, reading lamps.
 side(22.84,6.33,24,4.82,1.05,white,14)
 for(let s of [-1,1]){
 for(let j=0;j<11;j++)box(12.15+j,5,24+s*3.25,.063,3.23,.05,bronze)
 for(let j=0;j<5;j++)for(let h=0;h<6;h++){
 box(13+j*2.15,5.29+h*.5,24+s*3.34,1.96,.016,.022,amber)
 }
 }
 for(let x of [14.5,19]){
 for(let j=-1;j<=1;j++)for(let i=0;i<4;i++)box(x-.37,5.939+i*.075,24+j*.65,.012,.038,.5,ivory)
 side(x-.39,6.224,24,.52,.71,white,4)
 }
 for(let s of [-1,1])for(let z of [29,33,37,41]){
 box(8.41*s,5.04,z,.16,1,.17,steel)
 box(8.41*s,6.04,z,.17,.47,.54,dark)
 side(s*8.31,6.07,z,.48,.38,white,2)
 box(s*8.45,5.08,z-1,.07,.78,.85,bronze)
 side(s*8.39,5.17,z-1,.46,.58,white,0)
 }
 for(let j=0;j<8;j++){
 const x=.2+j*2.82
 front(x,-2.06,47.13,2.71,.92,white,j%2?5:4)
 for(let k=0;k<7;k++){
 const a=x-1.14+k*.38
 box(a,-4.37,46.94,.018,.11,.02,amber)
 }
 }
 for(let j=0;j<3;j++)side(21.39,-4.58,39.05+j*3,2.46,3.32,white,[3,4,0][j])
 for(let s of [-1,1])for(let z=21;z<=43;z+=2){
 if(s>0&&z>=21&&z<=27)continue
 box(s*8.95,5,z,.6,1.02,1.93,'a38163')
 box(s*8.86,6.02,z,.91,.09,1.98,ivory)
 box(s*8.91,6.12,z+.89,.1,1.98,.08,steel)
 box(s*8.86,7.74,z,.14,.31,1.87,dark)
 box(s*8.84,7.89,z,.18,.06,.58,'60d7af')
 box(s*8.81,6.16,z-.38,.09,.48,.64,dark)
 side(s*8.75,6.21,z-.38,.55,.34,white,2)
 box(s*8.64,6.12,z+.32,.27,.065,.33,steel)
 }
}
function buildRail6({box,front,side,floor,quad,disc,ctx,index,lowerMesh}){
 const pale='e6e1d5',silver='9aaab2',steel='485d68',ink='172a37',glass='234755',red='bf2837',gold='ffca4c',light='fffbe3'
 // A continuous exterior shell. No survey evidence for the flank elevations.
 for(let s of [-1,1]){
 floor(s*38,0,22,14,44,'b6afa1',-2)
 box(33.6*s,0,22,.45,10,44,pale)
 box(s*33.9,9.63,22,1.65,.61,44,silver)
 for(let j=0;j<22;j++){
 const z=1+j*2
 box(s*33.94,.1,z,.32,1.26,1.97,steel)
 for(let y of [1.6,5.8]){
 box(s*33.89,y,z,.27,3,1.9,glass)
 box(s*34.05,y+2.24,z,.09,.066,2,silver)
 box(s*34.02,y-.22,z,.44,.17,2,pale)
 }
 if(j%5===2){
 side(s*34.13,2.1,z,-1.61,2.2,'ffffff',j%2?3:0)
 box(s*34.23,4.53,z,.54,.1,1.79,light)
 }
 box(s*34.22,0,z-1,.47,9.88,.21,pale)
 if(j%4===0){
 box(s*38,0,z,.19,6,.19,steel)
 box(s*38,6,z,.67,.1,1.4,light)
 box(s*40,.02,z,1.3,.5,3,'8e8676')
 for(let k=0;k<4;k++)box(s*40,.52,z-1.1+k*.72,1,.41+.23*(k%2),.68,'536c4c')
 }
 }
 for(let j=0;j<6;j++){
 const x=s*(13+j*2)
 box(x,0,43.57,2,11.99,.55,pale)
 box(x,5.72,43.91,1.86,3.42,.21,glass)
 box(x,9.26,43.9,1.89,2.06,.21,glass)
 }
 }
 for(let s of [-1,1])box(s*13,2.6,43.92,21,.1+2.4,.12,steel)
 const first=index()
 floor(0,5,46,60,4,'bbb8a8',-2)
 for(let j=-6;j<=6;j++){
 const x=j*4.6
 if(j!==0)box(x,5,44.49,.18,3.97,.18,steel)
 box(x,8.94,46,.19,.21,4,steel)
 box(x,9.15,46,4.58,.2,4.7,silver)
 box(x,8.92,46.5,2.28,.09,.23,light)
 for(let k=0;k<4;k++)box(x,5.018,47.12+k*.087,4.6,.034,.048,gold)
 }
 for(let i=-3;i<=3;i++){
 const x=i*14
 // Double deck body, recessed glass, vestibule, skirt, bogies and roof equipment.
 box(x,4.24,50.56,13.7,4.64,3.28,'e8ebea')
 box(x,4.05,50.56,13.42,.44,3.08,steel)
 box(x,4.6,48.88,13.68,.19,.13,red)
 box(x,6.66,48.89,13.68,.16,.12,red)
 box(x,8.67,48.92,13.69,.19,.18,red)
 box(x,8.89,50.55,12.92,.34,2.88,silver)
 box(x-6.92,6.12,50.55,.27,2.3,2.95,ink)
 for(let h of [5.24,7.14]){
 box(x-.76,h-.12,48.87,11.9,1.34,.16,ink)
 for(let j=0;j<8;j++){
 let a=x-5.97+j*1.48
 box(a,h,48.77,1.32,1.08,.085,glass)
 box(a,h+.93,48.716,1.26,.036,.03,silver)
 box(a,h+.68,48.71,1.34,.028,.04,steel)
 }
 }
 for(let k of [-1,1]){
 box(x+5.95+k*.455,4.74,48.79,.887,2.81,.19,red)
 box(x+5.95+k*.455,5.74,48.68,.59,1.19,.058,ink)
 box(x+5.95+k*.455,5.78,48.642,.49,1.1,.024,glass)
 box(x+5.95+k*.11,5.21,48.66,.044,.35,.04,silver)
 box(x+4.36*k,4.09,49.17,2.38,.49,.46,ink)
 for(let j=0;j<11;j++)box(x+4.36*k-.93+j*.18,4.82,48.9,.078,.14,.09,steel)
 }
 box(x+5.95,4.64,48.69,2,.09,.47,silver)
 front(x+5.95,7.7,48.81,1.66,.49,'ffffff',12)
 for(let k=-5;k<5;k++){
 box(x+k,8.54,48.93,.88,.04,.17,silver)
 box(x+k,4.97,48.91,.88,.024,.16,steel)
 }
 box(x-3,6.91,48.8,1.4,.24,.1,ink)
 front(x-3,6.92,48.73,1.35,.22,'ffffff',12)
 box(x,9.24,50.46,14,.035,.045,ink)
 }
 lowerMesh(first)
}
