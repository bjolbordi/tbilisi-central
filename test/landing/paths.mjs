// Exercise actual camera collision rules independently of graphics frame rate.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const src=fs.readFileSync(new URL('../../web/tour.js',import.meta.url),'utf8')
const make=Function('upper','const {abs,min,max}=Math,clamp=x=>min(1,max(0,x));'+src.slice(src.indexOf('function part6'),src.indexOf('function frame(now)'))+';return {free,elevation}')
function walk(label,upper,points){
 let [x,z]=points[0]
 for(const [a,b,h] of points){
 const n=Math.max(1,Math.ceil(Math.hypot(a-x,b-z)/.06)),dx=(a-x)/n,dz=(b-z)/n
 for(let j=0;j<n;j++){
 x+=dx;z+=dz
 assert.ok(makeLevel(upper).free(x,z),label+' blocked at '+[x,z])
 if(Math.abs(x)<3.1&&z>=19.7&&z<=20.3)upper=z>=20
 }
 if(h!==undefined)assert.ok(Math.abs(makeLevel(upper).elevation(x,z)-h)<.03,label+' height')
 }
 console.log('PASS',label)
}
const levels=[make(false),make(true)],makeLevel=b=>levels[+b]
walk('exterior to shops and lower gallery, then return',false,[[0,-31],[0,5],[5.6,5],[10,5],[5.6,5],[5.6,14],[10,14],[5.6,14],[5.6,22],[14,22],[5.6,22],[4.7,26],[4.7,40,-5],[6.5,40],[6.5,26,0],[5.6,9]])
walk('main escalator to books, tickets, platform, down and out',false,[[2.35,8],[2.35,24,5],[13,24],[2,24],[2,33],[7.8,33],[0,33],[0,46,2.6],[20,46],[0,46],[0,24],[-2.35,24],[-2.35,8,0],[0,3],[0,-8]])
for(const s of [-1,1])walk('exterior flank '+s,false,[[0,-20],[35.8*s,-20],[35.8*s,41]])
