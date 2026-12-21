import opening from './openingDialogue.json';
import sales from '../../story/live/salesDialogue.json';
import accumulation from './accumulationDialogue.json';
import jettison from './jettisonRecordings.json';
import recordings from './rockBottomRecordings.json';

// Matching words and delivery, drawn from the existing production masters.
const pickups = {
  'quarry-21': sales['sales.no-seat'],
  'landfill-18': sales['sales.yeah'],
  'landfill-39': accumulation['accumulation.no'],
  'investment-4': sales['sales.yeah'],
  'investment-12': sales['sales.yeah'],
  'investment-15': sales['sales.no-cigarette'],
  'investment-17': accumulation['accumulation.no'],
  'investment-19': opening['works.dale-shout'],
  'investment-21': jettison.projects,
  'investment-25': opening['works.dale'],
  'investment-26': jettison['what-panel'],
  'investment-38': opening['works.caught'],
  'investment-40': opening['works.back'],
  'investment-53': jettison['dale-slip'],
  'investment-54': jettison['what-dollar'],
  'investment-70': sales['sales.yeah'],
  'investment-75': sales['sales.yeah'],
  'investment-117': jettison['what-condition-first'],
  'escape-13': accumulation['accumulation.keaten-again'],
  'escape-23': sales['sales.no-seat'],
  'escape-25': sales['sales.keaten'],
  'escape-37': accumulation['accumulation.nerd'],
  'escape-40': sales['sales.keaten'],
  'road-15': jettison.yep,
  'road-22': jettison.projects,
  'road-23': jettison.damn,
  'road-26': opening['works.dont'],
  'road-28': opening['works.dale'],
  'road-31': jettison.admit,
};

// The supplied duet master is Keaten's side. Moss answers with matching Works takes.
const duetPartners = {
  'investment-23': jettison['no-dale'],
  'investment-72': jettison.dale,
};

// Revised Hybrid Part Six, from the first shovel strike through the end card.
export const rockBottomCues = {};
const roles = { K:'Keaten', M:'Moss', D:'Dale', Y:'Yesterkeat', P:'Intercom', A:'Keaten and Moss', W:'Wreckage', V:'Distant voice' };

function beat(id, script) {
  const steps = script.trim().split('\n').map((line,index)=>{
    const [speaker,text,action] = line.trim().split('|');
    const actions = action ? [{type:'stage',action}] : [];
    if (speaker === '-') return {seconds:Number(text),actions};
    const key = id+'-'+(index+1);
    const take=recordings[key] ?? pickups[key];
    const media=take?.media;
    const partner=duetPartners[key];
    rockBottomCues[key] = {
      speaker:roles[speaker],text,identifySpeaker:true,media,subtitles:take?.subtitles,
      additionalVoices:partner ? [partner] : undefined,
      projected:id==='projection' && speaker==='K',
      pa:speaker==='Y'||speaker==='P',
      seconds:media ? media.end-media.start : Math.max(.72,text.split(/\s+/).length*.33+.36+(text.split('…').length-1)*.21),
    };
    actions.push({type:'dialogue',id:key});
    return {actions};
  });
  return {id,steps};
}

export const rockBottomBeats = [
  beat('projection', `
    -|3.2|thread-film
    K|We’re gunna take ol’ Keat from a mess to the best. Makin’ me go from slop to the top. Setting me up to thrive instead of dive.|film-mess
    -|.8|film-strike
    K|…but I’ll tell you.
    K|…I’ll tell you how to get out of rock bottom.|film-depth
    K|…when you’re all the way down…
    K|…there in rock bottom, one thing you can do…
    -|1.05
    K|…you could,…you gotta dig yourself deeper. That’s it. That’s all.|film-deeper
    M|That is generally considered the opposite of getting out.
    K|It is simply dig yourself even deeper than bottom.
    K|So simple. So simple you wouldn’t even understand how simple.
    K|Think about a black hole. Fighting your way out makes you trapped in it. Dive in harder, break out through the singularity. Dante’s Inferno. They had to go all the way to the bottom of Hell. Cross the literal devil to get out.|film-spiral
    M|I am not buying the black-hole part.
    K|…but you use the material.|film-stairs
    K|You dig.
    K|You take what comes out.
    K|Build stairs with it.
    K|Hole gets deeper.
    K|You get higher.
    M|…okay.
    M|That part makes sense.
    -|2.2|film-end
  `),
  beat('quarry', `
    -|1.7|sign
    K|Forget budget cuts.
    K|Worry about undercuts.|point-wall
    K|Where do you think platty comes from, Dale?
    K|Be more like the kids in Africa.|booklet
    D|Cool.
    D|Look, it’s a-freakin elephant.
    M|Dale, that is a mining booklet.
    D|Yeah. African elephant.
    M|That is an excavator.
    D|…long nose.
    -|2.1
    K|What…do…you call…
    K|…a thousand white people running down a… a thousand white people… running down a hill…
    M|An avalanche.
    K|…yeah. What do you call… what do you call a thousand Mexicans running down a hill…
    M|Landslide.
    K|…yeah…
    -|1.35
    K|…what do you call a thousand Africans running down a hill?
    M|No.
    -|1.4
    K|What do you call a thousand Africans running down a hill?
    M|I know what you’re trying to get me to say. I’m not gonna fucking say it.
    -|.95
    K|…the winners at the Olympics.
    -|1.25
    K|Anyway.
    K|Where the fuck do you think platinum comes from, Dale?
    D|…underground?
    K|YES.
    D|Like… just in there?
    K|Not just loose fucking doubloons, Dale.
    -|.5|dig
    K|DALE. UNDERCUTS.
    D|I’M GETTIN PLATTY.
    K|YOU’RE UNDERMINING THE STAIRS.
    D|GOTTA DIG DEEPER THAN ROCK BOTTOM.|dig
    M|YOU ARE MISAPPLYING THE PHILOSOPHY.
    D|I don’t hear anybody sayin’ stop.|dig
    -|1.35|crack
    D|Wait.
    D|…y’all think this is platty?|foil
    K|Dale, that’s a gum wrapper.
    D|Still shiny.
    -|1.25|slide
    D|…elephant?
    M|RUN, DALE.
  `),
  beat('landfill', `
    K|EVERYBODY, EMPTY YOUR FUCKING POCKETS. THROW ALL YOUR TRASH IN THE HOLE. LET YOUR SHIT GO. WE’RE TURNING THE LANDSLIDE INTO A LANDFILL.|slide
    M|Keaten, that is not geotechnical engineering.
    K|WE’RE GONNA PLUG THIS HOLE WITH BAGGAGE.
    D|OH SHIT, I GOT TRASH.
    M|Of course you do.
    -|3|pockets
    M|Dale, how long have you had that receipt?
    D|Could need it.
    M|FOR WHAT?
    K|QUIT AUDITING THE FILL MATERIAL, MOSS. START THROWING.|fill
    -|2.8
    K|…keep that.|cords
    M|Keat.
    K|I might need those.
    M|THE FUCKING HILLSIDE IS MOVING.|crack
    K|Yeah, but I don’t know what they go to yet.
    -|1.2|toss-cords
    D|…yeah.
    D|…like Bush did 9/11.|fill
    K|Mm-hmm. Remember the Alamo. Never forget.
    -|1.35|settle
    K|There.
    M|You just solved irresponsible excavation with irresponsible waste disposal.
    K|Two negatives.
    M|DO NOT SAY IT.
    K|Make a positive.
    D|That’s math.
    -|1|bubble
    M|Methane.
    D|…meth?
    M|No. Methane.
    D|You got some?
    M|No. Gas.
    D|…gas?
    M|Flammable gas.
    D|…fire.
    M|Yes. Fire.
    -|1.3|lighter
    M|NO.|swat
    D|…I was gonna smoke that.
    M|YOU WERE GONNA BLOW UP THE FUCKING LANDFILL.
  `),
  beat('investment', `
    -|1|move-away
    D|…traded ’em.
    K|The whole carton?
    D|Yeah.
    K|For what?
    D|Drugs.
    M|Where are the drugs?
    D|I did ’em.
    M|THEN WHERE ARE THE SMOKES?
    D|That’s what I’m sayin’. I need a cigarette.
    M|Dale, you converted a durable cigarette reserve into a temporary drug reserve, consumed the drug reserve, and have now returned requesting the original cigarette reserve.
    D|Yeah.
    K|This motherfucker invented reverse investment.
    D|Shit, I’ll settle for copper.
    M|NO.
    D|Platty?
    M|NO.
    D|…cigarette?
    M|DALE.
    D|Man, y’all don’t ever wanna do nothin.
    V|prooooojects…|projects
    D|…that dirt got copper in it?
    A|DALE, NO.
    D|Man, I don’t know what happened to them cigarettes.|show-smokes
    M|Dale.
    D|What?
    M|Did you smoke them?
    D|No.
    M|Dale, you have three cigarettes in your mouth right now.
    D|…these ain’t yours.
    M|THEY SAY KEATLAND COMPLIMENTARY CARTON ON THE FILTER.
    D|Could be anybody’s.
    D|…but for real, y’all got a cigarette?
    K|It’s like the SpongeBob episode where he’s like, SpongeBob, did you eat my chocolate candy bar? He had chocolate all over his mouth.
    M|Dale Gribble is absolutely in the genetic code of our Dale. The cigarette, the completely unearned confidence, the sideways logic…
    K|His spirit animal is Dale Gribble.|detector
    K|He’d lose his mind if he knew that shit had americium in it.
    M|Dale.
    D|What.
    M|Put it back.
    D|Why?
    M|Because that contains americium.
    D|…America-ium?
    M|No. Americium.
    D|What’s it worth?
    M|DALE, IT’S A TINY RADIOACTIVE SOURCE, NOT FUCKING PLATTY.
    D|…RADIOACTIVE?!
    D|…y’all got any more of these?
    M|I SHOULD NOT HAVE TOLD YOU THAT.
    D|…Last time I got to play around with radioactive shit, I was selling stolen oil-field pipe to the scrapyard and the Feds showed up.
    M|I’m sorry.
    M|The last time?
    K|Dale.
    D|What?
    K|Why was the pipe radioactive?
    D|Didn’t know it was.
    M|AND THE FEDERAL GOVERNMENT DID?
    D|Eventually.
    M|Dale, how many separate government agencies know you personally?
    K|Nope. That’s information we do not need.
    D|Probably smart.
    D|…so this little fucker’s got radioactive shit in it too?
    M|Put. It. Back.
    D|But it’s called americium.
    M|Yes.
    D|Hell yeah.
    M|THAT IS NOT WHAT THAT MEANS.
    D|…scrapyard take it?
    M|DALE, YOUR OWN STORY JUST ESTABLISHED THAT SCRAPYARDS ARE WHERE THIS PARTICULAR CHARACTER ARC GOES BAD.
    D|Yeah.
    D|…different scrapyard, though.
    A|DALE.
    D|Look, you know what we need? The Chinese. Great people. Very smart. We ship it overseas. Make big bucks.
    M|You are proposing an international radioactive-smoke-detector export business because the local scrapyard remembers you.
    D|…yeah.
    K|What’s the business model?
    D|Well, we get all these little America rocks…
    M|Americium.
    D|America rocks. Then we put ’em in a box…
    M|Stop.
    D|…mail ’em to China…
    M|STOP.
    D|…they send back platty.
    M|THERE IS NO STEP IN YOUR BUSINESS PLAN WHERE PLATINUM APPEARS.
    D|That’s why we need the Chinese.
    K|Can’t argue with vertical integration.
    M|YES THE FUCK I CAN.
    -|1.3|trade-slip
    M|Your international trade compliance policy cannot just be NO FEDS.
    D|…why not?
    Y|Legal has left the building.|put-back
    K|Okay, Dale. This is what you gotta do. Now where do you think all the catalytic converters in the world go by? Where they all hang out, day in, day out? Think about it, bud.
    -|.9
    K|That’s right. The highway.|highway
    K|All you gotta do is get you a little dustpan and a little bucket and go get in between the four lane out there and sweep up the powder.
    D|Dippin’ Dots?
    K|Dodging Dots.
    D|Dodging?
    K|Those dots coming down the road, they’re going pretty fast, so don’t go in front of ’em.
    -|1.3|trucks
    D|…is that what happened to my dog when I was seven?
    -|1.4
    K|I don’t know what happened to your dog when you were seven, Dale, but I’m pretty sure he ran away to be on a nice farm with all the other puppies.
    K|Right, Moss?
    M|Right. Absolutely. Dog is fine. Thriving. Huge farm. Acres of room. Excellent benefits. Probably middle management by now.
    D|…Rufus?
    M|Regional Director of Squirrels.
    D|Fuck yeah.
    D|Dippin’ Dots.
    M|Dodging Dots. And no. New policy. You are not entering a highway median with a dustpan.
    D|Why?
    M|Because those dots are two-ton vehicles moving at highway speed.
    K|Fine. We’ll find another source of platty.
    D|Your car got one.
    M|YOU HAVE ALREADY TAKEN MY CATALYTIC CONVERTER ONCE.
    D|Yeah, but that was Future Moss’s.
    M|…what?
    D|Think on that for a little bit, fucking square.
    Y|He’s learning.
    M|I fucking hate employee development.
  `),
  beat('promotion', `
    P|ATTENTION KEATLAND PERSONNEL. A new advancement opportunity is now available.|hr
    K|FIRST ONE TO FIGURE OUT HOW THE FUCK WE GET PROMOTED IN THIS SHITSHOW WINS A BRAND-NEW JOB TITLE.
    D|Does it pay more?
    K|No.
    D|Do I get smokes?
    K|No.
    D|Platty?
    K|No.
    D|Then what the fuck’s the promotion?
    K|The title is absolutely free of charge.
    K|Not free of suffering.
    -|2.8|handbook
    M|Keat.
    K|What?
    M|I found the promotion ladder.
    K|Hell yeah.
    M|It goes sideways.|ladder
    -|2.5
    D|…motherfucker.
    Y|Congratulations. You have discovered lateral advancement.
    -|1.6|badge
    D|…I got promoted.
    M|You literally did nothing.
    D|Management material.
    K|Look at him thrive.
    D|Go get me a cigarette.
    M|…and there it fucking is.
    -|2.1
    K|What a funny thing to be prisoners and wardens at the same time. We’re our own worst enemies.
    M|Seller and consumer.
    K|To be the pimp and the ho.
    M|Excavator and landfill.
    K|To be twisted up so hard, instead of biting your own ass cheeks, you’re licking your own taint. What a life.
    D|…so who’s fuckin who?
    M|Dale, that’s the point. There is no separation.
    -|1.3
    D|…sounds cheaper.
    -|2.45|return
  `),
  beat('escape', `
    K|It’s okay, bud. It happens to everybody. But it doesn’t last forever. Nothing does.|notice-door
    K|Everything’s temporary. Nothing’s forever.
    -|.9
    K|We’re always alone in the end.
    K|It’s all on y’all now.
    K|The curse has been broken.
    Y|Wait, what curse?
    K|I’M FREE.|arms
    K|I’m not Future Keat anymore. I’m just fucking Keat.|toward-door
    K|See y’all around, fuckers. Haha. I’m outta here.
    M|Wait. Who runs the factory?
    K|NOT MY FUCKIN PROBLEM ANYMORE.
    M|KEATEN.
    K|The motto’s gonna be…
    Y|We fuck things up.
    K|NO.
    K|It’s not gonna be… it’s not… we fuck shit up anymore.
    K|It’s…
    -|.9
    K|WE FUNKT TONNE SHIT UP.
    -|.8
    K|HAHAHA. NERDS. GET IT? GET IT??
    M|No.
    K|FUN-CTION.
    M|Keaten.
    K|FUNCTION. Because it FUNCTIONS.
    M|That doesn’t even parse.
    K|IT’S DOING JOBS.
    M|THAT IS NOT WHAT A SLOGAN IS.
    K|IT’S DOING MULTIPLE JOBS.
    D|…funkt tonne.
    K|HE GETS IT.
    M|No. He absolutely does not.
    D|I think it’s like… we fucked up a ton of shit but it still function.
    -|2.3|motto
    M|…you accidentally made it better.
    K|NERD.
    -|2.7|handle
    K|NOT MY FUCKIN PROBLEM ANYMORE.
    M|Keaten.
    K|I’M ON VACATION.|squeeze
    M|OH, FUCK YOU.|follow
    -|2.8|sky
  `),
  beat('road', `
    K|Well, I can honestly say I’ve done worse for less.|walk
    K|Come on, boys.
    M|That may be the worst rallying cry in company history.
    D|I’VE DONE WORSE FOR FREE.
    M|THAT’S WORSE, DALE.
    D|Still counts.
    -|.7
    M|God fucking dammit.
    M|WAIT UP. I’VE MADE BETTER DECISIONS AND THEY WEREN’T HALF THIS INTERESTING.
    D|So where we goin?
    K|No fuckin idea.
    D|Cool.
    -|2.4|stop
    M|…you wired the building?|glasses
    K|Yep.
    D|Any copper in the wires?
    -|3.3|blast
    W|I CAN HANDLE IIIIIIIIT!
    W|I WAS GONNA FINISH THAAAAAAT!
    W|SOMEBODY CLOSE THE LOOOOOOP!
    W|WHO HAS MY FUCKING CHARGERRRRR?!
    V|prooooojects…
    D|…damn.
    -|.9|platty
    D|…platty.
    M|Don’t.
    D|Platty.
    M|Dale.
    D|PLATTY.
    -|2.3|walk
    K|You gotta admit.
    K|We have fun here.
    M|…yeah.
    V|…smokes?
    D|…that motherfucker got my cigarette.
    -|2|end-card
  `),
];
