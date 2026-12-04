(()=>{'use strict';
/* TFR Atlas: world map of fertility 1950–2100 (UN WPP 2024), country panel with charts and a tunable projection,
   optional regions inside countries (data/sub/<ISO3>.json). */
const $=id=>document.getElementById(id);
const Y0=1950,Y1=2100,NOW=2026,BASE=2024;
const S={year:NOW,loc:null,region:null,county:null,view:'map',scn:false,fert:'default',tfrT:null,tfrY:2050,mig:1,e0:'rise',pyrMode:'n',pyrCmp:'start',stackMode:'n'};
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
  S.scn=p.get('scn')==='1';S.fert=p.get('fert')||'default';S.e0=p.get('e0')||'rise';S.tfrT=p.has('tfr')?+p.get('tfr'):null;S.tfrY=+p.get('ty')||2050;S.mig=p.has('mig')?+p.get('mig'):1;
}
function writeHash(){
  const p=new URLSearchParams();if(S.loc)p.set('loc',S.loc);if(S.region)p.set('reg',S.region);if(S.county)p.set('cty',S.county);p.set('yr',S.year);
  if(S.view!=='map')p.set('view',S.view);
  if(S.scn){p.set('scn','1');p.set('fert',S.fert);p.set('e0',S.e0);if(S.tfrT!=null)p.set('tfr',S.tfrT);p.set('ty',S.tfrY);p.set('mig',S.mig);}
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

/* ---------- entities: a country, or a region / county estimated from its country ---------- */
const YRS=d3.range(Y0,Y1+1);
const ageGroups=(M,F)=>{let u=0,w=0,o=0;for(let i=0;i<M.length;i++){const v=M[i]+F[i],a=M.length===21?i*5:i;if(a<15)u+=v;else if(a<65)w+=v;else o+=v;}return{u,w,o,tot:u+w+o}};
function medianOf(M,F,step){const all=M.map((v,i)=>v+F[i]),tot=d3.sum(all);let c=0;for(let i=0;i<all.length;i++){if(c+all[i]>=tot/2)return (i+(tot/2-c)/all[i])*step;c+=all[i]}return null}
/* population share of a region: from tjpop (2000/2010/2025 shares), held flat outside */
async function regionShare(iso,sub,r,parentCode){
  const url=parentCode?`atlas/data/tjpop/${iso}/${parentCode}.json`:`atlas/data/tjpop/${iso}.json`;
  const raw=await loadRaw('pop:'+url,url);if(!raw||!raw.epochs)return null;
  const ep=raw.epochs[Math.min(sub.epoch??0,raw.epochs.length-1)],u=ep?.units?.[r.n]||ep?.units?.[r.code];
  if(!u||!u.sh)return null;
  /* some files give shares of the whole country, others of the parent unit: detect by their sum */
  const tot=d3.sum(Object.values(ep.units),v=>{const ys=Object.keys(v.sh||{});return ys.length?+v.sh[ys[ys.length-1]]:0});
  const pts=Object.entries(u.sh).map(([y,v])=>[+y,+v]).sort((a,b)=>a[0]-b[0]);
  const f=y=>{if(y<=pts[0][0])return pts[0][1];for(let i=0;i<pts.length-1;i++)if(y<=pts[i+1][0]){const t=(y-pts[i][0])/(pts[i+1][0]-pts[i][0]);return pts[i][1]+(pts[i+1][1]-pts[i][1])*t}return pts[pts.length-1][1]};
  f.national=parentCode&&tot<0.6;return f;
}
function scenarioFn(base,latestY){
  /* base(y): default path. Custom: linear from the latest value to the target, then flat */
  if(!S.scn||S.fert==='default')return base;
  const t0=base(latestY);
  if(S.fert==='const')return y=>t0;
  const T=S.tfrT,ty=Math.max(latestY+1,S.tfrY);return y=>y>=ty?T:y<=latestY?t0:t0+(T-t0)*(y-latestY)/(ty-latestY);
}
async function buildEntity(){
  const code=S.loc,L=SUM.loc[code],loc=await loadLoc(code);
  const E={kind:'country',name:L.n,code,loc,L};
  const cT=y=>L.tfr[Math.min(Y1,Math.max(Y0,Math.floor(y)))-Y0];
  let reg=null,sub=null,parent=null;
  if(S.county&&SUB2?.regions[S.county]){reg=SUB2.regions[S.county];sub=SUB2;parent=SUB.regions[S.region];}
  else if(S.region&&SUB?.regions[S.region]){reg=SUB.regions[S.region];sub=SUB;}
  if(!reg){
    E.tfrPath=cT;E.latestY=BASE;E.base=loc.model.base;E.migK=1;E.hist={pop:L.pop.slice(),births:loc.births.slice(),deaths:loc.deaths.slice(),med:loc.med.slice(),oadr:loc.oadr.slice(),pyr:y=>({M:loc.pyr.M[y-Y0],F:loc.pyr.F[y-Y0]})};
    E.histEnd=Y1;E.unProj=true;return E;
  }
  /* ---- region: TFR relative to the country ---- */
  const ys=Object.keys(reg.tfr).map(Number).sort((a,b)=>a-b);
  const ratio=y=>{if(!ys.length)return 1;const near=ys.reduce((a,b)=>Math.abs(b-y)<Math.abs(a-y)?b:a);return Math.max(.3,Math.min(3,reg.tfr[near]/cT(near)))};
  const latestY=Math.min(Y1,Math.max(ys[ys.length-1]||BASE,BASE));
  Object.assign(E,{kind:'region',name:reg.n,reg,sub,parent,level:sub.level,reported:ys.map(y=>[y,reg.tfr[y]]),latestY});
  E.tfrPath=y=>y<=ys[ys.length-1]&&y>=ys[0]?(reg.tfr[Math.round(y)]??cT(y)*ratio(y)):cT(y)*ratio(ys[ys.length-1]);
  const iso=L.iso;
  const sh=parent?await regionShare(iso,sub,reg,S.region):await regionShare(iso,sub,reg,null);
  let shParent=null;if(parent)shParent=await regionShare(iso,SUB,parent,null);
  if(!sh||(parent&&!shParent)){E.noPop=true;return E;}
  const share=y=>sh(y)*(parent&&!sh.national?shParent(y):1);
  E.share=share;
  /* age structure: country pyramid, each cohort scaled by the region's fertility ratio at its birth */
  const reweight=(arr,y,step)=>{const out=arr.map((v,i)=>{const a=i*step+(step-1)/2;return a<50?v*ratio(y-a):v});const k=d3.sum(arr)/d3.sum(out);return out.map(v=>v*k*share(y))};
  const H0=2000;
  E.hist={pop:YRS.map(y=>y>=H0&&y<BASE?L.pop[y-Y0]*share(y):null),pyr:y=>{const M=loc.pyr.M[y-Y0],F=loc.pyr.F[y-Y0];return{M:reweight(M,y,5),F:reweight(F,y,5)}}};
  E.hist.births=YRS.map(y=>y>=H0&&y<BASE?loc.births[y-Y0]*share(y)*ratio(y):null);
  E.hist.deaths=YRS.map(y=>y>=H0&&y<BASE?loc.deaths[y-Y0]*share(y):null);
  E.hist.med=YRS.map(y=>{if(y<H0||y>=BASE)return null;const p=E.hist.pyr(y);return medianOf(p.M,p.F,5)});
  E.hist.oadr=YRS.map(y=>{if(y<H0||y>=BASE)return null;const p=E.hist.pyr(y),a=ageGroups(p.M,p.F);return a.o/a.w*100});
  E.base={M:reweight(loc.model.base.M,BASE,1),F:reweight(loc.model.base.F,BASE,1)};
  E.migK=share(BASE);E.histEnd=BASE-1;E.H0=H0;
  return E;
}
const projCache=new Map();
function projectEntity(E){
  const key=[E.code,S.region,S.county,S.scn,S.fert,S.tfrT,S.tfrY,S.mig,S.e0].join('|');
  if(projCache.has(key))return projCache.get(key);
  const tf=scenarioFn(E.tfrPath,E.latestY);
  const loc={mig:E.loc.mig.map(v=>v==null?v:v*E.migK),model:{...E.loc.model,base:E.base,mig:E.loc.model.mig?{...E.loc.model.mig,M:E.loc.model.mig.M.map(r=>r.map(v=>v*E.migK)),F:E.loc.model.mig.F.map(r=>r.map(v=>v*E.migK))}:null}};
  const r=TFRModel.project(loc,{tfr:y=>tf(Math.floor(y)),migScale:S.scn?S.mig:1,mxFrozen:S.scn&&S.e0==='frozen'});
  r.tf=tf;projCache.set(key,r);return r;
}
/* merged series: estimates up to histEnd, model after */
function series(E,P){
  const useModel=y=>y>=BASE&&(E.kind==='region'||S.scn);
  const at=y=>P[y-BASE];
  const get=(k,f)=>{const a=YRS.map(y=>useModel(y)?f(at(y)):E.hist[k]?.[y-Y0]??null);
    /* regional estimates: scale history so it joins the model at the base year */
    if(E.kind==='region'&&(k==='births'||k==='deaths')){const h=a[BASE-1-Y0],m=a[BASE-Y0];if(h&&m){const c=m/h;for(let y=E.H0;y<BASE;y++)if(a[y-Y0]!=null)a[y-Y0]*=c}}
    return a};
  return{
    pop:get('pop',o=>o.pop),births:get('births',o=>o.births),deaths:get('deaths',o=>o.deaths),med:get('med',o=>o.med),oadr:get('oadr',o=>o.oadr),
    pyr:y=>useModel(y)?(o=>({M:group5(o.M),F:group5(o.F)}))(at(y)):(E.hist.pop[y-Y0]==null&&E.kind==='region'?null:E.hist.pyr(y)),
    tfr:y=>y>=BASE||E.kind==='region'?P.tf(y):E.tfrPath(y),
  };
}

/* ---------- charts ---------- */
function lineChart(el,ser,{h=120,fmt=d3.format('.2~f'),yMin=null,marks=[],x0=Y0}={}){
  const w=el.clientWidth||360,m={l:40,r:8,t:6,b:18};
  const s=d3.select(el).html('').append('svg').attr('class','chart').attr('viewBox',`0 0 ${w} ${h}`);
  const all=ser.flatMap(x=>x.pts.filter(p=>p[1]!=null&&p[0]>=x0));if(!all.length)return;
  const x=d3.scaleLinear([x0,Y1],[m.l,w-m.r]);
  const ext=d3.extent(all,p=>p[1]);const y=d3.scaleLinear([yMin??Math.min(0,ext[0]),ext[1]*1.05||1],[h-m.b,m.t]).nice();
  s.append('rect').attr('x',x(BASE)).attr('y',m.t).attr('width',w-m.r-x(BASE)).attr('height',h-m.b-m.t).attr('fill','var(--surface-2)').attr('opacity',.6);
  s.append('g').attr('class','axis').attr('transform',`translate(0,${h-m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat(d3.format('d')).tickSizeOuter(0));
  s.append('g').attr('class','axis').attr('transform',`translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat(fmt).tickSizeOuter(0));
  marks.forEach(v=>s.append('line').attr('x1',m.l).attr('x2',w-m.r).attr('y1',y(v)).attr('y2',y(v)).attr('stroke','var(--muted)').attr('stroke-width',.6).attr('stroke-dasharray','1 3'));
  for(const se of ser){
    const pts=se.pts.filter(p=>p[0]>=x0);const ln=d3.line().defined(p=>p[1]!=null).x(p=>x(p[0])).y(p=>y(p[1]));
    if(!se.dots)s.append('path').attr('d',ln(pts)).attr('fill','none').attr('stroke',se.color||'var(--accent)').attr('stroke-width',se.w||1.8).attr('class',se.dash?'proj':null);
    else pts.forEach(p=>p[1]!=null&&s.append('circle').attr('cx',x(p[0])).attr('cy',y(p[1])).attr('r',2.8).attr('fill',se.color));
  }
  s.append('line').attr('class','now').attr('x1',x(S.year)).attr('x2',x(S.year)).attr('y1',m.t).attr('y2',h-m.b);
}
function stackChart(el,P,x0,mode){
  const w=el.clientWidth||360,h=140,m={l:40,r:8,t:6,b:18};
  const rows=YRS.filter(y=>y>=x0).map(y=>{const p=P(y);if(!p)return null;const a=ageGroups(p.M,p.F);return mode==='p'?{y,u:a.u/a.tot*100,w:a.w/a.tot*100,o:a.o/a.tot*100}:{y,...a}}).filter(Boolean);
  if(!rows.length){el.innerHTML='';return}
  const s=d3.select(el).html('').append('svg').attr('class','chart').attr('viewBox',`0 0 ${w} ${h}`);
  const st=d3.stack().keys(['u','w','o'])(rows);
  const x=d3.scaleLinear([x0,Y1],[m.l,w-m.r]),y=d3.scaleLinear([0,d3.max(st[2],d=>d[1])],[h-m.b,m.t]).nice();
  const cols={u:'#10b981',w:'#94a3b8',o:'#f59e0b'};
  st.forEach(l=>s.append('path').attr('d',d3.area().x(d=>x(d.data.y)).y0(d=>y(d[0])).y1(d=>y(d[1]))(l)).attr('fill',cols[l.key]).attr('opacity',.85));
  s.append('g').attr('class','axis').attr('transform',`translate(0,${h-m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat(d3.format('d')).tickSizeOuter(0));
  s.append('g').attr('class','axis').attr('transform',`translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat(mode==='p'?d=>d+'%':v=>fmtPop(v)).tickSizeOuter(0));
  s.append('line').attr('class','now').attr('x1',x(S.year)).attr('x2',x(S.year)).attr('y1',m.t).attr('y2',h-m.b);
}
function ptip(){let t=document.getElementById('ptip');if(!t){t=document.createElement('div');t.id='ptip';t.className='ptip';t.hidden=true;document.body.appendChild(t);
  document.addEventListener('scroll',()=>t.hidden=true,true);}return t}
function pyramid(el,cur,cmp,mode,cmpLabel){
  const w=el.clientWidth||360,h=250,mid=w/2,m={t:4,b:16},n=21,bh=(h-m.t-m.b)/n;
  const s=d3.select(el).html('').append('svg').attr('class','chart').attr('viewBox',`0 0 ${w} ${h}`);
  if(!cur){s.append('text').attr('x',mid).attr('y',h/2).attr('text-anchor','middle').attr('fill','var(--muted)').text('no estimate for this year');return}
  const tot=a=>d3.sum(a.M)+d3.sum(a.F),val=(a,sx,i)=>mode==='p'?a[sx][i]/tot(a)*100:a[sx][i];
  /* an outline of another area is always compared as shares */
  const cv=(a,sx,i)=>mode==='p'||cmp?.share?a[sx][i]/tot(a)*(mode==='p'?100:tot(cur)):a[sx][i];
  let mx=0;for(let i=0;i<n;i++)mx=Math.max(mx,val(cur,'M',i),val(cur,'F',i),...(cmp?[cv(cmp,'M',i),cv(cmp,'F',i)]:[]));
  const x=d3.scaleLinear([0,mx*1.05],[0,mid-30]);
  for(let i=0;i<n;i++){const yy=h-m.b-(i+1)*bh;
    s.append('rect').attr('x',mid-14-x(val(cur,'M',i))).attr('y',yy+.5).attr('width',x(val(cur,'M',i))).attr('height',bh-1).attr('fill','var(--m)');
    s.append('rect').attr('x',mid+14).attr('y',yy+.5).attr('width',x(val(cur,'F',i))).attr('height',bh-1).attr('fill','var(--f)');
    if(i%2===0)s.append('text').attr('x',mid).attr('y',yy+bh-1.5).attr('text-anchor','middle').attr('font-size',9).attr('fill','var(--muted)').text(i===20?'100+':i*5);
  }
  if(cmp){const line=(sx,dir)=>{const pts=[];for(let i=0;i<n;i++){const yy=h-m.b-(i+1)*bh,xx=dir<0?mid-14-x(cv(cmp,sx,i)):mid+14+x(cv(cmp,sx,i));pts.push([xx,yy+bh],[xx,yy]);}return d3.line()(pts)};
    s.append('path').attr('d',line('M',-1)).attr('fill','none').attr('stroke','var(--ink)').attr('stroke-width',1.1);
    s.append('path').attr('d',line('F',1)).attr('fill','none').attr('stroke','var(--ink)').attr('stroke-width',1.1);}
  /* hover / tap an age group for exact numbers */
  const tip=ptip(),fmtN=v=>v>=1e3?fmtPop(v):v>=10?Math.round(v)+' k':Math.round(v*1e3).toLocaleString('en-US');
  const hl=s.append('rect').attr('x',0).attr('width',w).attr('height',bh).attr('fill','var(--ink)').attr('opacity',0).attr('pointer-events','none');
  const T=tot(cur),TC=cmp?tot(cmp):0;
  for(let i=0;i<n;i++){const yy=h-m.b-(i+1)*bh;
    const show=ev=>{hl.attr('y',yy).attr('opacity',.08);
      const mm=cur.M[i],ff=cur.F[i],a=mm+ff,lab=i===20?'100+':`${i*5}–${i*5+4}`;
      let c='';if(cmp){const cm=cmp.M[i],cf=cmp.F[i],ca=cm+cf;
        c=`<div class="pt-c"><span>${cmpLabel||'outline'}</span>${cmp.share?'':fmtN(ca)+' · '}${(ca/TC*100).toFixed(1)}%${cmp.share?'':` <em>${ca?d3.format('+.0%')(a/ca-1):''}</em>`}</div>`;}
      tip.innerHTML=`<b>Age ${lab}</b><div class="pt-r"><i style="background:var(--m)"></i>Men <span>${fmtN(mm)}</span></div><div class="pt-r"><i style="background:var(--f)"></i>Women <span>${fmtN(ff)}</span></div><div class="pt-r">Total <span>${fmtN(a)} · ${(a/T*100).toFixed(1)}%</span></div><div class="pt-r small muted">${mm&&ff?Math.round(mm/ff*100)+' men per 100 women':''}</div>${c}`;
      tip.hidden=false;const r=tip.getBoundingClientRect(),X=Math.min(innerWidth-r.width-8,Math.max(8,ev.clientX-r.width/2)),Y=ev.clientY-r.height-14;
      tip.style.left=X+'px';tip.style.top=(Y<8?ev.clientY+18:Y)+'px'};
    s.append('rect').attr('x',0).attr('y',yy).attr('width',w).attr('height',bh).attr('fill','transparent').style('cursor','pointer')
      .on('mousemove click',show).on('mouseleave',()=>{tip.hidden=true;hl.attr('opacity',0)});
  }
  s.append('text').attr('x',4).attr('y',h-3).attr('font-size',10).attr('fill','var(--muted)').text('Men');
  s.append('text').attr('x',w-4).attr('y',h-3).attr('text-anchor','end').attr('font-size',10).attr('fill','var(--muted)').text('Women');
}
const group5=a=>{const o=[];for(let i=0;i<100;i+=5)o.push(d3.sum(a.slice(i,i+5)));o.push(a[100]);return o};
const segBtns=(id,opts,cur)=>`<span class="aseg" id="${id}">${opts.map(([v,t])=>`<button data-v="${v}" aria-pressed="${String(cur)===String(v)}">${t}</button>`).join('')}</span>`;

/* ---------- panel ---------- */
async function renderPanel(){
  const P=$('panel');
  if(!S.loc){renderWorldPanel(P);return}
  const token=Symbol();renderPanel.t=token;
  const E=await buildEntity();if(renderPanel.t!==token)return;
  const L=E.L,isReg=E.kind==='region';
  const parentName=isReg?(E.parent?E.parent.n:L.n):null;
  const crumb=isReg?`<a href="#" id="up">${E.parent?L.n+' › '+E.parent.n:L.n}</a> ›`:'';
  if(isReg&&E.noPop){renderRegionTfrOnly(P,E,crumb);return}
  const Pj=projectEntity(E),SR=series(E,Pj),yi=S.year-Y0;
  const x0=isReg?E.H0:Y0;
  const yr=Math.max(isReg?E.H0:Y0,S.year);
  const pyrNow=SR.pyr(yr),ag=pyrNow?ageGroups(pyrNow.M,pyrNow.F):null;
  const tfrNow=SR.tfr(S.year),popNow=SR.pop[yr-Y0],medNow=SR.med[yr-Y0];
  if(S.tfrT==null)S.tfrT=+(E.tfrPath(E.latestY)).toFixed(2);
  const end=Pj[Pj.length-1],today=Pj[Math.min(Pj.length-1,NOW-BASE)],pk=Pj.reduce((a,b)=>b.pop>a.pop?b:a);
  const o65=o=>(d3.sum(o.M.slice(65))+d3.sum(o.F.slice(65)))/o.pop*100;
  const gen=(t=>[100,t*50,t*t*25,t*t*t*12.5])(E.tfrPath(Math.min(E.latestY,NOW)));
  const srcNote=isReg?(()=>{const s=srcOfIn(E.sub,E.reg,E.reported.length?E.reported[E.reported.length-1][0]:null);return s?`Latest reported: ${E.reported[E.reported.length-1][0]}, ${s.url?`<a href="${s.url}" target="_blank" rel="noopener">${s.source}</a>`:s.source}.`:''})():'';
  const fertText=S.fert==='default'?(isReg?`Starts from the latest figure (${fmt2(E.tfrPath(E.latestY))} in ${E.latestY}) and follows the UN path for ${L.n}, keeping its level relative to the country: ${fmt2(Pj.tf(2100))} in 2100.`:`UN World Population Prospects 2024, medium variant: ${fmt2(Pj.tf(2100))} in 2100.`):S.fert==='const'?`Stays at ${fmt2(Pj.tf(E.latestY))} for the whole projection.`:`Moves in a straight line to ${(+S.tfrT).toFixed(2)} by ${S.tfrY}, then stays there.`;
  P.innerHTML=`
    <p class="sub" style="margin:0">${crumb}</p>
    <h2>${E.name}</h2><p class="sub">${isReg?`${E.level} of ${parentName} · population estimated from ${L.n}`:`${S.year} · UN WPP 2024 ${S.year>2023?'projection':'estimate'}`}${!isReg&&SUB?` · click a ${SUB.level} on the map`:''}${isReg&&SUB2==null&&SUB?.children&&!E.parent?' · click a county':''}</p>
    <div class="kpis k4"><div class="kpi"><b><i class="dot" style="background:${tfrNow!=null?color(tfrNow):'transparent'}"></i>${fmt2(tfrNow)}</b><span>fertility rate</span></div><div class="kpi"><b>${fmtPop(popNow)}</b><span>population</span></div><div class="kpi"><b>${medNow!=null?medNow.toFixed(1):'–'}</b><span>median age</span></div><div class="kpi"><b>${ag?Math.round(ag.o/ag.tot*100)+'%':'–'}</b><span>aged 65+</span></div></div>
    ${isReg?`<p class="src" style="margin:-4px 0 8px">${srcNote} ${E.sub.tj?'Regional figures compiled by <a href="https://tfr.theojaffee.net/" target="_blank" rel="noopener">Theo Jaffee (TFR Atlas)</a>.':''}</p>`:''}
    <div class="blk"><h3>Population pyramid <span>${segBtns('pcmp',[['start',isReg?'vs '+BASE:'vs UN'],...(isReg?[['parent','vs '+(E.parent?E.parent.n:L.n)]]:[['2024','vs 2024']]),['1950',isReg?'vs '+E.H0:'vs 1950'],['none','—']],S.pyrCmp)} ${segBtns('pmode',[['n','People'],['p','%']],S.pyrMode)}</span></h3><div id="c-pyr"></div></div>
    <div class="blk"><h3>${E.name} projections <span>${segBtns('scn',[[0,'Off'],[1,'On']],+S.scn)}</span></h3>
      ${S.scn?`<div class="scenario">
        <div class="lbl">Fertility</div>${segBtns('fert',[['default','Default'],['const','Constant'],['custom','Custom']],S.fert)}
        ${S.fert==='custom'?`<label>Target <input type="range" id="tfrT" min="0.5" max="8" step="0.05" value="${S.tfrT}"><output>${(+S.tfrT).toFixed(2)}</output></label><label>Reached by <input type="range" id="tfrY" min="${E.latestY+1}" max="2100" step="1" value="${Math.max(S.tfrY,E.latestY+1)}"><output>${Math.max(S.tfrY,E.latestY+1)}</output></label>`:''}
        <p class="muted small">${fertText}</p>
        <div class="lbl">Migration</div>${segBtns('mig',[[0,'None'],[0.5,'Half'],[1,'UN'],[2,'Double']],S.mig)}
        <p class="muted small">${isReg?`UN migration for ${L.n}, scaled to this area's population: ${d3.format('+,.1~f')(((E.loc.mig[NOW-Y0]||0)*E.migK*S.mig))}k people a year (net). Moves within ${L.n} aren't modeled.`:`UN net migration: ${d3.format('+,.0f')((E.loc.mig[NOW-Y0]||0)*S.mig)}k people a year in ${NOW}.`}</p>
        <div class="lbl">Life expectancy</div>${segBtns('e0',[['rise','Keeps rising'],['frozen','Frozen at '+BASE]],S.e0)}
        <p><button class="abtn" id="reset-scn">Reset all</button></p>
      </div>`:`<p class="muted small" style="margin:4px 0 8px">${isReg?`Default: fertility keeps its level relative to ${L.n} on the UN path; UN migration scaled by population.`:'Showing the UN medium projection.'} Turn on to change fertility, migration and life expectancy.</p>`}
      <div class="kpis k4"><div class="kpi"><b>${fmtPop(end.pop)}</b><span>population 2100 · ${d3.format('+.0%')(end.pop/today.pop-1)} vs today</span></div><div class="kpi"><b>${pk.year>=2100?'Not yet':pk.year<=NOW?'Past':pk.year}</b><span>${pk.year>=2100?'still growing in 2100':'peak '+fmtPop(pk.pop)}</span></div><div class="kpi"><b>${fmtPop(Pj[Pj.length-2].births)}</b><span>births per year, 2099 · today ${fmtPop(today.births??Pj[1].births)}</span></div><div class="kpi"><b>${Math.round(o65(end))}%</b><span>aged 65+, 2100 · today ${Math.round(o65(today))}% · median ${end.med.toFixed(0)}</span></div></div>
    </div>
    <div class="blk"><h3>Generations</h3><p class="muted small">At a fertility rate of ${fmt2(gen[1]/50)}, every 100 people have ${Math.round(gen[1])} children, ${Math.round(gen[2])} grandchildren and ${Math.round(gen[3])} great-grandchildren. Ignores mortality and migration.</p>
      <div class="gens">${gen.map((v,i)=>`<div><b>${Math.round(v).toLocaleString('en-US')}</b><span>${['Parents','Children','Grandchildren','Great-grandchildren'][i]}</span><i style="height:${Math.max(3,Math.min(60,v/Math.max(...gen)*60))}px"></i></div>`).join('')}</div></div>
    <div class="blk"><h3>Population by age <span>${segBtns('smode',[['n','Count'],['p','Share']],S.stackMode||'n')}</span></h3><div id="c-stack"></div><div class="keyline"><span><i style="color:#f59e0b"></i>65+</span><span><i style="color:#94a3b8"></i>15–64</span><span><i style="color:#10b981"></i>under 15</span>${isReg?'<span>estimated</span>':''}</div></div>
    <div class="blk"><h3>Fertility rate</h3><div id="c-tfr"></div><div class="keyline">${isReg?`<span><i style="color:var(--accent)"></i>${L.n}</span><span><i style="color:#f59e0b"></i>${E.name}</span><span><i class="d" style="color:#f59e0b"></i>projection</span><span>● reported</span>`:`<span><i style="color:var(--accent)"></i>UN</span>${S.scn?'<span><i class="d" style="color:#f59e0b"></i>your scenario</span>':''}`}<span>dotted: 2.1</span></div></div>
    <div class="blk"><h3>Births and deaths <span class="muted" style="font-weight:400">per year</span></h3><div id="c-bd"></div><div class="keyline"><span><i style="color:#10b981"></i>births</span><span><i style="color:#ef4444"></i>deaths</span></div></div>
    <div class="blk"><h3>Median age</h3><div id="c-med"></div></div>
    <div class="blk"><h3>Old-age dependency <span class="muted" style="font-weight:400">65+ per 100 aged 15–64</span></h3><div id="c-oadr"></div></div>
    <p class="src">${isReg?`Area estimates: population = ${L.n} (UN WPP 2024) × the area's share of population (GHS-POP); ages = ${L.n}'s pyramid with each cohort scaled by the area's fertility relative to the country around its birth year. Projection: the same cohort-component model as for countries.`:'Source: UN World Population Prospects 2024 (estimates 1950–2023, medium variant 2024–2100).'} Shaded area: projection.</p>`;
  const orange='#f59e0b';
  const Ys=YRS;
  const tfrSer=isReg?[{pts:Ys.map(y=>[y,tfrOf(code0(),y)]),w:1.3},{pts:Ys.filter(y=>y>=E.latestY).map(y=>[y,Pj.tf(y)]),color:orange,dash:1},{pts:E.reported,color:orange,dots:1}]
    :[{pts:Ys.map(y=>[y,L.tfr[y-Y0]])},...(S.scn?[{pts:Ys.filter(y=>y>=BASE).map(y=>[y,Pj.tf(y)]),color:orange,dash:1}]:[])];
  lineChart($('c-tfr'),tfrSer,{marks:[2.1],x0});
  lineChart($('c-bd'),[{pts:Ys.map(y=>[y,SR.births[y-Y0]]),color:'#10b981'},{pts:Ys.map(y=>[y,SR.deaths[y-Y0]]),color:'#ef4444'}],{fmt:v=>fmtPop(v),x0});
  lineChart($('c-med'),[{pts:Ys.map(y=>[y,SR.med[y-Y0]])}],{fmt:d3.format('d'),x0,yMin:null});
  lineChart($('c-oadr'),[{pts:Ys.map(y=>[y,SR.oadr[y-Y0]])}],{fmt:d3.format('d'),x0});
  stackChart($('c-stack'),SR.pyr,x0,S.stackMode||'n');
  /* pyramid outline */
  let cmp=null;
  if(S.pyrCmp==='start')cmp=isReg?SR.pyr(BASE):(S.scn&&S.year>=BASE?{M:E.loc.pyr.M[yi],F:E.loc.pyr.F[yi]}:null);
  else if(S.pyrCmp==='parent'&&isReg){const pp=E.parent?null:{M:E.loc.pyr.M[Math.max(0,yr-Y0)],F:E.loc.pyr.F[Math.max(0,yr-Y0)]};cmp=pp?{...pp,share:1}:null;}
  else if(S.pyrCmp==='2024')cmp={M:E.loc.pyr.M[BASE-Y0],F:E.loc.pyr.F[BASE-Y0]};
  else if(S.pyrCmp==='1950')cmp=SR.pyr(isReg?E.H0:1950);
  const cmpLabel={start:isReg?'in '+BASE:(S.scn?'UN projection':''),parent:parentName+' (shape)','2024':'in 2024','1950':'in '+(isReg?E.H0:1950)}[S.pyrCmp];
  pyramid($('c-pyr'),pyrNow,cmp,S.pyrMode,cmpLabel);
  /* controls */
  const on=(id,f)=>P.querySelectorAll('#'+id+' button').forEach(b=>b.onclick=()=>f(b.dataset.v));
  on('scn',v=>{S.scn=v==='1';syncAll();});
  on('fert',v=>{S.fert=v;syncAll();});on('mig',v=>{S.mig=+v;syncAll();});on('e0',v=>{S.e0=v;syncAll();});
  on('pmode',v=>{S.pyrMode=v;renderPanel();});on('pcmp',v=>{S.pyrCmp=v;renderPanel();});on('smode',v=>{S.stackMode=v;renderPanel();});
  const rs=$('reset-scn');if(rs)rs.onclick=()=>{S.fert='default';S.mig=1;S.e0='rise';S.tfrT=null;syncAll();};
  const up=$('up');if(up)up.onclick=e=>{e.preventDefault();if(S.county)S.county=null;else S.region=null;syncAll(true);};
  const bindRange=(id,key)=>{const el=$(id);if(!el)return;el.oninput=()=>{el.nextElementSibling.textContent=key==='tfrT'?(+el.value).toFixed(2):el.value};el.onchange=()=>{S[key]=+el.value;syncAll();};};
  bindRange('tfrT','tfrT');bindRange('tfrY','tfrY');
}
const code0=()=>S.loc;
function renderRegionTfrOnly(P,E,crumb){
  const L=E.L,r=E.reg,sub=E.sub,v=regionValue(r,S.year),ys=E.reported.map(p=>p[0]);
  P.innerHTML=`<p class="sub" style="margin:0">${crumb}</p><h2>${r.n}</h2><p class="sub">${E.level} of ${E.parent?E.parent.n:L.n}</p>
    <div class="kpis"><div class="kpi"><b>${v?fmt2(v.v):'–'}</b><span>TFR ${v&&!v.exact?'(scaled from '+v.y+')':S.year}</span></div><div class="kpi"><b>${fmt2(tfrOf(S.loc,S.year))}</b><span>${L.n} (UN)</span></div><div class="kpi"><b>${ys.length?ys[0]+'–'+ys[ys.length-1]:'–'}</b><span>years with data</span></div></div>
    <div class="blk"><h3>Fertility rate</h3><div id="c-rt"></div></div>
    <div class="blk"><h3>Data by year</h3><table style="font-size:12.5px"><tbody>${ys.slice().reverse().map(y=>{const s=sub.sources[r.src?.[y]];return `<tr><td>${y}</td><td class="num">${fmt2(r.tfr[y])}</td><td>${s?(s.url?`<a href="${s.url}" target="_blank" rel="noopener">${s.source}</a>`:s.source):''}</td></tr>`}).join('')}</tbody></table></div>
    <p class="src">${sub.tj?'Regional figures compiled by <a href="https://tfr.theojaffee.net/" target="_blank" rel="noopener">Theo Jaffee (TFR Atlas)</a>. ':''}No population estimate for this area yet.</p>`;
  const up=$('up');if(up)up.onclick=e=>{e.preventDefault();if(S.county)S.county=null;else S.region=null;syncAll(true);};
  lineChart($('c-rt'),[{pts:YRS.map(y=>[y,tfrOf(S.loc,y)]),w:1.4},{pts:E.reported,color:'#f59e0b',dots:1}],{marks:[2.1]});
}
/* source table for any area (kept from the first version) */
function sourcesTable(sub,r){const ys=Object.keys(r.tfr).map(Number).sort((a,b)=>b-a);return ys.map(y=>{const s=sub.sources[r.src?.[y]];return `<tr><td>${y}</td><td class="num">${fmt2(r.tfr[y])}</td><td>${s?(s.url?`<a href="${s.url}" target="_blank" rel="noopener">${s.source}</a>`:s.source):''}</td></tr>`}).join('')}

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
