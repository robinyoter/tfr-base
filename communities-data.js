/* Communities data: the site's default list. Edits made in the page's editor are kept in the browser;
 use Export in the editor to get an updated copy of this file. */
window.HFC_DATA = [
  { id: "jewish", name: "Jewish", desc: "Haredi (ultra-Orthodox)", range: "6.1–6.5", members: [
    { id: "haredi", name: "Haredi Jews · Ashkenazi", region: "Israel, US, UK & Canada", note: "Ashkenazi only · estimate", noteMark: "‡", people: 1940000, tfr: "6.1–6.5", src: "Israel, 2022–24" },
  ]},
  { id: "anabaptist", name: "Anabaptist", desc: "Plain churches", range: "3–8", members: [
    { id: "menno", name: "Mennonites", region: "Latin America, North America & Germany", range: "3–8", kids: [
      { id: "mennonites", name: "Latin American Mennonites", region: "Old Colony & related · 4 countries", people: 311440, tfr: "≈6", src: "Old Colony, Bolivia" },
      { id: "menno-de", name: "Russian-German Mennonites", region: "Germany · Mennonite Brethren & church Mennonites", people: 120000, tfr: "≈3–3.5", mark: "◊", src: "2022 census, towns" },
      { id: "consmenn", name: "Conservative Mennonites", region: "US · Eastern PA, Nationwide, Pilgrim, BMA & others", people: 57722, tfr: "≈3.5–4.5", mark: "#", src: "indirect, 2020 census",
        parts: [ { name: "Eastern Pennsylvania Mennonites", region: "part of Conservative Mennonites", people: 11193, tfr: "≈4–5", mark: "#", src: "40% unbaptized" } ] },
      { id: "oom", name: "Old Order Mennonites", region: "US & Canada · horse-and-buggy", people: 44055, tfr: "≈6–8", src: "8.3 in 1996" },
      { id: "beachy", name: "Beachy & Amish Mennonites", region: "US", people: 32107, tfr: "≈3.5–4.5", mark: "#", src: "no direct data" },
      { id: "holdeman", name: "Holdeman Mennonites", region: "Church of God in Christ, Mennonite · US", people: 25897, tfr: "≈4", mark: "#", src: "38% unbaptized" },
      { id: "weaverland", name: "Weaverland Mennonites", region: "Old Order, car-driving · US", people: 18573, tfr: "≈5", mark: "#", src: "50% unbaptized" },
    ]},
    { id: "amish", name: "Amish", region: "North America", people: 421200, tfr: "≈6.1", src: "US, 2025 study" },
    { id: "hutterites", name: "Hutterites", region: "US & Canada", people: 58392, tfr: "3.5–4", src: "early 2010s" },
    { id: "oldbrethren", name: "Old German Baptist Brethren", region: "incl. Dunkard, Old & River Brethren · US", people: 14880, tfr: "≈3.5–4", mark: "#", src: "45% unbaptized" },
    { id: "bruderhof", name: "Bruderhof", region: "Worldwide", people: 3000, tfr: "3+", mark: "†", src: "communal settlements" },
  ]},
  { id: "orthodox", name: "Eastern Orthodox", desc: "Old Rite", range: "≈4", members: [
    { id: "oldbelievers", name: "Old Believers", region: "Russia", people: 400000, tfr: "≈4", mark: "*", src: "community norm, 2022" },
  ]},
  { id: "evangelical", name: "Evangelical", desc: "Baptist, Pentecostal & Brethren", range: "3–4+", members: [
    { id: "pente", name: "Pentecostals", region: "US, Ukraine, Russia & Belarus", range: "3.4–4", kids: [
      { id: "pentecostals-us", name: "Slavic Pentecostals", region: "US · ex-Soviet refugees & their children", people: 500000, tfr: "≈3.5–4", mark: "§", src: "census child ratio" },
      { id: "pentecostals", name: "Ukrainian Pentecostals", region: "Ukraine", people: 150000, tfr: "≈3.5", mark: "§", src: "author’s estimate",
        parts: [ { name: "“Ukrainian Amish”", region: "Western Ukraine · part of Ukrainian Pentecostals", people: 4500, tfr: "8+", mark: "†", src: "village reports" } ] },
      { id: "pentecostals-ru", name: "Russian Pentecostals", region: "Russia · unregistered brotherhood", people: 90000, tfr: "≈3.5", mark: "§", src: "by analogy" },
      { id: "pentecostals-by", name: "Belarusian Pentecostals", region: "Belarus · registered & unregistered", people: 78000, tfr: "≈3.4", src: "weighted average" },
    ]},
    { id: "bapt", name: "Baptists", region: "Germany & former USSR", range: "3–4+", kids: [
      { id: "baptists-de", name: "Russian-German Baptists", region: "Germany · Evangelical Christians-Baptists", people: 180000, tfr: "≈3–3.5", mark: "◊", src: "2022 census, towns" },
      { id: "baptists", name: "Dissident Baptists", region: "Former USSR · ICC ECB", people: 155000, tfr: "4+", mark: "†", src: "39% under 18" },
    ]},
    { id: "brethren", name: "Plymouth Brethren", region: "PBCC · worldwide", people: 55000, tfr: "3.5–4", mark: "†", src: "NZ census, age structure" },
    { id: "bcc", name: "Brunstad Christian Church", region: "Smith’s Friends · Norway & 50+ countries", people: 25000, tfr: "≈3–3.5", mark: "△", src: "age structure, 2020" },
  ]},
  { id: "reformed", name: "Reformed (Calvinist)", desc: "Orthodox Reformed", range: "≈3", members: [
    { id: "dutchreformed", name: "Dutch orthodox Reformed", region: "Netherlands · Bible Belt", people: 230000, tfr: "≈3", mark: "‖", src: "indirect, CBS 2024" },
  ]},
  { id: "catholic", name: "Catholic", desc: "Traditionalist & lay movements", range: "3.5–6+", members: [
    { id: "catholics", name: "Traditional Catholics", region: "SSPX & Latin Mass · Europe", people: 200000, tfr: "≈4", mark: "†", src: "TLM surveys" },
    { id: "ncw", name: "Neocatechumenal Way", region: "Rome, Italy", people: 20000, tfr: "3.5–4.2", mark: "†", src: "missionary families" },
    { id: "lafamille", name: "La Famille", region: "Paris, France · Jansenist origin", people: 4000, tfr: "6+", mark: "†", src: "endogamous community" },
  ]},
  { id: "lutheran", name: "Lutheran", desc: "Pietist revival", range: "4–6", members: [
    { id: "laestadians", name: "Conservative Laestadians", region: "Finland", people: 120000, tfr: "≈5", src: "recent reports" },
    { id: "laestadians-us", name: "Laestadians", region: "US & Canada · Old Apostolic, LLC & First Apostolic", people: 30000, tfr: "4–6", mark: "°", src: "census child share" },
  ]},
  { id: "lds", name: "Latter Day Saint", desc: "Fundamentalist", range: "5+", members: [
    { id: "mormonfund", name: "Mormon fundamentalists", region: "AUB, Centennial Park & Kingstons · US", people: 12000, tfr: "5+", mark: "¶", src: "census age data" },
  ]},
];
