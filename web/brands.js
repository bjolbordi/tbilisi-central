// One shop card. Every value is a field of the tenant record in the admin; a value that is not
// allowed out yet (an unconfirmed floor, a phone without a sufficient source) simply is not in TC.
// No logo on record yet: the tile carries the first letters of the name instead of standing empty.
const initials=name=>String(name||'').split(/\s+/).filter(Boolean).slice(0,2).map(w=>[...w][0].toUpperCase()).join('')
function storeCard(t){
 const file=t.logo?t.logo.src.split('/').pop().replace(/\.\w+$/,''):''
 const place=[t.floor?`${esc(T['shop.floor'])} · <b>${esc(t.floor)}</b>`:'',esc(t.note||'')].filter(Boolean).join('<br>')
 return `<details data-slug="${esc(t.slug)}"><summary><span class="logo" data-file="${esc(file)}">${t.logo?`<img src="${esc(t.logo.src)}" alt="">`:`<b class="mono" aria-hidden="true">${esc(initials(t.title))}</b>`}</span><span>${esc(t.title)}<em>${esc(t.kind||'')}</em></span>${icon('chevron')}</summary>
 <div class="record">${place?`<p>${place}</p>`:''}
 <p>${esc(t.hours||T['shop.hoursUnknown'])}</p>
 ${t.phone?link(t.phone.href,t.phone.label,'phone'):''}
 ${t.email?link('mailto:'+t.email,t.email,'mail'):''}
 ${link(t.url,T['shop.brandPage'],'bag')}
 ${link(TC.centreMapUrl,T['shop.centreMap'],'fold')}
 ${venue.phone?link('tel:'+venue.phone.number,T['shop.centrePhone']+' · '+venue.phone.display,'phone'):''}</div></details>`
}
