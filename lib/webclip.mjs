#!/usr/bin/env node
/** Safe static HTML transport followed by inert Readability parsing. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {safeGet,checkedUrl} from './webclip-support.mjs';
import {parseArticleHtml} from './webclip-readability.mjs';
export {parseStaticHtml} from './webclip-support.mjs';
const stamp=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date());
function rasterType(b) {
 if(b.subarray(0,3).equals(Buffer.from([255,216,255])))return ['.jpg','image/jpeg'];
 if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return ['.png','image/png'];
 if(/^GIF8[79]a/.test(b.subarray(0,6).toString()))return ['.gif','image/gif'];
 if(b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP')return ['.webp','image/webp'];
 if(b.subarray(4,8).toString()==='ftyp'&&/avif|avis/.test(b.subarray(8,24).toString()))return ['.avif','image/avif'];
 return null;
}
export async function clipUrl(input,opts={}) {
 const begun=performance.now(),id=`clip-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
 const requestedUrl=String(input||'').trim();
 const diagnostics={id,category:opts.fixtureTransport?'隔离模拟':'真实公开来源',requestedUrl,startedAt:stamp()+' Asia/Shanghai',strategy:'安全获取后Readability/消毒纯文本；失败回退静态启发式；非浏览器渲染/非全站通用',timings:{htmlMs:0,extractMs:0,imageMs:0,totalMs:0},candidates:[],excluded:[],status:'running'};
 const total=AbortSignal.timeout(opts.totalTimeoutMs??30000),signal=opts.signal?AbortSignal.any([opts.signal,total]):total;
 const stage=(ms)=>AbortSignal.any([signal,AbortSignal.timeout(ms)]);
 const get=(url,params)=>safeGet(url,{...params,fixtureTransport:opts.fixtureTransport});
 let result;
 try{
  checkedUrl(requestedUrl);
  let t=performance.now(),response;
  try{response=await get(requestedUrl,{signal:stage(opts.htmlTimeoutMs??18000),maxBytes:1500000,accept:'text/html,application/xhtml+xml;q=0.9'});}finally{diagnostics.timings.htmlMs=performance.now()-t;}
  if(response.status<200||response.status>=300)throw new Error(`页面HTTP ${response.status}`);
  const contentType=String(response.headers?.['content-type']||'');
  if(!/text\/html|application\/xhtml\+xml/i.test(contentType))throw new Error('返回内容不是HTML');
  const html=response.body.toString('utf8'),sourceUrl=response.url||requestedUrl;
  diagnostics.finalUrl=sourceUrl;diagnostics.htmlBytes=response.body.length;diagnostics.htmlHttpStatus=response.status;diagnostics.redirects=response.hops||[];
  t=performance.now();const parsed=parseArticleHtml(html,sourceUrl);diagnostics.timings.extractMs=performance.now()-t;diagnostics.extractionMethod=parsed.method;diagnostics.excluded=parsed.excluded;diagnostics.readability=parsed.readability;diagnostics.parsingTimings=parsed.parsingTimings;
  diagnostics.contentDecision=parsed.contentDecision;
  if(parsed.contentDecision.mode==='failed')throw new Error('未识别出可信正文，无法生成首段概要');
  const seen=new Set();
  for(const candidate of parsed.candidates){
   let url;try{url=new URL(candidate.url,sourceUrl).href;checkedUrl(url);}catch(e){diagnostics.candidates.push({...candidate,status:'rejected',reason:e.message});continue;}
   if(seen.has(url))continue;seen.add(url);diagnostics.candidates.push({...candidate,url,status:'pending'});
  }
  let thumbUrl='',selectedImage=null;let attempts=0;
  t=performance.now();const imageSignal=stage(opts.imageTimeoutMs??8000);
  for(const candidate of diagnostics.candidates){
   if(candidate.status==='rejected')continue;
   if(attempts>=3||imageSignal.aborted){candidate.status='not-tried';candidate.reason=attempts>=3?'最多尝试3个候选':'图片阶段时限已到';continue;}
   attempts++;const began=performance.now();
   try{
    const ir=await get(candidate.url,{signal:imageSignal,maxBytes:2500000,accept:'image/avif,image/webp,image/png,image/jpeg,image/gif'});
    candidate.httpStatus=ir.status;candidate.bytes=ir.body.length;candidate.contentType=String(ir.headers?.['content-type']||'');
    if(ir.status<200||ir.status>=300)throw new Error(`图片HTTP ${ir.status}`);
    const kind=rasterType(ir.body);if(!kind||!candidate.contentType.startsWith('image/'))throw new Error('非支持的真实栅格图像内容');
    if(!opts.thumbDir)throw new Error('缺少隔离图片输出目录');
    const name=id+kind[0];fs.mkdirSync(opts.thumbDir,{recursive:true});fs.writeFileSync(path.join(opts.thumbDir,name),ir.body);
    thumbUrl=(opts.thumbPublicPrefix||'./clips').replace(/\/$/,'')+'/'+name;selectedImage={sourceUrl:candidate.url,finalUrl:ir.url||candidate.url,bytes:ir.body.length,contentType:kind[1]};candidate.status='selected';candidate.reason='真实图片下载且文件签名通过';
    break;
   }catch(e){if(signal.aborted)throw signal.reason;candidate.status='rejected';candidate.reason=imageSignal.aborted?'图片阶段超时（正文仍可使用）':e.message;}
   finally{candidate.elapsedMs=performance.now()-began;}
  }
  for(const c of diagnostics.candidates)if(c.status==='pending'){c.status='not-tried';c.reason='已选中更高优先级图片';}
  diagnostics.timings.imageMs=performance.now()-t;signal.throwIfAborted();
  const at=stamp(),imageStatus=thumbUrl?'selected':'missing';
  const imageNote=thumbUrl?'完整等比展示已下载的源图；源图自身裁切无法由CSS还原':'未提取到可用主图；仅保留真实标题与正文，不使用摘取示例占位';
  const body=parsed.body;
  result={sourceUrl,requestedUrl,pageTitle:parsed.pageTitle||sourceUrl,description:parsed.description,body,excerpt:parsed.excerpt,contentDecision:parsed.contentDecision,clippedAt:at.replace(' ','T')+'+08:00',clippedAtLabel:at+' Asia/Shanghai',thumbUrl:thumbUrl||null,ogImage:selectedImage?.sourceUrl||null,thumbNote:imageNote,imageStatus,imageNote,selectedImage,httpStatus:response.status,contentType,htmlBytes:response.body.length,diagnostics};
  diagnostics.status='success';diagnostics.imageStatus=imageStatus;return result;
 }catch(e){
  const timeout=total.aborted||e.name==='TimeoutError'||/timeout|timed out|超时/i.test(e.message);
  const cancelled=opts.signal?.aborted&&!timeout;diagnostics.status=cancelled?'cancelled':timeout?'timeout':'error';diagnostics.error=e.message;
  const error=new Error(cancelled?'已取消采集':timeout?'采集超时，请重试':e.message);error.code=cancelled?'CANCELLED':timeout?'TIMEOUT':'CLIP_FAILED';error.diagnostics=diagnostics;throw error;
 }finally{
  diagnostics.timings.totalMs=performance.now()-begun;diagnostics.finishedAt=stamp()+' Asia/Shanghai';
  if(opts.diagnosticDir){fs.mkdirSync(opts.diagnosticDir,{recursive:true});fs.writeFileSync(path.join(opts.diagnosticDir,id+'.json'),JSON.stringify({diagnostics,result:result?{...result,diagnostics:undefined}:null},null,2));}
 }
}
export function toCard(result,id) {
 const info={imageStatus:result.imageStatus,imageNote:result.imageNote,contentDecision:result.contentDecision,diagnosticId:result.diagnostics?.id,timings:result.diagnostics?.timings};
 return {id:id||result.diagnostics?.id||`clip-${Date.now().toString(36)}`,clue:result.pageTitle.slice(0,96),body:`简摘：${result.excerpt}\n\n${result.body}`,source:`网站采集 · ${result.clippedAtLabel}`,isExample:true,kind:'web-excerpt',...(result.thumbUrl?{thumbUrl:result.thumbUrl,mediaUrl:result.thumbUrl}:{}),sourceUrl:result.sourceUrl,shape:'tall',clippedAt:result.clippedAt,webClipInfo:info};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2),value=k=>args[args.indexOf(k)+1];
 if(!args[0])throw new Error('用法：webclip.mjs URL --out JSON --thumb-dir DIR');
 const result=await clipUrl(args[0],{thumbDir:args.includes('--thumb-dir')?value('--thumb-dir'):undefined,thumbPublicPrefix:'./clips',diagnosticDir:args.includes('--diagnostic-dir')?value('--diagnostic-dir'):undefined});
 const payload=JSON.stringify({ok:true,result,card:toCard(result)},null,2);if(args.includes('--out'))fs.writeFileSync(value('--out'),payload);else console.log(payload);
}
