// Added bays repeat the photographed module. The skyline and planting are illustrative.
function stationSquare({box,quad,floor,front,side}){
 const concrete='e0daca',rim='fff9e8',iron='49545a',glass='436473'
 const {sin,cos,PI}=Math
 let seed=5987
 const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
 // Distant sky enclosure, rendered with a world-space light direction.
 const corner=(i,y)=>[[145,y,145],[145,y,-145],[-145,y,-145],[-145,y,145]][i%4]
 for(let j=0;j<4;j++)quad(corner(j,-135),corner(j+1,-135),corner(j+1,135),corner(j,135),rim,-9)
 floor(0,135,0,290,290,rim,-9)
 floor(0,-.08,0,222,205,'a6a598')
 // Layered ridge lines and a distant street edge. No specific neighbouring landmark inferred.
 for(let k=0;k<3;k++){
 const pt=(j,base)=>{
 const t=2*PI*j/160,r=103+k*12
 const h=10+5*k+5*cos(t*4+k)+2.8*sin(t*11+k*3)+1.7*cos(t*22+k)+.65*sin(47*t)
 return [r*cos(t),base?-2:h,r*sin(t)]
 }
 for(let i=0;i<160;i++)quad(pt(i,1),pt(i+1,1),pt(i+1),pt(i),['566e65','657e87','8597a4'][k])
 }
 for(let j=0;j<54;j++){
 const x=j<36?(j<18?-1:1)*(53+random()*10):(j-45)*6
 const z=j<36?j%18*6-44:-53-random()*8
 const h=6+Math.floor(random()*6)*2
 const c=['c7ad8d','ded8ca','a89683','dbc8ad','adb0a8'][j%5]
 box(x,0,z,5.85,h,5.8,c)
 box(x,h,z,6.06,.36,6,iron)
 box(x+.7,h+.36,z,2,1.1,2.8,c)
 for(let y=2;y<h;y+=2.45){
 for(let n=-1;n<=1;n++){
 const w=random()<.33?'859ca5':'3f555e'
 if(j<36)side(x-Math.sign(x)*2.93,y,z+n*1.72,1.21,1.35,w)
 else front(x+n*1.66,y,z+2.94,1.16,1.3,w)
 }
 }
 }
 for(const s of [-1,1]){
 // Extend the station envelope without scaling the doors, tower or interior.
 box(s*28.38,0,21.8,10.8,9.23,43.6,glass)
 box(s*28.5,3.9,-1.23,11,.48,2.54,concrete)
 box(s*28.5,0,-.06,11,3.88,.17,'283b46')
 for(let j=23;j<=34;j++){
 const x=s*j
 box(x,8.35,.5,.945,1.08,9,concrete)
 box(x,8.48,-4.05,.945,1.12,.28,rim)
 box(x,0,-.23,.083,8.42,.18,iron)
 if(j%4===0)box(x,0,-1,.65,4,.65,concrete)
 for(let y of [1,2.85,5.05,6.8])box(x,y,-.19,1,.082,.12,iron)
 }
 for(let j=0;j<10;j++)box((24+j)*s,0,43.77,.96,9.32,.29,j%3===0?concrete:glass)
 // Low dark retaining walls, capstones and broken planting strips.
 for(let j=0;j<18;j++){
 const x=s*(7.6+j*1.53)
 box(x,0,-8.25,1.51,.7,1.74,j%3?'706e67':'827d73')
 box(x,.7,-8.25,1.53,.11,1.85,'ccbfaa')
 box(x,.81,-8.25,1.47,.09,1.35,'655948')
 for(let n=0;n<5;n++)crown(x-.64+.31*n,.92,-8.25+random()*.52,.47,.29+.24*random(),.49,0)
 }
 for(let i=0;i<5;i++){
 tree(s*(13.3+i*4.62),-8.12,2.6+random()*1.3)
 tree(s*(38+random()*3),-19-i*4,4+random()*1.7)
 }
 for(let j=0;j<6;j++)tree(s*(41+random()),3+j*7.2,3.9+random())
 for(let j=0;j<10;j++)tree(s*(3+j*4.8),-41+random()*2,3.3+random()*1.4)
 // Slim branching street lamps seen from the square.
 for(let x of [22,32]){
 const a=s*x
 box(a,0,-6.5,.125,9,.125,iron)
 for(let t of [-1,1]){
 quad([a,8,-6.58],[a,8.14,-6.58],[a+t*.99,9.07,-6.58],[a+t*.99,8.93,-6.58],iron)
 box(a+t*1.1,8.94,-6.5,.52,.16,.36,iron)
 }
 }
 }
 function crown(x,y,z,w,h,l,kind){
 const n=kind?9:5,ph=random()*6,ring=[]
 const colors=kind?['3a5639','527344','718943','91a950']:['485c2d','697c32','96a24d','bcc16c']
 for(let j=0;j<=3;j++){
 const row=[]
 for(let i=0;i<n;i++){
 const t=ph+2*PI*i/n+j*.29,r=sin(PI*j/3)*(.72+random()*.49)
 row.push([x+w*r*cos(t),y-h*cos(PI*j/3),z+l*r*sin(t)])
 }
 ring.push(row)
 }
 for(let j=0;j<3;j++)for(let i=0;i<n;i++)quad(ring[j][i],ring[j][(i+1)%n],ring[j+1][(i+1)%n],ring[j+1][i],colors[j+(random()>.56?1:0)])
 }
 function tree(x,z,h){
 box(x,0,z,.23,h,.24,'594631')
 for(let j=0;j<10;j++){
 const a=j*2.4,r=(j%3)*.45
 crown(x+r*cos(a),h+.52+j*.15,z+r*sin(a),1.19,1.25,1.16,1)
 }
 }
 // Road plane and kerbs. Leave an unobstructed crossing to the entry.
 floor(0,.004,-13.45,126,8.78,'686d72',-7)
 for(let s of [-1,1])for(let i=0;i<40;i++){
 box((4+i*1.46)*s,0,-18,1.435,.11,.27,concrete)
 box((4+i*1.46)*s,0,-9,1.435,.09,.26,concrete)
 if(i%2===0)floor((4+i*1.46)*s,.012,-13.3,1.55,.094,'f8e8b9')
 }
}
