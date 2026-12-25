// Landing 0.9. The layout and behaviour are the design session's; every word, photo, shop and link
// now comes from window.TC, which the server builds from the admin's content (see src/server/public.js, landing()).
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const icon=id=>`<svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>`
all('[data-icon]').forEach(b=>b.innerHTML=icon(b.dataset.icon))
// Content is typed by staff: it is always escaped before it becomes markup, and only ordinary links are followed.
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const safeUrl=u=>/^(https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(String(u??''))?String(u):''
const fill=(s,v)=>String(s??'').replace(/\{(\w+)\}/g,(m,k)=>v[k]??m)
const T=TC.t
const {venue,tenants,categories,scenes}=TC
const railway=venue.railway||{}
const sections={
 shops:['bag',T['nav.shops'],T['nav.shops.desc']],
 rail:['train',T['nav.rail'],T['nav.rail.desc']],
 gallery:['photo',T['nav.gallery'],T['nav.gallery.desc']],
 contact:['pin',T['nav.contact'],T['nav.contact.desc']]
}
if(!TC.gallery.length)delete sections.gallery
const entries=Object.entries(sections)
$('nav').innerHTML=entries.map(([key,[id,title]])=>`<button data-open="${key}">${icon(id)}${esc(title)}</button>`).join('')
const map=venue.mapUrl
const link=(url,label,id)=>{
 url=safeUrl(url)
 return url?`<a href="${esc(url)}" ${url.startsWith('http')?'target="_blank" rel="noopener"':''}>${icon(id)}${esc(label)}</a>`:''
}
const phoneLink=venue.phone?link('tel:'+venue.phone.number,venue.phone.display,'phone'):''
const tourMark=`<svg aria-hidden="true" viewBox="0 0 60 52" class="pavilion"><g stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"><path d="M6 20 31 8l23 11v16L29 48 6 37Z" fill="#ffefad"/><path d="m6 20 23 11 25-12v16L29 48V31" fill="#ed9d17"/><path d="M6 26l23 11 25-12M12 29v10m6-7v10m6-7v10m11-11v11m6-14v11m6-14v10"/><g class="roof"><path d="M12 13 31 4l17 8v6l-19 9-17-8Z" fill="#fff6d1"/><path d="m12 13 17 8 19-9m-19 9v6"/></g></g></svg><span>${esc(T['tour.title'])}</span>`
$('#stage .tourBtn').innerHTML=tourMark
const dates=TC.timeline
const last=scenes.length-1
const notices=place=>TC.notices.filter(n=>n.placements.includes(place)||n.placements.includes('site')).map(n=>`<p class="notice">${esc(n.text)}${n.source?`<br><small>${esc(n.source)}</small>`:''}</p>`).join('')
const shortcuts=[
 '',
 `<div class="visit"><small>${esc(T['ui.place'])}</small><b>${esc(venue.street)}</b><p>${esc([venue.city,venue.postalCode].filter(Boolean).join(' · '))}</p>${link(map,T['ui.onMap'],'fold')}${phoneLink}</div>`,
 `<div class="browse"><small>${esc(T['ui.categories'])}</small>${TC.shortcuts.map(c=>`<button data-open="shops" data-category="${esc(c.slug)}">${c.img?`<img alt="" src="${esc(c.img)}">`:''}${icon(c.icon)}${esc(c.label)}</button>`).join('')}</div>`,
 `<div class="pass"><small>${esc(railway.operator)}</small>${link(railway.timetableUrl,T['rail.timetableShort'],'clock')}${link(railway.ticketsUrl,T['rail.tickets'],'ticket')}${railway.hotline?link('tel:'+railway.hotline,T['rail.hotline']+' · '+railway.hotline,'phone'):''}</div>`,
 dates.length?`<div class="timeline"><div role="group" aria-label="${esc(T['ui.year'])}">${dates.map((d,i)=>`<button data-year="${i}" aria-pressed="${!i}">${esc(d.year)}</button>`).join('')}</div><p aria-live="polite">${esc(dates[0].text)}</p></div>`:''
]
$('#frames').innerHTML=scenes.map(sc=>`<div class="frame">${sc.fg?`<img src="${esc(sc.fg)}" alt="">`:''}${sc.img?`<img src="${esc(sc.img.src)}" alt="">`:''}</div>`).join('')
$('#copy').innerHTML=scenes.map((sc,i)=>`<section class="scene s${i}" aria-label="${esc(sc.title)}">
<article class="c${i}">
<small>${esc(sc.kicker)}</small>
<h${i?2:1}>${esc(sc.title)}</h${i?2:1}><p>${esc(sc.text)}</p>
${sections[sc.panel]&&sc.action?`<button data-open="${sc.panel}" class="${i?'pill':'location'}">${icon(i===2?'search':sections[sc.panel][0])}${esc(sc.action)}</button>`:''}</article>
${i&&shortcuts[i]?`<aside>${shortcuts[i]}</aside>`:''}</section>`).join('')
$('#progress').innerHTML='<b>01</b>'+scenes.map((sc,i)=>`<button data-go="${i}" aria-label="${esc(sc.title)}"><span></span></button>`).join('')+String(scenes.length).padStart(2,'0')
const shades=all(".shade")
const frames=all('.frame'),copy=all('.scene'),segments=all('#progress span')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const clamp=x=>Math.min(1,Math.max(0,x))
let current=-1, pending=false
function paint(){
 pending=false
 const raw=last*clamp(scrollY/($('main').offsetHeight-innerHeight))
 const p=reduced.matches?Math.round(raw):raw
 const active=Math.round(p)
 const wide=1-clamp((p-.25)*2),right=Math.max(clamp(1.5-Math.abs(p-2)*2),clamp((p-3.25)*2))
 shades[0].style.opacity=wide
 shades[1].style.opacity=1-wide-right
 shades[2].style.opacity=right
 frames.forEach((frame,i)=>{
   const d=p-i, t=clamp((d+.74)/.48)
   frame.style.opacity=i?t*t*(3-2*t):1
   if(i===2)frame.style.clipPath=t===1?"none":`inset(0 ${(1-t)*50}%)`
   frame.style.visibility=d>0.75||d<-.75?'hidden':'visible'
   frame.style.transform=`scale(${1+Math.max(0,d)*(i===0?1.06:.54)+Math.min(0,d)*-.18})`
   const a=copy[i]
   a.style.opacity=clamp(1.45-Math.abs(d)*3.6)
   a.style.transform=`translate(${(i%2?-1:1)*d*80}px,${-d*62}px)`
   a.inert=active!==i||Math.abs(d)>.39
   segments[i].style.transform='scaleX('+clamp(1+d)+')'
 })
 if(active===current)return
 current=active
 $('#activeScene').textContent=scenes[current].title
 all('#progress button').forEach((b,i)=>b.setAttribute('aria-current',i===active?'step':'false'))
 $('#stage').dataset.scene=current
 $('#progress b').textContent='0'+(current+1)
 $('.source').innerHTML=icon('info')+esc(scenes[current].label)
 $('#enter strong').textContent=scenes[current].next||''
}
function schedule(){if(!pending){pending=true;requestAnimationFrame(paint)}}
addEventListener('scroll',schedule,{passive:true})
addEventListener('resize',schedule)
reduced.onchange=paint
paint()
function go(i){scrollTo({top:(i+scenes.length)%scenes.length*($('main').offsetHeight-innerHeight)/last,behavior:reduced.matches?'instant':'smooth'})}
$('#enter').onclick=()=>go(current+1)

const dialog=$('dialog'),sheet=$('#sheet')
const photo=p=>p?`<img src="${esc(p.src)}" alt="${esc(p.alt||p.caption||'')}">`:''
const gallery=TC.gallery
let slide=0
function results(){
 const term=$('input').value.toLowerCase().trim(),cat=$('select').value
 const rows=tenants.filter(t=>(!cat||cat===t.category)&&t.search.includes(term))
 $('output').textContent=tenants.length?fill(T['shops.found'],{count:rows.length}):''
 $('#results').innerHTML=rows.map(storeCard).join('')||`<p>${esc(tenants.length?T['shops.none']:T['shops.pending'])}</p>`
}
const menuPics=TC.menuPics
function menu(){
 return `<div class="menuGrid"><div class="previewPic" aria-hidden="true">${menuPics.map((src,i)=>`<img class="${i?'':'shown'}" src="${esc(src)}" alt="">`).join('')}<span>TBILISI<br>CENTRAL</span></div>
 <div class="destinations">${entries.map(([k,[id,title,desc]],i)=>`<button class="route" style="--i:${i}" data-preview="${i}" data-open="${k}"><span class="routeIcon">${icon(id)}</span><span>${esc(title)}<em>${esc(desc)}</em></span><sub>0${i+1}</sub></button>`).join('')}
 ${dates.length?`<button class="route" data-preview="2" data-history style="--i:${entries.length}"><span class="routeIcon">${icon('history')}</span><span>${esc(T['nav.history'])}<em>${esc(T['nav.history.desc'])}</em></span><sub>0${entries.length+1}</sub></button>`:''}
 ${TC.tour?`<button class="tourBtn" data-tour aria-label="${esc(T['tour.title'])}">${tourMark}</button>`:''}</div></div>
 <div class="panelFoot">${phoneLink}${langLinks()}<button data-open="credits">${icon('info')}${esc(T['gallery.credits'])}</button></div>`
}
function previewRoute(e){
 const target=e.target.closest('[data-preview]')
 if(target)all('.previewPic img').forEach((p,i)=>p.classList.toggle('shown',i===+target.dataset.preview))
}
sheet.addEventListener('pointerover',previewRoute)
sheet.addEventListener('focusin',previewRoute)
const panels={
 menu,
 shops:()=>`<label class="field">${icon("search")}<input autofocus type="search" placeholder="${esc(T['shops.placeholder'])}" aria-label="${esc(T['shops.searchLabel'])}"></label><label class="field">${icon("bag")}<select aria-label="${esc(T['shops.category'])}"><option value="">${esc(T['shops.allCategories'])}</option>${categories.map(c=>`<option value="${esc(c.slug)}">${esc(c.name)}</option>`).join('')}</select>${icon("chevron")}</label>
 ${notices('directory')}${tenants.length?`<p>${esc(TC.directory.confirmedOnly?T['shops.noteVerified']:T['shops.note'])}</p>`:''}<output aria-live="polite"></output><div id="results"></div>`,
 rail:()=>photo(scenes[3]?.img)+notices('station')+`<p>${esc(T['rail.text'])}</p>`+link(railway.timetableUrl,T['rail.timetable'],'clock')+link(railway.ticketsUrl,T['rail.tickets'],'ticket')+(railway.email?link('mailto:'+railway.email,railway.email,'mail'):'')+(railway.hotline?link('tel:'+railway.hotline,T['rail.hotline']+' · '+railway.hotline,'phone'):'')+link(map,T['rail.map'],'pin'),
 contact:()=>'<div class="addressArt">'+icon('pin')+`<b>${esc(venue.city)}</b><span>${esc(venue.street)}</span></div>`+notices('getting-here')+link(map,venue.address,'pin')+phoneLink+(venue.email?link('mailto:'+venue.email,venue.email,'mail'):'')+link(venue.facebookUrl,'Facebook','fb')+(TC.hours?`<p>${esc(TC.hours.text)}${TC.hours.verified?'':'<br>'+esc(T['contact.hoursUnverified'])}</p>`:''),
 gallery:()=>`<div id="picture"></div><div class="controls"><button data-full aria-label="${esc(T['gallery.fullAria'])}" aria-pressed="false">${icon("expand")}<span>${esc(T['gallery.full'])}</span></button><b id="counter"></b><button class="round" data-slide="-1" aria-label="${esc(T['gallery.prev'])}">${icon('left')}</button><button class="round" data-slide="1" aria-label="${esc(T['gallery.next'])}">${icon('right')}</button></div><p id="caption" aria-live="polite"></p><div class="strip">${gallery.map((pic,i)=>`<button data-image="${i}" aria-label="${esc(fill(T['gallery.photoN'],{n:i+1}))}"><img alt="" src="${esc(pic.src)}"></button>`).join('')}</div><p>${esc(T['gallery.note'])}</p>`,
 credits:()=>(TC.credits.intro?`<p>${esc(TC.credits.intro)}</p>`:'')+link(TC.credits.original,T['gallery.original'],'photo')+TC.credits.items.map(c=>`<p>${esc(c.source)}<br>${esc(c.license)}</p>`).join('')
}

// Every view has its own address, so it can be linked, shared and found.
const preview=new URLSearchParams(location.search).get('preview')==='1'?'?preview=1':''
const viewPath=(key,category,slug)=>key==='shops'?TC.path.shops+(slug?'/'+slug:category?'/category/'+category:''):TC.path[key]||TC.path.home
const viewTitle=(key,category,slug)=>{
 if(slug){const t=tenants.find(t=>t.slug===slug);if(t)return t.title+' | '+TC.name}
 if(category){const c=categories.find(c=>c.slug===category);if(c)return c.name+' | '+TC.name}
 return TC.titles[key]||TC.titles.home
}
function langLinks(){
 const here=location.pathname.replace(/\/+$/,'')||TC.path.home
 return TC.langs.filter(l=>l.code!==TC.lang).map(l=>{
  const to=(here.startsWith('/'+TC.lang)?'/'+l.code+here.slice(TC.lang.length+1):l.home)+preview
  return `<a class="langLink" href="${esc(to)}" hreflang="${esc(l.code)}" lang="${esc(l.code)}">${esc(l.label)}</a>`
 }).join('')
}
let routing=false
function address(key,category,slug,replace){
 // The menu and the photo credits are part of the home page, not pages of their own.
 if(!TC.path[key])key='home'
 const to=viewPath(key,category,slug)+preview
 if(!routing&&location.pathname+location.search!==to)history[replace?'replaceState':'pushState'](null,'',to)
 document.title=viewTitle(key,category,slug)
 const other=$('header .lang')
 if(other&&!other.hidden)other.href='/'+other.hreflang+to.slice(TC.lang.length+1)
}
function openPanel(key,category,slug){
 if(!panels[key]||(key==='gallery'&&!gallery.length))return
 if(expanded)sizeViewer(false)
 dialog.dataset.panel=key
 sheet.innerHTML=`<div class="bar"><button data-open="menu" aria-label="${esc(T['nav.menu'])}" ${key==='menu'?'hidden':''}>${icon('left')}</button><h2 id="title">${esc(sections[key]?.[1]||(key==='menu'?T['nav.menu']:T['gallery.creditsTitle']))}</h2><button class="round" aria-label="${esc(T['ui.close'])}" data-close>${icon('x')}</button></div>`+panels[key]()
 if(key==='shops'){
  $('input').oninput=()=>{results();address('shops',$('select').value,'',true)}
  $('select').onchange=()=>{results();address('shops',$('select').value,'',true)}
  $('select').value=categories.some(c=>c.slug===category)?category:''
  results()
 }
 if(key==='contact'&&scenes[0]?.img)$('.addressArt').style.backgroundImage=`linear-gradient(90deg,#07293ee8,#08283644),url("${scenes[0].img.src.replace(/["\\\n]/g,'')}")`
 if(!dialog.open)dialog.showModal()
 if(key==='gallery')showSlide(slide)
 $('#sheet').getAnimations().forEach(a=>a.cancel())
 if(!reduced.matches)$('#sheet').animate([{opacity:.3,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:260,easing:'ease-out'})
 dialog.scrollTop=0
 $(key==='shops'?'input':'[data-close]').focus()
 address(key,key==='shops'?$('select').value:'',slug)
 if(key==='shops'&&slug){
  const card=all('#results details').find(d=>d.dataset.slug===slug)
  if(card){card.open=true;card.scrollIntoView({block:'center'});card.querySelector('summary').focus({preventScroll:true})}
 }
}
// A shop card that is opened gets the shop's own address.
sheet.addEventListener('toggle',e=>{
 const card=e.target
 if(routing||!card.matches?.('#results details'))return
 if(card.open){all('#results details[open]').forEach(d=>{if(d!==card)d.open=false});address('shops','',card.dataset.slug,true)}
 else if(!$('#results details[open]'))address('shops',$('select').value,'',true)
},true)
dialog.addEventListener('close',()=>address('home'))
function route(){
 routing=true
 const parts=location.pathname.replace(/\/+$/,'').split('/').slice(2).map(decodeURIComponent)
 const key={shops:'shops',station:'rail',gallery:'gallery',contact:'contact'}[parts[0]]
 if(!key){if(dialog.open)dialog.close();address('home')}
 else if(key==='shops'&&parts[1]==='category')openPanel('shops',parts[2])
 else openPanel(key,'',key==='shops'?parts[1]:'')
 routing=false
}
addEventListener('popstate',route)
// The first address is opened once every script of the page has loaded (the viewer comes after this file).
addEventListener('DOMContentLoaded',route)
document.addEventListener('click',e=>{
 if(e.target===dialog)return dialog.close()
 const b=e.target.closest('button')?.dataset
 if(!b)return
 if(b.open)openPanel(b.open,b.category)
 if('full'in b)sizeViewer(!expanded)
 if('history'in b){
  dialog.close()
  scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'})
  paint()
  $('.timeline [aria-pressed=true]').focus({preventScroll:true})
  if(!reduced.matches) $('.timeline').animate([{transform:'translateY(14px)',opacity:.2},{transform:'none',opacity:1}],450)
 }
 if('image'in b)showSlide(+b.image)
 if('year'in b){
 all('[data-year]').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.year===b.year))
 $('.timeline p').textContent=dates[+b.year].text
 if(!reduced.matches)$('.timeline p').animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],280)
 }
 if('close'in b)dialog.close()
 if('go'in b)go(+b.go)
 if(b.step)go(current+Number(b.step))
 if(b.slide)showSlide(slide+Number(b.slide))
})
document.addEventListener('keydown',e=>{
 if($("#tour").open||e.target.tagName==="SELECT")return
 if(e.key==="Escape"&&dialog.open){e.preventDefault();if(expanded)sizeViewer(false);else dialog.close();return}
 const dir={ArrowLeft:-1,ArrowRight:1}[e.key]
 if(!dir)return
 if(!dialog.open)go(current+dir)
 else if(dialog.dataset.panel==='gallery'){e.preventDefault();showSlide(slide+dir)}
})
// Support stepping through categories even on browsers that open a picker on Down.
sheet.addEventListener('keydown',e=>{
 const el=e.target
 if(el.tagName!=='SELECT'||e.altKey||e.metaKey||e.ctrlKey)return
 if(CSS.supports('selector(:open)')&&el.matches(':open'))return
 const to={ArrowDown:el.selectedIndex+1,ArrowUp:el.selectedIndex-1,Home:0,End:el.length-1}[e.key]
 if(to===undefined)return
 e.preventDefault()
 el.selectedIndex=Math.max(0,Math.min(el.length-1,to))
 el.dispatchEvent(new Event('change',{bubbles:true}))
})
