import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns/promises';
import net from 'node:net';
import zlib from 'node:zlib';

export function publicAddress(address) {
  if (net.isIP(address) === 4) {
    const [a,b,c] = address.split('.').map(Number);
    return !(a===0 || a===10 || a===127 || a>=224 || (a===100&&b>=64&&b<=127) ||
      (a===169&&b===254) || (a===172&&b>=16&&b<=31) || (a===192&&b===168) ||
      (a===192&&b===0) || (a===192&&b===88&&c===99) || (a===198&&(b===18||b===19)) ||
      (a===198&&b===51&&c===100) || (a===203&&b===0&&c===113));
  }
  if (net.isIP(address) === 6) {
    const a=new URL(`http://[${address}]/`).hostname.slice(1,-1).toLowerCase();
    // Global unicast only; reject mapped/local/multicast/documentation/tunnel forms.
    const first=parseInt(a.split(':')[0],16),second=parseInt(a.split(':')[1]||'0',16);
    return /^[23][0-9a-f]{3}:/.test(a) &&
      !(first===0x2001&&second<0x200) && // special-purpose /23, including compressed Teredo
      !(first===0x2001&&second===0xdb8) &&
      first!==0x2002 && !(first===0x3fff&&second<0x1000);
  }
  return false;
}
export function checkedUrl(input) {
  let u; try { u=new URL(input); } catch { throw new Error('URL无效'); }
  if (!['https:','http:'].includes(u.protocol) || u.username || u.password ||
      (u.port && !['80','443'].includes(u.port)) || u.href.length>3000) throw new Error('URL协议、端口或凭据不允许');
  const host=u.hostname.replace(/^\[|\]$/g,'').toLowerCase();
  if (host==='localhost'||host.endsWith('.localhost')||host.endsWith('.local')||host.endsWith('.internal')||
      (!host.includes('.') && !net.isIP(host)) || (net.isIP(host)&&!publicAddress(host))) throw new Error('拒绝非公开网络目标');
  u.hash=''; return u;
}
export async function resolvedPublic(input, resolve=dns.lookup) {
  const u=checkedUrl(input),host=u.hostname.replace(/^\[|\]$/g,'');
  const addresses=net.isIP(host)?[{address:host,family:net.isIP(host)}]:await resolve(host,{all:true,verbatim:true});
  if (!addresses.length || addresses.some(x=>!publicAddress(x.address))) throw new Error('DNS含非公开地址，已拒绝');
  return {u,addresses};
}
function abortable(p,signal){return new Promise((resolve,reject)=>{if(signal?.aborted)return reject(signal.reason);const cancel=()=>reject(signal.reason);signal?.addEventListener('abort',cancel,{once:true});p.then(resolve,reject).finally(()=>signal?.removeEventListener('abort',cancel));});}
export async function safeGet(input, {signal,maxBytes=1500000,accept='text/html',fixtureTransport}={}) {
  // Explicit in-process fixture injection only; never supplied by HTTP request data.
  if (fixtureTransport) {
    if (!String(input).startsWith('https://fixture.invalid/')) throw new Error('隔离fixture仅限fixture.invalid');
    return fixtureTransport(input,{signal,maxBytes,accept});
  }
  let next=input; const hops=[];
  for (let i=0;i<5;i++) {
    signal?.throwIfAborted();
    const {u,addresses}=await abortable(resolvedPublic(next),signal);
    signal?.throwIfAborted();
    const data=await new Promise((resolve,reject)=>{
      // Pin the connection to the exact validated address (DNS rebinding protection).
      const lookup=(_host,options,cb)=>options?.all?cb(null,addresses):cb(null,addresses[0].address,addresses[0].family);
      const req=(u.protocol==='https:'?https:http).request(u,{method:'GET',lookup,signal,
        headers:{'User-Agent':'Mozilla/5.0 (compatible; PondWebClip/0.3.29; local-preview)',Accept:accept,'Accept-Encoding':'identity'}},res=>{
        const status=res.statusCode||0;
        if ([301,302,303,307,308].includes(status)) { const location=res.headers.location;res.destroy();return resolve({status,location}); }
        const encoding=res.headers['content-encoding'];
        const decoder=encoding==='gzip'?zlib.createGunzip():encoding==='br'?zlib.createBrotliDecompress():encoding==='deflate'?zlib.createInflate():null;
        const stream=decoder?res.pipe(decoder):res;
        const chunks=[];let bytes=0;
        stream.on('data',c=>{bytes+=c.length;if(bytes>maxBytes){stream.destroy(new Error('响应超过体积上限'));res.destroy();return;}chunks.push(c);});
        // A pipe does not close its peer on error; release both sides on failure.
        const fail=error=>{stream.destroy();res.destroy();reject(error);};
        res.on('error',fail);if(stream!==res)stream.on('error',fail);stream.on('end',()=>resolve({status,headers:res.headers,body:Buffer.concat(chunks),url:u.href}));
      });
      req.on('error',reject);req.setTimeout(15000,()=>req.destroy(new Error('连接空闲超时')));req.end();
    });
    hops.push({url:u.href,status:data.status});
    if (data.location) {next=new URL(data.location,u).href;checkedUrl(next);continue;}
    return {...data,hops};
  }
  throw new Error('重定向次数超限');
}

export const decode=s=>String(s||'').replace(/&(?:amp|lt|gt|quot|apos|nbsp);|&#(?:x[0-9a-f]+|\d+);/gi,m=>{
  const names={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' '};
  if(names[m.toLowerCase()])return names[m.toLowerCase()];
  const v=m[2].toLowerCase()==='x'?parseInt(m.slice(3,-1),16):parseInt(m.slice(2,-1),10);
  return v>0&&v<=0x10ffff?String.fromCodePoint(v):'';
});
export function attrs(s) {
  const out={};const re=/([^\s=<>/'"]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;let m;
  while((m=re.exec(s)))out[m[1].toLowerCase()]=decode(m[2]??m[3]??m[4]);return out;
}
export function parseStaticHtml(html) {
  const excluded=[];
  const clean=html.replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ').replace(/<!--[\s\S]*?-->/g,' ');
  const root={tag:'root',attrs:{},children:[]};const stack=[root];
  const tokens=clean.match(/<(?:[^>"']|"[^"]*"|'[^']*')*>|[^<]+/g)||[];
  const voids=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
  for(const tok of tokens){
    if(tok[0]!=='<'){stack.at(-1).children.push(decode(tok));continue;}
    const close=tok.match(/^<\/\s*([\w:-]+)/);if(close){const tag=close[1].toLowerCase();for(let i=stack.length-1;i>0;i--)if(stack[i].tag===tag){stack.length=i;break;}continue;}
    const m=tok.match(/^<\s*([\w:-]+)/);if(!m)continue;const tag=m[1].toLowerCase(),a=attrs(tok.slice(m[0].length));
    const blocked=/^(nav|header|footer|aside|form|button|select|svg|dialog)$/.test(tag)||/^(navigation|banner|contentinfo|complementary)$/.test(a.role||'')||/(?:navigation|breadcrumb|cookie|newsletter|sidebar|site-footer|site-header|share-tools)/i.test(`${a.id||''} ${a.class||''}`);
    const node={tag,attrs:a,children:[],blocked};stack.at(-1).children.push(node);if(blocked)excluded.push({tag,reason:'导航/辅助区域',hint:(a.id||a.class||a.role||tag).slice(0,100)});
    if(!voids.has(tag)&&!tok.endsWith('/>')&&stack.length<256)stack.push(node);
  }
  function all(node,pred,skip=false){if(typeof node==='string'||(skip&&node.blocked))return [];return [...(pred(node)?[node]:[]),...node.children.flatMap(c=>all(c,pred,skip))];}
  function text(node){if(typeof node==='string')return node;if(node.blocked)return '';return node.children.map(text).join(' ').replace(/\s+/g,' ').trim();}
  const meta=all(root,n=>n.tag==='meta');const value=names=>{for(const name of names){const n=meta.find(n=>(n.attrs.property||n.attrs.name||'').toLowerCase()===name);if(n?.attrs.content)return n.attrs.content.trim();}return '';};
  const article=all(root,n=>n.tag==='article',true),main=all(root,n=>n.tag==='main'||n.attrs.role==='main',true);
  const scopes=article.length?article:main.length?main:[root];
  const scopedParagraphs=scopes.flatMap(s=>all(s,n=>n.tag==='p',true)).map(text).filter(t=>t.length>0&&!/^(?:navigation|menu|sign in|subscribe|accept all|copyright)\b/i.test(t));
  const paragraphs=scopedParagraphs.filter(t=>t.length>=24);
  let body=paragraphs.join('\n\n');let method=(article.length?'article':main.length?'main':'clean-document')+'-paragraphs';
  if(!body){body=scopes.map(text).filter(t=>t.length>=40).join('\n\n');method+='-text-fallback';}
  const candidates=[];const add=(url,source)=>{if(url)candidates.push({url,source});};
  for(const key of ['og:image:secure_url','og:image','twitter:image','twitter:image:src'])add(value([key]),key);
  for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
    if(!/application\/ld\+json/i.test(attrs(m[1]).type||''))continue;
    try{let count=0;const walk=(v,depth=0)=>{if(!v||typeof v!=='object'||depth>10||++count>200)return;if(v.image){for(const im of [v.image].flat())add(typeof im==='string'?im:im?.url||im?.contentUrl,'JSON-LD:image');}for(const c of Object.values(v))if(typeof c==='object')Array.isArray(c)?c.slice(0,30).forEach(x=>walk(x,depth+1)):walk(c,depth+1);};walk(JSON.parse(m[2]));}catch{/* Untrusted JSON is parsed only, never executed. */}
  }
  for(const n of scopes.flatMap(s=>all(s,n=>n.tag==='img',true))){const a=n.attrs;if((+a.width&&+a.width<100)||(+a.height&&+a.height<60))continue;const largest=(a.srcset||a['data-srcset']||'').split(',').map(x=>x.trim().split(/\s+/)).sort((a,b)=>parseFloat(b[1]||'0')-parseFloat(a[1]||'0'))[0]?.[0];add(largest||a.src||a['data-src']||a['data-original'],'文章img/srcset');}
  return {pageTitle:value(['og:title','twitter:title'])||text(all(root,n=>n.tag==='title')[0]||{children:[]}),description:value(['og:description','description','twitter:description']),body,firstParagraph:(article.length||main.length)?scopedParagraphs[0]||'':'',paragraphSource:article.length?'article-p':main.length?'main-p':null,method,excluded,candidates:candidates.slice(0,16)};
}
