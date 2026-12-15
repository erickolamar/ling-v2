import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root=process.env.LING_RELEASE_DIST||'dist-outils-natifs-final';
const token=process.env.LING_VERCEL_TOKEN;
const team='team_EsovGfgwvowmgMXMLs8r40R8',project='prj_GHf6Uzo28TY3Zs93I0CwZPyaeqeU';
const alias='ling-restructuration-test.vercel.app';
if(!token)throw Error('Jeton Vercel absent.');
const mainLog=fs.readFileSync('qa/native-mobile/recette-livraison.log','utf8');
const variantsLog=fs.readFileSync('qa/native-mobile/recette-variantes.log','utf8');
if(!mainLog.includes('Rapports natifs vérifiés 13/13')||!variantsLog.includes('Variantes vérifiés 3/3'))throw Error('Recette mobile incomplète.');
const web=path.join(root,'_expo/static/js/web');
const bundle=fs.readdirSync(web).find(file=>/^entry-.*\.js$/.test(file));
const code=fs.readFileSync(path.join(web,bundle),'utf8');
if(!code.includes('counter-execution-sheet')||!code.includes('Format de la colonne'))throw Error('Corrections vérifiées absentes du bundle.');
if(fs.statSync('qa/native-mobile/recette-variantes.log').mtimeMs<fs.statSync(path.join(web,bundle)).mtimeMs)throw Error('Recette antérieure au build.');
const endpoint=(p)=>'https://api.vercel.com'+p+(p.includes('?')?'&':'?')+'teamId='+team;
const idOf=(r)=>r.deploymentId??r.deployment?.id;
async function call(p,body){const response=await fetch(endpoint(p),{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});return {status:response.status,data:await response.json().catch(()=>({}))};}
const walk=(dir)=>fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(entry=>{const file=path.posix.join(dir,entry.name);return file==='assets/node_modules'||file.startsWith('.')?[]:entry.isDirectory()?walk(file):[file];});
const prior=await call('/v4/aliases/'+alias);if(prior.status!==200)throw Error('Lien HTTP '+prior.status);
const previous=idOf(prior.data);console.log('Déploiement avant publication',previous);
let id;const record=path.join(root,'.ling-release.json');
if(fs.existsSync(record)){const saved=JSON.parse(fs.readFileSync(record));if(saved.previous===previous||saved.id===previous)id=saved.id;}
if(!id){
 const hashes=new Map();const files=walk('').map(file=>{const bytes=fs.readFileSync(path.join(root,file)),sha=crypto.createHash('sha1').update(bytes).digest('hex');hashes.set(sha,file);return {file,sha,size:bytes.length};});
 const body={name:'ling-v2-original',project,files,projectSettings:{framework:null,installCommand:'',buildCommand:'',outputDirectory:'.'}};
 let attempt=await call('/v13/deployments',body);
 if(Array.isArray(attempt.data.error?.missing)){
  const missing=attempt.data.error.missing;
  for(let i=0;i<missing.length;i+=6)await Promise.all(missing.slice(i,i+6).map(async sha=>{const bytes=fs.readFileSync(path.join(root,hashes.get(sha)));const response=await fetch(endpoint('/v2/files'),{method:'POST',headers:{Authorization:'Bearer '+token,'content-type':'application/octet-stream','x-vercel-digest':sha,'content-length':String(bytes.length)},body:bytes});if(!response.ok)throw Error('Transfert HTTP '+response.status);}));
  attempt=await call('/v13/deployments',body);
 }
 if(attempt.status>=300||!attempt.data.id)throw Error('Déploiement HTTP '+attempt.status+' '+JSON.stringify(attempt.data.error));
 id=attempt.data.id;fs.writeFileSync(record,JSON.stringify({id,previous,bundle}));
}
for(let iteration=0;iteration<30;iteration++){const r=await call('/v13/deployments/'+id);if(r.data.readyState==='READY')break;if(r.status!==200||['ERROR','CANCELED'].includes(r.data.readyState)||iteration===29)throw Error('État du déploiement '+r.status+' '+r.data.readyState);await new Promise(r=>setTimeout(r,2000));}
const current=await call('/v4/aliases/'+alias);if(![previous,id].includes(idOf(current.data)))throw Error('Lien modifié pendant publication.');
if(idOf(current.data)!==id){const update=await call('/v2/deployments/'+id+'/aliases',{alias});if(update.status>=300)throw Error('Alias HTTP '+update.status);}
const confirmed=await call('/v4/aliases/'+alias);if(idOf(confirmed.data)!==id)throw Error('Alias non confirmé.');
const page=await fetch('https://'+alias+'/login',{redirect:'manual'});
console.log(JSON.stringify({deployment:id,bundle,alias,connectionStatus:page.status,redirectHost:page.headers.get('location')?new URL(page.headers.get('location'),page.url).hostname:null}));
