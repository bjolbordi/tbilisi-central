// Default wording for the visitor site. Staff edit these in the admin
// ("საიტის წარწერები"); what they change is stored in the database and wins
// over the defaults here. Hours and directory wording comes from the copy session.

const s = (ka, en) => ({ ka, en });

export const defaultStrings = {
  'hours.daily': s('ყოველდღე {hours}', 'Open daily {hours}'),
  'hours.daily24': s('ყოველდღე, სადღეღამისოდ', 'Open 24 hours, daily'),
  'hours.open24': s('ღიაა სადღეღამისოდ', 'Open 24 hours'),
  'hours.openNow': s('ღიაა ახლა', 'Open now'),
  'hours.closed': s('დაკეტილია', 'Closed'),
  'hours.closedLower': s('დაკეტილია', 'closed'),
  'hours.closedToday': s('დღეს დაკეტილია', 'Closed today'),
  'hours.closesAt': s('იკეტება {time}-ზე', 'Closes at {time}'),
  'hours.closesAfterMidnight': s('იკეტება შუაღამის შემდეგ, {time}-ზე', 'Closes after midnight, at {time}'),
  'hours.opensAt': s('იხსნება {time}-ზე', 'Opens at {time}'),
  'hours.opensTomorrow': s('იხსნება ხვალ {time}-ზე', 'Opens tomorrow at {time}'),
  'hours.opensOn': s('იხსნება {day} {time}-ზე', 'Opens {day} at {time}'),
  'hours.holiday': s('სადღესასწაულო გრაფიკი', 'Holiday hours'),
  'hours.exceptionOpen': s('{reason}: {hours}', '{reason}: {hours}'),
  'hours.exceptionClosed': s('{reason}: დაკეტილია', '{reason}: closed'),
  'hours.tenantLabel': s('მაღაზიის საათები', 'Shop hours'),
  'hours.temporarilyClosed': s('დროებით დაკეტილია', 'Temporarily closed'),
  'hours.openingSoon': s('მალე გაიხსნება', 'Opening soon'),
  'hours.opensDate': s('გახსნა: {date}', 'Opens {date}'),
  'hours.days.short.mon': s('ორშ', 'Mon'),
  'hours.days.short.tue': s('სამ', 'Tue'),
  'hours.days.short.wed': s('ოთხ', 'Wed'),
  'hours.days.short.thu': s('ხუთ', 'Thu'),
  'hours.days.short.fri': s('პარ', 'Fri'),
  'hours.days.short.sat': s('შაბ', 'Sat'),
  'hours.days.short.sun': s('კვ', 'Sun'),
  'hours.days.on.mon': s('ორშაბათს', 'Monday'),
  'hours.days.on.tue': s('სამშაბათს', 'Tuesday'),
  'hours.days.on.wed': s('ოთხშაბათს', 'Wednesday'),
  'hours.days.on.thu': s('ხუთშაბათს', 'Thursday'),
  'hours.days.on.fri': s('პარასკევს', 'Friday'),
  'hours.days.on.sat': s('შაბათს', 'Saturday'),
  'hours.days.on.sun': s('კვირას', 'Sunday'),

  'directory.updated': s('სია ბოლოს განახლდა: {date}', 'List last updated: {date}'),
  'directory.empty': s('ვერაფერი მოიძებნა. სცადეთ სხვა სახელი ან კატეგორია.', 'Nothing found. Try another name or category.'),
  'directory.emptyIncomplete': s('ვერაფერი მოიძებნა. სია ჯერ არასრულია: სცადეთ სხვა სახელი ან კატეგორია.', 'Nothing found. The list is not complete yet: try another name or category.'),
  'directory.unverifiedBadge': s('დასადასტურებელია', 'To be confirmed'),
  'page.home.title': s('სავაჭრო ცენტრი და რკინიგზის სადგური', 'Shopping centre and railway station'),
  'page.shops.title': s('მაღაზიები და სერვისები', 'Shops and services'),
  'page.hours.title': s('სამუშაო საათები', 'Opening hours'),
  'page.gettingHere.title': s('როგორ მოვიდეთ', 'Getting here'),
  'page.contact.title': s('კონტაქტი', 'Contact'),
  'page.news.title': s('სიახლეები', 'News and events'),
  'page.gallery.title': s('გალერეა', 'Gallery'),
  'page.station.title': s('რკინიგზის სადგური', 'Railway station'),
  'page.shops.description': s('თბილისი ცენტრალის მაღაზიები და სერვისები: მოძებნეთ ბრენდი ქართულად ან ლათინური ასოებით ან აირჩიეთ კატეგორია.', 'Shops and services at Tbilisi Central: search for a brand in Georgian or Latin letters, or pick a category.'),
  'page.station.description': s('რკინიგზის სადგური თბილისი ცენტრალის შენობაში: საქართველოს რკინიგზის განრიგის, ბილეთებისა და ცხელი ხაზის ბმულები.', 'The railway station inside the Tbilisi Central building: links to the Georgian Railway timetable, tickets and hotline.'),
  'page.gallery.description': s('თბილისი ცენტრალის ფოტოგალერეა: შენობა, ატრიუმი და სადგურის დარბაზი. საარქივო ფოტოები დღევანდელ მდგომარეობას არ ასახავს.', 'Photo gallery of Tbilisi Central: the building, the atrium and the station hall. Archive photos do not show the present state.'),
  'page.contact.description': s('თბილისი ცენტრალის მისამართი, ტელეფონი, ელფოსტა და სამუშაო საათები.', 'Address, phone, email and opening hours of Tbilisi Central.'),
  'page.category.description': s('{category}: მაღაზიები და სერვისები თბილისი ცენტრალში.', '{category}: shops and services at Tbilisi Central.'),
  'page.notFound.title': s('გვერდი ვერ მოიძებნა', 'Page not found'),
  'page.notFound.text': s('ასეთი გვერდი არ არსებობს ან გადატანილია.', 'This page does not exist or has moved.'),
  'page.notFound.home': s('მთავარ გვერდზე დაბრუნება', 'Back to the home page'),
  'media.archiveLabel': s('არქივი', 'Archive'),
  'notice.sourcePrefix': s('წყარო', 'Source'),

  // The landing page ("მთავარი გვერდი"): every label a visitor reads that is not a record of its own.
  'nav.shops': s('მაღაზიები', 'Shops'),
  'nav.shops.desc': s('ბრენდები და სერვისები', 'Brands and services'),
  'nav.rail': s('რკინიგზა', 'Railway'),
  'nav.rail.desc': s('განრიგი და ბილეთები', 'Timetable and tickets'),
  'nav.gallery': s('გალერეა', 'Gallery'),
  'nav.gallery.desc': s('ფოტოარქივი', 'Photo archive'),
  'nav.contact': s('კონტაქტი', 'Contact'),
  'nav.contact.desc': s('მისამართი და სამუშაო საათები', 'Address and opening hours'),
  'nav.history': s('ისტორია', 'History'),
  'nav.history.desc': s('სადგური წლების მიხედვით', 'The station through the years'),
  'nav.menu': s('მენიუ', 'Menu'),
  'nav.sign.shops': s('ობიექტი სიაში', 'places in the list'),
  'nav.sign.shopsUnverified': s('სია დასადასტურებელია', 'The list is to be confirmed'),
  'nav.sign.photos': s('ფოტო გალერეაში', 'photos in the gallery'),
  'nav.sign.hours': s('სავაჭრო ცენტრის საათები', 'Shopping centre hours'),
  'nav.sign.hoursUnverified': s('საათები დასადასტურებელია', 'The hours are to be confirmed'),
  'nav.main': s('მთავარი ნავიგაცია', 'Main navigation'),

  'ui.close': s('დახურვა', 'Close'),
  'ui.prevView': s('წინა ხედი', 'Previous view'),
  'ui.nextView': s('შემდეგი ხედი', 'Next view'),
  'ui.pickView': s('ხედის არჩევა', 'Choose a view'),
  'ui.year': s('წელი', 'Year'),
  'ui.place': s('ადგილი', 'Location'),
  'ui.onMap': s('რუკაზე ნახვა', 'View on the map'),
  'ui.categories': s('კატეგორიები', 'Categories'),
  'ui.language': s('ენა', 'Language'),

  'shops.searchButton': s('მაღაზიების ძებნა', 'Search the shops'),
  'shops.placeholder': s('მოძებნეთ მაღაზია', 'Search for a shop'),
  'shops.searchLabel': s('მაღაზიის ძებნა', 'Shop search'),
  'shops.category': s('კატეგორია', 'Category'),
  'shops.allCategories': s('ყველა კატეგორია', 'All categories'),
  'shops.note': s('სია და სართულები ცენტრის რუკიდანაა და შესაძლოა შეცვლილი იყოს. საათები მითითებულია მხოლოდ ბრენდის წყაროს მიხედვით.', "The list and floors come from the centre's map and may have changed. Hours are given only where the brand itself publishes them."),
  'shops.noteVerified': s('სიაში მხოლოდ ცენტრის მიერ დადასტურებული ობიექტებია.', 'The list shows only tenants confirmed by the centre.'),
  'shops.found': s('ნაპოვნია · {count}', 'Found · {count}'),
  'shops.none': s('ვერ მოიძებნა. სცადეთ სხვა სიტყვა ან კატეგორია.', 'Nothing found. Try another word or category.'),
  'shops.pending': s('მაღაზიების სია ახლდება. ინფორმაციისთვის დაუკავშირდით ცენტრს.', 'The shop list is being updated. Please contact the centre for information.'),

  'shop.floor': s('სართული ცენტრის რუკაზე', "Floor on the centre's map"),
  'shop.locationNote': s('მდებარეობა გადაამოწმეთ ცენტრთან.', 'Please check the location with the centre.'),
  'shop.hours': s('გახსნა {open} · დახურვა {close}', 'Opens {open} · closes {close}'),
  'shop.hoursBySource': s('{hours} · ბრენდის წყაროს მიხედვით, დასაზუსტებელია', "{hours} · from the brand's own source, to be confirmed"),
  'shop.hoursUnknown': s('ამ ობიექტის სამუშაო საათები დასაზუსტებელია.', 'Opening hours for this tenant are to be confirmed.'),
  'shop.phoneHotline': s('ცხელი ხაზი', 'Hotline'),
  'shop.phoneBranch': s('ფილიალი', 'Branch'),
  'shop.brandPage': s('ბრენდის გვერდი', "Brand's page"),
  'shop.centreMap': s('ცენტრის რუკა', 'Centre map'),
  'shop.centrePhone': s('ცენტრი', 'Centre'),

  'rail.text': s('მარშრუტი და თარიღი შეარჩიეთ საქართველოს რკინიგზის ვებგვერდზე. მგზავრობის შესახებ კითხვებისთვის დარეკეთ ცხელ ხაზზე.', "Choose your route and date on the Georgian Railway website. For questions about travel, call the hotline."),
  'rail.timetable': s('მატარებლების განრიგი', 'Train timetable'),
  'rail.timetableShort': s('განრიგი', 'Timetable'),
  'rail.tickets': s('ბილეთები', 'Tickets'),
  'rail.hotline': s('ცხელი ხაზი', 'Hotline'),
  'rail.map': s('სადგური რუკაზე', 'The station on the map'),

  'contact.hours': s('სავაჭრო ცენტრი · გახსნა {open} · დახურვა {close}', 'Shopping centre · opens {open} · closes {close}'),
  'contact.hoursUnverified': s('საათები დასადასტურებელია. ვიზიტამდე დარეკეთ.', 'The hours are to be confirmed. Please call before you visit.'),

  'gallery.fullAria': s('სრული ეკრანის რეჟიმი', 'Full screen mode'),
  'gallery.full': s('მთელ ეკრანზე', 'Full screen'),
  'gallery.shrink': s('შემცირება', 'Exit full screen'),
  'gallery.prev': s('წინა ფოტო', 'Previous photo'),
  'gallery.next': s('შემდეგი ფოტო', 'Next photo'),
  'gallery.photoN': s('ფოტო {n}', 'Photo {n}'),
  'gallery.note': s('საარქივო ფოტოები დღევანდელ მდგომარეობას არ ასახავს.', 'Archive photos do not show the present state.'),
  'gallery.credits': s('ფოტოების შესახებ', 'About the photos'),
  'gallery.creditsTitle': s('ფოტოები', 'Photos'),
  'gallery.original': s('ორიგინალი ფოტო', 'Original photo'),

  'tour.title': s('3D ტური', '3D tour'),
  'tour.canvas': s('3D ტური · WASD / ისრები', '3D tour · WASD / arrow keys'),
  'tour.badge': s('3D · პირობითი მოდელი', '3D · illustrative model'),
  'tour.controls': s('მართვა', 'Controls'),
  'tour.spaces': s('სივრცეები', 'Spaces'),
  'tour.guideAlta': s('Alta · საარქივო აბრა და სავარაუდო ინტერიერი. მაღაზიაში ახლო ხედის ღილაკით შეცვალეთ სანახავი ტექნიკა.', 'Alta · archive sign and a presumed interior. Inside the shop, use the close-up button to change the appliance on view.'),
  'tour.guideModel': s('სქემატური მოდელი · ზომები, მარშრუტი და მაღაზიების მდებარეობა სავარაუდოა. არ გამოიყენოთ გზის გასაკვლევად.', 'Schematic model · sizes, routes and shop positions are presumed. Do not use it to find your way.'),
  'tour.guideWalk': s('WASD · სიარული', 'WASD · walk'),
  'tour.guideLook': s('← → · მოხედვა　 ↑ ↓ · მოძრაობა', '← → · look　 ↑ ↓ · move'),
  'tour.guideTilt': s('Q / E · ზემოთ და ქვემოთ', 'Q / E · up and down'),
  'tour.guideMouse': s('მაუსის ღილაკზე დაჭერით გაიხედეთ მოძრაობის მიმართულებით. ტელეფონზე გაასრიალეთ ეკრანზე ხედის შესაცვლელად. მარცხენა წრე მოძრაობას მართავს.', 'Hold the mouse button to look where you are heading. On a phone, swipe the screen to change the view. The left circle controls movement.'),
  'tour.guideEsc': s('Esc · გასვლა', 'Esc · exit'),
};

// Fill "{name}" placeholders.
export function fillTemplate(template, vars = {}) {
  return String(template ?? '').replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
}

// S(key, vars) for one language, with staff overrides on top of the defaults.
export function makeS(locale, overrides = {}) {
  return (key, vars) => {
    const entry = overrides[key]?.[locale] || defaultStrings[key]?.[locale] || '';
    return fillTemplate(entry, vars);
  };
}

export function stringsFor(locale, overrides = {}) {
  const out = {};
  for (const key of new Set([...Object.keys(defaultStrings), ...Object.keys(overrides)])) {
    out[key] = overrides[key]?.[locale] || defaultStrings[key]?.[locale] || '';
  }
  return out;
}
