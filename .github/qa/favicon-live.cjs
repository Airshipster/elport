const {chromium}=require('playwright-core'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
(async()=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'isolated-live-icon-'));
 const c=await chromium.launchPersistentContext(profile,{headless:false,executablePath:'/usr/bin/google-chrome',viewport:{width:1100,height:800},args:['--no-sandbox','--disable-sync']});
 const visited=[];let statuses;
 try{
  await c.route('**/*',r=>new URL(r.request().url()).origin==='https://elman.digital'?r.continue():r.abort('blockedbyclient'));
  const p=c.pages()[0]||await c.newPage();
  for(const suffix of ['/?ru&light','/?en&light','/?az&light','/chronicle.html','/chronicle-en.html','/chronicle-az.html','/login/']){
   console.log('Checking',suffix);await p.goto('https://elman.digital'+suffix,{waitUntil:'domcontentloaded',timeout:25000});await p.waitForTimeout(1000);
   assert.equal(await p.locator('link[rel~="icon"]').count(),0,'Site supplies an icon at '+suffix);visited.push(p.url());
  }
  statuses=await p.evaluate(async()=>Promise.all(['/favicon.ico','/assets/favicon-clear-20261127.png?v=1'].map(async u=>(await fetch(u,{cache:'no-store'})).status)));
  assert.deepEqual(statuses,[404,404]);
 }finally{await c.close();}
 const code='import sqlite3,json,sys\nc=sqlite3.connect("file:"+sys.argv[1]+"?mode=ro",uri=True)\nprint(json.dumps(c.execute("SELECT m.page_url,f.url FROM icon_mapping m JOIN favicons f ON f.id=m.icon_id WHERE m.page_url LIKE ?",("https://elman.digital/%",)).fetchall()))';
 const mapped=JSON.parse(cp.execFileSync('python3',['-c',code,path.join(profile,'Default','Favicons')],{encoding:'utf8'}));assert.deepEqual(mapped,[],'Published site retained a custom favicon in the clean browser');
 console.log(JSON.stringify({pass:true,visited,statuses,customFaviconMappings:mapped.length,reviewProductionWritesBlocked:true}));
})().catch(e=>{console.error(e);process.exitCode=1});
