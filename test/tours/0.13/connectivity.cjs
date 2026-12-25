const fs=require('fs')
const run=new Function(fs.readFileSync(__dirname+'/../../../web/tours/0.13/plan.js','utf8')+'\n'+fs.readFileSync(__dirname+'/../../../web/tours/0.13/model.js','utf8')+'\nreturn {stationPlan,buildMapped,planSpot,planFree,nearby}')
const noop=()=>{}
const ctx=new Proxy({},{get:()=>noop})
global.document={createElement:()=>({getContext:()=>ctx})}
const {stationPlan,buildMapped,planSpot,planFree,nearby}=run()
buildMapped({box:noop,quad:noop,floor:noop,data:[],gl:ctx})
let failures=0
for(let L of Object.values(stationPlan.levels)){
 const seen=new Set(),q=[],step=.25
 function visit(x,z){
  let key=x*1000+z
  if(!seen.has(key)&&planFree(L,x,z)){seen.add(key);q.push([x,z])}
 }
 visit(...L.at.slice(0,2).map(v=>Math.round(v*4)/4))
 for(let i=0;i<q.length;i++){
  const [x,z]=q[i]
  visit(x+step,z);visit(x-step,z);visit(x,z+step);visit(x,z-step)
 }
 console.log('level',L.id,L.items.length,seen.size)
 for(let n of L.items){
  const [x,z]=planSpot(n),near=nearby(L,x,z)
  if(!planFree(L,x,z)||!q.some(([a,b])=>Math.hypot(x-a,z-b)<.38)||n.to.length&&near!==n){
   console.log('FAIL',n.id,n.name,x,z,near?.name);failures++
  }
 }
}
process.exitCode=failures?1:0
