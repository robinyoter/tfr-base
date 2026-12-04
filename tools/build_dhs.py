import json,collections,difflib,unicodedata,re,subprocess,os,sys
out=sys.argv[1]; skip=set(sys.argv[2].split(',')) if len(sys.argv)>2 else set()
H=json.load(open('/tmp/rawsrc/dhs_tfr_sub_page1.json'))['Data']
ISO=json.load(open('/tmp/work/dhs_iso.json'))
STOP={'region','province','state','division','department','departement','district','governorate','zone','prefecture','county','oblast','city','municipality','region de','of','the','de','du','des','la','le','d','autonomous','capital','territory','federal','special','central'}
def norm(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
    s=re.sub(r"[^a-z0-9 ]+"," ",s)
    w=[x for x in s.split() if x not in STOP]
    return ' '.join(w) or s.strip()
by=collections.defaultdict(lambda:collections.defaultdict(dict))  # iso -> survey -> label -> value
meta={}
for r in H:
    if r['CharacteristicCategory'].lower()!='region' or r['Value'] is None: continue
    iso=ISO[r['DHS_CountryCode']]; sid=r['SurveyId']
    lab=r['CharacteristicLabel'].lstrip('.').strip()
    by[iso][sid][lab]=r['Value']; meta[sid]=int(r['SurveyYear'])
index={}; os.makedirs(out,exist_ok=True); report=[]
for iso,surveys in by.items():
    if iso in skip: continue
    p=f'/tmp/gb/{iso}_1.geojson'
    if not os.path.exists(p): continue
    G=json.load(open(p)); feats=G['features']
    adm=[(f,norm(f['properties']['shapeName'])) for f in feats]
    regs={}; covered=collections.Counter()
    for i,(f,n) in enumerate(adm):
        rid=f"{iso}-{i}"; regs[rid]={'n':f['properties']['shapeName'],'tfr':{},'src':{}}
    for sid,labs in surveys.items():
        y=meta[sid]; L={norm(k):v for k,v in labs.items()}
        used=set()
        for i,(f,n) in enumerate(adm):
            m=None
            if n in L: m=n
            else:
                c=difflib.get_close_matches(n,list(L),1,0.84)
                if c: m=c[0]
            if m and m not in used:
                rid=f"{iso}-{i}"; regs[rid]['tfr'][str(y)]=round(float(L[m]),2); regs[rid]['src'][str(y)]=sid; used.add(m); covered[sid]+=1
    best=max(covered.values()) if covered else 0
    share=best/len(adm)
    report.append((iso,len(adm),best,round(share,2)))
    if share<0.6 or best<3: continue
    sources={sid:{'source':f'DHS Program, {sid} (TFR for the 3 years before the survey)','url':f'https://api.dhsprogram.com/rest/dhs/data?indicatorIds=FE_FRTR_W_TFR&breakdown=subnational&surveyIds={sid}'} for sid in covered}
    for i,(f,n) in enumerate(adm): f['properties']={'id':f"{iso}-{i}"}
    tmp=f'/tmp/work/sub/{iso}.dhs.geojson'; json.dump({'type':'FeatureCollection','features':feats},open(tmp,'w'))
    subprocess.run(['/tmp/npm/node_modules/.bin/mapshaper','-i',tmp,'-rename-layers','regions','-simplify','8%','keep-shapes','-o','format=topojson','quantization=1e5',tmp+'.topo.json'],check=True,capture_output=True)
    topo=json.load(open(tmp+'.topo.json'))
    ys=sorted({int(y) for r in regs.values() for y in r['tfr']})
    json.dump({'iso3':iso,'level':'region','n':len(regs),'sources':sources,'regions':regs,'topo':topo},open(f'{out}/{iso}.json','w'),separators=(',',':'))
    index[iso]={'level':'region','n':len(regs),'first':ys[0],'latest':ys[-1]}
json.dump(index,open(out+'/index.dhs.json','w'),indent=0)
print(len(index),'countries kept')
for r in sorted(report,key=lambda x:x[3]): print(*r)
