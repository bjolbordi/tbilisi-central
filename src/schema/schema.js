// The content model. Plain data only (no functions), so the same definition
// drives the database layer, validation, the public API and the admin forms.
//
// Field types: text, textarea, number, boolean, date, select, multiselect, url, email, slug,
// tags, relation (relationTo, many), media (many), weekly, intervals, array (fields),
// blocks (blocks), group (fields).
// `localized: true` stores one value per language: { ka: "...", en: "..." }.
// `adminOnly: true` never leaves through the public API, and is not searchable by visitors.
// `searchOnly: true` is never shown either, but its words feed the visitor search (other
// spellings of a shop's name, search keywords), so they are sent to the site as search keys.
// `roles.read` on a collection narrows who may read it (default: every signed-in role).
// `roles: [...]` restricts who may change the field.
// `reserved` on a slug field names the set of words the slug may not be (see translit.isReservedSlug).

const L = (ka, en) => ({ ka, en });
const opt = (value, ka, en) => ({ value, label: L(ka, en) });

// The versions of the 3D tour the site can show: one folder each under web/tours/ (1.0 is made
// here, see its README.md; the others were brought in with tools/import-tour.mjs). The first one is shown until the admin chooses another.
export const TOURS = [
  { value: '1.0', ka: '1.0 · რეალისტური, კლიენტის რუკის მიხედვით', en: '1.0 · realistic, after the client map' },
  { value: '0.13', ka: '0.13 · კლიენტის რუკის მიხედვით', en: '0.13 · after the client map' },
  { value: '0.9', ka: '0.9 · პირველი პროტოტიპი', en: '0.9 · the first prototype' },
];
export const TOUR_DEFAULT = TOURS[0].value;

// The forms the menu of the site can take (web/src/features/menu/forms/). The first one is shown
// until the admin chooses another.
export const MENU_FORMS = [
  { value: 'tower', ka: 'კოშკი', en: 'Tower' },
  { value: 'canopy', ka: 'გადახურვა', en: 'Canopy' },
  { value: 'line', ka: 'ხაზი', en: 'Line' },
  { value: 'panel', ka: 'პანელი', en: 'Panel' },
];
export const MENU_FORM_DEFAULT = MENU_FORMS[0].value;

// The forms of the bar at the top of the page (web/src/features/header/). The first one is shown
// until the admin chooses another.
export const HEADER_FORMS = [
  { value: 'eaves', ka: 'კარნიზი', en: 'Eaves' },
  { value: 'bar', ka: 'ძველი ზოლი', en: 'The earlier bar' },
];
export const HEADER_FORM_DEFAULT = HEADER_FORMS[0].value;

// The forms of the blocks that come up as the home page scrolls, and of the change from one photo to
// the next (web/src/features/storeys/, web/src/features/stage/). The first one is shown until the
// admin chooses another.
export const SCENE_FORMS = [
  { value: 'cards', ka: 'ძველი ბარათები', en: 'The earlier cards' },
  { value: 'storeys', ka: 'სართულები', en: 'Storeys' },
];
export const SCENE_FORM_DEFAULT = SCENE_FORMS[0].value;

export const BASES = [
  opt('owner', 'მფლობელი', 'Owner'),
  opt('tenant', 'მოიჯარის განცხადება', 'Tenant statement'),
  opt('staff-visit', 'თანამშრომლის ვიზიტი', 'Staff visit'),
  opt('tenant-site', 'ბრენდის საკუთარი საიტი', "Brand's own site"),
  opt('external-source', 'გარე წყარო', 'External source'),
  opt('legacy-site', 'ძველი საიტი', 'Old site'),
];

const verification = (extra = []) => ({
  name: 'verification', type: 'group', label: L('დადასტურება', 'Verification'), adminOnly: true,
  roles: ['owner', 'admin', 'editor'],
  fields: [
    { name: 'verified', type: 'boolean', label: L('დადასტურებულია', 'Verified') },
    { name: 'verifiedOn', type: 'date', label: L('დადასტურების თარიღი', 'Verified on') },
    { name: 'basis', type: 'select', label: L('საფუძველი', 'Basis'), options: BASES },
    { name: 'sourceNote', type: 'textarea', label: L('წყარო', 'Source note'), max: 2000 },
    { name: 'reviewOn', type: 'date', label: L('გადახედვის თარიღი', 'Review on'), help: L('ამ დღეს ჩანაწერი გამოჩნდება "ყურადღება სჭირდება" სიაში.', 'On this day the record shows up under "Needs attention".') },
    ...extra,
  ],
});

const seo = {
  name: 'seo', type: 'group', label: L('SEO', 'SEO'), tab: 'seo',
  fields: [
    { name: 'title', type: 'text', localized: true, label: L('SEO სათაური', 'SEO title'), max: 70, help: L('თუ ცარიელია, გამოიყენება ჩანაწერის სახელი.', 'Falls back to the record name.') },
    { name: 'description', type: 'textarea', localized: true, label: L('SEO აღწერა', 'SEO description'), max: 200 },
    { name: 'noindex', type: 'boolean', label: L('არ დაინდექსდეს', 'Hide from search engines'), roles: ['owner', 'admin'] },
  ],
};

const slugField = { name: 'slug', type: 'slug', label: L('მისამართი (slug)', 'Slug'), help: L('ლათინური ასოები, ციფრები და დეფისი. ცარიელი ველი ავტომატურად შეივსება.', 'Latin letters, digits and hyphens. Left empty, it is generated.') };

const DAY_NOTE = L('ცარიელი დღე ნიშნავს "უცნობია". დაკეტილი დღე ცალკე მოინიშნება.', 'An empty day means "unknown". A closed day is ticked separately.');

export const collections = {
  tenants: {
    slug: 'tenants', group: 'directory', icon: 'store', prefix: 'tn', drafts: true, public: true,
    label: L('ობიექტები', 'Tenants'), singular: L('ობიექტი', 'Tenant'),
    titleField: 'name', slugFrom: 'name', displayField: 'localName',
    search: ['name', 'localName', 'aliases', 'keywords'],
    list: { columns: ['title', 'category', 'floors', 'lifecycle', 'verification.verified', 'status', 'translation', 'updatedAt'], sort: 'title' },
    filters: ['status', 'category', 'lifecycle', 'floors', 'verification.verified', 'verification.basis', 'hoursMode', 'translation', 'noLogo'],
    tabs: [
      { key: 'main', label: L('ძირითადი', 'Main') },
      { key: 'location', label: L('მდებარეობა', 'Location') },
      { key: 'hours', label: L('საათები', 'Hours') },
      { key: 'media', label: L('მედია', 'Media') },
      { key: 'verification', label: L('დადასტურება', 'Verification') },
      { key: 'seo', label: L('SEO', 'SEO') },
    ],
    fields: [
      { name: 'name', type: 'text', required: true, max: 120, tab: 'main', label: L('სახელი (ლათინურად)', 'Name (Latin)'), help: L('ბრენდის სახელი ისე, როგორც ბრენდი წერს.', 'The brand name as the brand writes it.') },
      { name: 'localName', type: 'text', localized: true, max: 120, tab: 'main', label: L('სახელი ამ ენაზე', 'Name in this language'), help: L('მხოლოდ მაშინ, როცა ობიექტს ამ ენაზე სხვა სახელი აქვს. ცარიელი ველი აჩვენებს ლათინურ სახელს.', 'Only when the tenant has a different name in this language. Empty shows the Latin name.'), translationOptional: true },
      { name: 'aliases', type: 'tags', tab: 'main', label: L('ალტერნატიული სახელები', 'Other spellings'), help: L('მხოლოდ ძებნისთვის. საიტზე არ ჩანს.', 'Used for search only. Never shown on the site.'), searchOnly: true },
      { name: 'keywords', type: 'text', localized: true, max: 300, searchOnly: true, translationOptional: true, tab: 'main', label: L('საძიებო სიტყვები', 'Search keywords'), help: L('მძიმით გამოყოფილი სიტყვები, რომლითაც ვიზიტორი ეძებს (მაგალითად: ფეხსაცმელი, ტელეფონი). საიტზე არ ჩანს.', 'Comma-separated words visitors search by (shoes, phones). Never shown on the site.') },
      { ...slugField, tab: 'main', reserved: 'tenants' },
      { name: 'category', type: 'relation', relationTo: 'categories', required: true, index: true, tab: 'main', label: L('კატეგორია', 'Category') },
      { name: 'tagline', type: 'text', localized: true, max: 90, tab: 'main', label: L('მოკლე აღწერა (ერთი სტრიქონი)', 'One-line summary'), help: L('ჩანს მაღაზიის სახელის ქვეშ, მაგალითად: სმარტფონები და ელექტრონიკა.', 'Shown under the shop name, for example: Smartphones and electronics.') },
      { name: 'description', type: 'textarea', localized: true, max: 1200, tab: 'main', label: L('აღწერა', 'Description') },
      { name: 'publicNote', type: 'text', localized: true, max: 200, tab: 'main', translationOptional: true, label: L('შენიშვნა ვიზიტორისთვის', 'Note for visitors'), help: L('ჩანს მაღაზიის ბარათზე. მაგალითად: ვიზიტამდე დარეკეთ.', 'Shown on the shop card. For example: call before you visit.') },
      { name: 'lifecycle', type: 'select', default: 'open', index: true, tab: 'main', label: L('მდგომარეობა', 'State'), options: [
        opt('open', 'ღიაა', 'Open'), opt('comingSoon', 'მალე გაიხსნება', 'Opening soon'),
        opt('temporarilyClosed', 'დროებით დაკეტილია', 'Temporarily closed'), opt('closed', 'დაიხურა', 'Closed for good'),
      ] },
      { name: 'openingDate', type: 'date', tab: 'main', label: L('გახსნის თარიღი', 'Opening date'), showIf: { field: 'lifecycle', equals: 'comingSoon' } },
      { name: 'openingDatePrecision', type: 'select', default: 'day', tab: 'main', label: L('თარიღის სიზუსტე', 'Date precision'), showIf: { field: 'lifecycle', equals: 'comingSoon' }, options: [opt('day', 'დღე', 'Day'), opt('month', 'თვე', 'Month')] },
      { name: 'featured', type: 'boolean', tab: 'main', label: L('გამორჩეული', 'Featured') },
      { name: 'phone', type: 'text', max: 40, tab: 'main', label: L('ტელეფონი', 'Phone'), help: L('ფილიალის ნომერი ან მოკლე ნომერი. საიტზე ჩანს მხოლოდ მაშინ, როცა კონტაქტის საფუძველი საკმარისია.', 'Branch number or short code. Shown on the site only when the contact basis is sufficient.') },
      { name: 'phoneLabel', type: 'text', localized: true, max: 40, tab: 'main', translationOptional: true, label: L('ტელეფონის დანიშნულება', 'What the phone is'), help: L('მაგალითად: ფილიალი, ცხელი ხაზი, სერვისცენტრი. ცარიელი ველი თავად ირჩევს: მოკლე ნომერი არის ცხელი ხაზი, სრული ნომერი არის ფილიალი.', 'For example: Branch, Hotline, Service centre. Left empty it is chosen for you: a short code is a hotline, a full number is the branch.') },
      { name: 'email', type: 'email', tab: 'main', label: L('ელფოსტა', 'Email') },
      { name: 'contactBasis', type: 'select', options: BASES, adminOnly: true, tab: 'main', label: L('კონტაქტის საფუძველი', 'Basis for the contact'), roles: ['owner', 'admin', 'editor'] },
      { name: 'contactNote', type: 'textarea', max: 1000, adminOnly: true, tab: 'main', label: L('შენიშვნა კონტაქტზე', 'Note on the contact') },
      { name: 'website', type: 'url', tab: 'main', label: L('ვებსაიტი', 'Website') },
      { name: 'instagram', type: 'url', tab: 'main', label: L('Instagram', 'Instagram') },
      { name: 'facebook', type: 'url', tab: 'main', label: L('Facebook', 'Facebook') },

      { name: 'floors', type: 'relation', relationTo: 'floors', many: true, index: true, tab: 'location', label: L('სართულები', 'Floors'), help: L('შეიძლება ცარიელი დარჩეს. საიტზე ჩანს მხოლოდ მაშინ, როცა საფუძველი საკმარისია და სართულის ნიშნები ჩართულია.', 'May stay empty. Shown on the site only when the basis is sufficient and floor labels are switched on.') },
      { name: 'floorsBasis', type: 'select', options: BASES, adminOnly: true, tab: 'location', label: L('სართულის საფუძველი', 'Basis for the floor'), roles: ['owner', 'admin', 'editor'] },
      { name: 'floorsNote', type: 'textarea', max: 1000, adminOnly: true, tab: 'location', label: L('შენიშვნა სართულზე (შიდა)', 'Note on the floor (internal)') },
      { name: 'floorPublicNote', type: 'text', localized: true, max: 200, tab: 'location', translationOptional: true, label: L('შენიშვნა სართულზე (საჯარო)', 'Note on the floor (public)'), help: L('ჩანს მხოლოდ სართულთან ერთად. მაგალითად: სართულს ბრენდიც ადასტურებს.', 'Shown only together with the floor. For example: the brand states the same floor.') },

      { name: 'hoursMode', type: 'select', default: 'unknown', index: true, tab: 'hours', label: L('საათების რეჟიმი', 'Hours mode'), options: [
        opt('unknown', 'უცნობია (არაფერი ჩანს)', 'Unknown (nothing shown)'), opt('inherit', 'კომპლექსის საათები', "The centre's hours"),
        opt('schedule', 'საერთო განრიგი', 'A shared schedule'), opt('custom', 'საკუთარი საათები', 'Own hours'),
      ] },
      { name: 'schedule', type: 'relation', relationTo: 'schedules', tab: 'hours', label: L('განრიგი', 'Schedule'), showIf: { field: 'hoursMode', equals: 'schedule' } },
      { name: 'customWeekly', type: 'weekly', tab: 'hours', label: L('საკუთარი საათები', 'Own hours'), help: DAY_NOTE, showIf: { field: 'hoursMode', equals: 'custom' } },
      { name: 'hoursBasis', type: 'select', options: BASES, adminOnly: true, tab: 'hours', label: L('საათების საფუძველი', 'Basis for the hours'), roles: ['owner', 'admin', 'editor'] },
      { name: 'hoursNote', type: 'textarea', max: 1000, adminOnly: true, tab: 'hours', label: L('შენიშვნა საათებზე', 'Note on the hours') },

      { name: 'logo', type: 'media', tab: 'media', label: L('ლოგო', 'Logo') },
      { name: 'gallery', type: 'media', many: true, tab: 'media', label: L('ფოტოები', 'Photos') },

      { ...verification([{ name: 'researchNotes', type: 'textarea', max: 2000, label: L('კვლევის შენიშვნები', 'Research notes'), help: L('დაუდასტურებელი მინიშნებები. საიტზე არასდროს ჩანს.', 'Unconfirmed leads. Never shown on the site.') }]), tab: 'verification' },
      seo,
    ],
  },

  categories: {
    slug: 'categories', group: 'directory', icon: 'tag', prefix: 'ct', drafts: false, public: true,
    label: L('კატეგორიები', 'Categories'), singular: L('კატეგორია', 'Category'),
    titleField: 'name', slugFrom: 'name', search: ['name', 'keywords'],
    list: { columns: ['title', 'scope', 'order', 'translation', 'updatedAt'], sort: 'order' },
    filters: ['scope', 'translation'],
    fields: [
      { name: 'name', type: 'text', localized: true, required: true, max: 80, label: L('სახელი', 'Name') },
      slugField,
      { name: 'keywords', type: 'text', localized: true, max: 300, searchOnly: true, translationOptional: true, label: L('საძიებო სიტყვები', 'Search keywords'), help: L('მძიმით გამოყოფილი სიტყვები, რომლითაც ვიზიტორი ამ კატეგორიას ეძებს. ამ სიტყვებით მოიძებნება კატეგორიის ყველა ობიექტი. საიტზე არ ჩანს.', 'Comma-separated words visitors use for this category. Every tenant of the category is found by them. Never shown on the site.') },
      { name: 'scope', type: 'select', required: true, default: 'shop', index: true, label: L('სფერო', 'Scope'), options: [opt('shop', 'მაღაზია', 'Shop'), opt('food', 'კვება', 'Food'), opt('service', 'სერვისი', 'Service'), opt('hotel', 'სასტუმრო', 'Hotel')] },
      { name: 'allowInheritHours', type: 'boolean', default: true, label: L('შეუძლია კომპლექსის საათების გამოყენება', "May use the centre's hours"), help: L('გამორთეთ იმ კატეგორიებისთვის, რომლებიც მაღაზიის საათებით არ მუშაობენ (მაგალითად სასტუმრო).', 'Switch off for categories that do not keep shop hours (a hotel, for example).') },
      { name: 'order', type: 'number', default: 0, label: L('რიგი', 'Order') },
      { name: 'icon', type: 'text', max: 40, label: L('ხატულა', 'Icon') },
    ],
  },

  floors: {
    slug: 'floors', group: 'directory', icon: 'layers', prefix: 'fl', drafts: false, public: true,
    label: L('სართულები', 'Floors'), singular: L('სართული', 'Floor'),
    titleField: 'name', search: ['name', 'key', 'shortLabel'], roles: { write: ['owner', 'admin'] },
    list: { columns: ['title', 'key', 'shortLabel', 'levelIndex', 'updatedAt'], sort: 'levelIndex' },
    filters: [],
    fields: [
      { name: 'key', type: 'text', required: true, max: 12, pattern: '^[A-Z0-9-]+$', unique: true, label: L('შიდა გასაღები', 'Internal key'), help: L('მაგალითად L0. არასდროს იბეჭდება საიტზე.', 'For example L0. Never printed on the site.') },
      { name: 'levelIndex', type: 'number', required: true, label: L('რიგის ნომერი', 'Sort number'), help: L('მხოლოდ დალაგებისთვის. საიტზე არ იბეჭდება.', 'For ordering only. Not printed on the site.') },
      { name: 'shortLabel', type: 'text', max: 8, label: L('ნიშანი აბრაზე', 'Label on the signs'), help: L('ზუსტად ის, რაც შენობის ნიშნებზე წერია.', 'Exactly what the signs in the building say.') },
      { name: 'name', type: 'text', localized: true, required: true, max: 60, label: L('სახელი', 'Name') },
      { name: 'summaryMode', type: 'select', default: 'auto', label: L('აღწერის წყარო', 'Summary source'), options: [opt('auto', 'ავტომატური (კატეგორიებიდან)', 'Automatic (from categories)'), opt('manual', 'ხელით', 'Hand-written')] },
      { name: 'summary', type: 'textarea', localized: true, max: 240, label: L('მოკლე აღწერა', 'Summary'), showIf: { field: 'summaryMode', equals: 'manual' } },
    ],
  },

  schedules: {
    slug: 'schedules', group: 'directory', icon: 'clock', prefix: 'sc', drafts: false, public: true,
    label: L('განრიგები', 'Schedules'), singular: L('განრიგი', 'Schedule'),
    titleField: 'name', search: ['name'],
    list: { columns: ['title', 'isDefault', 'verification.verified', 'updatedAt'], sort: 'title' },
    filters: ['verification.verified'],
    tabs: [{ key: 'main', label: L('საათები', 'Hours') }, { key: 'exceptions', label: L('გამონაკლისები', 'Exceptions') }, { key: 'verification', label: L('დადასტურება', 'Verification') }],
    fields: [
      { name: 'name', type: 'text', localized: true, required: true, max: 80, tab: 'main', label: L('სახელი', 'Name') },
      { name: 'isDefault', type: 'boolean', tab: 'main', label: L('კომპლექსის მთავარი განრიგი', "The centre's main schedule"), help: L('ერთადერთი წყარო საათებისთვის მთელ საიტზე.', 'The single source of hours across the site.') },
      { name: 'weekly', type: 'weekly', tab: 'main', label: L('კვირის განრიგი', 'Weekly hours'), help: DAY_NOTE },
      { name: 'exceptions', type: 'array', tab: 'exceptions', label: L('გამონაკლისი დღეები', 'Dated exceptions'), itemLabel: 'reason', fields: [
        { name: 'dateFrom', type: 'date', required: true, label: L('დაწყება', 'From') },
        { name: 'dateTo', type: 'date', label: L('დასრულება', 'To') },
        { name: 'closed', type: 'boolean', label: L('დაკეტილია', 'Closed') },
        { name: 'intervals', type: 'intervals', label: L('საათები', 'Hours'), showIf: { field: 'closed', equals: false } },
        { name: 'reason', type: 'text', localized: true, required: true, max: 80, label: L('მიზეზი', 'Reason') },
      ] },
      { ...verification(), tab: 'verification' },
    ],
  },

  notices: {
    slug: 'notices', group: 'content', icon: 'bell', prefix: 'nt', drafts: true, public: true,
    label: L('განცხადებები', 'Notices'), singular: L('განცხადება', 'Notice'),
    titleField: 'text', search: ['text', 'shortText'],
    list: { columns: ['title', 'kind', 'placements', 'active', 'endAt', 'status', 'translation', 'updatedAt'], sort: '-updatedAt' },
    filters: ['status', 'kind', 'placements', 'active', 'translation'],
    fields: [
      { name: 'text', type: 'textarea', localized: true, required: true, max: 220, label: L('ტექსტი', 'Text'), help: L('სექციაში 220 სიმბოლომდე, საიტის ზოლში 90-მდე.', 'Up to 220 characters in a section, 90 in the site bar.') },
      { name: 'shortText', type: 'text', localized: true, max: 90, label: L('მოკლე ვერსია', 'Short form'), translationOptional: true },
      { name: 'kind', type: 'select', required: true, default: 'info', index: true, label: L('სახე', 'Kind'), options: [opt('info', 'ინფორმაცია', 'Information'), opt('service', 'სერვისი', 'Service'), opt('critical', 'კრიტიკული', 'Critical')] },
      { name: 'placements', type: 'multiselect', required: true, label: L('ადგილები', 'Placements'), options: [opt('site', 'მთელი საიტის ზოლი', 'Site-wide bar'), opt('station', 'სადგურის სექცია', 'Station section'), opt('getting-here', 'როგორ მოვიდეთ', 'Getting here'), opt('directory', 'კატალოგი', 'Directory')] },
      { name: 'active', type: 'boolean', default: true, label: L('აქტიურია', 'Active') },
      { name: 'startAt', type: 'date', label: L('დაწყება', 'Start') },
      { name: 'endAt', type: 'date', label: L('დასრულება', 'End'), help: L('ამ დღის შემდეგ განცხადება თავისით ქრება.', 'After this day the notice disappears by itself.') },
      { name: 'link', type: 'url', allowRelative: true, label: L('ბმული', 'Link') },
      { name: 'priority', type: 'number', default: 0, label: L('პრიორიტეტი', 'Priority') },
      { name: 'sourceLine', type: 'text', localized: true, max: 120, label: L('წყაროს სტრიქონი (საჯარო)', 'Source line (public)'), translationOptional: true },
      { name: 'sourceNote', type: 'textarea', max: 1500, adminOnly: true, label: L('წყარო (შიდა)', 'Source note (internal)') },
      { name: 'reviewOn', type: 'date', adminOnly: true, label: L('გადახედვის თარიღი', 'Review on') },
    ],
  },

  pages: {
    slug: 'pages', group: 'content', icon: 'file', prefix: 'pg', drafts: true, public: true,
    label: L('გვერდები', 'Pages'), singular: L('გვერდი', 'Page'),
    siteNote: L('ამ განყოფილებას საიტის ამჟამინდელ დიზაინში გვერდი ჯერ არ აქვს: ჩანაწერები ინახება, მაგრამ ვიზიტორი მათ ვერ ხედავს.', 'The current site design has no page for this section yet: records are kept, but visitors do not see them.'),
    titleField: 'title', slugFrom: 'title', search: ['title'],
    list: { columns: ['title', 'slug', 'status', 'translation', 'updatedAt'], sort: 'title' },
    filters: ['status', 'translation'],
    tabs: [{ key: 'main', label: L('შინაარსი', 'Content') }, { key: 'seo', label: L('SEO', 'SEO') }],
    fields: [
      { name: 'title', type: 'text', localized: true, required: true, max: 120, tab: 'main', label: L('სათაური', 'Title') },
      { ...slugField, tab: 'main', reserved: 'top' },
      { name: 'blocks', type: 'blocks', tab: 'main', label: L('ბლოკები', 'Blocks'), blocks: {
        hero: { label: L('მთავარი ბანერი', 'Hero'), fields: [
          { name: 'heading', type: 'text', localized: true, max: 120, label: L('სათაური', 'Heading') },
          { name: 'text', type: 'textarea', localized: true, max: 400, label: L('ტექსტი', 'Text') },
          { name: 'image', type: 'media', label: L('სურათი', 'Image') },
          { name: 'ctaLabel', type: 'text', localized: true, max: 40, label: L('ღილაკის წარწერა', 'Button label') },
          { name: 'ctaHref', type: 'url', allowRelative: true, label: L('ღილაკის ბმული', 'Button link') },
        ] },
        text: { label: L('ტექსტი', 'Text'), fields: [
          { name: 'heading', type: 'text', localized: true, max: 120, label: L('სათაური', 'Heading') },
          { name: 'body', type: 'textarea', localized: true, max: 6000, label: L('ტექსტი', 'Body') },
        ] },
        cards: { label: L('ბარათები', 'Cards'), fields: [
          { name: 'heading', type: 'text', localized: true, max: 120, label: L('სათაური', 'Heading') },
          { name: 'cards', type: 'array', label: L('ბარათები', 'Cards'), itemLabel: 'title', fields: [
            { name: 'title', type: 'text', localized: true, max: 80, label: L('სათაური', 'Title') },
            { name: 'text', type: 'textarea', localized: true, max: 300, label: L('ტექსტი', 'Text') },
            { name: 'icon', type: 'text', max: 40, label: L('ხატულა', 'Icon') },
            { name: 'href', type: 'url', allowRelative: true, label: L('ბმული', 'Link') },
          ] },
        ] },
        faq: { label: L('კითხვა-პასუხი', 'FAQ'), fields: [
          { name: 'heading', type: 'text', localized: true, max: 120, label: L('სათაური', 'Heading') },
          { name: 'items', type: 'array', label: L('კითხვები', 'Questions'), itemLabel: 'question', fields: [
            { name: 'question', type: 'text', localized: true, max: 200, label: L('კითხვა', 'Question') },
            { name: 'answer', type: 'textarea', localized: true, max: 1200, label: L('პასუხი', 'Answer') },
          ] },
        ] },
      } },
      seo,
    ],
  },

  posts: {
    slug: 'posts', group: 'content', icon: 'news', prefix: 'po', drafts: true, public: true,
    label: L('სიახლეები', 'News and events'), singular: L('ჩანაწერი', 'Post'),
    siteNote: L('ამ განყოფილებას საიტის ამჟამინდელ დიზაინში გვერდი ჯერ არ აქვს: ჩანაწერები ინახება, მაგრამ ვიზიტორი მათ ვერ ხედავს.', 'The current site design has no page for this section yet: records are kept, but visitors do not see them.'),
    titleField: 'title', slugFrom: 'title', search: ['title'],
    list: { columns: ['title', 'type', 'date', 'status', 'translation', 'updatedAt'], sort: '-date' },
    filters: ['status', 'type', 'translation'],
    tabs: [{ key: 'main', label: L('შინაარსი', 'Content') }, { key: 'seo', label: L('SEO', 'SEO') }],
    fields: [
      { name: 'type', type: 'select', required: true, default: 'news', index: true, tab: 'main', label: L('ტიპი', 'Type'), options: [opt('news', 'სიახლე', 'News'), opt('event', 'ღონისძიება', 'Event')] },
      { name: 'title', type: 'text', localized: true, required: true, max: 140, tab: 'main', label: L('სათაური', 'Title') },
      { ...slugField, tab: 'main' },
      { name: 'date', type: 'date', required: true, index: true, tab: 'main', label: L('თარიღი', 'Date') },
      { name: 'endDate', type: 'date', tab: 'main', label: L('დასრულების თარიღი', 'End date'), showIf: { field: 'type', equals: 'event' } },
      { name: 'body', type: 'textarea', localized: true, max: 8000, tab: 'main', label: L('ტექსტი', 'Body') },
      { name: 'cover', type: 'media', tab: 'main', label: L('მთავარი სურათი', 'Cover') },
      { name: 'relatedTenant', type: 'relation', relationTo: 'tenants', tab: 'main', label: L('დაკავშირებული ობიექტი', 'Related tenant') },
      seo,
    ],
  },

  galleries: {
    slug: 'galleries', group: 'content', icon: 'image', prefix: 'ga', drafts: true, public: true,
    label: L('გალერეა', 'Galleries'), singular: L('ალბომი', 'Album'),
    siteNote: L('საიტის გალერეაში ჩანს ერთი ალბომი: ის, რომელიც არჩეულია განყოფილებაში „მთავარი გვერდი“. დანარჩენი ალბომები ინახება, მაგრამ ვიზიტორი მათ ვერ ხედავს.', 'The gallery on the site shows one album: the one chosen under "Home page". The other albums are kept, but visitors do not see them.'),
    titleField: 'title', slugFrom: 'title', search: ['title', 'legacyTitleEn'],
    list: { columns: ['title', 'kind', 'status', 'translation', 'updatedAt'], sort: '-updatedAt' },
    filters: ['status', 'kind', 'translation'],
    tabs: [{ key: 'main', label: L('ალბომი', 'Album') }, { key: 'seo', label: L('SEO', 'SEO') }],
    fields: [
      { name: 'title', type: 'text', localized: true, required: true, max: 140, tab: 'main', label: L('სათაური', 'Title') },
      { ...slugField, tab: 'main' },
      { name: 'kind', type: 'select', required: true, default: 'building', index: true, tab: 'main', label: L('სახე', 'Kind'), options: [opt('building', 'შენობა', 'Building'), opt('interior', 'ინტერიერი', 'Interior'), opt('station', 'სადგური', 'Station'), opt('events', 'ღონისძიებები', 'Events'), opt('archive', 'არქივი', 'Archive')] },
      { name: 'cover', type: 'media', tab: 'main', label: L('ყდა', 'Cover') },
      { name: 'items', type: 'array', tab: 'main', label: L('ფოტოები', 'Photos'), itemLabel: 'caption', fields: [
        { name: 'media', type: 'media', required: true, label: L('ფოტო', 'Photo') },
        { name: 'caption', type: 'text', localized: true, max: 200, label: L('წარწერა', 'Caption'), translationOptional: true },
      ] },
      { name: 'legacyTitleEn', type: 'text', max: 200, adminOnly: true, tab: 'main', label: L('ძველი ინგლისური სათაური', 'Old English title'), help: L('ძველი საიტიდან, მხოლოდ მითითებისთვის.', 'From the old site, for reference only.') },
      { name: 'internalNote', type: 'textarea', max: 600, adminOnly: true, tab: 'main', label: L('შიდა შენიშვნა', 'Internal note'), help: L('საიტზე არასდროს ჩანს.', 'Never shown on the site.') },
      seo,
    ],
  },

  media: {
    slug: 'media', group: 'media', icon: 'photo', prefix: 'md', drafts: false, public: false,
    label: L('მედია', 'Media'), singular: L('ფაილი', 'File'),
    titleField: 'filename', search: ['filename', 'alt', 'caption', 'credit'],
    list: { columns: ['title', 'alt', 'year', 'isArchive', 'updatedAt'], sort: '-updatedAt' },
    filters: ['isArchive', 'noAlt', 'translation'],
    fields: [
      { name: 'filename', type: 'text', readOnly: true, label: L('ფაილი', 'File') },
      { name: 'url', type: 'text', readOnly: true, label: L('მისამართი', 'URL') },
      { name: 'mime', type: 'text', readOnly: true, label: L('ტიპი', 'Type') },
      { name: 'size', type: 'number', readOnly: true, label: L('ზომა (ბაიტი)', 'Size (bytes)') },
      { name: 'width', type: 'number', readOnly: true, label: L('სიგანე', 'Width') },
      { name: 'height', type: 'number', readOnly: true, label: L('სიმაღლე', 'Height') },
      { name: 'alt', type: 'text', localized: true, max: 200, label: L('alt ტექსტი', 'Alt text'), help: L('რას ხედავს ადამიანი ფოტოზე. სავალდებულოა, თუ ფოტო დეკორატიული არ არის.', 'What a person sees in the photo. Required unless the photo is decorative.') },
      { name: 'decorative', type: 'boolean', label: L('დეკორატიულია', 'Decorative') },
      { name: 'caption', type: 'text', localized: true, max: 200, label: L('წარწერა', 'Caption'), translationOptional: true },
      { name: 'year', type: 'number', min: 1850, max: 2100, label: L('წელი', 'Year') },
      { name: 'isArchive', type: 'boolean', index: true, label: L('საარქივო', 'Archive photo'), help: L('საარქივო ფოტო საიტზე ყოველთვის წლით ან არქივის ნიშნით ჩანს.', 'An archive photo always shows its year or an archive label.') },
      { name: 'credit', type: 'text', max: 120, label: L('ავტორი', 'Credit') },
      { name: 'license', type: 'text', max: 300, adminOnly: true, label: L('ლიცენზია', 'Licence') },
      { name: 'sourceUrl', type: 'url', adminOnly: true, label: L('წყაროს ბმული', 'Source URL') },
    ],
  },

  redirects: {
    slug: 'redirects', group: 'structure', icon: 'redirect', prefix: 'rd', drafts: false, public: false,
    label: L('გადამისამართებები', 'Redirects'), singular: L('გადამისამართება', 'Redirect'),
    titleField: 'from', search: ['from', 'to'], roles: { write: ['owner', 'admin'] },
    list: { columns: ['title', 'to', 'code', 'auto', 'updatedAt'], sort: '-updatedAt' },
    filters: ['auto'],
    fields: [
      { name: 'from', type: 'text', required: true, max: 300, pattern: '^/', unique: true, label: L('საიდან', 'From'), help: L('ძველი მისამართი, იწყება "/"-ით.', 'The old path, starting with "/".') },
      { name: 'to', type: 'text', required: true, max: 300, label: L('სად', 'To') },
      { name: 'code', type: 'select', default: '301', label: L('კოდი', 'Code'), options: [opt('301', '301 მუდმივი', '301 permanent'), opt('302', '302 დროებითი', '302 temporary')] },
      { name: 'auto', type: 'boolean', readOnly: true, label: L('ავტომატურად შექმნილი', 'Created automatically') },
    ],
  },

  contacts: {
    slug: 'contacts', group: 'structure', icon: 'mail', prefix: 'cs', drafts: false, public: false,
    label: L('შეტყობინებები', 'Messages'), singular: L('შეტყობინება', 'Message'),
    siteNote: L('საიტის ამჟამინდელ დიზაინში საკონტაქტო ფორმა არ არის, ამიტომ აქ შეტყობინებები ჯერ არ შემოვა.', 'The current site design has no contact form, so no messages arrive here yet.'),
    titleField: 'name', search: ['name', 'email', 'phone', 'message'], roles: { create: [], write: ['owner', 'admin', 'editor'], read: ['owner', 'admin', 'editor'] },
    list: { columns: ['title', 'topic', 'state', 'createdAt'], sort: '-createdAt' },
    filters: ['state', 'topic'],
    fields: [
      { name: 'name', type: 'text', readOnly: true, label: L('სახელი', 'Name') },
      { name: 'email', type: 'text', readOnly: true, label: L('ელფოსტა', 'Email') },
      { name: 'phone', type: 'text', readOnly: true, label: L('ტელეფონი', 'Phone') },
      { name: 'topic', type: 'text', readOnly: true, index: true, label: L('თემა', 'Topic') },
      { name: 'message', type: 'textarea', readOnly: true, label: L('შეტყობინება', 'Message') },
      { name: 'locale', type: 'text', readOnly: true, label: L('ენა', 'Language') },
      { name: 'state', type: 'select', default: 'new', index: true, label: L('მდგომარეობა', 'State'), options: [opt('new', 'ახალი', 'New'), opt('handled', 'დამუშავებული', 'Handled')] },
      { name: 'internalNote', type: 'textarea', max: 1000, label: L('შიდა შენიშვნა', 'Internal note') },
    ],
  },
};

export const globals = {
  venue: {
    slug: 'venue', group: 'structure', icon: 'pin',
    label: L('კონტაქტი და მისამართი', 'Venue and contacts'), roles: { write: ['owner', 'admin', 'editor'] },
    tabs: [{ key: 'main', label: L('ძირითადი', 'Main') }, { key: 'railway', label: L('რკინიგზა', 'Railway') }, { key: 'verification', label: L('დადასტურება', 'Verification') }],
    fields: [
      { name: 'name', type: 'text', localized: true, required: true, max: 120, tab: 'main', label: L('სახელი', 'Name') },
      { name: 'address', type: 'text', localized: true, max: 200, tab: 'main', label: L('მისამართი', 'Address') },
      { name: 'street', type: 'text', localized: true, max: 120, tab: 'main', label: L('ქუჩა და ნომერი', 'Street and number'), help: L('მოკლე ფორმა, მაგალითად: სადგურის მოედანი 2.', 'The short form, for example: 2 Station Square.') },
      { name: 'city', type: 'text', localized: true, max: 60, tab: 'main', label: L('ქალაქი', 'City') },
      { name: 'postalCode', type: 'text', max: 12, tab: 'main', label: L('საფოსტო ინდექსი', 'Postal code') },
      { name: 'about', type: 'textarea', localized: true, max: 400, tab: 'main', label: L('მოკლედ კომპლექსზე', 'About, in brief') },
      { name: 'metro', type: 'textarea', localized: true, max: 300, tab: 'main', label: L('მეტრო', 'Metro') },
      { name: 'lat', type: 'number', min: -90, max: 90, tab: 'main', label: L('განედი', 'Latitude') },
      { name: 'lng', type: 'number', min: -180, max: 180, tab: 'main', label: L('გრძედი', 'Longitude') },
      { name: 'phones', type: 'array', tab: 'main', label: L('ტელეფონები', 'Phones'), itemLabel: 'number', fields: [
        { name: 'label', type: 'text', localized: true, max: 60, label: L('დანიშნულება', 'Label'), translationOptional: true },
        { name: 'number', type: 'text', required: true, max: 20, label: L('ნომერი', 'Number') },
        { name: 'kind', type: 'select', default: 'full', label: L('ტიპი', 'Type'), options: [opt('full', 'სრული ნომერი', 'Full number'), opt('short', 'მოკლე ნომერი', 'Short code')] },
      ] },
      { name: 'emails', type: 'array', tab: 'main', label: L('ელფოსტები', 'Emails'), itemLabel: 'address', fields: [
        { name: 'label', type: 'text', localized: true, max: 60, label: L('დანიშნულება', 'Label'), translationOptional: true },
        { name: 'address', type: 'email', required: true, label: L('მისამართი', 'Address') },
      ] },
      { name: 'facebookUrl', type: 'url', tab: 'main', label: L('Facebook', 'Facebook') },
      { name: 'instagramUrl', type: 'url', tab: 'main', label: L('Instagram', 'Instagram') },
      { name: 'mapsUrl', type: 'url', tab: 'main', label: L('რუკის ბმული', 'Map link') },
      { name: 'legalRecord', type: 'textarea', max: 400, adminOnly: true, tab: 'main', label: L('იურიდიული ჩანაწერი (შიდა)', 'Legal record (internal)'), help: L('ოპერატორი კომპანია და საიდენტიფიკაციო კოდი. საიტზე არ ჩანს.', 'Operating company and its ID. Never shown on the site.') },
      { name: 'railway', type: 'group', tab: 'railway', label: L('რკინიგზა', 'Railway'), fields: [
        { name: 'operator', type: 'text', localized: true, max: 80, label: L('ოპერატორი', 'Operator') },
        { name: 'rulesUrl', type: 'url', label: L('მგზავრობის წესების ბმული', 'Passenger rules link') },
        { name: 'phone', type: 'text', max: 20, label: L('ტელეფონი', 'Phone') },
        { name: 'email', type: 'email', label: L('ელფოსტა', 'Email') },
        { name: 'timetableUrl', type: 'url', label: L('განრიგის ბმული', 'Timetable link') },
        { name: 'ticketsUrl', type: 'url', label: L('ბილეთების ბმული', 'Tickets link') },
        { name: 'hotline', type: 'text', max: 20, label: L('ცხელი ხაზი', 'Hotline') },
        { name: 'hotlineHours', type: 'text', localized: true, max: 60, label: L('ცხელი ხაზის საათები', 'Hotline hours'), translationOptional: true },
        { name: 'ticketOfficeFloor', type: 'relation', relationTo: 'floors', label: L('სალაროს სართული', 'Ticket office floor'), help: L('დატოვეთ ცარიელი, თუ დადასტურებული არ არის.', 'Leave empty until confirmed.') },
        { name: 'platformAccessText', type: 'textarea', localized: true, max: 400, label: L('ბაქანზე გასვლა', 'Platform access') },
        { name: 'passengerInfo', type: 'textarea', localized: true, max: 400, label: L('მგზავრის ინფორმაცია', 'Passenger information') },
        { name: 'sourceNote', type: 'textarea', max: 1500, adminOnly: true, label: L('წყარო (შიდა)', 'Source note (internal)') },
        { name: 'reviewOn', type: 'date', adminOnly: true, label: L('გადახედვის თარიღი', 'Review on') },
      ] },
      { ...verification(), tab: 'verification' },
    ],
  },

  home: {
    slug: 'home', group: 'content', icon: 'home',
    label: L('მთავარი გვერდი', 'Home page'), roles: { write: ['owner', 'admin', 'editor'] },
    tabs: [
      { key: 'scenes', label: L('ხედები', 'Views') }, { key: 'history', label: L('ისტორია', 'History') },
      { key: 'shops', label: L('მაღაზიები', 'Shops') }, { key: 'gallery', label: L('გალერეა და მენიუ', 'Gallery and menu') },
      { key: 'credits', label: L('ფოტოების შესახებ', 'About the photos') },
    ],
    fields: [
      { name: 'centre', type: 'group', tab: 'scenes', label: L('ხედი 1 · ცენტრი', 'View 1 · The centre'), fields: [
        { name: 'kicker', type: 'text', localized: true, max: 40, translationOptional: true, label: L('ზედა წარწერა', 'Small line above') },
        { name: 'title', type: 'text', localized: true, required: true, max: 60, label: L('სათაური', 'Heading') },
        { name: 'text', type: 'textarea', localized: true, max: 220, label: L('ტექსტი', 'Text') },
        { name: 'action', type: 'text', localized: true, max: 40, label: L('ღილაკის წარწერა', 'Button label') },
        { name: 'next', type: 'text', localized: true, max: 40, label: L('ქვედა ღილაკი (შემდეგი ხედი)', 'Bottom button (next view)') },
        { name: 'image', type: 'media', label: L('ფოტო', 'Photo') },
        { name: 'foreground', type: 'media', label: L('წინა პლანი (ზედ დასადები ფენა)', 'Foreground layer'), help: L('მხოლოდ ამ კონკრეტულ ფოტოსთან მუშაობს. ფოტოს შეცვლისას ეს ველი დაცალეთ.', 'Fits this exact photo only. Clear it when you replace the photo.') },
        { name: 'imageLabel', type: 'text', localized: true, max: 60, translationOptional: true, label: L('ფოტოს ნიშანი', 'Photo label'), help: L('მოკლე ნიშანი ეკრანის კუთხეში, მაგალითად: 2021 · ვიდეოარქივი.', 'Short label in the corner of the screen, for example: 2021 · video archive.') },
      ] },
      { name: 'square', type: 'group', tab: 'scenes', label: L('ხედი 2 · მოედანი', 'View 2 · The square'), fields: [
        { name: 'kicker', type: 'text', localized: true, max: 40, translationOptional: true, label: L('ზედა წარწერა', 'Small line above') },
        { name: 'title', type: 'text', localized: true, required: true, max: 60, label: L('სათაური', 'Heading') },
        { name: 'text', type: 'textarea', localized: true, max: 220, label: L('ტექსტი', 'Text') },
        { name: 'action', type: 'text', localized: true, max: 40, label: L('ღილაკის წარწერა', 'Button label') },
        { name: 'next', type: 'text', localized: true, max: 40, label: L('ქვედა ღილაკი (შემდეგი ხედი)', 'Bottom button (next view)') },
        { name: 'image', type: 'media', label: L('ფოტო', 'Photo') },
        { name: 'imageLabel', type: 'text', localized: true, max: 60, translationOptional: true, label: L('ფოტოს ნიშანი', 'Photo label'), help: L('მოკლე ნიშანი ეკრანის კუთხეში, მაგალითად: 2021 · ვიდეოარქივი.', 'Short label in the corner of the screen, for example: 2021 · video archive.') },
      ] },
      { name: 'shops', type: 'group', tab: 'scenes', label: L('ხედი 3 · მაღაზიები', 'View 3 · Shops'), fields: [
        { name: 'kicker', type: 'text', localized: true, max: 40, translationOptional: true, label: L('ზედა წარწერა', 'Small line above') },
        { name: 'title', type: 'text', localized: true, required: true, max: 60, label: L('სათაური', 'Heading') },
        { name: 'text', type: 'textarea', localized: true, max: 220, label: L('ტექსტი', 'Text') },
        { name: 'action', type: 'text', localized: true, max: 40, label: L('ღილაკის წარწერა', 'Button label') },
        { name: 'next', type: 'text', localized: true, max: 40, label: L('ქვედა ღილაკი (შემდეგი ხედი)', 'Bottom button (next view)') },
        { name: 'image', type: 'media', label: L('ფოტო', 'Photo') },
        { name: 'imageLabel', type: 'text', localized: true, max: 60, translationOptional: true, label: L('ფოტოს ნიშანი', 'Photo label'), help: L('მოკლე ნიშანი ეკრანის კუთხეში, მაგალითად: 2021 · ვიდეოარქივი.', 'Short label in the corner of the screen, for example: 2021 · video archive.') },
      ] },
      { name: 'station', type: 'group', tab: 'scenes', label: L('ხედი 4 · სადგური', 'View 4 · The station'), fields: [
        { name: 'kicker', type: 'text', localized: true, max: 40, translationOptional: true, label: L('ზედა წარწერა', 'Small line above') },
        { name: 'title', type: 'text', localized: true, required: true, max: 60, label: L('სათაური', 'Heading') },
        { name: 'text', type: 'textarea', localized: true, max: 220, label: L('ტექსტი', 'Text') },
        { name: 'action', type: 'text', localized: true, max: 40, label: L('ღილაკის წარწერა', 'Button label') },
        { name: 'next', type: 'text', localized: true, max: 40, label: L('ქვედა ღილაკი (შემდეგი ხედი)', 'Bottom button (next view)') },
        { name: 'image', type: 'media', label: L('ფოტო', 'Photo') },
        { name: 'imageLabel', type: 'text', localized: true, max: 60, translationOptional: true, label: L('ფოტოს ნიშანი', 'Photo label'), help: L('მოკლე ნიშანი ეკრანის კუთხეში, მაგალითად: 2021 · ვიდეოარქივი.', 'Short label in the corner of the screen, for example: 2021 · video archive.') },
      ] },
      { name: 'history', type: 'group', tab: 'scenes', label: L('ხედი 5 · ისტორია', 'View 5 · History'), fields: [
        { name: 'kicker', type: 'text', localized: true, max: 40, translationOptional: true, label: L('ზედა წარწერა', 'Small line above') },
        { name: 'title', type: 'text', localized: true, required: true, max: 60, label: L('სათაური', 'Heading') },
        { name: 'text', type: 'textarea', localized: true, max: 220, label: L('ტექსტი', 'Text') },
        { name: 'action', type: 'text', localized: true, max: 40, label: L('ღილაკის წარწერა', 'Button label') },
        { name: 'next', type: 'text', localized: true, max: 40, label: L('ქვედა ღილაკი (შემდეგი ხედი)', 'Bottom button (next view)') },
        { name: 'image', type: 'media', label: L('ფოტო', 'Photo') },
        { name: 'imageLabel', type: 'text', localized: true, max: 60, translationOptional: true, label: L('ფოტოს ნიშანი', 'Photo label'), help: L('მოკლე ნიშანი ეკრანის კუთხეში, მაგალითად: 2021 · ვიდეოარქივი.', 'Short label in the corner of the screen, for example: 2021 · video archive.') },
      ] },
      { name: 'timeline', type: 'array', tab: 'history', label: L('წლები', 'Years'), itemLabel: 'year', maxItems: 8, fields: [
        { name: 'year', type: 'text', required: true, max: 12, label: L('წელი', 'Year') },
        { name: 'text', type: 'textarea', localized: true, required: true, max: 300, label: L('ტექსტი', 'Text') },
        { name: 'sourceNote', type: 'textarea', max: 600, adminOnly: true, label: L('წყარო (შიდა)', 'Source note (internal)') },
      ] },
      { name: 'categoryShortcuts', type: 'array', tab: 'shops', label: L('კატეგორიის მალსახმობები', 'Category shortcuts'), itemLabel: 'label', maxItems: 3, help: L('სამი ღილაკი მაღაზიების ხედში.', 'The three buttons in the shops view.'), fields: [
        { name: 'category', type: 'relation', relationTo: 'categories', required: true, label: L('კატეგორია', 'Category') },
        { name: 'label', type: 'text', localized: true, required: true, max: 24, label: L('წარწერა', 'Label') },
        { name: 'image', type: 'media', label: L('ფოტო', 'Photo') },
        { name: 'icon', type: 'select', default: 'bag', label: L('ხატულა', 'Icon'), options: [opt('shopwear', 'ტანსაცმელი', 'Clothing'), opt('tech', 'ტექნიკა', 'Electronics'), opt('books', 'წიგნები', 'Books'), opt('bag', 'ჩანთა', 'Bag'), opt('cup', 'ფინჯანი', 'Cup')] },
      ] },
      { name: 'centreMapFile', type: 'media', tab: 'shops', label: L('ცენტრის რუკა (ატვირთული სურათი)', 'Centre map (uploaded image)'), help: L('ატვირთეთ განახლებული რუკა. ბმული "ცენტრის რუკა" ყველა მაღაზიის ბარათზე ამ სურათს გახსნის.', 'Upload the current map. The "Centre map" link on every shop card then opens this image.') },
      { name: 'centreMapUrl', type: 'url', tab: 'shops', label: L('ცენტრის რუკის ბმული', 'Link to the centre map'), help: L('გამოიყენება, თუ სურათი ატვირთული არ არის. თუ ორივე ველი ცარიელია, ბმული ბარათზე არ ჩანს.', 'Used when no image is uploaded. With both fields empty, the card shows no map link.') },
      { name: 'galleryAlbum', type: 'relation', relationTo: 'galleries', tab: 'gallery', label: L('გალერეაში ნაჩვენები ალბომი', 'Album shown in the gallery'), help: L('ალბომი უნდა იყოს გამოქვეყნებული.', 'The album has to be published.') },
      { name: 'menuForm', type: 'select', default: MENU_FORM_DEFAULT, tab: 'gallery', label: L('მენიუს ფორმა', 'Form of the menu'), help: L('კოშკი: სადგურის შენობის იარუსები. გადახურვა: შესასვლელის ნეკნები. ხაზი: რკინიგზის ხაზი გაჩერებებით. პანელი: სია ეკრანის გვერდზე.', 'Tower: the storeys of the station building. Canopy: the ribs over the entrance. Line: a railway line with stops. Panel: a list at the side of the screen.'), options: MENU_FORMS.map((f) => opt(f.value, f.ka, f.en)) },
      { name: 'headerForm', type: 'select', default: HEADER_FORM_DEFAULT, tab: 'gallery', label: L('ზედა ზოლის ფორმა', 'Form of the top bar'), help: L('კარნიზი: სადგურის სახურავის განათებული კიდე, სადაც შუქი არჩეულ სექციამდე მიდის. ძველი ზოლი: landing 0.9-ის მენიუ.', 'Eaves: the lit edge of the station roof, where a light runs to the chosen section. The earlier bar: the menu of landing 0.9.'), options: HEADER_FORMS.map((f) => opt(f.value, f.ka, f.en)) },
      { name: 'sceneForm', type: 'select', default: SCENE_FORM_DEFAULT, tab: 'gallery', label: L('სქროლის ბლოკების ფორმა', 'Form of the blocks on scroll'), help: L('სართულები: ხედებს შორის შენობის სართული გადის, ბლოკები კი კოშკის იარუსებად, მაღაზიის ვიტრინებად, ბაქნის დაფად და წლების სვეტებად იწყობა. ძველი ბარათები: წინა ვერსია.', 'Storeys: a floor of the building passes between the views, and the blocks are put together as tiers of the tower, shop fronts, a platform board and pillars of years. The earlier cards: the previous version.'), options: SCENE_FORMS.map((f) => opt(f.value, f.ka, f.en)) },
      { name: 'menuImages', type: 'media', many: true, tab: 'gallery', label: L('მენიუს ფოტოები', 'Menu photos'), help: L('რიგით: მაღაზიები, რკინიგზა, გალერეა, კონტაქტი, ისტორია.', 'In this order: shops, railway, gallery, contact, history.') },
      { name: 'tourEnabled', type: 'boolean', default: true, tab: 'gallery', label: L('3D ტურის ღილაკი ჩანს', 'Show the 3D tour button'), help: L('3D ტური პირობითი მოდელია და არა შენობის რუკა.', 'The 3D tour is an illustrative model, not a map of the building.') },
      { name: 'tourVersion', type: 'select', default: TOUR_DEFAULT, tab: 'gallery', label: L('3D ტურის ვერსია', 'Version of the 3D tour'), help: L('სამივე პირობითი მოდელია. 1.0 და 0.13 აწყობილია კლიენტის 2026 წლის დეკემბრის რუკის მიხედვით, რომელიც თავად კლიენტის თქმით განახლებას საჭიროებს. 1.0 რეალისტურია: ნამდვილი მასალების ტექსტურები და დათვლილი განათება; 0.13 მისი წინა, მარტივი ვერსიაა; 0.9 არის პირველი პროტოტიპი.', 'All three are illustrative models. 1.0 and 0.13 follow the client map of December 2026, which the client says needs updating. 1.0 is the realistic one, with textures of real materials and computed light; 0.13 is the simpler version before it; 0.9 is the first prototype.'), options: TOURS.map((t) => opt(t.value, t.ka, t.en)) },
      { name: 'creditsIntro', type: 'textarea', localized: true, max: 400, tab: 'credits', label: L('შესავალი', 'Introduction') },
      { name: 'originalPhoto', type: 'media', tab: 'credits', label: L('ორიგინალი ფოტო (ბმული)', 'Original photo (link)') },
      { name: 'credits', type: 'array', tab: 'credits', label: L('წყაროები', 'Sources'), itemLabel: 'source', maxItems: 12, fields: [
        { name: 'source', type: 'text', localized: true, required: true, max: 240, label: L('წყარო', 'Source') },
        { name: 'license', type: 'text', localized: true, max: 200, label: L('ლიცენზია', 'Licence') },
      ] },
    ],
  },

  settings: {
    slug: 'settings', group: 'system', icon: 'gear',
    label: L('საიტის პარამეტრები', 'Site settings'), roles: { write: ['owner', 'admin'] },
    tabs: [{ key: 'main', label: L('ძირითადი', 'Main') }, { key: 'rules', label: L('წესები', 'Rules') }, { key: 'search', label: L('ძებნა', 'Search') }, { key: 'contact', label: L('ფორმა', 'Contact form') }],
    fields: [
      { name: 'siteName', type: 'text', localized: true, required: true, max: 80, tab: 'main', label: L('საიტის სახელი', 'Site name') },
      { name: 'tagline', type: 'text', localized: true, max: 160, tab: 'main', label: L('სლოგანი', 'Tagline') },
      { name: 'seoTitle', type: 'text', localized: true, max: 70, tab: 'main', label: L('ნაგულისხმევი SEO სათაური', 'Default SEO title') },
      { name: 'seoDescription', type: 'textarea', localized: true, max: 200, tab: 'main', label: L('ნაგულისხმევი SEO აღწერა', 'Default SEO description') },
      { name: 'showFloorLabels', type: 'boolean', default: false, tab: 'rules', label: L('სართულის ნიშნების ჩვენება', 'Show floor labels'), help: L('ჩართეთ მხოლოდ მას შემდეგ, რაც მფლობელი დაადასტურებს, რა წერია შენობის ნიშნებზე.', 'Switch on only after the owner confirms what the signs in the building say.') },
      { name: 'directoryComplete', type: 'boolean', default: false, tab: 'rules', label: L('კატალოგი სრულია', 'Directory is complete'), help: L('სანამ გამორთულია, ცარიელი ძებნა ამბობს, რომ სია ჯერ არასრულია.', 'While off, an empty search says the list is not complete yet.') },
      { name: 'directoryReviewedOn', type: 'date', tab: 'rules', label: L('მთელი სია გადახედილია', 'Whole list reviewed on') },
      { name: 'publishableBases', type: 'multiselect', options: BASES, default: ['owner', 'tenant', 'staff-visit'], tab: 'rules', label: L('გამოსაქვეყნებლად საკმარისი საფუძვლები', 'Bases sufficient for publishing') },
      { name: 'showUnverifiedHours', type: 'boolean', default: true, tab: 'rules', label: L('დაუდასტურებელი საათების ჩვენება', 'Show hours that are not yet confirmed'), help: L('ჩართვისას საათები საიტზე ჩანს, მაგრამ საძიებო სისტემებს სტრუქტურირებული მონაცემით არ გადაეცემა, სანამ არ დადასტურდება.', 'When on, the hours appear on the site but are not handed to search engines as structured data until confirmed.') },
      { name: 'verificationStaleMonths', type: 'number', default: 6, min: 1, max: 60, tab: 'rules', label: L('დადასტურება ძველდება (თვე)', 'Verification goes stale after (months)') },
      { name: 'newsFreshnessDays', type: 'number', default: 90, min: 1, max: 730, tab: 'rules', label: L('სიახლე მიმდინარეა (დღე)', 'News stays current for (days)') },
      { name: 'siteNoticeMaxDays', type: 'number', default: 30, min: 1, max: 365, tab: 'rules', label: L('საიტის ზოლის მაქსიმალური ვადა (დღე)', 'Longest run of a site-wide bar (days)') },
      { name: 'editorCanPublish', type: 'boolean', default: true, tab: 'rules', label: L('Editor თავად აქვეყნებს', 'Editors may publish') },
      { name: 'translatorCanPublish', type: 'boolean', default: false, tab: 'rules', label: L('Translator თავად აქვეყნებს', 'Translators may publish') },
      { name: 'searchShortcuts', type: 'array', tab: 'search', label: L('ძებნის მალსახმობები', 'Search shortcuts'), itemLabel: 'text', maxItems: 12, help: L('როცა ვიზიტორი ამ სიტყვებს ეძებს, კატალოგის ნაცვლად ჩანს სტრიქონი, რომელიც სწორ განყოფილებაში გზავნის.', 'When a visitor searches for these words, a line points them to the right section instead of an empty directory.'), fields: [
        { name: 'words', type: 'text', localized: true, required: true, max: 300, label: L('სიტყვები (მძიმით)', 'Words (comma-separated)') },
        { name: 'target', type: 'select', required: true, default: 'station', label: L('სად გზავნის', 'Sends to'), options: [opt('station', 'სადგური', 'Station'), opt('getting-here', 'როგორ მოვიდეთ', 'Getting here'), opt('hours', 'საათები', 'Hours'), opt('contact', 'კონტაქტი', 'Contact')] },
        { name: 'text', type: 'text', localized: true, required: true, max: 160, label: L('სტრიქონი ვიზიტორისთვის', 'Line shown to the visitor') },
      ] },
      { name: 'contactTopics', type: 'array', tab: 'contact', label: L('ფორმის თემები', 'Form topics'), itemLabel: 'label', fields: [
        { name: 'key', type: 'text', required: true, max: 40, pattern: '^[a-z0-9-]+$', label: L('გასაღები', 'Key') },
        { name: 'label', type: 'text', localized: true, required: true, max: 80, label: L('წარწერა', 'Label') },
        { name: 'recipient', type: 'email', adminOnly: true, label: L('მიმღები ელფოსტა', 'Recipient email') },
      ] },
    ],
  },

  navigation: {
    slug: 'navigation', group: 'structure', icon: 'menu',
    label: L('მენიუ', 'Navigation'), roles: { write: ['owner', 'admin', 'editor'] },
    siteNote: L('საიტის ამჟამინდელ დიზაინში მენიუს პუნქტები ფიქსირებულია (მაღაზიები, რკინიგზა, გალერეა, კონტაქტი). მათი წარწერები იცვლება განყოფილებაში „საიტის წარწერები“; ეს სია საიტზე ჯერ არ გამოიყენება.', 'In the current site design the menu items are fixed (Shops, Railway, Gallery, Contact). Their labels are edited under "Site wording"; this list is not used on the site yet.'),
    tabs: [{ key: 'header', label: L('ზედა მენიუ', 'Header') }, { key: 'footer', label: L('ქვედა მენიუ', 'Footer') }],
    fields: [
      { name: 'header', type: 'array', tab: 'header', label: L('ზედა მენიუ', 'Header menu'), itemLabel: 'label', maxItems: 8, fields: [
        { name: 'label', type: 'text', localized: true, required: true, max: 40, label: L('წარწერა', 'Label') },
        { name: 'href', type: 'url', allowRelative: true, required: true, label: L('ბმული', 'Link') },
        { name: 'children', type: 'array', label: L('ქვემენიუ', 'Sub-items'), itemLabel: 'label', maxItems: 10, fields: [
          { name: 'label', type: 'text', localized: true, required: true, max: 40, label: L('წარწერა', 'Label') },
          { name: 'href', type: 'url', allowRelative: true, required: true, label: L('ბმული', 'Link') },
        ] },
      ] },
      { name: 'footer', type: 'array', tab: 'footer', label: L('ქვედა მენიუს სვეტები', 'Footer columns'), itemLabel: 'title', maxItems: 5, fields: [
        { name: 'title', type: 'text', localized: true, required: true, max: 40, label: L('სათაური', 'Title') },
        { name: 'links', type: 'array', label: L('ბმულები', 'Links'), itemLabel: 'label', maxItems: 10, fields: [
          { name: 'label', type: 'text', localized: true, required: true, max: 40, label: L('წარწერა', 'Label') },
          { name: 'href', type: 'url', allowRelative: true, required: true, label: L('ბმული', 'Link') },
        ] },
      ] },
    ],
  },
};

export const sidebar = [
  { key: 'content', label: L('კონტენტი', 'Content') },
  { key: 'directory', label: L('კატალოგი', 'Directory') },
  { key: 'media', label: L('მედია', 'Media') },
  { key: 'structure', label: L('სტრუქტურა', 'Structure') },
  { key: 'system', label: L('სისტემა', 'System') },
];

// Public URL of a record, per language. The visual session owns the pages; this is the agreed pattern.
export const routes = {
  home: (l) => `/${l}`,
  directory: (l) => `/${l}/shops`,
  category: (l, slug) => `/${l}/shops/category/${slug}`,
  tenants: (l, slug) => `/${l}/shops/${slug}`,
  posts: (l, slug) => `/${l}/news/${slug}`,
  news: (l) => `/${l}/news`,
  galleries: (l, slug) => `/${l}/gallery/${slug}`,
  gallery: (l) => `/${l}/gallery`,
  pages: (l, slug) => `/${l}/${slug}`,
  hours: (l) => `/${l}/hours`,
  gettingHere: (l) => `/${l}/getting-here`,
  station: (l) => `/${l}/station`,
  contact: (l) => `/${l}/contact`,
};
