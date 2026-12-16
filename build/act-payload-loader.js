
(function(){
  const PAYLOAD_FILES=['ACT101_Email_Assets.payload.txt','ACT102_Email_Assets.payload.txt','ACT100_Email_Assets.payload.txt','ACT99_Email_Assets.payload.txt','ACT98_Email_Assets.payload.txt','ACT97_Email_Assets.payload.txt','ACT96_Email_Assets.payload.txt','ACT95_Email_Assets.payload.txt'];
  const PAYLOAD_BASE=new URL('.',document.baseURI||location.href);
  let resolvedPayloadUrl='';
  const payloadUrl=name=>new URL(name,PAYLOAD_BASE).href;
  const MANIFEST={"act-email-asset-01":{"mime":"image/jpeg","offset":0,"length":162055,"sha256":"91801a312865ee9bb4e4fef418f42eae61461b62902d6092f5eb363551b2c14a"},"act-email-asset-02":{"mime":"image/png","offset":162055,"length":921194,"sha256":"b60863a621d3b2b0121bcce9ce075c78baf52b4eb3e4f7384e6c8ca161e161a0"},"act-email-asset-03":{"mime":"image/png","offset":1083249,"length":929442,"sha256":"0b2ac29c60d8043ab5e34e223f0794321f3252b031ba1d5f80949cb7d806ccd3"},"act-email-asset-04":{"mime":"image/jpeg","offset":2012691,"length":168123,"sha256":"376877add94bbad8e5aeb390617c0fe06c07f2a2cb26d24540c6a1488d696f9d"},"act-email-asset-05":{"mime":"image/jpeg","offset":2180814,"length":184051,"sha256":"2ee6a5dd89dbc326e42348a5d189c3a8e9c142620178edc10b13f77b74b2b3d9"},"act-email-asset-06":{"mime":"image/png","offset":2364865,"length":470182,"sha256":"7b44452503bd9227d949c296c41c214662a60f70c87a307326ec3765fcd76f0d"},"act-email-asset-07":{"mime":"image/jpeg","offset":2835047,"length":481747,"sha256":"2d088ddb2720e0a07cd16edd0bd46279092afada52c86915e120cb994b634fdf"},"act-email-asset-08":{"mime":"image/png","offset":3316794,"length":2616558,"sha256":"326628a7f5f506e357018357278b0b580fe4afb00acc98bd4f7ceb041be79c8d"},"act-email-asset-09":{"mime":"image/png","offset":5933352,"length":59302,"sha256":"258de2bc2da05309d3ac69902d2e7464d82e38305446b29f13e6a56a578b2027"},"act-email-asset-10":{"mime":"image/gif","offset":5992654,"length":1179222,"sha256":"79c1cd2cf32942db35df1891ca544f900e126adc0f8ecc34c58bd8eb41c2effd"},"act-email-asset-11":{"mime":"image/jpeg","offset":7171876,"length":469879,"sha256":"741126ffab0937aeece98fedb7732fe3823702d0f2431ca513c94e065c9b7d25"},"act-email-asset-12":{"mime":"image/jpeg","offset":7641755,"length":538183,"sha256":"5a928c666f8b81ff84bb6c37ebda9e1a417678d3cdb286a21fe59aa0617d9511"}};
  const cache=new Map();let fullPayloadPromise=null,fullPayloadText="";
  window.ACT_EMAIL_ASSET_MANIFEST=MANIFEST;
  // Diagnostics reads this list; it cannot see the names below any more (split out of the HTML).
  window.ACT_PAYLOAD_FILE_CANDIDATES=[...PAYLOAD_FILES];
  async function locatePayload(){
    if(resolvedPayloadUrl)return resolvedPayloadUrl;
    const attempts=[];
    for(const name of PAYLOAD_FILES){
      const url=payloadUrl(name);
      try{const r=await fetch(url,{method:'HEAD',cache:'no-store'});attempts.push(`${name}:${r.status}`);if(r.ok){resolvedPayloadUrl=url;window.__actResolvedPayloadFile=name;return url}}catch(error){attempts.push(`${name}:network`)}
    }
    throw new Error(`Email asset payload was not found. Upload ACT101_Email_Assets.payload.txt beside the ACT HTML. Checked: ${attempts.join(', ')}`);
  }
  async function fetchFull(){if(fullPayloadText)return fullPayloadText;if(!fullPayloadPromise)fullPayloadPromise=locatePayload().then(url=>fetch(url,{cache:'force-cache'})).then(async r=>{if(!r.ok)throw new Error(`Asset payload failed (${r.status})`);fullPayloadText=await r.text();return fullPayloadText});return fullPayloadPromise}
  window.isActEmailAssetCached=function(value){const raw=String(value||'');return raw.startsWith('act-payload:')&&cache.has(raw.slice('act-payload:'.length))};
  window.getActPayloadAsset=async function(value){
    const raw=String(value||'');if(!raw.startsWith('act-payload:'))return raw;
    const id=raw.slice('act-payload:'.length),cached=cache.get(id);if(cached)return cached;
    const item=MANIFEST[id];if(!item)throw new Error(`Unknown ACT email asset: ${id}`);
    let text='';
    try{const url=await locatePayload(),end=item.offset+item.length-1,r=await fetch(url,{headers:{Range:`bytes=${item.offset}-${end}`},cache:'force-cache'});if(r.status===206){text=await r.text();if(text.length!==item.length)text=''}else if(r.ok){fullPayloadText=await r.text();text=fullPayloadText.slice(item.offset,item.offset+item.length)}}catch(error){console.warn('ACT payload range request failed; trying full payload.',error)}
    if(!text){const full=await fetchFull();text=full.slice(item.offset,item.offset+item.length)}
    if(!text.startsWith('data:image/'))throw new Error(`Invalid ACT email asset payload: ${id}`);
    cache.set(id,text);window.__actLoadedEmailAssetIds=Array.from(cache.keys());return text;
  };
  const hydrateOne=async img=>{if(!img||img.dataset.actPayloadLoading==='1')return;img.dataset.actPayloadLoading='1';try{img.src=await window.getActPayloadAsset(img.getAttribute('src'))}catch(e){delete img.dataset.actPayloadLoading;console.warn('ACT image hydration failed',e)}};
  const imageObserver='IntersectionObserver' in window?new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){imageObserver.unobserve(entry.target);hydrateOne(entry.target)}}),{rootMargin:'160px'}):null;
  window.hydrateActPayloadImages=function(root=document){const imgs=[];if(root.matches?.('img[src^="act-payload:"]'))imgs.push(root);root.querySelectorAll?.('img[src^="act-payload:"]').forEach(img=>imgs.push(img));imgs.forEach(img=>{img.loading='lazy';img.decoding='async';if(imageObserver)imageObserver.observe(img);else hydrateOne(img)});return imgs.length};
  document.addEventListener('DOMContentLoaded',()=>{window.hydrateActPayloadImages();new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(n=>{if(n.nodeType===1)window.hydrateActPayloadImages(n)}))).observe(document.body,{childList:true,subtree:true})},{once:true});
})();
