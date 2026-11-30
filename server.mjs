import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {handleMdImage} from './lib/md-image.mjs';
import {clipUrl,toCard} from './lib/webclip.mjs';
import {staticBufferResponse} from './lib/static-media.mjs';

export const dir=fileURLToPath(new URL('./',import.meta.url));
export const HOST='127.0.0.1';
const portText=process.env.PORT ?? '53880';
if(!/^\d+$/.test(portText)||!Number.isSafeInteger(Number(portText))||Number(portText)<1||Number(portText)>65535)throw Error('PORT must be an integer from 1 to 65535');
export const PORT=Number(portText),ORIGIN=`http://${HOST}:${PORT}`;
const distDir=path.join(dir,'dist'),dataDir=path.join(dir,'data');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.avif':'image/avif','.wav':'audio/wav','.json':'application/json; charset=utf-8','.ico':'image/x-icon'};
function privateFile(base,name){
 const f=path.resolve(base,name);
 if(!f.startsWith(base+path.sep))throw Error('Path rejected');
 const real=fs.realpathSync(f);
 if(real!==f||!fs.statSync(real).isFile())throw Error('Non-regular path rejected');
 return fs.readFileSync(real);
}
function ensureDirectory(folder){
 fs.mkdirSync(folder,{recursive:true});
 if(fs.realpathSync(folder)!==folder||!fs.statSync(folder).isDirectory())throw Error('Directory symlink rejected');
}
export function createHandler(){
 return async(req,res)=>{
  const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));};
  if(req.headers.host!==`${HOST}:${PORT}`||(req.headers.origin&&req.headers.origin!==ORIGIN)||req.headers['sec-fetch-site']==='cross-site')return json(403,{ok:false,error:'Host/Origin rejected'});
  if(req.url==='/api/md-image')return handleMdImage(req,res,dataDir,{host:`${HOST}:${PORT}`,origin:ORIGIN});
  if(req.url==='/api/semantic')return json(503,{ok:false,error:'Local semantic model unavailable'});
  if(req.url==='/api/webclip'){
   if(req.method!=='POST'||req.headers.origin!==ORIGIN||req.headers['content-type']!=='application/json')return json(403,{ok:false,error:'API request rejected'});
   const abort=new AbortController();req.on('aborted',()=>abort.abort());res.on('close',()=>{if(!res.writableEnded)abort.abort();});
   try{
    const chunks=[];let length=0;for await(const chunk of req){length+=chunk.length;if(length>64000)return json(413,{ok:false,error:'Request too large'});chunks.push(chunk);}
    const input=JSON.parse(Buffer.concat(chunks).toString());
    if(!input||Object.keys(input).some(k=>k!=='url')||typeof input.url!=='string'||!input.url.trim())return json(400,{ok:false,error:'Only url accepted'});
    const result=await clipUrl(input.url.trim(),{signal:abort.signal,thumbDir:path.join(dataDir,'clips'),diagnosticDir:path.join(dataDir,'diagnostics'),thumbPublicPrefix:'/clips'});
    if(!abort.signal.aborted)json(200,{ok:true,result,card:toCard(result)});
   }catch(e){if(!abort.signal.aborted)json(e.code==='TIMEOUT'?504:502,{ok:false,error:e.message,code:e.code||'CLIP_FAILED',diagnostics:e.diagnostics});}return;
  }
  if(!['GET','HEAD'].includes(req.method))return json(405,{ok:false});
  try{
   const pathname=new URL(req.url,ORIGIN).pathname;
   let base=distDir,name=pathname==='/'?'index.html':decodeURIComponent(pathname.slice(1));
   if(/^\/clips\/clip-[a-z0-9]+-[a-f0-9]+\.(png|jpg|gif|webp|avif)$/.test(pathname)){base=path.join(dataDir,'clips');name=pathname.slice(7);}
   else if(pathname.startsWith('/api/')||pathname.startsWith('/clips/'))return json(404,{ok:false});
   const response=staticBufferResponse(privateFile(base,name),types[path.extname(name)]||'application/octet-stream',req.headers.range,req.method);
   res.writeHead(response.status,{...response.headers,'X-Content-Type-Options':'nosniff'});res.end(response.body);
  }catch{return json(404,{ok:false});}
 };
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 // No filesystem writes or listener are created merely by importing this module.
 privateFile(distDir,'index.html');
 for(const folder of [dataDir,path.join(dataDir,'clips'),path.join(dataDir,'diagnostics')])ensureDirectory(folder);
 const runtime=path.join(dataDir,'runtime.json');
 if(fs.existsSync(runtime)&&(!fs.lstatSync(runtime).isFile()||fs.realpathSync(runtime)!==runtime))throw Error('Runtime path rejected');
 const server=http.createServer(createHandler());server.requestTimeout=35000;server.headersTimeout=10000;
 server.on('error',e=>{console.error(e);process.exitCode=1;});
 server.listen(PORT,HOST,()=>{
  const record={pid:process.pid,port:PORT,host:HOST,origin:ORIGIN,revision:'release-v1.0',instance:randomUUID()};
  try{fs.writeFileSync(runtime,JSON.stringify(record,null,2));console.log(JSON.stringify(record));}
  catch(e){console.error(e);server.close();process.exitCode=1;}
 });
 for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>server.close(()=>process.exit(0)));
}
