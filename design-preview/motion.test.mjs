// Start node design-preview/preview.cjs first. This uses fictional fixture data only.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
const errors = [];
try {
  for (const [width, colorScheme, reducedMotion] of [[1440,'light','no-preference'],[390,'dark','reduce']]) {
    const page = await browser.newPage({viewport:{width,height:900},colorScheme,reducedMotion});
    page.setDefaultTimeout(4000);
    page.on('pageerror', e=>errors.push(e.message));
    const visit = query => page.goto('http://127.0.0.1:4181/'+query+'&theme='+colorScheme);
    const shot = async name => {
      if (process.env.CAPTURE_DIR) await page.screenshot({path:process.env.CAPTURE_DIR+'/'+width+'-'+name+'.png'});
    };
    await visit('?state=loading');
    assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),colorScheme);
    await page.waitForSelector('.hyro-opening .hyro-rail');
    assert.equal(await page.locator('.hyro-opening .hyro-rail i').evaluate(e=>getComputedStyle(e).animationName),width===390?'none':'hyroScan');
    await page.waitForTimeout(640);
    await shot('loading');
    await visit('?shot=progress');
    const count = n=>page.waitForSelector('.hyro-progress[aria-valuenow="'+n+'"]');
    await count(3);
    assert.equal(await page.locator('#hyroMoment').textContent(),'');
    const update = code=>page.evaluate(async code=>{
      const job=fixture.jobs.find(x=>x.id==='j2');
      if(code==='step')job.progress.done.push('research');
      else {
        delete fixture.active.j2;
        job.progress.running=null;
        if(code==='pause')job.progress.error='Paused';
        else { job.stage=code; job.progress.error=''; }
      }
      await window.hyroDb.refresh(true);
    },code);
    await update('step');
    await count(4);
    await page.waitForTimeout(450);
    await shot('progress');
    await update('pause');
    await page.waitForSelector('[data-act="resume:j2"]');
    await count(4);
    for(const stage of ['review','interviewing','offer']){
      await update(stage);
      const notice=page.locator('#hyroMoment[data-moment="'+stage+'"]');
      await notice.waitFor();
      assert(await notice.evaluate(el=>{
        const banner=el.getBoundingClientRect();
        const close=document.querySelector("#drawer .x").getBoundingClientRect();
        return banner.top>close.bottom || banner.right<close.left;
      }));
      const mark=await notice.locator('svg').elementHandle();
      await update(stage);
      assert(await mark.evaluate(e=>e.isConnected),'repeat snapshot replayed milestone');
      await page.waitForTimeout(900);
      if(stage==='interviewing')assert.equal(await notice.locator('.hyro-check').evaluate(e=>getComputedStyle(e).visibility),'visible');
      if(stage==='offer')assert.equal(await notice.locator('svg').evaluate(e=>getComputedStyle(e).color),'rgb(255, 105, 43)');
      await shot(stage);
    }
    assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Motion checks passed');
} finally { await browser.close(); }
