(()=>{'use strict';
/* TFR Atlas: world map of fertility 1950–2100 (UN WPP 2024), country panel with charts and a tunable projection,
   optional regions inside countries (data/sub/<ISO3>.json). */
const $=id=>document.getElementById(id);
const Y0=1950,Y1=2100,NOW=2026,BASE=2024;
const S={year:NOW,loc:null,region:null,county:null,view:'map',scn:false,tfrT:null,tfrY:2050,mig:1,pyrMode:'n',pyrCmp:'un'};
let SUM,TOPO,SUBIDX={},TJIDX={},features=[],byId={},locCache={},subCache={},playing=null;
const fmtPop=k=>k==null?'–':k>=1e6?(k/1e6).toFixed(2)+' bn':k>=1e3?(k/1e3).toFixed(k>=1e4?0:1)+' m':Math.round(k)+' k';
const fmt2=v=>v==null?'–':v.toFixed(2);
const color=d3.scaleDiverging(t=>d3.interpolateRdYlBu(t)).domain([0.8,2.1,6]).clamp(true);

/* ---------- state <-> hash ---------- */
function readHash(){
  const p=new URLSearchParams(location.hash.slice(1));
  S.year=Math.max(Y0,Math.min(Y1,+p.get('yr')||NOW));
  S.loc=p.get('loc')||null;S.region=p.get('reg')||null;S.county=p.get('cty')||null;
  S.view=['map','table','about'].includes(p.get('view'))?p.get('view'):'map';
  S.scn=p.get('scn')==='1';S.tfrT=p.has('tfr')?+p.get('tfr'):null;S.tfrY=+p.get('ty')||2050;S.mig=p.has('mig')?+p.get('mig'):1;
}
function writeHash(){
  const p=new URLSearchParams();if(S.loc)p.set('loc',S.loc);if(S.region)p.set('reg',S.region);if(S.county)p.set('cty',S.county);p.set('yr',S.year);
  if(S.view!=='map')p.set('view',S.view);
  if(S.scn){p.set('scn','1');if(S.tfrT!=null)p.set('tfr',S.tfrT);p.set('ty',S.tfrY);p.set('mig',S.mig);}
  const h='#'+p.toString();if(location.hash!==h)history.replaceState(null,'',h);
}
window.addEventListener('hashchange',()=>{readHash();syncAll();});

/* ---------- data ---------- */
const tfrOf=(code,y)=>{const l=SUM.loc[code];return l?l.tfr[y-Y0]:null};
const popOf=(code,y)=>{const l=SUM.loc[code];return l?l.pop[y-Y0]:null};
async function loadLoc(code){return locCache[code]||(locCache[code]=fetch('atlas/data/loc/'+code+'.json').then(r=>r.json()));}
const getJSON=u=>fetch(u).then(r=>r.ok?r.json():null).catch(()=>null);
async function loadRaw(key,url){return subCache[key]||(subCache[key]=getJSON(url));}
/* regional data copied from tfr.theojaffee.net (personal use): {level,epochs:[{years,sources,topo:{objects:{units}}}]} */
function pickEpoch(raw,y){let best=0,bd=1e9;raw.epochs.forEach((e,i)=>{const lo=Math.min(...e.years),hi=Math.max(...e.years),d=y<lo?lo-y:y>hi?y-hi:0;if(d<bd||(d===bd&&hi>Math.max(...raw.epochs[best].years))){bd=d;best=i}});return best}
function fromTJ(raw,y,children){
  const ei=pickEpoch(raw,y),e=raw.epochs[ei],units=e.topo.objects.units,regions={},sources={};
  for(const [yr,src] of Object.entries(e.sources||{}))sources[yr]=src;
  units.geometries.forEach((g,gi)=>{const pr=g.properties;if(!pr)return;const id=pr.c||('u'+gi+'-'+(pr.n||''));
    const tfr={},src={};for(const [yr,v] of Object.entries(pr.s||{})){if(v!=null){tfr[yr]=+(+v).toFixed(3);src[yr]=sources[yr]?yr:null}}
    regions[id]={n:pr.n,tfr,src,code:pr.c||null};g.properties={id};});
  return{level:raw.level,n:Object.keys(regions).length,sources,regions,topo:{...e.topo,objects:{regions:units}},epoch:ei,tj:true,children};
}
async function loadSub(iso,y){
  if(TJIDX[iso]){const raw=await loadRaw('tj:'+iso,'atlas/data/tj/'+iso+'.json');if(raw)return fromTJ(structuredClone(raw),y,TJIDX[iso].children||null);}
  if(!SUBIDX[iso])return null;return loadRaw(iso,'atlas/data/sub/'+iso+'.json');
}
async function loadChild(iso,code,y){const raw=await loadRaw('tj:'+iso+'/'+code,'atlas/data/tj/'+iso+'/'+code+'.json');return raw?fromTJ(structuredClone(raw),y,null):null;}

/* ---------- map ---------- */
const svg=d3.select('#map'),g=svg.append('g'),gC=g.append('g'),gR=g.append('g'),gR2=g.append('g');
const proj=d3.geoNaturalEarth1(),path=d3.geoPath(proj);
const zoom=d3.zoom().scaleExtent([1,60]).on('zoom',e=>{g.attr('transform',e.transform);});
svg.call(zoom).on('click',e=>{if(e.target===svg.node()){if(S.county)S.county=null;else if(S.region)S.region=null;else S.loc=null;syncAll(true);}});
$('zin').onclick=()=>svg.transition().call(zoom.scaleBy,1.6);$('zout').onclick=()=>svg.transition().call(zoom.scaleBy,1/1.6);
function size(){const r=$('map-wrap').getBoundingClientRect();svg.attr('viewBox',`0 0 ${r.width} ${r.height}`);
  proj.fitExtent([[8,8],[r.width-8,r.height-8]],{type:'Sphere'});gC.selectAll('path').attr('d',path);gR.selectAll('path').attr('d',path);gR2.selectAll('path').attr('d',path);}
window.addEventListener('resize',()=>{size();});
const tip=$('tip');
function showTip(e,html){tip.innerHTML=html;tip.hidden=false;const r=$('map-wrap').getBoundingClientRect();
  let x=e.clientX-r.left+14,y=e.clientY-r.top+14;if(x+tip.offsetWidth>r.width)x-=tip.offsetWidth+24;if(y+tip.offsetHeight>r.height)y-=tip.offsetHeight+24;tip.style.left=x+'px';tip.style.top=y+'px';}
const hideTip=()=>tip.hidden=true;
function drawMap(){
  features=topojson.feature(TOPO,TOPO.objects.countries).features.filter(f=>f.id!=='010');
  features.forEach(f=>{f.code=f.id?String(+f.id):null;byId[f.code]=f;});
  gC.selectAll('path').data(features).join('path').attr('class','c')
    .on('mousemove',(e,f)=>{const t=f.code&&tfrOf(f.code,S.year);showTip(e,`<b>${SUM.loc[f.code]?.n||f.properties.name}</b>${t!=null?'TFR '+fmt2(t)+' · '+fmtPop(popOf(f.code,S.year))+'<br><span class="muted">UN WPP 2024 '+(S.year>2023?'projection':'estimate')+'</span>':'no data'}`);})
    .on('mouseleave',hideTip)
    .on('click',(e,f)=>{e.stopPropagation();if(!SUM.loc[f.code])return;S.loc=f.code;S.region=null;S.county=null;syncAll(true);});
  size();paint();
}
function paint(){
  gC.selectAll('path').attr('fill',f=>{const t=f.code&&tfrOf(f.code,S.year);return t==null?null:color(t)})
    .classed('nodata',f=>!(f.code&&tfrOf(f.code,S.year)!=null))
    .classed('sel',f=>f.code===S.loc).classed('dim',f=>!!(S.loc&&SUB&&f.code!==S.loc&&false));
  paintRegions();
}
/* regions of the selected country */
let SUB=null,SUBFEAT=[];
function regionValue(r,y){
  /* nearest year with data; outside observed years, keep the ratio to the country path */
  const ys=Object.keys(r.tfr).map(Number);if(!ys.length)return null;
  if(r.tfr[y]!=null)return{v:r.tfr[y],y,exact:true};
  const near=ys.reduce((a,b)=>Math.abs(b-y)<Math.abs(a-y)?b:a);
  const c0=tfrOf(S.loc,near),c1=tfrOf(S.loc,y);
  return{v:c0&&c1?r.tfr[near]*c1/c0:r.tfr[near],y:near,exact:false};
}
function paintLayer(layer,feats,sub,selId,onClick){
  const srcOf=(r,y)=>{if(!r.src)return null;if(y!=null&&r.src[y])return sub.sources[r.src[y]];const k=Object.keys(r.src).filter(k=>r.src[k]).pop();return k?sub.sources[r.src[k]]:null};
  layer.selectAll('path').data(feats,f=>f.properties.id).join('path').attr('class','c').attr('d',path)
    .attr('fill',f=>{const v=f.properties.r&&regionValue(f.properties.r,S.year);return v?color(v.v):null})
    .classed('nodata',f=>!(f.properties.r&&regionValue(f.properties.r,S.year)))
    .classed('sel',f=>f.properties.id===selId)
    .style('opacity',f=>layer===gR&&SUB2&&f.properties.id===S.region?0:null)
    .on('mousemove',(e,f)=>{const r=f.properties.r;if(!r)return;const v=regionValue(r,S.year);showTip(e,`<b>${r.n}</b>${v?'TFR '+fmt2(v.v)+(v.exact?'':' <span class="muted">(scaled from '+v.y+')</span>'):'no data'}<br><span class="muted">${srcOf(r,v?.y)?.source||''}</span>`);})
    .on('mouseleave',hideTip)
    .on('click',(e,f)=>{e.stopPropagation();if(f.properties.r)onClick(f.properties.id);});
}
function paintRegions(){
  paintLayer(gR,SUBFEAT,SUB,S.region,id=>{S.region=id;S.county=null;syncAll(true);});
  paintLayer(gR2,SUB2FEAT,SUB2,S.county,id=>{S.county=id;syncAll();});
}
const srcOfIn=(sub,r,y)=>{if(!sub||!r.src)return null;if(y!=null&&r.src[y])return sub.sources[r.src[y]];const k=Object.keys(r.src).filter(k=>r.src[k]).pop();return k?sub.sources[r.src[k]]:null};
/* d3-geo wants clockwise outer rings; data made for planar drawing can be the other way round */
function rewind(f){const g=f.geometry;if(!g)return f;
  const fix=poly=>d3.geoArea({type:'Polygon',coordinates:poly})>2*Math.PI?poly.map(r=>r.slice().reverse()):poly;
  if(g.type==='Polygon')g.coordinates=fix(g.coordinates);else if(g.type==='MultiPolygon')g.coordinates=g.coordinates.map(fix);return f;}
const feats=sub=>{const f=topojson.feature(sub.topo,sub.topo.objects.regions).features.map(rewind);f.forEach(x=>x.properties.r=sub.regions[x.properties.id]);return f};
let SUB2=null,SUB2FEAT=[],focusKey='';const k0=()=>1;
async function focus(fit){
  const f=S.loc&&byId[S.loc];
  const iso=S.loc&&SUM.loc[S.loc]?.iso;
  SUB=null;SUBFEAT=[];SUB2=null;SUB2FEAT=[];
  if(iso&&(SUBIDX[iso]||TJIDX[iso])){SUB=await loadSub(iso,S.year);if(SUB)SUBFEAT=feats(SUB);}
  if(SUB&&S.region&&SUB.children&&SUB.regions[S.region]){SUB2=await loadChild(iso,S.region,S.year);if(SUB2)SUB2FEAT=feats(SUB2);}
  focusKey=[S.loc,S.region,SUB?.epoch,SUB2?.epoch].join('|');
  gC.selectAll('path').style('opacity',x=>S.loc&&SUB&&x.code===S.loc?0:null);
  paint();
  if(!fit)return;
  const r=$('map-wrap').getBoundingClientRect();
  const sel=SUB2?{type:'FeatureCollection',features:SUB2FEAT}:SUB?{type:'FeatureCollection',features:SUBFEAT}:f;
  if(f){/* ignore pieces that wrap around the map edge (e.g. Chukotka across 180°) */
    const parts=(sel.features||[sel]).map(x=>path.bounds(x)).filter(b=>isFinite(b[0][0])&&(b[1][0]-b[0][0])<r.width*k0()*0.45);
    const bb=parts.length?parts:[path.bounds(sel)];
    const x0=d3.min(bb,b=>b[0][0]),y0=d3.min(bb,b=>b[0][1]),x1=d3.max(bb,b=>b[1][0]),y1=d3.max(bb,b=>b[1][1]);
    const k=Math.min(200,0.85/Math.max((x1-x0)/r.width,(y1-y0)/r.height));
    svg.transition().duration(700).call(zoom.transform,d3.zoomIdentity.translate(r.width/2,r.height/2).scale(k).translate(-(x0+x1)/2,-(y0+y1)/2));}
  else svg.transition().duration(700).call(zoom.transform,d3.zoomIdentity);
}
/* boundaries change over time (e.g. survey regions): reload when the year moves to another epoch */
let epochT=null;
function refreshEpoch(){clearTimeout(epochT);epochT=setTimeout(async()=>{
  const iso=S.loc&&SUM.loc[S.loc]?.iso;if(!iso||!TJIDX[iso])return;
  const raw=await loadRaw('tj:'+iso,'atlas/data/tj/'+iso+'.json');if(!raw)return;
  if(SUB&&SUB.tj&&pickEpoch(raw,S.year)!==SUB.epoch){await focus(false);renderPanel();}
},150);}
function legend(){
  const w=Math.min(300,$('map-wrap').clientWidth-48),s=d3.create('svg').attr('width',w).attr('height',34);
  const id='lg',gr=s.append('defs').append('linearGradient').attr('id',id);
  d3.range(0,1.01,.05).forEach(t=>gr.append('stop').attr('offset',t).attr('stop-color',color(0.8+t*(6-0.8))));
  s.append('rect').attr('x',6).attr('y',4).attr('width',w-12).attr('height',10).attr('rx',3).attr('fill',`url(#${id})`);
  const x=d3.scaleLinear([0.8,6],[6,w-6]);
  [1,2.1,3,4,5,6].forEach(v=>{s.append('text').attr('x',Math.min(w-8,Math.max(8,x(v)))).attr('y',28).attr('text-anchor','middle').attr('fill','currentColor').attr('font-size',10.5).text(v)});
  $('legend').replaceChildren(Object.assign(document.createElement('div'),{textContent:'Children per woman (TFR)',style:'margin-bottom:2px'}),s.node());
}

/* ---------- scenario ---------- */
function scenarioTfr(code,loc){
  const un=y=>SUM.loc[code].tfr[Math.min(Y1,Math.floor(y))-Y0];
  if(!S.scn||S.tfrT==null)return un;
  const t0=un(BASE),T=S.tfrT,ty=S.tfrY;
  return y=>y>=ty?T:t0+(T-t0)*(y-BASE)/(ty-BASE);
}
const projCache=new Map();
function runProjection(code,loc,custom){
  const key=code+'|'+(custom?[S.tfrT,S.tfrY,S.mig].join(','):'un');
  if(projCache.has(key))return projCache.get(key);
  const r=TFRModel.project(loc,{tfr:custom?scenarioTfr(code,loc):(y=>SUM.loc[code].tfr[Math.floor(y)-Y0]),migScale:custom?S.mig:1});
  projCache.set(key,r);return r;
}

/* ---------- charts ---------- */
function lineChart(el,series,{h=120,fmt=d3.format('.2~f'),yMin=null,marks=[]}={}){
  const w=el.clientWidth||360,m={l:38,r:8,t:6,b:18};
  const s=d3.select(el).html('').append('svg').attr('class','chart').attr('viewBox',`0 0 ${w} ${h}`);
  const all=series.flatMap(x=>x.pts.filter(p=>p[1]!=null));if(!all.length)return;
  const x=d3.scaleLinear([Y0,Y1],[m.l,w-m.r]);
  const ext=d3.extent(all,p=>p[1]);const y=d3.scaleLinear([yMin??Math.min(0,ext[0]),ext[1]*1.05||1],[h-m.b,m.t]).nice();
  s.append('g').attr('class','axis').attr('transform',`translate(0,${h-m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat(d3.format('d')).tickSizeOuter(0));
  s.append('g').attr('class','axis').attr('transform',`translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat(fmt).tickSizeOuter(0));
  marks.forEach(v=>s.append('line').attr('x1',m.l).attr('x2',w-m.r).attr('y1',y(v)).attr('y2',y(v)).attr('stroke','var(--muted)').attr('stroke-width',.6).attr('stroke-dasharray','1 3'));
  for(const se of series){
    const ln=d3.line().defined(p=>p[1]!=null).x(p=>x(p[0])).y(p=>y(p[1]));
    s.append('path').attr('d',ln(se.pts)).attr('fill','none').attr('stroke',se.color||'var(--accent)').attr('stroke-width',se.w||1.8).attr('class',se.dash?'proj':null);
    if(se.dots)se.pts.forEach(p=>p[1]!=null&&s.append('circle').attr('cx',x(p[0])).attr('cy',y(p[1])).attr('r',2.6).attr('fill',se.color));
  }
  s.append('line').attr('class','now').attr('x1',x(S.year)).attr('x2',x(S.year)).attr('y1',m.t).attr('y2',h-m.b);
}
function pyramid(el,cur,cmp,mode){
  const w=el.clientWidth||360,h=230,mid=w/2,m={t:4,b:16},n=21,bh=(h-m.t-m.b)/n;
  const s=d3.select(el).html('').append('svg').attr('class','chart').attr('viewBox',`0 0 ${w} ${h}`);
  const tot=a=>d3.sum(a.M)+d3.sum(a.F);
  const val=(a,sx,i)=>mode==='p'?a[sx][i]/tot(a)*100:a[sx][i];
  let mx=0;for(const a of [cur,cmp].filter(Boolean))for(let i=0;i<n;i++)mx=Math.max(mx,val(a,'M',i),val(a,'F',i));
  const x=d3.scaleLinear([0,mx*1.05],[0,mid-30]);
  for(let i=0;i<n;i++){const yy=h-m.b-(i+1)*bh;
    s.append('rect').attr('x',mid-14-x(val(cur,'M',i))).attr('y',yy+.5).attr('width',x(val(cur,'M',i))).attr('height',bh-1).attr('fill','var(--m)').attr('opacity',.8);
    s.append('rect').attr('x',mid+14).attr('y',yy+.5).attr('width',x(val(cur,'F',i))).attr('height',bh-1).attr('fill','var(--f)').attr('opacity',.8);
    if(i%2===0)s.append('text').attr('x',mid).attr('y',yy+bh-1.5).attr('text-anchor','middle').attr('font-size',9).attr('fill','var(--muted)').text(i===20?'100+':i*5);
  }
  if(cmp){const line=(sx,dir)=>{const pts=[];for(let i=0;i<n;i++){const yy=h-m.b-(i+1)*bh,xx=dir<0?mid-14-x(val(cmp,sx,i)):mid+14+x(val(cmp,sx,i));pts.push([xx,yy+bh],[xx,yy]);}return d3.line()(pts)};
    s.append('path').attr('d',line('M',-1)).attr('fill','none').attr('stroke','var(--text)').attr('stroke-width',1.1);
    s.append('path').attr('d',line('F',1)).attr('fill','none').attr('stroke','var(--text)').attr('stroke-width',1.1);}
  s.append('text').attr('x',4).attr('y',h-3).attr('font-size',10).attr('fill','var(--muted)').text('Men');
  s.append('text').attr('x',w-4).attr('y',h-3).attr('text-anchor','end').attr('font-size',10).attr('fill','var(--muted)').text('Women');
}
const group5=a=>{const o=[];for(let i=0;i<100;i+=5)o.push(d3.sum(a.slice(i,i+5)));o.push(a[100]);return o};

/* ---------- panel ---------- */
async function renderPanel(){
  const P=$('panel');
  if(!S.loc){renderWorldPanel(P);return}
  const code=S.loc,L=SUM.loc[code];
  if(S.county&&SUB2&&SUB2.regions[S.county]){renderRegionPanel(P,code,SUB2.regions[S.county],SUB2,SUB.regions[S.region]);return}
  if(S.region&&SUB&&SUB.regions[S.region]){renderRegionPanel(P,code,SUB.regions[S.region],SUB,null);return}
  P.innerHTML=`<h2>${L.n}</h2><p class="sub">${S.year} · UN WPP 2024 ${S.year>2023?'projection':'estimate'}${SUB?` · ${SUB.n} ${SUB.level}s on the map`:''}</p><div class="loading" style="position:static;padding:30px">Loading…</div>`;
  const loc=await loadLoc(code);if(S.loc!==code)return;
  const un=runProjection(code,loc,false),cu=S.scn?runProjection(code,loc,true):null;
  const yi=S.year-Y0,usesScn=S.scn&&S.year>=BASE;
  const at=(arr,y)=>arr[Math.max(0,Math.min(arr.length-1,y-BASE))];
  const tfrNow=usesScn?scenarioTfr(code,loc)(S.year):L.tfr[yi];
  const popNow=usesScn?at(cu,S.year).pop:L.pop[yi];
  const medNow=usesScn?at(cu,S.year).med:loc.med[yi];
  if(S.tfrT==null)S.tfrT=+(L.tfr[BASE-Y0]).toFixed(2);
  P.innerHTML=`
    <h2>${L.n}</h2><p class="sub">${S.year} · ${usesScn?'your scenario':'UN WPP 2024 '+(S.year>2023?'medium projection':'estimate')}${SUB?` · click a ${SUB.level} on the map`:''}</p>
    <div class="kpis"><div class="kpi"><b>${fmt2(tfrNow)}</b><span>TFR</span></div><div class="kpi"><b>${fmtPop(popNow)}</b><span>population</span></div><div class="kpi"><b>${medNow?.toFixed(1)}</b><span>median age</span></div></div>
    <div class="scenario">
      <div class="switch"><span>Custom projection</span><span class="aseg" id="scn"><button aria-pressed="${!S.scn}" data-v="0">Off</button><button aria-pressed="${S.scn}" data-v="1">On</button></span></div>
      ${S.scn?`
      <label>Fertility target <input type="range" id="tfrT" min="0.5" max="6" step="0.05" value="${S.tfrT}"><output>${(+S.tfrT).toFixed(2)}</output></label>
      <label>Reached by <input type="range" id="tfrY" min="2030" max="2100" step="1" value="${S.tfrY}"><output>${S.tfrY}</output></label>
      <label>Migration <span class="aseg" id="mig">${[[0,'None'],[0.5,'Half'],[1,'UN'],[2,'Double']].map(([v,t])=>`<button data-v="${v}" aria-pressed="${S.mig==v}">${t}</button>`).join('')}</span></label>
      <div class="kpis" style="margin:8px 0 0">${(()=>{const e=cu[cu.length-1],u=un[un.length-1],pk=cu.reduce((a,b)=>b.pop>a.pop?b:a);
        return `<div class="kpi"><b>${fmtPop(e.pop)}</b><span>2100 · ${d3.format('+.0%')(e.pop/u.pop-1)} vs UN</span></div><div class="kpi"><b>${pk.year===2024?'now':pk.year}</b><span>peak · ${fmtPop(pk.pop)}</span></div><div class="kpi"><b>${(d3.sum(e.M.slice(65))+d3.sum(e.F.slice(65)))/e.pop*100|0}%</b><span>aged 65+ in 2100</span></div>`})()}</div>`
      :`<p class="muted" style="margin:6px 0 0;font-size:12px">Turn on to set your own fertility and migration path from 2024.</p>`}
    </div>
    <div class="blk"><h3>Population by age <span><span class="aseg" id="pmode"><button data-v="n" aria-pressed="${S.pyrMode==='n'}">People</button><button data-v="p" aria-pressed="${S.pyrMode==='p'}">%</button></span> <span class="aseg" id="pcmp">${[['un','vs UN'],['2024','vs 2024'],['1950','vs 1950'],['none','—']].map(([v,t])=>`<button data-v="${v}" aria-pressed="${S.pyrCmp===v}">${t}</button>`).join('')}</span></span></h3><div id="c-pyr"></div></div>
    <div class="blk"><h3>Fertility rate</h3><div id="c-tfr"></div><div class="keyline"><span><i style="color:var(--accent)"></i>UN</span>${S.scn?'<span><i class="d" style="color:#f59e0b"></i>your scenario</span>':''}<span>dotted line: 2.1</span></div></div>
    <div class="blk"><h3>Population</h3><div id="c-pop"></div></div>
    <div class="blk"><h3>Births and deaths per year</h3><div id="c-bd"></div><div class="keyline"><span><i style="color:#10b981"></i>births</span><span><i style="color:#ef4444"></i>deaths</span>${S.scn?'<span><i class="d" style="color:var(--muted)"></i>scenario</span>':''}</div></div>
    <div class="blk"><h3>Median age</h3><div id="c-med"></div></div>
    <div class="blk"><h3>Old-age dependency <span class="muted" style="font-weight:400">65+ per 100 aged 15–64</span></h3><div id="c-oadr"></div></div>
    <p class="src">Source: UN World Population Prospects 2024 (estimates 1950–2023, medium variant 2024–2100). Custom projection: cohort-component model in your browser.</p>`;
  const Ys=d3.range(Y0,Y1+1);
  const scnPts=f=>cu?cu.map(o=>[o.year,f(o)]):null;
  const orange='#f59e0b';
  lineChart($('c-tfr'),[{pts:Ys.map(y=>[y,L.tfr[y-Y0]])},...(cu?[{pts:d3.range(BASE,Y1+1).map(y=>[y,scenarioTfr(code,loc)(y)]),color:orange,dash:1}]:[])],{marks:[2.1]});
  lineChart($('c-pop'),[{pts:Ys.map(y=>[y,L.pop[y-Y0]])},...(cu?[{pts:scnPts(o=>o.pop),color:orange,dash:1}]:[])],{fmt:v=>fmtPop(v)});
  lineChart($('c-bd'),[{pts:Ys.map(y=>[y,loc.births[y-Y0]]),color:'#10b981'},{pts:Ys.map(y=>[y,loc.deaths[y-Y0]]),color:'#ef4444'},
    ...(cu?[{pts:scnPts(o=>o.births).slice(1),color:'#10b981',dash:1,w:1.3},{pts:scnPts(o=>o.deaths).slice(1),color:'#ef4444',dash:1,w:1.3}]:[])],{fmt:v=>fmtPop(v)});
  lineChart($('c-med'),[{pts:Ys.map(y=>[y,loc.med[y-Y0]])},...(cu?[{pts:scnPts(o=>o.med),color:orange,dash:1}]:[])],{fmt:d3.format('d')});
  lineChart($('c-oadr'),[{pts:Ys.map(y=>[y,loc.oadr[y-Y0]])},...(cu?[{pts:scnPts(o=>o.oadr),color:orange,dash:1}]:[])],{fmt:d3.format('d')});
  const unPyr=y=>({M:loc.pyr.M[y-Y0],F:loc.pyr.F[y-Y0]});
  const curPyr=usesScn?(o=>({M:group5(o.M),F:group5(o.F)}))(at(cu,S.year)):unPyr(S.year);
  const cmp=S.pyrCmp==='none'?null:S.pyrCmp==='un'?(usesScn?unPyr(S.year):null):unPyr(+S.pyrCmp);
  pyramid($('c-pyr'),curPyr,cmp,S.pyrMode);
  /* controls */
  P.querySelectorAll('#scn button').forEach(b=>b.onclick=()=>{S.scn=b.dataset.v==='1';if(S.scn&&S.year<BASE)S.year=2050;syncAll();});
  P.querySelectorAll('#mig button').forEach(b=>b.onclick=()=>{S.mig=+b.dataset.v;syncAll();});
  P.querySelectorAll('#pmode button').forEach(b=>b.onclick=()=>{S.pyrMode=b.dataset.v;renderPanel();});
  P.querySelectorAll('#pcmp button').forEach(b=>b.onclick=()=>{S.pyrCmp=b.dataset.v;renderPanel();});
  const bindRange=(id,key)=>{const el=$(id);if(!el)return;el.oninput=()=>{el.nextElementSibling.textContent=key==='tfrT'?(+el.value).toFixed(2):el.value};el.onchange=()=>{S[key]=+el.value;syncAll();};};
  bindRange('tfrT','tfrT');bindRange('tfrY','tfrY');
}
function renderRegionPanel(P,code,r,sub,parent){
  const L=SUM.loc[code],v=regionValue(r,S.year),src=srcOfIn(sub,r,v?.y),SUB=sub;
  const ys=Object.keys(r.tfr).map(Number).sort((a,b)=>a-b);
  P.innerHTML=`<h2>${r.n}</h2><p class="sub">${SUB.level} of ${parent?parent.n:L.n} · <a href="#" id="back">back to ${parent?parent.n:L.n}</a></p>
    <div class="kpis"><div class="kpi"><b>${v?fmt2(v.v):'–'}</b><span>TFR ${v&&!v.exact?'(scaled from '+v.y+')':S.year}</span></div><div class="kpi"><b>${fmt2(tfrOf(code,S.year))}</b><span>${L.n} (UN)</span></div><div class="kpi"><b>${ys.length?ys[0]+'–'+ys[ys.length-1]:'–'}</b><span>years with data</span></div></div>
    <div class="blk"><h3>Fertility rate</h3><div id="c-rt"></div><div class="keyline"><span><i style="color:#f59e0b"></i>${r.n}</span><span><i style="color:var(--accent)"></i>${L.n} (UN)</span></div></div>
    <div class="blk"><h3>Data by year</h3><table style="font-size:12.5px"><tbody>${ys.slice().reverse().map(y=>{const s=SUB.sources[r.src?.[y]];return `<tr><td>${y}</td><td class="num">${fmt2(r.tfr[y])}</td><td>${s?(s.url?`<a href="${s.url}" target="_blank" rel="noopener">${s.source}</a>`:s.source):''}</td></tr>`}).join('')}</tbody></table></div>
    <p class="src">${sub.tj?'Regional figures compiled by <a href="https://tfr.theojaffee.net/" target="_blank" rel="noopener">Theo Jaffee (TFR Atlas)</a>. ':''}${src?'Latest source: '+src.source+'.':''} When the selected year has no figure, the map uses the nearest year with data, scaled by the change in the national rate.</p>`;
  $('back').onclick=e=>{e.preventDefault();if(S.county)S.county=null;else S.region=null;syncAll(true);};
  lineChart($('c-rt'),[{pts:d3.range(Y0,Y1+1).map(y=>[y,tfrOf(code,y)]),w:1.4},{pts:ys.map(y=>[y,r.tfr[y]]),color:'#f59e0b',dots:1}],{marks:[2.1]});
}
function renderWorldPanel(P){
  const W=SUM.loc['900'];const rows=Object.entries(SUM.loc).filter(([k,v])=>v.t===4&&v.tfr[S.year-Y0]!=null);
  const below=rows.filter(([k,v])=>v.tfr[S.year-Y0]<2.1);const popB=d3.sum(below,([k,v])=>v.pop[S.year-Y0]),popA=d3.sum(rows,([k,v])=>v.pop[S.year-Y0]);
  P.innerHTML=`<h2>World</h2><p class="sub">${S.year} · UN WPP 2024 ${S.year>2023?'projection':'estimate'}</p>
   <div class="kpis"><div class="kpi"><b>${fmt2(W.tfr[S.year-Y0])}</b><span>world TFR</span></div><div class="kpi"><b>${fmtPop(W.pop[S.year-Y0])}</b><span>population</span></div><div class="kpi"><b>${Math.round(popB/popA*100)}%</b><span>live below 2.1</span></div></div>
   <div class="blk"><h3>World fertility rate</h3><div id="c-w"></div></div>
   <div class="blk"><h3>By region</h3><div id="c-r"></div><div class="keyline" id="k-r"></div></div>
   <p class="src">Click a country on the map or pick one in the Table tab.</p>`;
  lineChart($('c-w'),[{pts:d3.range(Y0,Y1+1).map(y=>[y,W.tfr[y-Y0]])}],{marks:[2.1]});
  const regs=[['903','Africa','#f59e0b'],['935','Asia','#ef4444'],['908','Europe','#3b82f6'],['904','Latin America','#10b981'],['905','N. America','#8b5cf6'],['909','Oceania','#06b6d4']].filter(r=>SUM.loc[r[0]]);
  lineChart($('c-r'),regs.map(([c,n,col])=>({pts:d3.range(Y0,Y1+1).map(y=>[y,SUM.loc[c].tfr[y-Y0]]),color:col,w:1.5})),{marks:[2.1]});
  $('k-r').innerHTML=regs.map(([c,n,col])=>`<span><i style="color:${col}"></i>${n}</span>`).join('');
}

/* ---------- table ---------- */
let sortK='tfr',sortDir=-1;
function renderTable(){
  const yi=S.year-Y0,q=$('filter').value.trim().toLowerCase();
  $('table-year').textContent=S.year+(S.year>2023?' · UN projection':' · UN estimate');
  const rows=Object.entries(SUM.loc).filter(([k,v])=>v.t===4&&v.tfr[yi]!=null&&(!q||v.n.toLowerCase().includes(q)))
    .map(([k,v])=>({k,n:v.n,tfr:v.tfr[yi],pop:v.pop[yi],d:yi>=25?v.tfr[yi]-v.tfr[yi-25]:null}));
  rows.sort((a,b)=>sortK==='n'?a.n.localeCompare(b.n)*sortDir:((a[sortK]??-99)-(b[sortK]??-99))*sortDir);
  document.querySelector('#table tbody').innerHTML=rows.map(r=>`<tr data-k="${r.k}"><td><span class="asw" style="background:${color(r.tfr)}"></span>${r.n}</td><td class="num">${fmt2(r.tfr)}</td><td class="num">${fmtPop(r.pop)}</td><td class="num">${r.d==null?'–':d3.format('+.2f')(r.d)}</td></tr>`).join('');
}
document.querySelectorAll('#table th').forEach(th=>th.onclick=()=>{const k=th.dataset.k;sortDir=k===sortK?-sortDir:(k==='n'?1:-1);sortK=k;renderTable();});
document.querySelector('#table tbody').onclick=e=>{const tr=e.target.closest('tr');if(!tr)return;S.loc=tr.dataset.k;S.region=null;S.county=null;S.view='map';syncAll(true);};
$('filter').oninput=renderTable;

/* ---------- timeline & tabs ---------- */
$('year').oninput=e=>{S.year=+e.target.value;$('year-label').textContent=S.year;paint();refreshEpoch();schedulePanel();writeHash();if(S.view==='table')renderTable();};
let pT=null;const schedulePanel=()=>{clearTimeout(pT);pT=setTimeout(renderPanel,60)};
$('play').onclick=()=>{if(playing){clearInterval(playing);playing=null;$('play').textContent='▶';return}
  if(S.year>=Y1)S.year=Y0;$('play').textContent='❚❚';
  playing=setInterval(()=>{if(S.year>=Y1){$('play').click();return}S.year++;$('year').value=S.year;$('year-label').textContent=S.year;paint();refreshEpoch();schedulePanel();writeHash();},120);};
document.querySelectorAll('.vtabs button').forEach(b=>b.onclick=()=>{S.view=b.dataset.view;syncAll();});
document.addEventListener('keydown',e=>{if(e.target.matches('input'))return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){S.year=Math.max(Y0,Math.min(Y1,S.year+(e.key==='ArrowRight'?1:-1)));syncAll();}});

/* theme from the parent shell, if any */
try{const t=localStorage.getItem('tfr-base-theme');if(t)document.documentElement.dataset.theme=t;}catch(e){}

let lastLoc,lastReg;
async function syncAll(fit){
  $('year').value=S.year;$('year-label').textContent=S.year;
  document.querySelectorAll('.vtabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.view===S.view));
  ['map','table','about'].forEach(v=>$('view-'+v).hidden=v!==S.view);
  if(S.view==='table')renderTable();
  if(S.view==='map'){
    if(S.loc!==lastLoc){lastLoc=S.loc;lastReg=S.region;projCache.clear();if(!S.scn)S.tfrT=null;await focus(fit!==false);}
    else if(SUB?.children&&S.region!==lastReg){lastReg=S.region;await focus(fit!==false);}else paint();
    crumbs();renderPanel();
  }
  writeHash();
}
function crumbs(){
  const c=$('crumbs');const parts=[['World',()=>{S.loc=null;S.region=null;S.county=null;syncAll(true)}]];
  if(S.loc)parts.push([SUM.loc[S.loc].n,()=>{S.region=null;S.county=null;syncAll(true)}]);
  if(S.region&&SUB?.regions[S.region])parts.push([SUB.regions[S.region].n,()=>{S.county=null;syncAll(true)}]);
  if(S.county&&SUB2?.regions[S.county])parts.push([SUB2.regions[S.county].n,()=>{}]);
  c.replaceChildren(...parts.map(([t,f])=>{const b=document.createElement('button');b.textContent=t;b.onclick=f;return b}));
}

(async()=>{
  readHash();
  [SUM,TOPO,SUBIDX]=await Promise.all([fetch('atlas/data/summary.json').then(r=>r.json()),fetch('atlas/data/countries-50m.json').then(r=>r.json()),fetch('atlas/data/sub/index.json').then(r=>r.ok?r.json():{}).catch(()=>({}))]);
  TJIDX=(await getJSON('atlas/data/tj/index.json'))||{};
  $('loading').remove();drawMap();legend();window.addEventListener('resize',legend);
  lastLoc=undefined;syncAll(true);
})();
})();
