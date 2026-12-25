// 01.tif, unskewed by the parallel edges of each plate. Design units, not metres.
// x increases to the right of the print, z away from the near edge. No north arrow.
const stationPlan=(()=>{
 const levels={},nodes=[]
 const palette={tech:'f3ca35',fashion:'da465e',service:'9875bc',gold:'96bc42',old:'737780',gate:'16836e',exit:'c6383a',rail:'ac1f31',lift:'869da3',hotel:'339ccd',red:'ce2341',steps:'34495c',ride:'425765',seat:'647580',food:'9065bb',train:'a31224'}
 let L
 function level(id,name,x,w,d,at){
  L=levels[id]={id,name,x,w,d,at,items:[],walls:[],bands:[]}
 }
 function place(type,name,a,b,c,d,dir=0,to=[],note=''){
  const n={type,name,a,b,c,d,dir,to,note,x:(a+b)/2,z:(c+d)/2,id:nodes.length,level:L.id,color:palette[type]}
  nodes.push(n);L.items.push(n);return n
 }
 function link(type,name,x,z,w,d,dir,to,note){
  return place(type,name,x-w/2,x+w/2,z-d/2,z+d/2,dir,to,note)
 }
 function banks(f){
  const ends=f===-1?[0]:f===0?[-1,1]:[0]
  for(const [i,x] of [-7,16,56,78].entries())link('steps','კიბე '+(i+1),x,12.8,2.1,4.4,0,f===1?[0,3]:ends,'მიმართულება დასაზუსტებელია')
  for(const [i,x] of [-5,18,80].entries()){
   const hotel=i===1||i===0&&f===-1
   link(hotel?'hotel':'lift',(hotel?'სასტუმროს ლიფტი ':'ლიფტი ')+(i+1),x,9,2.3,2.3,0,hotel?[...ends,5,6]:ends)
  }
  link('red','წითელი ლიფტი',-2,11.1,2.2,2.2,0,[-1,0,1,3].filter(v=>v!==f))

  if(f!==1){
   link('exit','გასასვლელი',0,.25,3,.4,2,['out'])
   link('gate','შესასვლელი',10,.25,3,.4,2,['out'])
  }
 }
 level(-1,'ოქროს ბირჟა',-27,144,16,[10,1.6,-.56])
 place('gold','Gold Market · A',-26,-9,.6,15,1)
 place('gold','Gold Market · B',19.8,55.5,.6,15,3)
 place('tech','Elit Electronics',82,116,.6,15,3)
 place('service','აფთიაქი',-.6,5,12,15.7)
 place('service','სილამაზის სალონი',5,11,12,15.7)
 place('service','WC',-9,-5,5,7,1)
 place('service','ვალუტის გაცვლა',-9,-5,1,4,1)
 banks(-1)
 level(0,'მთავარი შესასვლელი',-27,144,16,[6.12,1.12,0])
 place('tech','Alta',-25.2,-8,6.25,13.8,1)
 place('tech','Beko',-25.2,-8,1.25,6.25,1)
 place('fashion','Ceyo',-8,-4,1.25,4.65,1)
 place('tech','Metromart',19.8,55.5,.6,15,3)
 place('service','ATM',17,19,.5,1.6,2)
 place('service','WC · A',58,61,12.6,15.6)
 place('service','TBC Bank',61,73,12.6,15.6)
 place('service','ATM · TBC',72,74,11.2,12.5)
 place('service','WC · B',74,77,12.6,15.6)
 place('tech','Kontakt Home',81.7,116,5.2,15,3)
 place('tech','Kontakt Home',81.7,103,.6,5.2,3).extension=true
 place('service','Madame Coco',103,116,.6,5.2,2)
 banks(0)
 level(1,'მაღაზიები · P1',-27,144,16,[4.42,9.12,0])
 place('fashion','Terranova',-26,-9,.6,15,1)
 place('fashion','Penti',.6,10.7,1.1,3.04,2)
 place('service','ინფორმაცია',12.7,16.2,5.2,6.8)
 place('service','ATM',12,14,10,11.4)
 place('fashion','LC Waikiki',20,45,.6,15,3)
 place('fashion','FLO',45,56,.6,15,1)
 place('service','Lotus',58,76,12.4,15.5)
 place('old','ყოფილი re:invent',82,116,.6,15,3,[],'ძველ სივრცეში აღარ არის')
 link('rail','ბაქანი P1',10,15.7,3,.4,0,['P1'])
 banks(1)
 level(3,'სალაროები · ბაქნები',-16,32,50,[1,7.47,0])
 link('red','წითელი ლიფტი',-5,2.9,2.2,2.2,0,[-1,0,1])

 place('service','სალარო · მარცხენა',-15,-10,5,13,1)
 place('service','სალარო · მარჯვენა',10,15,5,12,3)
 place('service','Silknet',10,15,12,14,3)
 for(const x of [-4,4])for(const z of [8.5,12])link('seat','მოსაცდელი',x,z,5,1,0,[])
 place('fashion','FLO',-5,5,16,22)
 for(const s of [-1,1]){
  const edge=s<0?'მარცხნივ':'მარჯვნივ'
  link('rail','P2 · P3 '+edge,s*15.7,20,.4,3,s<0?3:1,['P2','P3'])
  link('rail','P4 · P5 '+edge,s*15.7,25,.4,3,s<0?3:1,['P4','P5'])
  link('gate','შესასვლელი '+edge,s*15.7,s<0?40:43,.4,2,s<0?3:1,['out'])
  link('exit','გასასვლელი '+edge,s*15.7,s<0?43:40,.4,2,s<0?3:1,['out'])
 }
 place('service','Biblusi',-15,-4,26,29,1)
 place('service','ATM',-6,-4,24.5,25.7)
 place('tech','Zoommer',-15,-4,29,38,1)
 place('old','ყოფილი Vestel',4,15,26,32,3,[],'ცენტრში აღარ არის')
 place('old','Manamo · ძველი ადგილი',4,15,32,38,3,[],'ახალი ადგილი დასაზუსტებელია')

 place('tech','Megatechnica',-15,15,45,49.7)
 level(4,'კვების სივრცე',-16,32,16,[0,4.8,0])
 place('food','Central Food Station',-12,12,4.7,12)
 place('service','WC',6,12,12,15,2)

 for(const id of [5,6]){
  level(id,'Hotel Tbilisi Central',-6,12,8,[0,2,0])
  place('hotel','Hotel Tbilisi Central',-5,5,6,7,0,[-1,0,1],'მხოლოდ სართულის ნიშანი')
 }
 for(let i=1;i<=5;i++){
  level('P'+i,'ბაქანი P'+i,-36,72,10,[0,2,1.05])
  link('rail','დარბაზში დაბრუნება',0,.3,4,.4,2,[i===1?1:3])
  place('train','P'+i,-36,36,6,10)
 }
 // Unlabelled coloured returns from the printed plates. No shop assignment.
 function band(id,type,a,b,c,d){levels[id].bands.push({a,b,c,d,color:palette[type]})}
 band(0,'tech',-8,15.5,10.8,13.8)
 band(0,'tech',-8,-4,4.65,7.4)
 for(const id of [-1,0,1]){
  const group=id===0?'tech':id===1?'fashion':'gold'
  band(id,group,16.1,20,1.25,13.8)
  band(id,group,54.5,59,1.25,10)
  band(id,id===1?'old':'tech',78.4,82,1.25,13.8)
  if(id)band(id,group,-9,-4,1.25,7.5)
 }
 // Shared simulation coordinates for the stacked levels. No surveyed rise,
 // lane assignments, dimensions or registration points are available.
 const rise=5.2
 const origins={'-1':[0,-rise,0],0:[0,0,0],1:[1.7,rise,0],3:[5.12,2*rise,8.2],4:[5.12,3*rise,35.9]}
 for(const l of Object.values(levels)){l.origin=origins[l.id];l.links=[]}
 const runs=[]
 function run(low,high,X,start,finish,width,bank){
  const r={low,high,X,start,finish,width,bank,ends:[]}
  for(const id of [low,high]){
   L=levels[id]
   const [ox,,oz]=L.origin,up=id===low,dest=up?high:low
   const near=(up?start:finish)-oz,far=(up?finish:start)-oz
   const n=link('ride','ესკალატორი '+bank+' · '+(up?'ასვლა':'ჩასვლა')+' '+dest,
       X-ox,(near+far)/2,width,Math.abs(far-near),near<far?0:2,[dest],'პირობითი კავშირი')
   Object.assign(n,{run:r,near,far,up,heading:Math.sign(far-near)})
   r.ends.push(n);L.links.push(n)
  }
  runs.push(r)
 }
 // Paired strips are a circulation convention, not verified belt directions.
 for(const [x,bank] of [[5,'A'],[67,'B']]){
  run(-1,0,x-1.12,9.1,3.2,2.18,bank)
  run(0,1,x+1.12,3.2,bank==='A'?8.12:9.1,2.18,bank)
 }
 run(1,3,6.12,10.28,15,3.65,'A')
 run(3,4,5.12,36.2,40.2,3.42,'C')
 return {levels,nodes,palette,runs,rise}
})()

function planFree(L,x,z){
 return x>L.x+.32&&x<L.x+L.w-.32&&z>.32&&z<L.d-.32&&!L.walls.some(([a,b,c,d])=>x>a&&x<b&&z>c&&z<d)
}
function planSpot(n){
 if(n.run){
  const space=n.level===1?.51:n.level===3&& !n.up?.56:1.12
  return [n.x,n.near-n.heading*space,n.heading>0?0:Math.PI]
 }
 const L=stationPlan.levels[n.level]
 const dir=['gate','exit','rail'].includes(n.type)?n.dir:[0,3,2,1][n.dir]
 const dx=[0,1,0,-1][dir],dz=[1,0,-1,0][dir]
 const edge=(dir%2?n.b-n.a:n.d-n.c)/2
 for(const distance of [1.65,1,.55,2.35,3.15,0,-.6,-1.5]){
  for(const off of [0,.6,-.6,1.3,-1.3,2,-2]){
   const a=n.x-dx*(edge+distance)+dz*off,b=n.z-dz*(edge+distance)-dx*off
   if(planFree(L,a,b)&&(!n.to.length||nearby(L,a,b)===n))return [a,b,Math.atan2(n.x-a,n.z-b)]
  }
 }
 return L.at
}
function nearby(L,x,z){
 let active=null,dist=Infinity
 for(const n of L.items){
  const r=n.run?Math.hypot(x-n.x,z-n.near):Math.hypot(Math.max(n.a-x,0,x-n.b),Math.max(n.c-z,0,z-n.d))
  const score=r+(n.to.length?0:2.25)+(n.type==='steps'&&x>n.a&&x<n.b&&z<n.c?-.96:0)
  if(score<dist&&r<(n.to.length?2.15:1.1)){active=n;dist=score}
 }
 return active
}
