// How often is a wide enough entrance not enough? Written by the project's ChatGPT review, on the grid of study 1, 20 layouts with 8 exact answers each. npm run study:door
import {makeModel,type Ranges} from '../src/core/decide.ts'
import {writeFileSync} from 'node:fs'
const rows=[];let layout=0;
for(const [width,length] of [[66,110],[72,120]]) {
 const m=makeModel({width,length,axle:25})
 for(const e of [[60,90],[75,95],[80,90]])for(const h of [[90,105],[100,125]])for(const x of [[80,105],[90,120]]){
  if(e[1]>h[0])continue
  layout++
  const start=m.check({entrance:e,approach:h,exit:x,obstruction:[0,0]} as Ranges).verdict
  const q=([l,u]:number[])=>[.25,.75].map(t=>l+t*(u-l))
  for(const entrance of q(e))for(const approach of q(h))for(const exit of q(x)){
   const result=m.check({entrance:[entrance,entrance],approach:[approach,approach],exit:[exit,exit],obstruction:[0,0]}).verdict
   rows.push({layout,width,length,axle:25,entrance,approach,exit,start,wider:entrance>width,result})
  }
 }
}
for(const group of [rows,rows.filter(r=>r.start==='unresolved')]){
 const wide=group.filter(r=>r.wider)
 console.log({n:group.length,wide:wide.length,noPath:wide.filter(r=>r.result==='none').length,witnessed:wide.filter(r=>r.result==='witnessed').length,unique:new Set(group.map(({layout,start,...rest})=>JSON.stringify(rest))).size})
}
writeFileSync(new URL('./results/door-check.csv',import.meta.url),[Object.keys(rows[0]),...rows.map(r=>Object.values(r))].map(a=>a.join(',')).join('\n')+'\n')
