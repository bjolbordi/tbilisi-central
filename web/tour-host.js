// What the 3D tour needs from the page.
//
// The tour (tour.js with textures.js, materials.js, square.js and architecture.js) is a separate
// WebGL engine, written for a page without React and kept exactly as it was. It expects a few
// helpers and the side panel as plain globals; the page itself is now drawn by React (src/), so
// this file supplies them. It must load after src/main.js and before tour.js.
//
// The tour's own markup (<dialog id="tour">) stays in index.html, outside React.
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const icon=id=>`<svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>`
const clamp=x=>Math.min(1,Math.max(0,x))
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
// The side panel: the tour closes it before it opens.
const dialog=document.getElementById('panel')

// Names the landing checks (test/landing) read from the page. They were written with the 0.9
// design, where these were variables of the page's script; here they look at the React page
// through window.tcPage (src/App.js), so the same checks run unchanged.
const gallery=TC.gallery
const openPanel=(key,category,slug)=>tcPage.open(key,category,slug)
const sizeViewer=on=>tcPage.expand(on)
for(const name of ['current','slide','expanded'])Object.defineProperty(window,name,{get:()=>tcPage[name],configurable:true})
