// Browser-only fixture. Never load a third party or submit an actual lead.
export function handleWidget(route) {
 return route.fulfill({contentType:'application/javascript',body:`
 const data=new Map(); let n=0;
 function issue(id){ const opt=data.get(id); if(opt) queueMicrotask(()=>opt.callback('fixture-token-'+id+'-'+(++n))); }
 window.turnstile={ready:cb=>cb(),render:(el,opt)=>{const id=String(++n);data.set(id,opt);if(opt.execution!=='execute')issue(id);return id},execute:issue,reset:issue,remove:id=>data.delete(id),getResponse:id=>'fixture-token-'+id,isExpired:()=>false};
 const cb=new URL(document.currentScript.src).searchParams.get('onload');if(cb)window[cb]?.();`});
}
