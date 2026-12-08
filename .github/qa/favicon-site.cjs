const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const root=path.resolve('.'),legacy=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAM0lEQVR4nO3QQQ0AAAgDsYF/zxBU8OkM3NKaZPK4/ow7QIAAAQIECBAgQIAAAQIECJzAAjDjAj7xvfnCAAAAAElFTkSuQmCC','base64');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.ttf':'font/ttf'};
let seed=true,legacyRequests=0,fallbackRequests=0;
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/qa-old-clinic.png'){legacyRequests++;res.writeHead(200,{'content-type':'image/png','cache-control':'max-age=31536000'});return res.end(legacy);}
 if(u.pathname==='/favicon.ico'){fallbackRequests++;res.writeHead(404);return res.end();}
 let name=decodeURIComponent(u.pathname).replace(/^\/+/, '')||'index.html';if(name.endsWith('/'))name+='index.html';
 const f=path.resolve(root,name);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end();}
 let data=fs.readFileSync(f);if(seed&&name.endsWith('.html')){const s=data.toString('utf8');data=Buffer.from(s.replace('</head>','<link rel="icon" type="image/png" sizes="32x32" href="/qa-old-clinic.png"></head>'));}
 res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});res.end(data);
});
function db(profile){
 const code='import sqlite3, json, sys\np=sys.argv[1]\ntry:\n c=sqlite3.connect("file:"+p+"?mode=ro",uri=True)\n print(json.dumps(c.execute("SELECT m.page_url,f.url FROM icon_mapping m JOIN favicons f ON f.id=m.icon_id").fetchall()))\nexcept Exception as e: print(json.dumps({"error":str(e)}))';
 return JSON.parse(cp.execFileSync('python3',['-c',code,path.join(profile,'Default','Favicons')],{encoding:'utf8'}));
}
async function visit(profile,origin){
 const c=await chromium.launchPersistentContext(profile,{headless:false,executablePath:'/usr/bin/google-chrome',viewport:{width:1100,height:800},args:['--no-sandbox','--disable-background-networking','--disable-sync']});
 await c.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort('blockedbyclient'));
 const p=c.pages()[0]||await c.newPage(),visited=[];
 for(const suffix of ['/?ru&light','/?en&light','/?az&light','/chronicle.html','/chronicle-en.html','/chronicle-az.html','/login/']){
  await p.goto(origin+suffix,{waitUntil:'domcontentloaded',timeout:30000});await p.waitForTimeout(1500);visited.push(p.url());
 }
 await c.close();await new Promise(r=>setTimeout(r,500));return visited;
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,profile=fs.mkdtempSync(path.join(os.tmpdir(),'isolated-site-favicon-'));
 const visitedSeed=await visit(profile,origin),before=db(profile);assert.ok(Array.isArray(before)&&before.some(r=>r[1].endsWith('/qa-old-clinic.png')),'Seed icon did not enter isolated browser cache');
 seed=false;const visitedAfter=await visit(profile,origin),after=db(profile);assert.ok(Array.isArray(after));
 const remaining=after.filter(([page,icon])=>visitedAfter.includes(page)&&icon.endsWith('/qa-old-clinic.png'));
 console.log(JSON.stringify({diagnostics:{visitedSeed,visitedAfter,before,after,legacyRequests,fallbackRequests}}));
 assert.deepEqual(remaining,[],'Legacy favicon persisted for a visited site page');
 console.log(JSON.stringify({pass:true,seededOldIcon:true,visitedSeed,visitedAfter,remainingOldForVisited:remaining.length,legacyRequests,fallbackRequests,profile:'isolated remote runner',reviewProductionWritesBlocked:true}));server.close();
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
