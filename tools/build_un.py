import pyreadr,pandas as pd,numpy as np,json,os,sys
D='/tmp/wpp/data/'; OUT=sys.argv[1]
r=lambda n:list(pyreadr.read_r(D+n+'.rda').values())[0]
u=pd.read_csv(D+'UNlocations.txt',sep='\t')
names=dict(zip(u.country_code,u.name)); ltype=dict(zip(u.country_code,u.location_type))
keep=set(u[u.location_type.isin([0,2,4])].country_code)
tfr=pd.concat([r('tfr1dt'),r('tfrproj1dt')[['country_code','year','tfr']]])
misc=pd.concat([r('misc1dt'),r('miscproj1dt')])
e0=pd.concat([r('e01dt'),r('e0proj1dt')[['country_code','year','e0M','e0F','e0B']]])
mig=pd.concat([r('mig1dt'),r('migproj1dt')[['country_code','year','mig']]])
pa=r('popAge1dt'); pa=pa[pa.year>=1950][['country_code','year','age','popM','popF']]
pp=r('popprojAge1dt')[['country_code','year','age','popM','popF']]
pp['year']=pp.year.astype(int); pp=pp[pp.year>2023]
P=pd.concat([pa,pp]); P=P[P.country_code.isin(keep)]
mx=r('mx1dt'); mx=mx[mx.country_code.isin(keep)]
ma=r('migprojAge1dt'); ma=ma[ma.country_code.isin(keep)&(ma.year>=2024)]
pf=r('percentASFR1dt'); pf=pf[pf.country_code.isin(keep)]
PG=dict(tuple(P.groupby('country_code'))); MG=dict(tuple(mx.groupby('country_code'))); FG=dict(tuple(pf.groupby('country_code'))); AG=dict(tuple(ma.groupby('country_code')))
print('loaded',flush=True)
Y=list(range(1950,2101))
def ser(df,col,code,nd=3):
    s=df[df.country_code==code].set_index('year')[col].reindex(Y)
    return [None if pd.isna(v) else round(float(v),nd) for v in s]
os.makedirs(OUT+'/loc',exist_ok=True)
summary={'years':Y,'loc':{}}
tg=tfr.groupby('country_code'); 
for code in sorted(keep):
    if code not in tg.groups: continue
    if code not in PG: continue
    p=PG[code]
    tot=p.groupby('year')[['popM','popF']].sum().reindex(Y)
    pop=(tot.popM+tot.popF)
    summary['loc'][str(code)]={'n':names[code],'t':int(ltype[code]),
        'tfr':ser(tfr,'tfr',code,2),'pop':[round(float(v),1) for v in pop]}
    # medians / OADR
    med=[];oadr=[];pyr={'M':[],'F':[]}
    for y,g in p.groupby('year'):
        g=g.sort_values('age'); b=(g.popM+g.popF).values; c=np.cumsum(b); h=c[-1]/2
        i=int(np.searchsorted(c,h)); prev=c[i-1] if i>0 else 0
        med.append(round(i+(h-prev)/b[i],1))
        a=g.age.values; oadr.append(round(float(b[a>=65].sum()/b[(a>=15)&(a<65)].sum()*100),1))
        for s,col in (('M','popM'),('F','popF')):
            v=g[col].values; grp=[v[k:k+5].sum() for k in range(0,100,5)]+[v[100:].sum()]
            pyr[s].append([round(float(x),1) for x in grp])
    m=MG[code]; f=FG[code]
    def mxa(y,col):
        g=m[m.year==y].sort_values('age'); return [float('%.4g'%v) for v in g[col].values[:101]]
    def pfa(y):
        g=f[f.year==y].sort_values('age'); return {'a0':int(g.age.min()),'p':[round(float(v),4) for v in g.pasfr.values]}
    def migag(code):
        g=AG.get(code)
        if g is None: return None
        res={'M':[],'F':[]}
        for y,gy in g.groupby('year'):
            gy=gy.sort_values('age')
            for sx,col in (('M','migM'),('F','migF')):
                v=gy[col].values; res[sx].append([round(float(v[k:k+5].sum()),2) for k in range(0,100,5)]+[round(float(v[100:].sum()),2)])
        res['y0']=int(g.year.min()); return res
    base=p[p.year==2024].sort_values('age')
    loc={'n':names[code],'births':ser(misc,'births',code,1),'deaths':ser(misc,'deaths',code,1),
         'e0':ser(e0,'e0B',code,1),'mig':ser(mig,'mig',code,1),'med':med,'oadr':oadr,'pyr':pyr,
         'model':{'base':{'M':[round(float(v),2) for v in base.popM],'F':[round(float(v),2) for v in base.popF]},
                  'mx':{str(y):{'M':mxa(y,'mxM'),'F':mxa(y,'mxF')} for y in (2024,2030,2040,2050,2060,2075,2100)},
                  'mig':migag(code),
                  'pasfr':{str(y):pfa(y) for y in (2024,2050,2100)}}}
    json.dump(loc,open(f'{OUT}/loc/{code}.json','w'),separators=(',',':'))
json.dump(summary,open(OUT+'/summary.json','w'),separators=(',',':'))
print('done',len(summary['loc']))
