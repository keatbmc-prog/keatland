// Run against a served build, for example npm run preview -- --port 4180.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire(process.env.PW_PATH || import.meta.url);
const { chromium } = require(process.env.PW_PACKAGE || 'playwright');
const mobile = process.argv.includes('--mobile');
const out = process.env.WORKS_SHOTS || 'screenshots';
mkdirSync(out, { recursive:true });

const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage(mobile ?
    { viewport:{width:390,height:844}, isMobile:true, hasTouch:true } :
    { viewport:{width:1280,height:760} });
  const errors = [];
  page.on('pageerror',error => errors.push(error.message));
  await page.addInitScript(() => localStorage.removeItem('keatland:scene:motors-works-opening-v1'));
  await page.goto((process.env.WORKS_URL || 'http://localhost:4180/') + '?intro=0&q=' + (mobile ? 'mobile' : 'high'));
  await page.waitForFunction(() => window.__keatland?.ready,null,{timeout:180000});
  await page.evaluate(() => { window.K = window.__keatland; K.pause(true); });
  await page.locator('#enter').click();
  await page.evaluate(() => {
    K.enter(); K.storyGo(84,-90.55,Math.PI); K.advance(.8); K.interact(); K.advance(1.1);
    window.lookLocal = (x,y,z) => {
      const p = K.camera.position.clone().sub(K.works.root.position);
      K.look(Math.atan2(p.x-x,p.z-z),Math.atan2(y-p.y,Math.hypot(p.x-x,p.z-z)));
    };
  });
  const shot = async (name, update) => {
    await page.evaluate(update);
    await page.evaluate(() => K.renderOnce());
    await page.screenshot({path:out+'/'+(mobile?'mobile-':'')+name+'.png'});
  };
  await shot('works-entrance',() => lookLocal(.8,10.4,-11.23));
  await shot('works-descent',() => {
    K.advance(12); lookLocal(-11,K.works.cast.keaten.p.y+1,-7.92);
  });
  await shot('works-bottling-line',() => {
    K.advance(40); K.worksGo(3.6,7.5,Math.PI); K.advance(.8); K.interact(); K.advance(4.3);
    lookLocal(-1,2.4,12);
  });
  await shot('works-emergency',() => {
    K.advance(45); K.worksGo(8.1,4.4,Math.PI); K.advance(.75);
    lookLocal(8.8,1.8,7.85);
    if (!K.works.factory.alarm) throw new Error('Expected the bypass emergency');
  });
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await browser.close();
}
