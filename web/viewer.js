let expanded=false, ownScreen=false
function showSlide(n){
 const direction=Math.sign(n-slide)
 slide=(n+gallery.length)%gallery.length
 const pic=gallery[slide]
 all('.strip button').forEach((b,i)=>b.setAttribute('aria-pressed',slide===i))
 const thumb=$('.strip [aria-pressed=true]')
 thumb.parentNode.scrollTo({left:thumb.offsetLeft-thumb.parentNode.clientWidth/2+thumb.offsetWidth/2,behavior:reduced.matches?'instant':'smooth'})
 const box=$('#picture')
 const img=new Image()
 img.alt=pic.alt||TC.name
 img.src=pic.src
 $('#counter').textContent=String(slide+1).padStart(2,'0')+' / '+gallery.length
 $('#caption').textContent=pic.caption||pic.alt||''
 const reveal=()=>{
  if(box!==$('#picture')||pic!==gallery[slide])return
  box.style.setProperty('--photo','url("'+pic.src.replace(/["\\\n]/g,'')+'")')
  box.replaceChildren(img)
  if(!reduced.matches&&direction)img.animate([{opacity:.15,transform:'translateX('+direction*24+'px) scale(.98)'},{opacity:1,transform:'none'}],{duration:350,easing:'ease-out'})
 }
 if(img.complete)reveal()
 else img.onload=reveal
}
function sizeViewer(on){
 expanded=on
 dialog.classList.toggle('wideView',on)
 const b=$('[data-full]')
 if(b){
  b.innerHTML=icon(on?'shrink':'expand')+'<span>'+esc(on?T['gallery.shrink']:T['gallery.full'])+'</span>'
  b.setAttribute('aria-pressed',String(on))
 }
 if(on && !document.fullscreenElement && document.fullscreenEnabled){
  ownScreen=true
  document.documentElement.requestFullscreen().then(()=>{if(!expanded&&document.fullscreenElement)document.exitFullscreen().catch(()=>{})}).catch(()=>ownScreen=false)
 }else if(!on&&ownScreen){
  ownScreen=false
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
 }
}
document.addEventListener('fullscreenchange',()=>{if(ownScreen&&!document.fullscreenElement)sizeViewer(false)})
dialog.addEventListener('close',()=>{if(expanded)sizeViewer(false)})
dialog.addEventListener('cancel',e=>{if(expanded){e.preventDefault();sizeViewer(false)}})
let start
sheet.addEventListener('pointerdown',e=>{
 if(!e.target.closest('#picture'))return
 start=[e.clientX,e.clientY,e.pointerId]
 sheet.setPointerCapture(e.pointerId)
})
sheet.addEventListener('pointerup',e=>{
 if(start?.[2]!==e.pointerId)return
 const dx=e.clientX-start[0],dy=e.clientY-start[1]
 start=null
 if($('#picture')&&Math.abs(dx)>Math.max(40,Math.abs(dy)))showSlide(slide-Math.sign(dx))
})
sheet.addEventListener('pointercancel',()=>start=null)
