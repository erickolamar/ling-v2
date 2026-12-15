import http from 'node:http';
import {existsSync,createReadStream,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {initializeApp} from 'firebase/app';
import {getAuth,signInWithEmailAndPassword,createUserWithEmailAndPassword,deleteUser} from 'firebase/auth';
import {getFirestore,doc,setDoc,getDocFromServer,getDocsFromServer,collection,deleteDoc,updateDoc} from 'firebase/firestore';
const require=createRequire(resolve('package.json'));
const {chromium,devices}=require(resolve(process.env.USERPROFILE,'.dsh/profiles/desktop/node_modules/playwright-core'));
const files=resolve(process.env.LING_QA_DIST||'dist-acces-todo-combinaison-groupes'),out=resolve('qa/acces-todo-combinaison-groupes');mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/+/,''),file=extname(name)?resolve(files,name):resolve(files,(name||'index')+'.html');if(!file.startsWith(files)||!existsSync(file)){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':{'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png'}[extname(file)]||'application/octet-stream'});createReadStream(file).pipe(res);});
await new Promise(yes=>server.listen(0,'127.0.0.1',yes));const site='http://127.0.0.1:'+server.address().port,e=process.env;
const only=e.LING_QA_ONLY;const attempted=new Set();let backendPrivacy;
const config={apiKey:e.EXPO_PUBLIC_FIREBASE_API_KEY,authDomain:e.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,projectId:e.EXPO_PUBLIC_FIREBASE_PROJECT_ID};
const ownerApp=initializeApp(config,'qa-owner'),memberApp=initializeApp(config,'qa-member');
const publicApp=initializeApp(config,'qa-public-probe');assert.equal(getAuth(publicApp).currentUser,null);const publicDb=getFirestore(publicApp);
const {user:owner}=await signInWithEmailAndPassword(getAuth(ownerApp),e.LING_QA_EMAIL,e.LING_QA_PASSWORD),db=getFirestore(ownerApp);
const stamp=Date.now(),prefix='qa-access-'+stamp,date=new Date().toLocaleDateString('sv-SE'),now=new Date().toISOString();
const memberEmail='ling.qa.'+stamp+'@ling-app.test',memberPassword='QA-'+randomUUID()+'!';
let browser,member,comboId,todoId,groupId=prefix+'-group',inviteToken;const tasks=[prefix+'-a',prefix+'-b'],results=[];
const txt=(page,name)=>page.getByText(name,{exact:true}).filter({visible:true}).last();
const btn=(page,name)=>page.getByRole('button',{name,exact:true}).filter({visible:true}).last();
const go=(page,path)=>page.goto(path.startsWith('http')?path:site+path,{waitUntil:'commit'});
async function login(page,email,password){await page.getByPlaceholder('Adresse e-mail').filter({visible:true}).last().fill(email);await page.getByPlaceholder('Mot de passe').filter({visible:true}).last().fill(password);await txt(page,'Se connecter').click();}
async function widths(page){for(const width of [320,390,430]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}await page.setViewportSize({width:390,height:844});}
async function test(name,run){if(only&&!name.toLowerCase().includes(only.toLowerCase()))return;attempted.add(name);try{await run();results.push(name);console.log('VALIDÉ '+results.length+'/3 · '+name);}catch(error){console.log('ÉCHEC '+name+' '+error.message);for(const context of browser?.contexts()??[])for(const page of context.pages()){console.log('ÉCRAN '+page.url()+' '+(await page.locator('body').innerText().catch(()=>'' )).slice(-1800));await page.screenshot({path:resolve(out,'echec-'+name.replace(/[^a-z]/gi,'-')+'.png')}).catch(()=>{});}process.exitCode=1;}}
try{
 member=(await createUserWithEmailAndPassword(getAuth(memberApp),memberEmail,memberPassword)).user;
 for(const [index,id]of tasks.entries()){
  await setDoc(doc(db,'tasks',id),{ownerId:owner.uid,title:'QA reprise '+stamp+' '+(index?'B':'A'),description:'Fixture de consultation',startDate:date,endDate:date,startTime:'00:00',executionTime:'',targetValue:10,reminders:[],subGoals:[],reporting:{frequency:'once',notes:''},trackingType:'valeur_simple',valueConfig:{valueUnit:'pages',valueEntryMode:'realized',valueDirection:'positive',simpleStartValue:0},status:'in_progress',engagementState:'active',scheduleWindows:[],appearance:{mode:'auto'},createdAt:now});
  await setDoc(doc(db,'tasks',id,'executions','source'),{id:'source-'+index,ownerId:owner.uid,taskId:id,date,createdAt:now,trackingType:'valeur_simple',value:index?5:3,simpleValue:index?5:3,status:'done'});
 }
 await setDoc(doc(db,'groups',groupId),{ownerId:owner.uid,name:'QA groupe lien '+stamp,description:'Présentation publique de recette',mode:'supervision',calculationMode:'comparative',displayMode:'buttons',startDate:date,endDate:date,memberIds:[owner.uid],membersCount:1,createdAt:now,privateMarker:'INFORMATION PRIVEE NON PUBLIQUE'});
 await setDoc(doc(db,'groups',groupId,'members',owner.uid),{groupId,userId:owner.uid,email:owner.email,displayName:'INFORMATION PRIVEE NON PUBLIQUE',role:'supervisor',status:'active',joinedAt:now});
 backendPrivacy={};for(const [kind,id]of [['tasks',tasks[0]],['groups',groupId]]){try{const probe=await getDocFromServer(doc(publicDb,kind,id));backendPrivacy[kind]=!probe.exists();}catch(error){if(error.code==='permission-denied')backendPrivacy[kind]=true;else throw error;}console.log('ACCÈS PRIVÉ '+kind+' '+(backendPrivacy[kind]?'refusé sans connexion':'AUTORISÉ SANS CONNEXION'));}
 browser=await chromium.launch({channel:'msedge',headless:true});
 const ownerContext=await browser.newContext({...devices['iPhone 12'],timezoneId:'Africa/Douala',serviceWorkers:'block'}),page=await ownerContext.newPage();page.setDefaultTimeout(45000);page.on('dialog',async dialog=>{console.log('ALERTE PROPRIETAIRE '+dialog.message());await dialog.dismiss();});
 await go(page,'/login');await login(page,e.LING_QA_EMAIL,e.LING_QA_PASSWORD);await page.waitForURL(url=>url.pathname.includes('journee'));
 await test('Todo accessible',async()=>{
  await go(page,'/QuickToolsScreen');await btn(page,'Todo List').click();await page.waitForURL(url=>url.pathname==='/QuickDirectScreen'&&url.searchParams.get('tool')==='todo');
  await page.getByRole('textbox',{name:'Nouvelle action',exact:true}).fill('QA Todo '+stamp+' | Marie | demain');await btn(page,'Ajouter l’action').click();
  await page.getByRole('textbox',{name:'Nouvelle action',exact:true}).fill('Deuxième action | Paul');await btn(page,'Ajouter l’action').click();
  await page.getByRole('button',{name:'À faire',exact:true}).first().click();await btn(page,'Options').click();await btn(page,'Workflow').click();await btn(page,'Fermer').click();await btn(page,'Fait').waitFor();
  await page.waitForFunction(marker=>Object.entries(localStorage).some(([key,value])=>key.startsWith('@ling:outil:')&&value.includes(marker)),'QA Todo '+stamp);
  todoId=await page.evaluate(marker=>JSON.parse(Object.entries(localStorage).find(([key,value])=>key.startsWith('@ling:outil:')&&value.includes(marker))[1]).id,'QA Todo '+stamp);
  await btn(page,'Voir le résultat').click();await btn(page,'Enregistrer le résultat').click();await txt(page,'Résultat enregistré').waitFor();
  const saved=(await getDocFromServer(doc(db,'users',owner.uid,'quickResults',todoId))).data();assert.equal(saved.draft.tool,'todo');assert.equal(saved.draft.rows.length,2);assert.equal(saved.draft.rows.filter(row=>row.answer==='done').length,1);assert.equal(saved.draft.action.workMode,'workflow');
  await widths(page);await page.screenshot({path:resolve(out,'todo-rapport.png')});
 });
 await test('Combinaison simple',async()=>{
  await go(page,'/CombinationsScreen?smartCreate=1');await page.getByPlaceholder('Ma vie de prière').fill('QA combinaison '+stamp);await page.getByPlaceholder('Rechercher une Ling').fill('QA reprise '+stamp);
  for(const letter of ['A','B'])await txt(page,'QA reprise '+stamp+' '+letter).click();
  await txt(page,'Créer la combinaison').click();await page.waitForURL(url=>url.pathname==='/CombinationDetailScreen');comboId=new URL(page.url()).searchParams.get('combinationId');assert(comboId);
  await txt(page,'QA combinaison '+stamp).waitFor();await txt(page,'Historique consolidé').waitFor();await txt(page,'2 entrées').waitFor();await page.getByText('8',{exact:true}).first().waitFor();
  const combo=(await getDocFromServer(doc(db,'combinations',comboId))).data();assert.equal(combo.relationMode,'independence');assert.equal(combo.sessionMode,'none');assert.deepEqual([...combo.memberIds].sort(),[...tasks].sort());assert(!('primaryTaskId'in combo));
  const wrapper=(await getDocFromServer(doc(db,'tasks',combo.taskId))).data();assert.equal(wrapper.consultationOnly,true);assert.equal(wrapper.targetValue,0);assert.equal(wrapper.reporting.frequency,'once');assert.deepEqual(wrapper.reminders,[]);
  assert.equal((await getDocsFromServer(collection(db,'tasks',combo.taskId,'executions'))).size,0);
  for(const id of tasks)assert.equal((await getDocsFromServer(collection(db,'tasks',id,'executions'))).size,1);
  await widths(page);await page.screenshot({path:resolve(out,'combinaison-simple.png')});
 });
 await test('Groupe par lien',async()=>{
  await go(page,'/GroupDetailScreen?groupId='+groupId);await txt(page,'Inviter').click();await btn(page,'Créer un lien de groupe').click();
  const urlLabel=page.getByText(/GroupInviteScreen\?token=/).filter({visible:true}).last();await urlLabel.waitFor();const link=await urlLabel.innerText();inviteToken=new URL(link).searchParams.get('token');assert.match(inviteToken,/^[a-f0-9]{64}$/);
  const raw=(await getDocFromServer(doc(db,'groupInvites',inviteToken))).data();assert.equal(raw.groupId,groupId);assert.equal(raw.email,'');assert(!JSON.stringify(raw.presentation).includes('PRIVEE'));assert(!('memberIds'in raw.presentation));
  const guestContext=await browser.newContext({...devices['iPhone 12'],timezoneId:'Africa/Douala',serviceWorkers:'block'}),guest=await guestContext.newPage();guest.setDefaultTimeout(45000);guest.on('dialog',async dialog=>{console.log('ALERTE MEMBRE '+dialog.message());await dialog.dismiss();});await go(guest,link);
  await txt(guest,'QA groupe lien '+stamp).waitFor();assert.equal(new URL(guest.url()).pathname,'/GroupInviteScreen');assert(!(await guest.locator('body').innerText()).includes('INFORMATION PRIVEE'));
  assert.equal((await getDocFromServer(doc(db,'groups',groupId,'members',member.uid))).exists(),false);
  await widths(guest);await guest.screenshot({path:resolve(out,'invitation-publique.png')});
  await txt(guest,'Se connecter').click();await guest.waitForURL(url=>url.pathname==='/login');const dest='/GroupInviteScreen?token='+inviteToken;assert.equal(new URL(guest.url()).searchParams.get('returnTo'),dest);
  await txt(guest,'Créer un compte').click();await guest.waitForURL(url=>url.pathname==='/register');assert.equal(new URL(guest.url()).searchParams.get('returnTo'),dest);await txt(guest,'Vous avez deja un compte ? Se connecter').click();await guest.waitForURL(url=>url.pathname==='/login');
  await login(guest,memberEmail,memberPassword);await guest.waitForURL(url=>url.pathname==='/GroupInviteScreen');console.log('MEMBRE · retour invitation après identification');await txt(guest,'Accepter l’invitation').click();console.log('MEMBRE · acceptation demandée');await guest.waitForURL(url=>url.pathname==='/GroupDetailScreen');await txt(guest,'QA groupe lien '+stamp).waitFor();
  const membership=(await getDocFromServer(doc(db,'groups',groupId,'members',member.uid))).data();assert.equal(membership.role,'member');assert.equal(membership.status,'active');assert.equal((await getDocFromServer(doc(db,'groups',groupId))).data().membersCount,2);
  await widths(guest);await guest.screenshot({path:resolve(out,'groupe-apres-adhesion.png')});
  await go(guest,link);await txt(guest,'Ouvrir le groupe').click();await guest.waitForURL(url=>url.pathname==='/GroupDetailScreen');assert.equal((await getDocFromServer(doc(db,'groups',groupId))).data().membersCount,2);assert.equal((await getDocFromServer(doc(db,'groups',groupId,'members',owner.uid))).data().role,'supervisor');
  await updateDoc(doc(db,'groupInvites',inviteToken),{status:'revoked'});const revokeContext=await browser.newContext({...devices['iPhone 12'],serviceWorkers:'block'}),revoked=await revokeContext.newPage();revoked.setDefaultTimeout(45000);await go(revoked,link);await txt(revoked,'Invitation expirée ou révoquée.').waitFor();await revoked.screenshot({path:resolve(out,'invitation-revoquee.png')});
 });
 const resultFile=resolve(out,'resultats.json'),previous=existsSync(resultFile)?JSON.parse(readFileSync(resultFile,'utf8')):{};const passed=[...new Set([...(previous.dist===files?(previous.passed??[]).filter(name=>!attempted.has(name)):[]),...results])];console.log('Parcours réparés '+passed.length+'/3');writeFileSync(resultFile,JSON.stringify({passed,total:3,dist:files,backendPrivacy,at:new Date().toISOString()},null,2));
}catch(error){console.log('ÉCHEC GLOBAL '+error.message);process.exitCode=1;}
finally{
 await browser?.close();await new Promise(yes=>server.close(yes));
 if(todoId)await deleteDoc(doc(db,'users',owner.uid,'quickResults',todoId));
 if(comboId){const ref=doc(db,'combinations',comboId),combo=(await getDocFromServer(ref)).data();if(combo?.ownerId===owner.uid){for(const path of ['members','relations','sessions'])for(const row of(await getDocsFromServer(collection(ref,path))).docs)await deleteDoc(row.ref);if(combo.taskId)await deleteDoc(doc(db,'tasks',combo.taskId));await deleteDoc(ref);}}
 if(inviteToken){const ref=doc(db,'groupInvites',inviteToken);for(const row of(await getDocsFromServer(collection(ref,'decisions'))).docs)await deleteDoc(row.ref);await deleteDoc(ref);}
 for(const id of tasks){const ref=doc(db,'tasks',id);for(const row of(await getDocsFromServer(collection(ref,'executions'))).docs)await deleteDoc(row.ref);await deleteDoc(ref);}
 const groupRef=doc(db,'groups',groupId);for(const row of(await getDocsFromServer(collection(groupRef,'members'))).docs)await deleteDoc(row.ref);await deleteDoc(groupRef);
 if(member)await deleteUser(member).catch(error=>console.log('Nettoyage compte test: '+error.code));
 console.log('Documents et compte temporaires retirés.');process.exit(process.exitCode||0);
}
