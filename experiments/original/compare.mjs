import {makeModel} from './src/core/decide.ts'
console.log("Rows per chair: adaptive, route order, widest first. Columns: scenarios, measurements, one-reply resolutions, disagreements with fully specified solver")
const keys=['entrance','approach','exit']
for(const [width,length] of [[66,110],[72,120]]){
 const m=makeModel({width,length,axle:25})
 const totals=Array.from({length:3},()=>[0,0,0,0])
 if(width===66)for(const exit of [[70,150],[88,88],[120,120],[130,130]]){
 const r={entrance:[84,84],approach:[100,110],exit,obstruction:[0,0]}
 console.log(exit,m.check(r).verdict,m.questions(r).map(q=>[q.key,q.resolves]))}
 for(const entrance of [[60,90],[75,95],[80,90]])for(const approach of [[90,105],[100,125]])for(const exit of [[80,105],[90,120]]){
 if(entrance[1]>approach[0])continue
 const r={entrance,approach,exit,obstruction:[0,0]}
 if(m.check(r).verdict!=='unresolved')continue
 for(let i=0;i<8;i++){
 const exact={...r}
 keys.forEach((k,j)=>{const [a,b]=r[k],v=a+(b-a)*((i>>j)&1?0.75:0.25);exact[k]=[v,v]})
 for(let p=0;p<3;p++){
 const s={...r};let n=0
 while(m.check(s).verdict==='unresolved'){
 const open=keys.filter(k=>s[k][1]>s[k][0]),span=k=>s[k][1]-s[k][0]
 const k=p===0?m.questions(s)[0].key:p===1?open[0]:open.sort((a,b)=>span(b)-span(a))[0]
 s[k]=exact[k];n++}
 const z=totals[p];z[0]++;z[1]+=n;z[2]+=+(n===1);z[3]+=+(m.check(s).verdict!==m.check(exact).verdict)
 }}}
 console.log(width,totals)
}
