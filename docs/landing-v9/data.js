/*
 * თბილისი ცენტრალი · landing preview 0.8 · შინაარსის ერთადერთი წყარო
 *
 * verified:false ნიშნავს, რომ მნიშვნელობა მფლობელს არ დაუდასტურებია.
 * evidence: "site-2021"      ძველი საიტის 2021 წლის დეკემბრის სია
 *           "external-2026"  2026 წელს ნანახი გარე წყარო (ბრენდის საკუთარი საიტი ან დათარიღებული ცნობარი)
 * სართულები მონაცემებში რჩება, მაგრამ გვერდზე არ იბეჭდება (showFloorLabels:false): წყაროები ერთმანეთს არ ემთხვევა.
 * ფოტოები იკითხება ../landing/assets/-დან (preview 0.1-ის საქაღალდე), რომ ფაილები არ გაორმაგდეს.
 */
(function () {
  var A = "../landing/assets/";
  var G = A + "site-gallery/";

  window.TC = {
    meta: { version: "0.8", builtOn: "2026-12-19", showFloorLabels: false, defaultTenant: "zoommer" },

    venue: {
      name: "თბილისი ცენტრალი",
      address: "სადგურის მოედანი 2, 0112 თბილისი",
      phone: { number: "+995322350310", display: "+995 32 2 35 03 10" },
      email: "info@tbilisicentral.ge",
      facebookUrl: "https://www.facebook.com/TbilisiCentral/",
      railway: { timetableUrl: "https://gr.com.ge/ka/schedule", ticketsUrl: "https://gr.com.ge", hotline: "1331" }
    },

    hours: { verified: false, evidence: "external-2026", open: "10:00", close: "22:00" },

    categories: [
      { slug: "clothing-accessories", name: "ტანსაცმელი და აქსესუარები", short: "ტანსაცმელი" },
      { slug: "electronics-appliances", name: "ელექტრონიკა და ტექნიკა", short: "ელექტრონიკა" },
      { slug: "home-everyday", name: "სახლი და ყოველდღიური ნივთები", short: "სახლი" },
      { slug: "books-stationery", name: "წიგნები და საკანცელარიო", short: "წიგნები", keywords: ["წიგნი", "წიგნის მაღაზია"] }, // keywords: საძიებო სიტყვები, გვერდზე არ იბეჭდება
      { slug: "jewellery", name: "ძვირფასეულობა", short: "ძვირფასეულობა" },
      { slug: "food", name: "კვება", short: "კვება" },
      { slug: "services", name: "სერვისები", short: "სერვისები" },
      { slug: "hotel", name: "სასტუმრო", short: "სასტუმრო", keywords: ["hotel", "ოთახი"] }
    ],

    /* საცდელი სია, სრული არ არის: დირექტორის 2026 წლის განცხადებით ცენტრში დაახლოებით 80 ობიექტია.
       hours: მხოლოდ იქ, სადაც ბრენდის საკუთარი ან დათარიღებული წყარო არსებობს; დანარჩენზე ბარათი აჩვენებს "დასაზუსტებელია". */
    tenants: [
      { slug: "zoommer", displayName: "Zoommer", aliases: ["ზუმერი", "zoomer"], category: "electronics-appliances", floors: ["f3"], photo: "zoommer", hours: "ყოველდღე 10:00-20:00", verified: false, evidence: "external-2026", source: "zoommer.ge/branches" },
      { slug: "elit-electronics", displayName: "Elit Electronics", aliases: ["ელიტ ელექტრონიქსი", "ელიტი", "elite electronics"], category: "electronics-appliances", floors: ["f0"], photo: "elit", hours: "ყოველდღე 10:00-21:00", verified: false, evidence: "external-2026", source: "ee.ge/branches (წაკითხულია 2026-12-19)" },
      { slug: "kontakt-home", displayName: "Kontakt Home", aliases: ["kontakt", "კონტაქტ ჰოუმი", "კონტაქტი"], category: "electronics-appliances", floors: ["f1"], hours: "10:00-21:00", verified: false, evidence: "external-2026", source: "kontakt.ge/shops" },
      { slug: "alta", displayName: "Alta", aliases: ["ალტა", "altaokay"], category: "electronics-appliances", floors: ["f1"], photo: "alta", hours: "10:00-21:00", verified: false, evidence: "external-2026", source: "madloba.info, განახლდა 2026-09-24" },
      { slug: "metromart", displayName: "Metromart", aliases: ["metro mart", "მეტრო მარტი", "მეტრომარტი"], category: "electronics-appliances", floors: ["f1"], photo: "metromart", hours: "10:00-20:00", verified: false, evidence: "external-2026", source: "metromart.ge/shops" },
      { slug: "megatechnica", displayName: "Megatechnica", aliases: ["megatechnic", "მეგატექნიკა"], category: "electronics-appliances", floors: ["f3"], hours: "ყოველდღე 10:00-20:00", verified: false, evidence: "external-2026", source: "megatechnica.ge/ka/shops (წაკითხულია 2026-12-19)" },
      { slug: "biblusi", displayName: "Biblusi", aliases: ["biblus", "ბიბლუსი"], category: "books-stationery", floors: ["f3"], photo: "biblus", hours: "10:00-19:00", verified: false, evidence: "external-2026", source: "biblusi.ge/contact" },
      { slug: "terranova", displayName: "Terranova", aliases: ["ტერანოვა"], category: "clothing-accessories", floors: ["f2"], photo: "terranova", verified: false, evidence: "external-2026", source: "gtex.ge/contact" },
      { slug: "gold-market", displayName: "ოქროს ბირჟა", aliases: ["gold market", "ოქროს ბაზარი"], category: "jewellery", floors: ["f0"], verified: false, evidence: "external-2026", source: "მომხმარებლის შეფასება, 2026 წლის ივლისი" },
      { slug: "hotel-tbilisi-central", displayName: "Hotel Tbilisi Central by Mgzavrebi", aliases: ["სასტუმრო თბილისი ცენტრალი", "მგზავრები", "hotel"], category: "hotel", floors: ["f5", "f6"], verified: false, evidence: "external-2026", source: "მოქმედი ჯავშნის გვერდები" },

      { slug: "ceyo", displayName: "Ceyo", aliases: ["სეიო"], category: "clothing-accessories", floors: ["f1"], photo: "ceyo", verified: false, evidence: "site-2021" },
      { slug: "madame-coco", displayName: "Madame Coco", aliases: ["მადამ კოკო"], category: "home-everyday", floors: ["f1"], verified: false, evidence: "site-2021" },
      { slug: "tbc-bank", displayName: "TBC Bank", aliases: ["თიბისი ბანკი", "თიბისი"], category: "services", floors: ["f1"], photo: "tbc", verified: false, evidence: "site-2021" },
      { slug: "beko", displayName: "Beko", aliases: ["ბეკო"], category: "electronics-appliances", floors: ["f1"], verified: false, evidence: "site-2021" },
      { slug: "penti", displayName: "Penti", aliases: ["პენტი"], category: "clothing-accessories", floors: ["f2"], verified: false, evidence: "site-2021", doubt: true },
      { slug: "flo", displayName: "Flo", aliases: ["ფლო"], category: "clothing-accessories", floors: ["f2", "f3"], photo: "atriumFlo", verified: false, evidence: "site-2021" },
      { slug: "lotus", displayName: "Lotus", aliases: ["ლოტუსი"], category: "services", floors: ["f2"], verified: false, evidence: "site-2021" },
      { slug: "lc-waikiki", displayName: "LC Waikiki", aliases: ["ელ სი ვაიკიკი", "lcw"], category: "clothing-accessories", floors: ["f2"], photo: "lcw", verified: false, evidence: "site-2021" },
      { slug: "vestel", displayName: "Vestel", aliases: ["ვესტელი"], category: "electronics-appliances", floors: ["f3"], verified: false, evidence: "site-2021", doubt: true },
      { slug: "manamo", displayName: "Manamo", aliases: ["მანამო"], category: "home-everyday", floors: ["f3"], verified: false, evidence: "site-2021" },
      { slug: "mumuso", displayName: "Mumuso", aliases: ["მუმუსო", "მამუსო"], category: "home-everyday", floors: ["f3"], verified: false, evidence: "site-2021" },
      { slug: "central-food-station", displayName: "Central Food Station", aliases: ["კვების სადგური", "ფუდკორტი", "კაფე"], category: "food", floors: ["f4"], photo: "foodcourt", verified: false, evidence: "site-2021" }
    ],

    /* სცენა: სამი ნამდვილი კადრი. ახალი გადაღების მოსვლისას იცვლება მხოლოდ ეს ბლოკი.
       focus/span/entrance: წილები კადრის სიგანე-სიმაღლიდან (კოშკის ცენტრი, კოშკის ქვედა ფილის სიგანე, შესასვლელის მხარე). */
    film: {
      wide:   { src: A + "commons/exterior-2010-2400.jpg", w: 2400, h: 1800, focus: { x: 0.298, y: 0.436 }, span: 0.409, bottom: 0.835, alignX: 0.22,
                credit: "ფოტო: 2010 წელი · Manfred Rackelhuhn, Wikimedia Commons, საჯარო დომენი" },
      facade: { src: A + "site-video/facade-2021-8.04.jpg", w: 1920, h: 1080, focus: { x: 0.533, y: 0.52 }, span: 0.78, entrance: { x: 0.5, y: 0.95 }, alignY: 0.5,
                credit: "კადრი: თბილისი ცენტრალის 2021 წლის ვიდეო" },
      inside: { src: "../landing-v2/assets/inside-atrium-1948.jpg", w: 1948, h: 1324,
                credit: "ფოტო: ცენტრის არქივი, 2017 წელი ან უფრო ადრე" }
    },

    photos: {
      atriumFlo:     { src: G + "594be76c421aa90d987adff0.jpg", w: 974, h: 650, alt: "ატრიუმი მინის ჭერით და დიდი ფანჯრებით" },
      hall:          { src: G + "594be76b421aa90d987adfb4.jpg", w: 974, h: 694, alt: "ფართო დარბაზი მრგვალი ჭერით, სკამებით და ტაბლოებით" },
      escalatorsLcw: { src: G + "594be76b421aa90d987adfa5.jpg", w: 974, h: 650, alt: "ესკალატორები და მაღაზიების ვიტრინები ორ დონეზე" },
      escalatorsRed: { src: G + "594be76b421aa90d987adfb9.jpg", w: 974, h: 650, alt: "წითელი ესკალატორები ვიზიტორებით" },
      foodcourt:     { src: G + "594be76c421aa90d987adfdc.jpg", w: 974, h: 650, alt: "კვების სივრცე მინის ჭერის ქვეშ, ყვითელი და მწვანე სკამებით" },
      foodcourtWide: { src: G + "594be76e421aa90d987ae031.jpg", w: 974, h: 650, alt: "კვების სივრცის ფართო ხედი" },
      foodcourt2:    { src: G + "594be76d421aa90d987ae00e.jpg", w: 974, h: 650, alt: "მაგიდები კვების სივრცეში" },
      stairsDown:    { src: G + "594be76e421aa90d987ae03b.jpg", w: 974, h: 705, alt: "ხედი კიბიდან ქვედა სართულზე" },
      escalators2:   { src: G + "594be771421aa90d987ae0bd.jpg", w: 974, h: 650, alt: "ესკალატორი და კიბე ატრიუმში" },
      elit:          { src: G + "594be76c421aa90d987adfeb.jpg", w: 974, h: 677, alt: "მაღაზია Elit Electronics · ვიტრინა" },
      lcw:           { src: G + "594be76f421aa90d987ae07c.jpg", w: 974, h: 635, alt: "მაღაზია LC Waikiki · შესასვლელი" },
      terranova:     { src: G + "594be770421aa90d987ae090.jpg", w: 974, h: 809, alt: "მაღაზია Terranova · ვიტრინა" },
      tbc:           { src: G + "594be76c421aa90d987adfe1.jpg", w: 974, h: 618, alt: "TBC Bank-ის ფილიალი" },
      zoommer:       { src: G + "594be76e421aa90d987ae04f.jpg", w: 974, h: 722, alt: "მაღაზია Zoommer · ვიტრინა" },
      alta:          { src: G + "594be76e421aa90d987ae05e.jpg", w: 974, h: 691, alt: "მაღაზია Alta · შესასვლელი" },
      biblus:        { src: G + "594be771421aa90d987ae0d6.jpg", w: 974, h: 651, alt: "წიგნის მაღაზია Biblusi" },
      ceyo:          { src: G + "594be76e421aa90d987ae02c.jpg", w: 974, h: 655, alt: "Ceyo-ს ვიტრინა" },
      metromart:     { src: G + "594be76c421aa90d987adfd7.jpg", w: 974, h: 596, alt: "Metromart-ის შესასვლელი" }
    },

    /* გალერეის სამი სვეტი (ფოტოს გასაღებები). სვეტები სქროლზე სხვადასხვა სიჩქარით მოძრაობს. */
    gallery: [
      ["atriumFlo", "foodcourt", "stairsDown", "lcw"],
      ["escalatorsLcw", "foodcourtWide", "escalators2", "zoommer"],
      ["escalatorsRed", "elit", "foodcourt2", "terranova"]
    ],

    credits: [
      { what: "ფართო ხედი შენობაზე (პირველი კადრი)", source: "Wikimedia Commons: File:Tbilisi railway station june 2010.jpg, ავტორი Manfred Rackelhuhn, 2010", license: "საჯარო დომენი (Public domain)" },
      { what: "ფასადი ანათებული წარწერით (მეორე კადრი)", source: "თბილისი ცენტრალის სარეკლამო ვიდეო, tbilisicentral.ge, 2021", license: "მფლობელის მასალა: უფლებები დასადასტურებელია" },
      { what: "ინტერიერის ფოტოები (ატრიუმი, გალერეა, მაღაზიების ბარათები, სადგურის დარბაზი)", source: "tbilisicentral.ge/gallery, ატვირთული 2017 წლის ივნისში", license: "მფლობელის მასალა: ავტორი და უფლებები დასადასტურებელია" },
      { what: "ლოგო", source: "tbilisicentral.ge", license: "მფლობელის სავაჭრო ნიშანი" }
    ]
  };
})();
