// Original 32-unit line drawings for the station controls.
const tourUI=(()=>{
 const paths={
  square:'M3 26h26M5 26V15h22v11M3 15l2-4h22l2 4M9 11V6h14v5M8 8.5h16M8 20h3m10 0h3M13 26v-7h6v7',
  shops:'M5 14v12h22V14M3 12l3-7h20l3 7a3.25 3.25 0 0 1-6.5 0 3.25 3.25 0 0 1-6.5 0 3.25 3.25 0 0 1-6.5 0A3.25 3.25 0 0 1 3 12Zm6.5 0L11 5m5 7V5m6.5 7L21 5M10 26v-7h5v7m5-6h3',
  escalator:'M4 26a2.5 2.5 0 0 1 0-5h4L21 8h6a2.5 2.5 0 0 1 0 5h-4L10 26ZM9 20v-6q0-2 2-2t2 2v2M11 5.5a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2Z',
  hall:'M3 26h26M5 26V15a11 11 0 0 1 22 0v11M5 18h22m-17 0v8m12-8v8m-9 0v-5h6v5M16 8a3.6 3.6 0 1 0 0 7.2A3.6 3.6 0 1 0 16 8Zm0 1.8v2l1.2.8',
  train:'M7 19V9q0-5 9-5t9 5v10q0 4-4 4H11q-4 0-4-4Zm1-5h16M7 9h18m-9 0v5m-5 4h2m6 0h2M11 23l-4 5m14-5 4 5M10 26h12',
  up:'M3 27h8v-6h6v-6h6V9h6M6 15 17 4M8 4h9v9',
  down:'M3 9h6v6h6v6h6v6h8M15 4l11 11m0-9v9h-9',
  map:'M3 8l8-4 10 4 8-4v20l-8 4-10-4-8 4Zm8-4v20M21 8v20M6.5 14v3m8-3 3 1.3m7-2.3v4',
  lift:'M5 4h22v24H5zM16 5v22m-8-12 2.5-3 2.5 3m-2.5-3v8m8.5-3 2.5 3 2.5-3m-2.5 3v-8',
  enter:'M14 7V4h13v24H14v-3M3 16h17m-6-6 6 6-6 6',
  leave:'M18 7V4H5v24h13v-3m-6-9h17m-6-6 6 6-6 6',
  steps:'M3 26h7v-6h6v-6h6V8h7M4 19 20 3',
  flip:'M6 22a11 11 0 0 1 17-14l4 4m0-8v8h-8M26 18a11 11 0 0 1-17 7',
  info:'M16 3a13 13 0 1 0 0 26 13 13 0 1 0 0-26Zm-2 12h2v7m-2 0h5m-3-12h.1',
  close:'M8 8l16 16M24 8 8 24',
  locate:'M16 3a10 10 0 0 1 10 10c0 6-10 16-10 16S6 19 6 13A10 10 0 0 1 16 3Zm0 6a4 4 0 1 0 .01 8A4 4 0 0 0 16 9Z',
  tech:'M4 6h24v16H4zM11 27h10m-5-5v5M8 18h16',
  food:'M6 4v7q0 5 4 5t4-5V4m-4 0v24m15 0V4q-6 3-6 13h6',
  fashion:'M6 7l6-3a4 4 0 0 0 8 0l6 3 4 7-6 3-1-2v13H9V15l-1 2-6-3Z',
  seat:'M7 17V9q0-4 4-4h10q4 0 4 4v8M4 15v5q0 3 3 3h18q3 0 3-3v-5M9 23v4m14-4v4M8 18h16',
  gold:'M3 12l6-7h14l6 7-13 16ZM3 12h26m-19 0 6-7 6 7-6 16Z',
  layers:'M3 10l13-6 13 6-13 6Zm0 6 13 6 13-6M3 22l13 6 13-6',
  pointer:'M7 4l19 13-8 1 4 8-4 2-4-9-6 6Z',
  next:'M12 8l8 8-8 8'
 }
 const mark=(id)=>'<svg class="tcGlyph" viewBox="0 0 32 32" aria-hidden="true"><path d="'+(paths[id]||paths.locate)+'"/></svg>'
 const stops=['square','shops','escalator','hall','train']
 const node=n=>n.run?n.up?'up':'down':({gate:'enter',exit:'leave',rail:'train',red:'lift',hotel:'lift',old:'layers',service:'locate'})[n.type]||n.type
 function action(el,label,symbol){
  const id=symbol+'|'+label
  if(el.dataset.ui===id)return
  el.dataset.ui=id
  const [title,destination]=label.split(' · რუკა ')
  el.innerHTML='<i>'+mark(symbol)+'</i><span>'+title+'</span>'+(destination==null?'':'<b>'+destination+'</b>')
  el.setAttribute('aria-label',label)
 }
 function head(title,symbol){
  return '<div class="tcHead">'+mark(symbol)+'<b>'+title+'</b><button data-dismiss aria-label="დახურვა">'+mark('close')+'</button></div>'
 }
 function decorate(){
  $('#mapToggle').innerHTML=mark('map')+'სივრცეები'
  $('#alta').insertAdjacentHTML('afterbegin',mark('locate'))
  $('[data-exit]').innerHTML=mark('close')
  $('[data-help]').innerHTML=mark('info')
  $('#stick').insertAdjacentHTML('beforeend','<svg viewBox="0 0 100 100" aria-hidden="true">'+[0,90,180,270].map(a=>'<path transform="rotate('+a+' 50 50)" d="M45 14l5-5 5 5" />').join('')+'</svg>')
  $('#guide').innerHTML=head('ტურის მართვა','pointer')+
   '<div class="tcBody"><h3>გადაადგილება</h3><div class="tcKeys"><kbd>W A S D</kbd>სიარული<kbd>← ↑ ↓ →</kbd>მოხვევა და მოძრაობა<kbd>Q E</kbd>ზემოთ და ქვემოთ გახედვა<kbd>Enter</kbd>მოქმედების არჩევა<kbd>Esc</kbd>დახურვა</div><p>ხედის შესაცვლელად მაუსს დააჭირეთ და გაამოძრავეთ. ტელეფონზე მარცხენა წრე სიარულს მართავს. მოსახედად ეკრანზე თითი გაასრიალეთ.</p><h3>ესკალატორები</h3><p>შესვლისას მარჯვენა მხარე ზემოთ მიდის, მარცხენა კი ქვედა დონეზე ჩადის. შუა დონეზე მეორე ესკალატორისკენ პირდაპირ იარეთ. შეგიძლიათ მიმართულების ღილაკებიც გამოიყენოთ.</p><h3>რუკის შესახებ</h3><p>ძველ რუკაზე ძირითადი დონეებია 0, 1 და 3. ქვედა დონეა −1. კავშირები და მდებარეობები დასაზუსტებელია. 5 და 6 სასტუმროს ნიშნულებია. მოდელი გზის გასაკვლევად არ გამოიყენოთ.</p></div>'
 }
 return {mark,node,stops,head,action,decorate}
})()
