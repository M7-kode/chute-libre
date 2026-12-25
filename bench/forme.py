# Contrôle strict : une formule compte si, ses constantes réajustées, elle retombe sur la vraie loi (écart < 1e-6).
#   python3 bench/forme.py      (demande numpy et scipy)
import json,re,subprocess,pathlib,numpy as np
from scipy.optimize import least_squares
B=pathlib.Path(__file__).resolve().parent; R=str(B/'resultats')+'/'
from math import pi
sqrt=np.sqrt;exp=np.exp;cos=np.cos;log=np.log;sin=np.sin
def conv(t):
    t=t.replace('−','-').replace(' ','').replace(',','.').replace('·10^-','e-').replace('·10^','e').replace('·','*')
    t=re.sub(r'√([A-Za-z])',r'sqrt(\1)',t).replace('√','sqrt')
    P=[]
    def rep(m):
        P.append(float(m.group(0))); return f'P[{len(P)-1}]'
    t=re.sub(r'(?<![A-Za-z\[])(\d+\.?\d*(?:e-?\d+)?)',rep,t)
    t=re.sub(r'\](?=pi|π|[A-Za-z(])',']*',t).replace('π','pi').replace('^','**'); return t,P
data=json.loads(subprocess.run(['node','--input-type=module','-e',"""
import fs from 'node:fs'; let s=fs.readFileSync(process.argv[1],'utf8'); const i=s.indexOf('const LAWS'); if(i<0) throw 'nolaws'; 
let d=0,j=s.indexOf('[',i),k=j; for(;k<s.length;k++){if(s[k]=='[')d++; if(s[k]==']'&&--d==0)break;} const mk=(name,vars,dom,f)=>({name,vars,dom,f}); const L=new Function('L','return '+s.slice(j,k+1))(mk); let q=1;const u=()=>(q=q*16807%2147483647)/2147483647;
console.log(JSON.stringify(L.map(l=>{const p=Array.from({length:60},()=>l.dom.map(([a,b])=>a+(b-a)*u()));return{name:l.name,vars:l.vars,p,y:p.map(v=>l.f(...v))}})))""",str(B/"loi.js")],capture_output=True,text=True).stdout or '[]'); assert len(data)==16
out={}
for f in ('loi-sans-bruit','loi-bruit-1pc'):
    d=json.load(open(R+f+'.json')); out[f]={}
    for L,D in zip(d['laws'],data):
        X=np.array(D['p']); y=np.array(D['y']); env={v:X[:,i] for i,v in enumerate(D['vars'])}; ok=0
        for t in L['found']:
            e,P=conv(t); c=compile(e,'f','eval'); G=globals()
            def res(P):
                with np.errstate(all='ignore'): v=eval(c,{**G,**env,'P':P}); return np.nan_to_num((v-y)/np.abs(y).max(),nan=9,posinf=9,neginf=9)*np.ones(len(y))
            e0=np.sqrt(np.mean(res(P)**2)); r=np.sqrt(np.mean(least_squares(res,P,x_scale=np.maximum(np.abs(P),1e-3) if P else 1.,xtol=1e-14,ftol=1e-14,gtol=1e-14).fun**2)) if P else e0; ok+=int(min(r,e0)<1e-6)
        out[f][L['law']]=[ok,L['ok'],L['runs'],L['median'],L['found'][0]]; print(f,L['law'],'forme',ok,'prédit',L['ok'],L['median'],L['found'])
json.dump(out,open(R+'formes.json','w'),ensure_ascii=False)
