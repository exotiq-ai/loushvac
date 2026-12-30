import assert from 'node:assert/strict';
import {chromium,firefox} from 'playwright';
import {handleWidget} from './turnstile-fixture.mjs';
const local=process.env.TEST_SERVER||process.env.MOBILE_BASE||'http://127.0.0.1:4330';
const ref='cdaf74b6-8493-4a99-91da-48da7e22d810';
for(const engine of (process.env.BROWSERS||'chromium,firefox').split(',')){
 const browser=await ({chromium,firefox}[engine]).launch();
 try {
 const page=await browser.newPage({deviceScaleFactor:2});page.setDefaultTimeout(7000);
 const posts=[];let eligible=true;let widgetBlocked=false;let deny=false;
 await page.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.hostname==='challenges.cloudflare.com')return widgetBlocked?route.abort():handleWidget(route);
  if(u.hostname==='www.googletagmanager.com')return route.fulfill({contentType:'application/javascript',body:'/* fixture */'});
  if(u.hostname!=='loushvac303.com')return route.abort();
  if(u.pathname==='/api/measurement-policy')return route.fulfill({json:{defaultOn:true}});
  if(u.pathname==='/api/contact'){posts.push(r.postDataJSON());if(deny)return route.fulfill({status:403,json:{ok:false,verificationFailed:true}});return route.fulfill({json:{ok:true,enquiryReference:ref,conversionEligible:eligible}});}
  if(r.method()!=='GET')return route.abort();
  return route.fulfill({response:await route.fetch({url:local+u.pathname+u.search,headers:{...r.headers(),host:new URL(local).host}})});
 });
 for(const slug of ['furnace-repair','furnace-replacement','emergency']){
  const path=`/services/${slug}/`,url='https://loushvac303.com'+path;
  await page.setViewportSize({width:390,height:720});
  await page.goto(url,{waitUntil:'networkidle'});
  const initialSource=await page.locator('.hero-media img').evaluate(e=>e instanceof HTMLImageElement?e.currentSrc:'');
  assert.match(initialSource,/lou-team-nov2026-640\.(avif|webp|jpg)$/,'Use compact mobile asset for phones');
  const form=page.locator('#request form,form#request');assert.equal(await form.count(),1);
  assert.equal(await form.locator('[name=service]').inputValue(),slug);
  assert.equal(await form.locator('[name=email],textarea').count(),0);
  for(const selector of ['.lead-actions .btn-secondary','.sidebar-cta .btn-outline','.header-schedule-btn','.mobile-nav-cta','.cta-banner-actions .btn-secondary']) {
   assert.equal(await page.locator(selector).getAttribute('href'),'#request',selector);
  }
  assert.ok((await page.locator('#request .offer').innerText()).includes('15% new-customer offer'));
  assert.equal(await page.locator('.lead-trust li').count(),4);
  assert.ok((await page.locator('.hero-rating').getAttribute('href')).includes('google.com/maps/'));
  assert.equal(await page.locator('.lead-actions a[href^="tel:"]').getAttribute('href'),'tel:+13039498584');
  if(slug!=='emergency'){
    assert.ok(await page.evaluate(()=>document.querySelector('.review-card').compareDocumentPosition(document.querySelector('.symptom-list')) & Node.DOCUMENT_POSITION_FOLLOWING));
  }
  const cards=await page.locator('.review-card').allTextContents();assert.equal(new Set(cards).size,cards.length);

  for(const width of [320,390,430,768,1440]){
   await page.setViewportSize({width,height:width===1440?900:720});
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
   const state=await page.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect(),ids=[...document.querySelectorAll('[id]')].map(i=>i.id);
    return {overflow:document.documentElement.scrollWidth-innerWidth,dupes:ids.filter((id,i)=>ids.indexOf(id)!==i),bar:rect('.emergency-cta').top,call:rect('.lead-actions a[href^="tel:"]').bottom,rating:rect('.hero-rating').bottom,form:rect('#request').top,intro:rect('.service-intro').top};
   });
   assert.ok(state.overflow<=1,JSON.stringify({slug,width,state}));assert.deepEqual(state.dupes,[]);assert.ok(state.form<state.intro);
   if(width===390)assert.ok(state.call>0&&state.rating>0&&Math.max(state.call,state.rating)<=state.bar,JSON.stringify(state));
   if(width===1440)assert.ok(await form.locator('button[type=submit]').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
   if(width===390){
    await page.locator('.hero-media img').evaluate(async img=>{
      if(!(img instanceof HTMLImageElement)) throw Error('Not an image');await img.decode();
      const rect=img.getBoundingClientRect();
      if(Math.abs(rect.width/rect.height-1.5)>.01 || getComputedStyle(img).objectFit!=='contain') throw Error('Cropped team photo');
    });
   }
   if(process.env.LEAD_SHOTS&&[390,1440].includes(width))await page.screenshot({path:`${process.env.LEAD_SHOTS}/${engine}-${slug}-${width}.png`});
  }
  await page.setViewportSize({width:390,height:720});
  await page.locator('.lead-actions .btn-secondary').click();
  await page.waitForFunction(()=>{
   const top=document.querySelector('#request').getBoundingClientRect().top;
   return top>=document.querySelector('.site-header').getBoundingClientRect().bottom-1 && top<=110;
  });
  if(process.env.LEAD_SHOTS)await page.screenshot({path:`${process.env.LEAD_SHOTS}/${engine}-${slug}-request.png`});
  const events=()=>page.evaluate(()=>({leads:(window.dataLayer||[]).filter(i=>i?.event==='generate_lead').length,ads:(window.dataLayer||[]).filter(i=>i?.[0]==='event'&&i?.[1]==='conversion').map(i=>i[2].transaction_id)}));
  const start=posts.length;
  await form.locator('[name=name]').fill('LOCAL FIXTURE');await form.locator('[name=phone]').fill('1234567');
  await form.locator('.form-submit').click();await form.locator('.form-status--error').waitFor();assert.equal(posts.length,start);
  for(const ok of [false,true]){
   eligible=ok;const n=posts.length;
   await form.locator('[name=name]').fill('LOCAL FIXTURE');await form.locator('[name=phone]').fill('+1 (303) 555-0147 ext. 21');await form.locator('button[type=submit]').click();
   await form.locator('.form-status--success').waitFor();assert.equal(posts.length,n+1);assert.equal(posts.at(-1).service,slug);assert.equal(posts.at(-1).source_page,path);assert.ok(posts.at(-1)['cf-turnstile-response']);
   assert.equal(await form.locator('[name=service]').inputValue(),slug);
   if(process.env.EXPECT_ANALYTICS!=='preview')assert.deepEqual(await events(),ok?{leads:1,ads:[ref]}:{leads:0,ads:[]});
  }
  assert.notEqual(posts.at(-1)['cf-turnstile-response'],posts.at(-2)['cf-turnstile-response'],'fresh token per attempt');
  await page.goto(url+'?service=maintenance',{waitUntil:'networkidle'});await form.evaluate(f=>{if(f instanceof HTMLFormElement) f.reset()});assert.equal(await form.locator('[name=service]').inputValue(),'maintenance');
 }
 for(const slug of ['ac-repair','ac-replacement','maintenance','swamp-cooler']){
   await page.goto(`https://loushvac303.com/services/${slug}/`,{waitUntil:'domcontentloaded'});
   assert.equal(await page.locator('.lead-hero').count(),0);
   assert.equal(await page.locator('.sidebar-cta .btn-outline').getAttribute('href'),`/contact/?service=${slug}`);
 }
 widgetBlocked=true;
 const target='https://loushvac303.com/services/furnace-repair/';
 await page.goto(target,{waitUntil:'networkidle'});
 const n=posts.length;
 await page.locator('#lead-name').fill('LOCAL FIXTURE');await page.locator('#lead-phone').fill('3035550147');
 await page.locator('.form-submit').click();await page.locator('.form-status--error').waitFor();
 assert.equal(posts.length,n);
 assert.equal(await page.locator('[data-call] a').getAttribute('href'),'tel:+13039498584');
 assert.match(await page.locator('[data-status]').innerText(),/couldn't verify this request/);
 widgetBlocked=false;deny=true;
 await page.locator('.form-submit').click();await page.locator('.form-status--error').waitFor();
 assert.equal(posts.length,n+1);assert.equal(await page.locator('#lead-name').inputValue(),'LOCAL FIXTURE');
 assert.equal(await page.evaluate(()=>(window.dataLayer||[]).filter(i=>i?.event==='generate_lead'||i?.[1]==='conversion').length),0);
 const disabled=await browser.newPage({javaScriptEnabled:false});
 await disabled.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===new URL(local).origin?r.continue():r.abort());
 await disabled.goto(local+'/services/furnace-repair/');
 assert.equal(await disabled.locator('.form-submit').isVisible(),false);
 assert.equal(await disabled.locator('.form-noscript a').isVisible(),true);
 console.log('PASS',engine,'service journeys, responsive layout, outage and success; fixtures only');
 }finally{await browser.close()}
}
