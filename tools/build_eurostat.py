# Build data/sub/<ISO3>.json for European countries from Eurostat demo_r_find3 (TFR by NUTS 3) + GISCO Nuts2json boundaries.
import json,sys,subprocess,os,collections
src,geo,out=sys.argv[1],sys.argv[2],sys.argv[3]
d=json.load(open(src))
dims=d['id'];size=d['size']
cat={k:d['dimension'][k]['category'] for k in dims}
idx={k:{v:i for v,i in cat[k]['index'].items()} for k in dims}
labels=cat['geo'].get('label',{})
vals=d['value']
# flat index
mult=[1]*len(dims)
for i in range(len(dims)-2,-1,-1): mult[i]=mult[i+1]*size[i+1]
def get(**kw):
    f=0
    for i,k in enumerate(dims):
        f+=idx[k][kw[k]] if k in kw else 0
    return vals.get(str(f)) if isinstance(vals,dict) else vals[f]
fixed={k:list(idx[k])[0] for k in dims if size[dims.index(k)]==1}; fixed['unit']='NR'
series=collections.defaultdict(dict)
for g in idx['geo']:
    if len(g)!=5: continue
    for t in idx['time']:
        v=get(**fixed,geo=g,time=t)
        if v is not None: series[g][int(t)]=round(float(v),2)
EU2ISO={'AT':'AUT','BE':'BEL','BG':'BGR','CH':'CHE','CY':'CYP','CZ':'CZE','DE':'DEU','DK':'DNK','EE':'EST','EL':'GRC','ES':'ESP','FI':'FIN','FR':'FRA','HR':'HRV','HU':'HUN','IE':'IRL','IS':'ISL','IT':'ITA','LI':'LIE','LT':'LTU','LU':'LUX','LV':'LVA','ME':'MNE','MK':'MKD','MT':'MLT','NL':'NLD','NO':'NOR','PL':'POL','PT':'PRT','RO':'ROU','RS':'SRB','SE':'SWE','SI':'SVN','SK':'SVK','TR':'TUR','AL':'ALB','UK':'GBR'}
LEVEL={'DEU':'district','FRA':'département','ITA':'province','ESP':'province','BEL':'arrondissement','POL':'subregion','GRC':'regional unit','TUR':'province','SRB':'district','NLD':'COROP region','PRT':'subregion'}
G=json.load(open(geo))
feats=collections.defaultdict(list)
for f in G['features']:
    cid=f['properties']['id']
    if cid in series: feats[cid[:2]].append(f)
SRC={'e':{'source':'Eurostat, fertility indicators by NUTS 3 region (demo_r_find3)','url':'https://ec.europa.eu/eurostat/databrowser/view/demo_r_find3/default/table'}}
index={}
os.makedirs(out,exist_ok=True)
for cc,fs in feats.items():
    iso=EU2ISO.get(cc)
    if not iso or len(fs)<2: continue
    regs={}
    for f in fs:
        i=f['properties']['id'];s=series[i]
        regs[i]={'n':f['properties']['na'],'tfr':{str(y):v for y,v in sorted(s.items())},'src':{str(y):'e' for y in s}}
        f['properties']={'id':i}
    tmp=f'/tmp/work/sub/{iso}.geojson';json.dump({'type':'FeatureCollection','features':fs},open(tmp,'w'))
    subprocess.run(['/tmp/npm/node_modules/.bin/mapshaper','-i',tmp,'-rename-layers','regions','-simplify','12%','keep-shapes','-o','format=topojson','quantization=1e5',tmp+'.topo.json'],check=True,capture_output=True)
    topo=json.load(open(tmp+'.topo.json'))
    lvl=LEVEL.get(iso,'region')
    ys=sorted({int(y) for r in regs.values() for y in r['tfr']})
    json.dump({'iso3':iso,'level':lvl,'n':len(regs),'sources':SRC,'regions':regs,'topo':topo},open(f'{out}/{iso}.json','w'),separators=(',',':'))
    index[iso]={'level':lvl,'n':len(regs),'first':ys[0],'latest':ys[-1]}
json.dump(index,open(out+'/index.eurostat.json','w'),indent=0)
print(len(index),'countries',sum(v['n'] for v in index.values()),'regions')
