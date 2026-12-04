/* Cohort-component projection, single years of age 0..100+, annual steps from mid-2024.
   Inputs come from UN WPP 2024 (base population, mortality anchors, fertility age pattern, net migration). */
(function(global){'use strict';
const A=101;
function lerp(a,b,t){return a+(b-a)*t}
function mxAt(model,y,sex){
  const ks=Object.keys(model.mx).map(Number).sort((a,b)=>a-b);
  if(y<=ks[0])return model.mx[ks[0]][sex];
  for(let i=0;i<ks.length-1;i++){
    if(y<=ks[i+1]){const t=(y-ks[i])/(ks[i+1]-ks[i]),a=model.mx[ks[i]][sex],b=model.mx[ks[i+1]][sex];
      return a.map((v,k)=>Math.exp(lerp(Math.log(Math.max(v,1e-7)),Math.log(Math.max(b[k],1e-7)),t)));}
  }
  return model.mx[ks[ks.length-1]][sex];
}
function pasfrAt(model,y){
  const ks=Object.keys(model.pasfr).map(Number).sort((a,b)=>a-b);
  let i=0;while(i<ks.length-2&&y>ks[i+1])i++;
  const t=Math.max(0,Math.min(1,(y-ks[i])/(ks[i+1]-ks[i])));
  const a=model.pasfr[ks[i]],b=model.pasfr[ks[i+1]],out=new Array(A).fill(0);
  a.p.forEach((v,k)=>out[a.a0+k]+=v*(1-t));b.p.forEach((v,k)=>out[b.a0+k]+=v*t);
  const s=out.reduce((x,y)=>x+y,0)||1;return out.map(v=>v/s);
}
/* simple net-migration age profile (young-adult peak, children follow parents) */
const MIGP=(()=>{const p=[];for(let x=0;x<A;x++){p.push(0.015*Math.exp(-0.12*x)+0.08*Math.exp(-0.17*(x-21)-Math.exp(-0.45*(x-21)))+0.0004);}
  const s=p.reduce((a,b)=>a+b,0);return p.map(v=>v/s);})();
const SRB=1.05;
/* opts: tfr(year)->number, migScale, years (to) */
function project(loc,opts){
  const m=loc.model,Y0=2024,Y1=opts.to||2100;
  let M=m.base.M.slice(),F=m.base.F.slice();
  const out=[];
  const migUN=y=>{const v=loc.mig[y-1950];return v==null?0:v};
  const snap=(y,B,D)=>{const tot=M.reduce((a,b)=>a+b,0)+F.reduce((a,b)=>a+b,0);
    const all=M.map((v,i)=>v+F[i]);let c=0,med=0;for(let i=0;i<A;i++){if(c+all[i]>=tot/2){med=i+(tot/2-c)/all[i];break}c+=all[i]}
    let w=0,o=0;for(let i=15;i<65;i++)w+=all[i];for(let i=65;i<A;i++)o+=all[i];
    out.push({year:y,pop:tot,births:B,deaths:D,med,oadr:o/w*100,M:M.slice(),F:F.slice()});};
  snap(Y0,null,null);
  for(let y=Y0;y<Y1;y++){
    const my=opts.mxFrozen?Y0:y+.5,mM=mxAt(m,my,'M'),mF=mxAt(m,my,'F'),pf=pasfrAt(m,y+.5),T=opts.tfr(y+.5);
    const nM=new Array(A).fill(0),nF=new Array(A).fill(0);let D=0;
    for(let a=0;a<A-1;a++){const sM=Math.exp(-mM[a]),sF=Math.exp(-mF[a]);nM[a+1]+=M[a]*sM;nF[a+1]+=F[a]*sF;D+=M[a]*(1-sM)+F[a]*(1-sF);}
    const sM=Math.exp(-mM[A-1]),sF=Math.exp(-mF[A-1]);nM[A-1]+=M[A-1]*sM;nF[A-1]+=F[A-1]*sF;D+=M[A-1]*(1-sM)+F[A-1]*(1-sF);
    let B=0;for(let a=10;a<55;a++)B+=(F[a]+nF[a])/2*T*pf[a];
    const bM=B*SRB/(1+SRB),bF=B/(1+SRB),s0M=Math.exp(-mM[0]/2),s0F=Math.exp(-mF[0]/2);
    nM[0]=bM*s0M;nF[0]=bF*s0F;D+=bM*(1-s0M)+bF*(1-s0F);
    const k=opts.migScale??1,mg=m.mig,i=mg?y+1-mg.y0:-1;
    if(mg&&i>=0&&i<mg.M.length){
      for(let a=0;a<A;a++){const gi=Math.min(20,Math.floor(a/5)),w=gi===20?1:5;
        nM[a]=Math.max(0,nM[a]+k*mg.M[i][gi]/w);nF[a]=Math.max(0,nF[a]+k*mg.F[i][gi]/w);}
    }else{const g=migUN(y+1)*k;for(let a=0;a<A;a++){nM[a]=Math.max(0,nM[a]+g/2*MIGP[a]);nF[a]=Math.max(0,nF[a]+g/2*MIGP[a]);}}
    M=nM;F=nF;snap(y+1,B,D);
  }
  return out;
}
global.TFRModel={project};
})(window);
