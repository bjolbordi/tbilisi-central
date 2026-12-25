const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const icon=id=>`<svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>`
const clamp=x=>Math.min(1,Math.max(0,x))
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const dialog=document.getElementById('panel')

const gallery=TC.gallery
const openPanel=(key,category,slug)=>tcPage.open(key,category,slug)
const sizeViewer=on=>tcPage.expand(on)
for(const name of ['current','slide','expanded'])Object.defineProperty(window,name,{get:()=>tcPage[name],configurable:true})
