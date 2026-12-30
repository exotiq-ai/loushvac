import assert from 'node:assert/strict';
import { build } from 'esbuild';
globalThis.__qa={sends:[],rows:[],failEmail:false,failDB:true,throwDB:false};
async function makeHandler(context='production'){
const result=await build({entryPoints:['src/pages/api/contact.ts'],bundle:true,platform:'node',format:'esm',write:false,define:{'import.meta.env':JSON.stringify({LOUS_BUILD_CONTEXT:context,RESEND_API_KEY:'LOCAL_ONLY',SUPABASE_URL:'https://local.invalid',SUPABASE_SERVICE_ROLE_KEY:'LOCAL_ONLY'})},plugins:[{name:'provider-fixtures',setup(b){
 b.onResolve({filter:/^(resend|@supabase\/supabase-js)$/},args=>({path:args.path,namespace:'fixture'}));
 b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path==='resend'?`export class Resend { emails={send:async(data)=>{globalThis.__qa.sends.push(data);return globalThis.__qa.failEmail&&data.subject.startsWith('New Lead:')?{error:{message:'fixture failure'}}:{data:{id:'fixture-email'}}}} }`:`export function createClient(){ return { from(){ return { insert(row){ globalThis.__qa.rows.push(row); if(globalThis.__qa.throwDB)throw new Error('fixture database failure'); return { select(){ return { async single(){ return globalThis.__qa.failDB ? {error:{message:'fixture database unavailable'}} : {data:{id:'fixture-db'}}; } }; } }; } }; } }; }`,loader:'js'}));
}}]});
return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
 }
const handler=await makeHandler();
const preview=await makeHandler('deploy-preview');
process.env.TURNSTILE_SECRET_KEY=crypto.randomUUID();
process.env.LEAD_IP_SALT=crypto.randomUUID();
const accepted={success:true,hostname:'loushvac303.com',action:'contact'};
let outcome=accepted;
const testFetch=globalThis.fetch;
const networkOnlyTest=process.env.CHECK_TURNSTILE_TEST === 'yes';
let checks=0;
globalThis.fetch=async (url,init)=>{
  checks++;
  assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.equal(init.method,'POST');
  const body=new URLSearchParams(init.body);
  assert.equal(body.get('response'),base['cf-turnstile-response']);
  assert.equal(body.get('secret'),process.env.TURNSTILE_SECRET_KEY);
  if(outcome==='timeout')return new Promise((_,reject)=>{
    const until=setTimeout(()=>reject(new Error('No verification deadline')),5000);
    init.signal.addEventListener('abort',()=>{clearTimeout(until);reject(init.signal.reason)});
  });
  if(outcome==='offline')throw new TypeError('Network unavailable');
  if(typeof outcome==='number')return new Response(null,{status:outcome});
  return Response.json(outcome);
};
let sequence=0;
const base={'cf-turnstile-response':crypto.randomUUID(),name:'LOCAL <TEST>',phone:'3035550147',email:'fixture@example.invalid',service:'furnace-repair',message:'Fixture only',source_page:'/contact/'};
const attr={gclid:'local_id',utm_source:'google',utm_medium:'cpc',captured_at:new Date().toISOString()};
async function post(data,headers={},form=false,app=handler){globalThis.__qa.sends=[];globalThis.__qa.rows=[];return app.POST({request:new Request('https://loushvac303.com/api/contact',{method:'POST',headers:{'content-type':form?'application/x-www-form-urlencoded':'application/json','x-nf-client-connection-ip':'local-fixture-'+sequence++,...headers},body:form?new URLSearchParams(data):JSON.stringify(data)})});}
async function rejected(payload, expected=403){
  const res=await post(payload);
  assert.equal(res.status,expected,'rejected before capture');
  assert.equal(__qa.sends.length,0);assert.equal(__qa.rows.length,0);
}
for(const value of [undefined,'','   ',null,{},'a'.repeat(2049)])await rejected({...base,'cf-turnstile-response':value});
assert.equal(checks,0);
for(const result of [{success:false}, {success:false,'error-codes':['timeout-or-duplicate']},
  {...accepted,action:'other'},{...accepted,hostname:'unrelated.test'}, {success:true},400,429]){
  outcome=result;await rejected(base);
}
for(const result of ['timeout','offline',503]){
  outcome=result;const start=Date.now();const resp=await post(base);
  if(result==='timeout')assert.ok(Date.now()-start>=2900&&Date.now()-start<4500);
  assert.equal(resp.status,200);assert.equal((await resp.json()).conversionEligible,false);
  assert.equal(__qa.sends.length,1);assert.match(__qa.sends[0].subject,/^\[Unverified\]/);
  assert.equal(__qa.rows.length,0);
}
outcome=accepted;
const original=process.env.TURNSTILE_SECRET_KEY;delete process.env.TURNSTILE_SECRET_KEY;
await rejected(base,503);process.env.TURNSTILE_SECRET_KEY=original;
const previewResponse=await post(base,{},false,preview);
assert.equal(previewResponse.ok,false);assert.equal(__qa.sends.length+__qa.rows.length,0);
for(const phone of ['0000000000','3035551','phone please','+44 20 7946 0958','4165550164','303555014746','3030111234'])await rejected({...base,phone},400);
for(const phone of ['303.555.0147','1-303-555-0147','+1 (303) 555-0147 ext. 12','(303) 555-0147 x12'])assert.equal((await post({...base,phone})).status,200);
let response=await post({...base,attribution:attr,measurement_allowed:true,enquiry_reference:'forged'});let json=await response.json();
assert.equal(response.status,200);assert.equal(json.ok,true);assert.equal(json.conversionEligible,true);assert.match(__qa.rows[0].ip_hash,/^[a-f0-9]{16}$/);assert.match(json.enquiryReference,/^[a-f\d-]{36}$/i);assert.notEqual(json.enquiryReference,'forged');
assert.deepEqual(__qa.rows[0].attribution,attr);assert.equal(__qa.rows[0].enquiry_reference,json.enquiryReference);assert.equal(__qa.sends.length,2);
assert.ok(__qa.sends[0].text.includes(json.enquiryReference));assert.ok(__qa.sends[0].text.includes('local_id'));assert.ok(__qa.sends[0].html.includes('&lt;TEST&gt;'));assert.equal(__qa.sends[0].html.includes('<TEST>'),false);assert.equal(__qa.sends[1].text.includes('local_id'),false);
for(const [extra,headers] of [[{attribution:attr},{}],[{attribution:attr,measurement_allowed:false},{}],[{attribution:attr,measurement_allowed:true},{'Sec-GPC':'1'}],[{attribution:{utm_source:'<script>',captured_at:attr.captured_at},measurement_allowed:true},{}],[{attribution:['bad'],measurement_allowed:'bad'},{}]]){
 response=await post({...base,...extra},headers);assert.equal(response.status,200);assert.equal(__qa.rows[0].attribution,undefined);
}
for(const email of [undefined, '', '   ', null]){response=await post({...base,email});assert.equal(response.status,200,'email is optional');assert.equal(__qa.sends.length,1,'no confirmation without email');assert.equal(__qa.sends[0].replyTo,undefined);assert.equal(__qa.rows[0].email,null);assert.ok(__qa.sends[0].text.includes('Not provided'));}
for(const invalid of [{email:'not-an-email'},{_gotcha:'bot'},{name:''},{name:'   '},{phone:''}]){response=await post({...base,...invalid});assert.equal(response.status,400);assert.equal(__qa.sends.length,0);assert.equal(__qa.rows.length,0);}
__qa.failEmail=true;response=await post(base);assert.equal(response.status,500);assert.equal(__qa.sends.length,1,'no confirmation when both capture paths fail');
__qa.failDB=false;response=await post(base);assert.equal(response.status,200);assert.equal(__qa.sends.length,2,'database fallback capture');
__qa.failEmail=false;__qa.throwDB=true;response=await post(base);assert.equal(response.status,200,'database exception does not lose email success');__qa.throwDB=false;
response=await post(base,{},true);assert.equal(response.status,303);assert.equal(response.headers.get('location'),'/contact/thank-you/');
__qa.failEmail=true;__qa.failDB=true;response=await post(base,{},true);assert.equal(response.status,303);assert.equal(response.headers.get('location'),'/contact/?form=error');assert.equal(__qa.sends.length,1);
if(networkOnlyTest){
  const endpoint = new URL('https://challenges.cloudflare.com/turnstile/v0/siteverify');
  const mod=await import('../src/lib/turnstile-server.ts');
  const testSecret=process.env.TURNSTILE_TEST_SECRET;
  assert.ok(testSecret && /^[123]x0{12,}/.test(testSecret));
  process.env.TURNSTILE_SECRET_KEY=testSecret;
  globalThis.fetch=(url,init)=>{assert.equal(url,endpoint.href);return testFetch(url,init)};
  assert.equal(await mod.verifyContact('test',false),'verified');
  assert.equal(await mod.verifyContact('test',true),'configuration');
  console.log('PASS published Turnstile test secret, no email or DB activity');
}
console.log('PASS API: actual bundled handler and email rendering, mocked providers only; attribution/reference, consent/GPC, malformed metadata, optional email/honeypot, DB errors, failed delivery, confirmation gate, HTML fallback');
