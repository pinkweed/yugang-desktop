import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {checkedUrl,safeGet} from './webclip-support.mjs';
function raster(b){if(b.subarray(0,3).equals(Buffer.from([255,216,255])))return 'jpg';if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'png';if(/^GIF8[79]a/.test(b.subarray(0,6).toString()))return 'gif';if(b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP')return 'webp';if(b.subarray(4,8).toString()==='ftyp'&&/avif|avis/.test(b.subarray(8,24).toString()))return 'avif';return null;}
export async function downloadMdImage(url,{dataDir,signal},get=safeGet){
 const u=checkedUrl(url);if(u.protocol!=='https:')throw Error('仅接受HTTPS图片URL');
 const limited=signal?AbortSignal.any([signal,AbortSignal.timeout(8000)]):AbortSignal.timeout(8000);
 const response=await get(u.href,{signal:limited,maxBytes:2500000,accept:'image/avif,image/webp,image/png,image/jpeg,image/gif'});limited.throwIfAborted();
 if(response.body.length>2500000||response.status<200||response.status>=300)throw Error('图片HTTP或体积校验失败');
 const ext=raster(response.body);if(!ext||!String(response.headers?.['content-type']||'').startsWith('image/'))throw Error('图片签名或类型校验失败');
 const name=`clip-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}.${ext}`;fs.mkdirSync(path.join(dataDir,'clips'),{recursive:true});fs.writeFileSync(path.join(dataDir,'clips',name),response.body);return {ok:true,mediaUrl:'/clips/'+name};
}
export async function handleMdImage(req,res,dataDir,{host,origin}){
 const send=(status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
 if(req.method!=='POST'||req.headers.host!==host||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,{ok:false,error:'Host/Origin rejected'});
 const abort=new AbortController();req.on('aborted',()=>abort.abort());res.on('close',()=>{if(!res.writableEnded)abort.abort();});
 try{let size=0;const chunks=[];for await(const b of req){size+=b.length;if(size>64000)return send(413,{ok:false,error:'Request too large'});chunks.push(b);}const input=JSON.parse(Buffer.concat(chunks));if(!input||Object.keys(input).length!==1||typeof input.url!=='string')return send(400,{ok:false,error:'Only one url accepted'});const result=await downloadMdImage(input.url,{dataDir,signal:abort.signal});if(!abort.signal.aborted)send(200,result);}catch(e){if(!abort.signal.aborted)send(502,{ok:false,error:e.message});}
}
