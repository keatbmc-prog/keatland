// Revised Hybrid, pp. 24–28. Checkpoints reconstruct props and actor marks on resume.
const step = (seconds, blocking, id) => ({
  seconds,
  actions:[
    ...(blocking ? [{type:'blocking',name:blocking}] : []),
    ...(id ? [{type:'dialogue',id:'accumulation.'+id}] : []),
  ],
});

export const accumulationBeats = [
  {id:'intake',steps:[
    step(6,'burst'), step(0,'brace','bottle'), step(0,'argue','look-at-me'),
    step(0,'point-valve','opened'), step(0,'argue','didnt'),
    step(0,'point-valve','emergency-only'), step(0,'argue','emergencies'),
    step(0,'brace','was-there'), step(1,'guitar'), step(0,'survey','now'),
  ]},
  {id:'wrist',steps:[
    step(1.25,'hoop'), step(0,'catch','hoop'), step(0,null,'hold'), step(0,null,'trying'),
    step(1.15,'tin'), step(0,'watch-keaten','no'), step(0,'point-tin','tin'), step(0,'pull-back','no-projects'),
    step(1.5,'cardboard'), step(0,'wave','hey'), step(0,'show-pen','found'),
    step(0,'release','motherfucker'), step(0,'grab-sleeve','no-dive'),
    step(0,'dive','keaten'), step(2.15,'wash'),
  ]},
  {id:'swimming',steps:[
    step(0,'surface','swim-problem'), step(0,'backstroke','not-bad'),
    step(.8,'bucket'), step(0,null,'can-handle'), step(0,'clamp-pipe','metric'),
    step(0,'glide','watch'), step(0,null,'dont'), step(0,'kick','look'),
    step(0,null,'keaten-again'), step(0,'prepare','no-hands'), step(0,null,'dare'),
    step(1.7,'rise'), step(0,null,'hands'), step(0,null,'form'),
    step(1.2,'bench'), step(0,'turn','pretty'), step(0,'moss-objects','reinforce'),
    step(0,'pockets','adaptation'), step(0,null,'talking'), step(0,null,'comfortable'),
    step(0,null,'aquatically'), step(2.6,'under'), step(1.3,'pen-up'),
  ]},
  {id:'training',steps:[
    step(.4,'stare'), step(0,null,'worst'), step(0,null,'what'), step(0,'moss-objects','drowning'),
    step(0,'take-pen','exactly'), step(0,null,'problem'), step(.6,'training'),
    step(0,null,'training'), step(0,'ceiling','nerd'), step(.65,'finish'),
  ]},
];
