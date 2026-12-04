// Continents and country groups, built by summing member countries from data.js.
// Population by age and sex and net migration are summed; fertility is averaged weighted by
// women aged 15–49, life expectancy weighted by the population of each sex.
(function (root) {
  'use strict';
  const D = root.POP_DATA;
  const L = (s) => s.trim().split(/\s+/);

  const GROUPS = [
    // Continents (UN-style; Russia and Cyprus counted in Europe, Caucasus and Turkey in Asia)
    { id: 'C-AF', kind: 'continent', ru: 'Africa', members: L(`
      AGO BDI BEN BFA BWA CAF CIV CMR COD COG COM CPV ERI ETH GAB GHA GIN GMB GNB GNQ KEN LBR LSO MDG
      MLI MOZ MRT MUS MWI NAM NER NGA RWA SDN SEN SLE SOM SSD STP SWZ SYC TCD TGO TZA UGA ZAF ZMB ZWE
      DZA EGY LBY MAR TUN DJI`) },
    { id: 'C-AS', kind: 'continent', ru: 'Asia', members: L(`
      BRN CHN HKG IDN JPN KHM KOR LAO MAC MMR MNG MYS PHL PRK SGP THA TLS VNM
      BGD BTN IND LKA MDV NPL
      AFG ARE BHR IRN IRQ ISR JOR KWT LBN OMN PAK PSE QAT SAU SYR YEM
      ARM AZE GEO KAZ KGZ TJK TKM TUR UZB`) },
    { id: 'C-EU', kind: 'continent', ru: 'Europe', members: L(`
      ALB AND AUT BEL BGR BIH BLR CHE CHI CYP CZE DEU DNK ESP EST FIN FRA FRO GBR GIB GRC HRV HUN IMN
      IRL ISL ITA LIE LTU LUX LVA MCO MDA MKD MLT MNE NLD NOR POL PRT ROU RUS SMR SRB SVK SVN SWE UKR XKX`) },
    { id: 'C-NA', kind: 'continent', ru: 'North America', members: L(`
      USA CAN MEX BMU GRL
      ABW ATG BHS BLZ BRB CRI CUB CUW CYM DMA DOM GRD GTM HND HTI JAM KNA LCA MAF NIC PAN PRI SLV SXM
      TCA TTO VCT VGB VIR`) },
    { id: 'C-SA', kind: 'continent', ru: 'South America', members: L(`ARG BOL BRA CHL COL ECU GUY PER PRY SUR URY VEN`) },
    { id: 'C-OC', kind: 'continent', ru: 'Oceania', members: L(`
      AUS NZL PNG FJI SLB VUT NCL PYF WSM TON KIR FSM MHL PLW NRU TUV GUM MNP ASM`) },

    // Country groups
    { id: 'G-EU', kind: 'group', ru: 'European Union', members: L(`
      AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE`) },
    { id: 'G-LA', kind: 'group', ru: 'Latin America and the Caribbean', members: L(`
      ARG BOL BRA CHL COL ECU GUY PER PRY SUR URY VEN MEX BLZ CRI GTM HND NIC PAN SLV
      ABW ATG BHS BRB CUB CUW CYM DMA DOM GRD HTI JAM KNA LCA MAF PRI SXM TCA TTO VCT VGB VIR`) },
    { id: 'G-ASEAN', kind: 'group', ru: 'ASEAN', members: L(`BRN KHM IDN LAO MYS MMR PHL SGP THA VNM TLS`) },
    { id: 'G-ME', kind: 'group', ru: 'Middle East', members: L(`
      ARE BHR EGY IRN IRQ ISR JOR KWT LBN OMN PSE QAT SAU SYR TUR YEM`) },
    { id: 'G-EA', kind: 'group', ru: 'East Asia', members: L(`CHN HKG MAC JPN KOR PRK MNG`),
      note: 'Taiwan is not in the source data' },
    { id: 'G-SA', kind: 'group', ru: 'South Asia', members: L(`IND PAK BGD AFG NPL LKA BTN MDV`) },
    { id: 'G-SSA', kind: 'group', ru: 'Sub-Saharan Africa', members: L(`
      AGO BDI BEN BFA BWA CAF CIV CMR COD COG COM CPV ERI ETH GAB GHA GIN GMB GNB GNQ KEN LBR LSO MDG
      MLI MOZ MRT MUS MWI NAM NER NGA RWA SDN SEN SLE SOM SSD STP SWZ SYC TCD TGO TZA UGA ZAF ZMB ZWE`) },
    { id: 'G-USSR', kind: 'group', ru: 'Former USSR', members: L(`RUS UKR BLR MDA EST LVA LTU ARM AZE GEO KAZ KGZ TJK TKM UZB`) },
  ];

  const byIso = Object.fromEntries(D.countries.map((c) => [c.iso3, c]));
  const out = [];
  for (const g of GROUPS) {
    const cs = g.members.map((k) => byIso[k]).filter(Boolean);
    if (!cs.length) continue;
    const m = new Array(17).fill(0), f = new Array(17).fill(0);
    let wT = 0, tfr = 0, pm = 0, pf = 0, e0m = 0, e0f = 0, mig = 0;
    for (const c of cs) {
      for (let i = 0; i < 17; i++) { m[i] += c.m[i]; f[i] += c.f[i]; }
      let w = 0; for (let i = 3; i <= 9; i++) w += c.f[i];      // women 15–49
      wT += w; tfr += c.tfr * w;
      const sm = c.m.reduce((a, b) => a + b, 0), sf = c.f.reduce((a, b) => a + b, 0);
      pm += sm; pf += sf; e0m += c.e0m * sm; e0f += c.e0f * sf;
      mig += c.mig || 0;
    }
    out.push({
      iso3: g.id, iso2: '', name: g.ru, ru: g.ru, kind: g.kind, note: g.note || '',
      members: cs.map((c) => c.iso3),
      m, f, tfr: tfr / wT, e0m: e0m / pm, e0f: e0f / pf, mig,
    });
  }
  D.countries.push(...out);
  root.POP_GROUPS = GROUPS;
})(typeof window !== 'undefined' ? window : globalThis);
