// The words of the tour's own controls, in the language of the page. The Georgian text is the
// source (it is also what plan.js holds); English is looked up here, whole phrases first, then
// part by part around " · ".
export const LANG = globalThis.document?.documentElement.lang === 'en' ? 'en' : 'ka'

const EN = {
  // levels and places
  'ოქროს ბირჟა': 'Gold market', 'მთავარი შესასვლელი': 'Main entrance', 'მაღაზიები': 'Shops', 'სალაროები': 'Ticket desks', 'ბაქნები': 'Platforms', 'კვების სივრცე': 'Food court',
  'მოედანი': 'Square', 'აფთიაქი': 'Pharmacy', 'სილამაზის სალონი': 'Beauty salon', 'ვალუტის გაცვლა': 'Currency exchange', 'ინფორმაცია': 'Information', 'სალარო': 'Ticket desk', 'მარცხენა': 'left', 'მარჯვენა': 'right',
  'მოსაცდელი': 'Waiting area', 'წითელი ლიფტი': 'Red lift', 'ლიფტი': 'Lift', 'შესასვლელი': 'Entrance', 'გასასვლელი': 'Exit', 'დარბაზში დაბრუნება': 'Back to the hall', 'ძველი ადგილი': 'former place',
  'შესასვლელი მარცხნივ': 'Entrance, left', 'შესასვლელი მარჯვნივ': 'Entrance, right', 'გასასვლელი მარცხნივ': 'Exit, left', 'გასასვლელი მარჯვნივ': 'Exit, right',
  'P3 მარცხნივ': 'P3, left', 'P3 მარჯვნივ': 'P3, right', 'P5 მარცხნივ': 'P5, left', 'P5 მარჯვნივ': 'P5, right', 'ყოფილი re:invent': 'Former re:invent', 'ყოფილი Vestel': 'Former Vestel',
  'მდებარეობა დასაზუსტებელია': 'position to be confirmed', 'მიმართულება დასაზუსტებელია': 'direction to be confirmed', 'ძველ სივრცეში აღარ არის': 'no longer in this place', 'ცენტრში აღარ არის': 'no longer in the centre',
  'ახალი ადგილი დასაზუსტებელია': 'new place to be confirmed', 'მხოლოდ სართულის ნიშანი': 'Floor label only', 'პირობითი კავშირი': 'provisional link',
  'ქვედა': 'Lower', 'I დონე': 'Level I', 'II დონე': 'Level II', 'III დონე': 'Level III',
  // controls
  'ესკალატორი': 'Escalator', 'დარბაზი': 'Hall', 'ბაქანი': 'Platform', 'კიბე': 'Stairs', 'ასვლა': 'Up', 'ჩასვლა': 'Down', 'ბოლომდე ასვლა': 'Ride to the top', 'ბოლომდე ჩასვლა': 'Ride to the bottom', 'შესვლა': 'Go in', 'გასვლა': 'Go out',
  'მოედანზე დაბრუნება': 'Back to the square', 'სივრცეები': 'Spaces', 'ბაქანზე გასვლა': 'To the platform', 'დახურვა': 'Close', 'სართულის რუკა': 'Floor map', 'დანიშნულების არჩევა': 'Choose where to go', 'ტურის გაჩერებები': 'Tour stops', 'სართულები და ბაქნები': 'Floors and platforms',
  'ძველი რუკა': 'Old map', 'დასაზუსტებელი': 'to be confirmed', 'პირობითი მოდელი': 'illustrative model', 'ტურის მართვა': 'How to move', 'პირობითი კავშირები': 'Provisional links', 'გადასასვლელები': 'Ways to other floors', 'ობიექტები': 'Places', 'ალტა': 'Alta',
  'ძველი რუკა · ადგილები დასაზუსტებელია': 'Old map · positions to be confirmed', 'კავშირები და მიმართულებები დასაზუსტებელია.': 'Links and directions are to be confirmed.',
  'ეს ესკალატორი ზემოთ მიდის': 'This escalator goes up', 'ეს ესკალატორი ქვემოთ მიდის': 'This escalator goes down',
  'სამი მთავარი დონე პირობითად შეესაბამება რუკის 0, 1 და 3 ნიშნულებს. „მეორე“ აქ არის 1. ქვედა დონეა −1. ოფიციალური ნუმერაცია დასაზუსტებელია.': 'The three main levels are matched, provisionally, to the marks 0, 1 and 3 of the map. The “second” one is 1 here. The lower level is −1. The official numbering is to be confirmed.',
  'Vestel აღარ არის. Manamo და re:invent ძველ ადგილზე აღარ არიან. Daiso, მერაბის დარბაზი და გადატანილი ობიექტები რუკაზე დასაზუსტებელია.': 'Vestel is gone. Manamo and re:invent have left their old places. Daiso, Merab’s hall and the shops that moved are still to be placed on the map.',
  'მასალები, ავეჯი და საქონელი საილუსტრაციოა.': 'Materials, furniture and goods are illustrative.',
  // guide
  'გადაადგილება': 'Moving', 'სიარული': 'walk', 'მოხვევა და მოძრაობა': 'turn and move', 'ზემოთ და ქვემოთ გახედვა': 'look up and down', 'მოქმედების არჩევა': 'use what is in front', 'ესკალატორები': 'Escalators', 'რუკის შესახებ': 'About the map',
  'ხედის შესაცვლელად მაუსს დააჭირეთ და გაამოძრავეთ. იატაკზე დაწკაპებით იქ მიხვალთ. მაუსის ბორბალი ხედს აახლოებს.': 'Hold the mouse button and move to look around. Click the floor to walk there. The wheel brings the view closer.',
  'ტელეფონზე მარცხენა წრე სიარულს მართავს. მოსახედად ეკრანზე თითი გაასრიალეთ, მისასვლელად იატაკს შეეხეთ.': 'On a phone the circle on the left walks. Swipe the screen to look around, tap the floor to go there.',
  'ესკალატორის წინ დგომისას მარჯვენა ლენტა ზემოთ მიდის, მარცხენა ქვემოთ მოდის, შუაში კი ჩვეულებრივი კიბეა. დადექით და თვითონ წაგიყვანთ. ღილაკით ბოლომდე სწრაფად მიხვალთ.': 'As you face an escalator from below, the belt on the right goes up, the one on the left comes down, and between them is an ordinary stair. Step on and it carries you. The button takes you to the end quickly.',
  'ძველ რუკაზე ძირითადი დონეებია 0, 1 და 3. ქვედა დონეა −1. კავშირები და მდებარეობები დასაზუსტებელია. 5 და 6 სასტუმროს ნიშნულებია. მოდელი გზის გასაკვლევად არ გამოიყენოთ.': 'The main levels of the old map are 0, 1 and 3. The lower one is −1. Links and positions are to be confirmed. 5 and 6 are the marks of the hotel. Do not use the model to find your way.',
  // loading
  'სადგური იტვირთება': 'Opening the station', '3D ტური ვერ ჩაიტვირთა': 'The 3D tour did not load', 'ხელახლა ცდა': 'Try again',
  'შეამოწმეთ ინტერნეტი და სცადეთ თავიდან.': 'Check your connection and try again.', 'ამ ბრაუზერში 3D ტური ვერ გაიხსნა. სცადეთ სხვა ბრაუზერი ან მოწყობილობა.': 'This browser cannot open the 3D tour. Try another browser or device.',
}
const RULES = [
  [/^სასტუმროს ლიფტი (\d)$/, 'Hotel lift $1'], [/^კიბე (\d)$/, 'Stairs $1'], [/^რუკა (.+)$/, 'map $1'], [/^ბაქანი (P\d)$/, 'Platform $1'], [/^ესკალატორი ([A-Z])$/, 'Escalator $1'], [/^ასვლა (\S+)$/, 'up to $1'], [/^ჩასვლა (\S+)$/, 'down to $1'],
]
const one = (t) => { if (EN[t]) return EN[t]; for (const [r, to] of RULES) if (r.test(t)) return t.replace(r, to); return null }
export function say(text, lang = LANG) {
  if (lang !== 'en') return text
  return one(text) ?? text.split(' · ').map((t) => one(t) ?? t).join(' · ')
}
