// Test actual triangle bounds against a swept head-sized box. All distances
// below are in simulation coordinates, not statements about the building.
const fs=require('node:fs'),read=file=>fs.readFileSync(__dirname+'/../../../web/tours/0.13/'+file,'utf8')
const src=read('tour.js')
const data=[]
const kit=new Function('data',src.slice(src.indexOf(' function quad('),src.indexOf(' function disc('))+';return {box,quad,floor,data}')(data)
const {stationPlan,buildMapped}=new Function(read('plan.js')+'\n'+read('model.js')+';return {stationPlan,buildMapped}')()
const ctx=new Proxy({},{get:()=>()=>{}})
global.document={createElement:()=>({getContext:()=>ctx})}
buildMapped({...kit,gl:ctx})
for(const r of stationPlan.runs){
 const y0=stationPlan.levels[r.low].origin[1]
 const span=r.finish-r.start
 let hits=0
 for(const L of Object.values(stationPlan.levels)){
  if(!L.origin)continue
  const [ox,oy,oz]=L.origin
  for(let i=L.start*8;i<(L.start+L.count)*8;i+=24){
   const lo=k=>Math.min(data[i+k],data[i+8+k],data[i+16+k])
   const hi=k=>Math.max(data[i+k],data[i+8+k],data[i+16+k])
   if(lo(0)+ox>r.X+.64||hi(0)+ox<r.X-.64)continue
   const left=lo(2)+oz-.10,right=hi(2)+oz+.10
   if(left>Math.max(r.start,r.finish)+.32||right<Math.min(r.start,r.finish)-.32)continue
   const eye=z=>y0+1.62+stationPlan.rise*Math.max(0,Math.min(1,(z-r.start)/span))
   if(lo(1)+oy<=Math.max(eye(left),eye(right))+.13&&hi(1)+oy>=Math.min(eye(left),eye(right))-.13){
    if(!hits)console.log('Overlapping bounds',L.id,lo(1)+oy,hi(1)+oy,left,right)
    hits++
   }
  }
 }
 console.log(r.bank,r.low,r.high,'head overlaps',hits)
 if(hits)process.exitCode=1
}
