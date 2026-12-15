

import http from 'node:http';
import {existsSync,createReadStream,mkdirSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {initializeApp} from 'firebase/app';
import {getAuth,signInWithEmailAndPassword} from 'firebase/auth';
import {getFirestore,doc,getDocFromServer,getDocsFromServer,collection,writeBatch} from 'firebase/firestore';
const require=createRequire(resolve('package.json'));
const {chromium,devices}=require(resolve(process.env.USERPROFILE,'.dsh/profiles/desktop/node_modules/playwright-core'));
const files=resolve(process.env.LING_QA_DIST || 'dist-outils-originaux');
const images=resolve('qa/native-mobile',process.env.LING_QA_VARIANTS==='1'?'variantes':'principaux');mkdirSync(images,{recursive:true});
const server=http.createServer((req,res)=>{
 const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/+/,'');
 const file=extname(name)?resolve(files,name):resolve(files,(name||'index')+'.html');
 if(!file.startsWith(files)||!existsSync(file)){res.writeHead(404).end();return}
 res.writeHead(200,{'Content-Type':{'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png'}[extname(file)]||'application/octet-stream'});createReadStream(file).pipe(res);
});
await new Promise(yes=>server.listen(0,'127.0.0.1',yes));
const site='http://127.0.0.1:'+server.address().port,env=process.env;
const app=initializeApp({apiKey:env.EXPO_PUBLIC_FIREBASE_API_KEY,authDomain:env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,projectId:env.EXPO_PUBLIC_FIREBASE_PROJECT_ID});
const {user}=await signInWithEmailAndPassword(getAuth(app),env.LING_QA_EMAIL,env.LING_QA_PASSWORD);
const db=getFirestore(app),stamp=Date.now(),created=new Set(),variants=env.LING_QA_VARIANTS==='1';
let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});
 const context=await browser.newContext({...devices['iPhone 12'],timezoneId:'Africa/Douala',serviceWorkers:'block'});
 const page=await context.newPage();page.setDefaultTimeout(45000);
 const go=(path)=>page.goto(site+path,{waitUntil:'commit'});
 const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:typeof name==='string'}).filter({visible:true}).last();
 const exact=(name,scope=page)=>scope.getByText(name,{exact:true}).filter({visible:true}).last();
 const field=(name,scope=page)=>scope.getByRole('textbox',{name,exact:true}).filter({visible:true}).last();
 const modal=()=>page.getByRole('dialog').filter({visible:true}).last();
 const widths=async()=>{
  for(const width of [320,390,430]){
   await page.setViewportSize({width,height:844});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&visualViewport.scale===1));
  }
  await page.setViewportSize({width:390,height:844});
 };
 await go('/login');
 await page.getByPlaceholder('Adresse e-mail').fill(env.LING_QA_EMAIL);
 await page.getByPlaceholder('Mot de passe').fill(env.LING_QA_PASSWORD);
 await exact('Se connecter').click();
 await page.waitForURL(/journee/,{timeout:30000});

 const specs=[
 ['list_calculated','Valeur liste calculée','TaskDetailParamScreen'],
 ['counting_list','Liste comptage','TaskDetailParamScreen'],
 ['pointage','Valeur pointage','PointageScreen'],
 ['pointage_calculation','Valeur pointage calculé','TaskDetailParamScreen'],
 ['valeur_simple','Valeur simple','ValeurSimpleScreen'],
 ['counter','Valeur comptage','TaskDetailParamScreen'],
 ['execution','Valeur exécution','TaskDetailParamScreen'],
 ['evolution','Valeur évolution','TaskDetailParamScreen'],
 ['simple','Valeur Début-Fin','IntervalExecutionScreen'],
 ['chronometer','Valeur chronomètre','ChronometerScreen'],
 ['chronocompta','Valeur chronocompta','ChronocomptaScreenV2'],
 ['rechute','Rechute','RechuteScreen'],
 ['program','Programme','ProgramSessionsScreen'],
 ].filter(([type])=>type==='counter');

 const results=[];const baseTime=Date.now();
 const visible=(label)=>page.getByLabel(label,{exact:true}).filter({visible:true}).last();
 const text=(value)=>page.getByText(value,{exact:true}).filter({visible:true}).last();
 for(const [type,title,target] of specs){
  console.log('DÉBUT '+type);
  try{
   await go('/QuickToolsScreen');await btn(title).click();await btn('Nouvelle utilisation',modal()).click();
   await page.waitForURL(new RegExp(target),{timeout:32000});
   const taskId=new URL(page.url()).searchParams.get('taskId');created.add(taskId);
   const ref=doc(db,'tasks',taskId),saved=(await getDocFromServer(ref)).data();
   const task={...saved,title:'Recette originale '+type+' '+stamp};
   if(type==='pointage')task.valueConfig={...task.valueConfig,pointageItems:['Sécurité','Stock']};
   if(type==='pointage_calculation')task.valueConfig={...task.valueConfig,listItems:['Sécurité 10','Stock 20']};
   const batch=writeBatch(db);batch.set(ref,task);await batch.commit();
   await go('/'+target+'?taskId='+taskId+'&tab=graphs&openExecution=1');
   await page.getByText(task.title,{exact:true}).filter({visible:true}).first().waitFor();
   if(type==='pointage_calculation')await exact('Suivi en temps réel des montants').waitFor();
   if(['list_calculated','counting_list','counter','execution','evolution'].includes(type))await exact("Sauvegarder l'exécution").waitFor();
   await page.screenshot({path:resolve(images,type+'-execution.png')});
   await btn('Options').click();
   await page.waitForURL(type==='program'?/ProgramCreateScreen/:/Parameters.*toolMode=window/);
   if(type==='program'){
    await field('Nom du programme').fill('Recette originale '+type+' '+stamp);
    await field('Objectif général').fill('Test des séances d’origine');
    await btn('Continuer').click();
    const now=new Date(baseTime),early=new Date(baseTime-600000),hh=(date)=>date.toTimeString().slice(0,5);
    await field('Heure de début').fill(hh(early));await field('Heure de fin').fill(hh(now));
    await btn('Continuer').click();await btn('Manuel').click();await btn('Continuer').click();
    await btn('Enregistrer le planning').click();await page.waitForURL(/ProgramSessionsScreen/);
    assert.equal((await getDocsFromServer(collection(ref,'programSessions'))).size,1);
   }else{
    await exact('Options de la fenêtre').waitFor();
    const optionsBody=await page.locator('body').innerText();
    assert(!optionsBody.includes('Date de debut'));assert(!optionsBody.includes('Créer une combinaison'));
    if(variants&&type==='list_calculated'){
     await btn('Plusieurs listes distinctes').click();await btn('Budget').click();await field('Montant de référence').fill('1000');
    }
    if(variants&&type==='counting_list'){
     await btn('Format de la colonne 3').click();await btn('Nombre colonne 3').click();
     await btn('Format de la colonne 4').click();await btn('Oui / non colonne 4').click();
     await btn('Format de la colonne 5').click();await btn('Choix colonne 5').click();
     await field('Choix de la colonne 5').fill('Salon, Invitation');await field('Choix de la colonne 5').blur();
    }
    if(variants&&type==='valeur_simple'){
     await btn('Valeur cumulée / actuelle').click();await field('Valeur initiale').fill('10');
    }
    if(type==='counter'){await field('Valeur initiale du compteur').fill('2');await field('Pas du compteur').fill('1');}
    await text('Enregistrer').click();
    await page.waitForURL(url=>!url.pathname.includes('Parameters'));
    const afterOptions=(await getDocFromServer(ref)).data();assert.equal(afterOptions.toolOnly,true);
    if(type==='pointage_calculation')assert.deepEqual(afterOptions.valueConfig.listItems,task.valueConfig.listItems);
    if(type==='counting_list'&&!variants)assert.deepEqual(afterOptions.valueConfig.countingColumns,task.valueConfig.countingColumns);
    if(type==='counting_list'&&variants)assert.deepEqual(afterOptions.valueConfig.countingColumns.slice(2).map(c=>c.type),['number','boolean','select']);
    if(type==='list_calculated'&&variants){assert.equal(afterOptions.valueConfig.listeOrganisation,'multiple');assert.equal(afterOptions.valueConfig.listeReference,'budget');}
   }
   console.log('OPTIONS '+type+' · réglages et retour à la fenêtre originale');
   await go('/'+target+'?taskId='+taskId+'&tab=graphs&openExecution=1');
   if(type==='list_calculated'||type==='pointage_calculation'){
    const input=page.getByPlaceholder('Saisir librement ici').filter({visible:true});await input.waitFor();
    if(type==='list_calculated'){await input.fill('Ciment 2x50');await input.press('Enter');}
    else await page.getByLabel(/^Valider la ligne/).filter({visible:true}).first().click();
    await visible('Valider').click();
    if(type==='list_calculated'&&variants){await page.getByPlaceholder('Ex: Session matin, Semaine 1...').fill('Liste de recette');await visible('Terminer').click();}
    else await visible(type==='list_calculated'?'Envoyer':'Enregistrer la note').click();
   }else if(type==='counting_list'){
    for(const [label,value] of [['Nom complet','Marie'],['Ville','Douala'],['Téléphone','123'],['Entreprise','Entreprise'],['Source du contact','Salon']]){
     if(variants&&label==='Entreprise'){await text(label).click();await btn('Suivant').click();}
     else if(variants&&label==='Source du contact'){await text(value).click();await btn('Ajouter la ligne').click();}
     else {await field(label).fill(value);await field(label).press('Enter');}
    }
    await text('Valider').click();
   }else if(type==='pointage'){
    await btn('À cocher').first().click();await btn('Enregistrer le pointage').click();
   }else if(type==='valeur_simple'){
    await field(variants?'Valeur actuelle':'Valeur réalisée').fill(variants?'13':'3');await text(variants?'Enregistrer 13 unités':'Enregistrer 3 unités').click();
   }else if(type==='counter'){
    await page.getByPlaceholder('1',{exact:true}).filter({visible:true}).fill('3');
    console.log('COMPTEUR DOM '+JSON.stringify(await page.getByText('Valider',{exact:true}).filter({visible:true}).last().evaluate(node=>{const r=[];for(let n=node;n&&r.length<10;n=n.parentElement){const s=getComputedStyle(n),b=n.getBoundingClientRect();r.push({tag:n.tagName,test:n.dataset.testid,top:b.top,height:b.height,client:n.clientHeight,scroll:n.scrollHeight,overflow:s.overflow,flex:s.flex,shrink:s.flexShrink,minHeight:s.minHeight,cssHeight:s.height,children:[...n.children].slice(0,5).map(c=>({h:c.getBoundingClientRect().height,flex:getComputedStyle(c).flex}))});}return r;})));
await text('Valider').click();
   }else if(type==='execution'){
    const done=page.getByText('Fait',{exact:true}).filter({visible:true});
    await done.last().click();
   }else if(type==='evolution'){
    await page.getByText(/Encours|En cours/).filter({visible:true}).last().click();await visible('Valider').click();
   }else if(type==='simple'){
    await btn('Enregistrer le début').click();await page.clock.setFixedTime(new Date(await page.evaluate(()=>Date.now())+120000));await page.waitForTimeout(900);
    await btn('Clôturer et voir le rapport').click();
   }else if(type==='chronometer'){
    await visible('Démarrer').click();await page.clock.setFixedTime(new Date(await page.evaluate(()=>Date.now())+240000));await page.waitForTimeout(900);
    await text('Enregistrer la session').click();
   }else if(type==='chronocompta'){
    await text('Démarrer').click();await page.clock.setFixedTime(new Date(await page.evaluate(()=>Date.now())+13*60000));await page.waitForTimeout(1100);
    await text('Enregistrer le rapport').click();await text('Envoyer le rapport').click();
   }else if(type==='rechute'){
    await page.getByText(/Faire le point/).filter({visible:true}).last().click();await text('Enregistrer le point').click();
   }else if(type==='program'){
    const sessions=await getDocsFromServer(collection(ref,'programSessions'));
    assert.equal(sessions.size,1);
    await go('/ProgramSessionsScreen?taskId='+taskId+'&sessionId='+sessions.docs[0].id);
    await btn('Lancer la séance').click();await btn('Lancer maintenant').click();
    await btn('Terminer la séance').click();await btn('Enregistrer et voir le rapport').click();
   }
   await page.waitForURL(type==='program'?/ProgramSessionsScreen/:type==='chronocompta'?/ChronocomptaReportScreen.*executionId/:/reportDetail.*executionId/,{timeout:24000});
   if(type==='program'){await text('Rapport de séance').waitFor();}
   else{
    const rows=await getDocsFromServer(collection(ref,'executions'));assert.equal(rows.size,1);
    const result=rows.docs[0].data();console.log('VALEUR '+type+' '+JSON.stringify({value:result.value,durationSeconds:result.durationSeconds}));
    const expected={list_calculated:100,counting_list:1,pointage:1,pointage_calculation:10,valeur_simple:3,counter:3,execution:1,chronocompta:1};
    if(type in expected)assert.equal(result.value,expected[type]);
    if(['chronometer','simple'].includes(type))assert(result.value>0||result.durationSeconds>0,'La durée réalisée doit être positive');
    await page.locator('body').getByText('Recette originale '+type+' '+stamp,{exact:true}).filter({visible:true}).first().waitFor();
   }
   await widths();await page.screenshot({path:resolve(images,type+'-rapport.png')});
   if(type==='list_calculated'){
    const before=(await getDocsFromServer(collection(ref,'executions'))).size;
    await btn('Suivre cette Ling').click();await exact('Réglages du suivi').waitFor();
    await field('Titre').fill('Recette originale '+type+' '+stamp);await text('Enregistrer').click();
    await page.waitForURL(/TaskDetailParamScreen/);
    assert.equal((await getDocFromServer(ref)).data().toolOnly,false);
    assert.equal((await getDocsFromServer(collection(ref,'executions'))).size,before);
    console.log('SUIVI · activation explicite, même Ling et même exécution conservées');
   }
   results.push(type);console.log('RAPPORT '+results.length+'/13 · '+type);
  }catch(error){console.log('ÉCHEC '+type+' '+error.message+' '+(await page.locator('body').innerText().catch(()=>'' )).slice(-1300));process.exitCode=1;}
 }
 console.log((variants?'Variantes':'Rapports natifs')+' vérifiés '+results.length+'/'+specs.length);

}catch(error){
 console.log('ÉCHEC '+error.message);
 const page=browser?.contexts()[0]?.pages()[0];if(page)console.log((await page.locator('body').innerText({timeout:3600}).catch(()=>'')).slice(0,1100));
 process.exitCode=1;
}finally{
 await browser?.close();await new Promise(yes=>server.close(yes));
 for(const id of created){
  const batch=writeBatch(db), task=doc(db,'tasks',id),result=doc(db,'users',user.uid,'quickResults',id);
  if((await getDocFromServer(task)).data()?.ownerId===user.uid && id.startsWith('outil-natif-'+user.uid)){
   for(const folder of ['executions','programSessions'])for(const row of (await getDocsFromServer(collection(task,folder))).docs)batch.delete(row.ref);
   batch.delete(task);
  }
  if((await getDocFromServer(result)).data()?.ownerId===user.uid)batch.delete(result);
  await batch.commit();
 }
 console.log('Données temporaires retirées.');
 process.exit(process.exitCode||0);
}


