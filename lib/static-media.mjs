/** Standard local static-media response. Pure: no socket or filesystem side effects. */
export function staticBufferResponse(data, type, range, method='GET') {
 const size=data.length,headers={'Content-Type':type,'Cache-Control':'no-store','Accept-Ranges':'bytes',
  'Content-Security-Policy':"default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; media-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; object-src 'none'; frame-ancestors 'none'"};
 let status=200,start=0,end=size-1;
 if(range&&method==='GET'){
  const m=/^bytes=(\d*)-(\d*)$/.exec(range);let valid=!!m&&!!(m[1]||m[2])&&size>0;
  if(valid){
   if(!m[1]){const suffix=Number(m[2]);valid=Number.isSafeInteger(suffix)&&suffix>0;start=Math.max(0,size-suffix);}
   else{start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),size-1):size-1;valid=Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start<=end&&start<size;}
  }
  if(!valid){headers['Content-Range']='bytes */'+size;headers['Content-Length']='0';return{status:416,headers,body:Buffer.alloc(0)};}
  status=206;headers['Content-Range']=`bytes ${start}-${end}/${size}`;
 }
 const body=data.subarray(start,end+1);headers['Content-Length']=String(body.length);
 return{status,headers,body:method==='HEAD'?Buffer.alloc(0):body};
}

