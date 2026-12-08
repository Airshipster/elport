const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {chromium}=require('playwright-core');
const clear=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAGklEQVR42u3BAQEAAACCIP+vbkhAAQAAAO8GECAAAcm1w7EAAAAASUVORK5CYII=','base64');
const old=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAM0lEQVR4nO3QQQ0AAAgDsYF/zxBU8OkM3NKaZPK4/ow7QIAAAQIECBAgQIAAAQIECJzAAjDjAj7xvfnCAAAAAElFTkSuQmCC','base64');
let stage='seed',mode='',requests=[];
const server=http.createServer((req,res)=>{
 requests.push(req.url);
 if(req.url==='/old-clinic.png'){res.writeHead(200,{'content-type':'image/png','cache-control':'max-age=31536000'});return res.end(old);}
 if(req.url==='/new-invisible.png'){res.writeHead(200,{'content-type':'image/png','cache-control':'max-age=31536000'});return res.end(clear);}
 if(req.url==='/favicon.ico'){res.writeHead(404);return res.end();}
 if(req.url==='/'){
  const icon=stage==='seed'?'<link rel="icon" type="image/png" sizes="32x32" href="/old-clinic.png">':mode==='remove'?'':mode==='empty'?'<link rel="icon" href="data:,">':mode==='data'?`<link rel="icon" type="image/png" sizes="32x32" href="data:image/png;base64,${clear.toString('base64')}">`:'<link rel="icon" type="image/png" sizes="32x32" href="/new-invisible.png">';
  res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});return res.end('<!doctype html><html><head>'+icon+'<title>favicon cache QA</title></head><body>QA</body></html>');
 }
 res.writeHead(404);res.end();
});
function db(profile){
 const code='import sqlite3, json, sys\np=sys.argv[1]\ntry:\n c=sqlite3.connect("file:"+p+"?mode=ro",uri=True)\n rows=c.execute("SELECT f.url,b.width,b.height,length(b.image_data) FROM icon_mapping m JOIN favicons f ON f.id=m.icon_id LEFT JOIN favicon_bitmaps b ON b.icon_id=f.id ORDER BY b.width").fetchall()\n print(json.dumps(rows))\nexcept Exception as e: print(json.dumps({"error":str(e)}))';
 return JSON.parse(cp.execFileSync('python3',['-c',code,path.join(profile,'Default','Favicons')],{encoding:'utf8'}));
}
async function visit(profile,url){
 const c=await chromium.launchPersistentContext(profile,{headless:false,executablePath:'/usr/bin/google-chrome',viewport:{width:1000,height:700},args:['--no-sandbox','--disable-background-networking','--disable-sync']});
 const p=c.pages()[0]||await c.newPage();await p.goto(url,{waitUntil:'load',timeout:30000});await p.waitForTimeout(2800);await c.close();await new Promise(r=>setTimeout(r,400));
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 for(mode of ['remove','empty','data','file']){
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'isolated-favicon-'));stage='seed';requests=[];await visit(profile,url);const seed=db(profile),seedRequests=[...requests];
  stage='replace';requests=[];await visit(profile,url);const result=db(profile);
  console.log(JSON.stringify({mode,seed,seedRequests,result,newRequests:requests}));
 }
 server.close();
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
