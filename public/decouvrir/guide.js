(function(){
'use strict';
var SAVE='ling_tour_real_v1';
var gd=document.createElement('div');gd.id='gd';document.body.appendChild(gd);
var S={step:0,done:{},tp:{},seen:{},hint:0,min:false,sheet:null,msg:null,msgT:0};
try{var r=JSON.parse(localStorage.getItem(SAVE)||'null');if(r)S.saved=r}catch(e){}
function save(){try{localStorage.setItem(SAVE,JSON.stringify({step:S.step,done:S.done,tp:S.tp,seen:S.seen}))}catch(e){}}
/* ---------- helpers DOM ---------- */
var norm=function(s){return (s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim()};
function root(){return document.getElementById('root')}
function path(){return location.pathname}
function search(){return location.search}
function visible(e){var r=e.getBoundingClientRect();return r.width>2&&r.height>2}
function own(e){var t='';for(var i=0;i<e.childNodes.length;i++)if(e.childNodes[i].nodeType===3)t+=e.childNodes[i].textContent;return t}
function byText(txt,o){o=o||{};var want=norm(txt),out=[],all=root().querySelectorAll('*');
 for(var i=0;i<all.length;i++){var e=all[i];if(e.closest('#gd'))continue;var t=norm(own(e));if(!t)continue;
  if(o.exact?t===want:t.indexOf(want)>=0){if(visible(e))out.push(e)}}
 var el=out[o.nth||0];if(!el)return null;for(var k=0;k<(o.up||0);k++)if(el.parentElement)el=el.parentElement;return el}
function byPlaceholder(p){var e=root().querySelector('[placeholder*="'+p+'"]');return e&&visible(e)?e:null}
function rectOf(x){var r=x.getBoundingClientRect();return{left:r.left,top:r.top,width:r.width,height:r.height,right:r.right,bottom:r.bottom}}
function above(el,h,w){if(!el)return null;var r=rectOf(el),ww=w||h;return{getBoundingClientRect:function(){return{left:r.left+r.width/2-ww/2,top:r.top-h-4,width:ww,height:h,right:r.left+r.width/2+ww/2,bottom:r.top-4}}}}
function press(el){['pointerdown','mousedown','pointerup','mouseup','click'].forEach(function(t){var C=t.indexOf('pointer')===0?window.PointerEvent:window.MouseEvent;el.dispatchEvent(new C(t,{bubbles:true,cancelable:true,view:window,pointerId:1,isPrimary:true}))})}
function go(p){history.pushState(null,'',p);window.dispatchEvent(new PopStateEvent('popstate'))}
function inside(t,fn){var n=t;for(var i=0;i<8&&n&&n!==document.body;i++){if(fn(n))return true;n=n.parentElement}return false}
/* ---------- parcours ---------- */
var ex=function(re){return function(p,d){return p.indexOf('/executions/')>0&&d&&d.ownerId==='u1'&&(!re||re.test(p))}};
var STEPS=[null,
{n:'Votre journée',route:'/journee',intro:'Bienvenue dans Ling ! Voici une vraie journée de Ling, remplie de données fictives. Je vous montre l’essentiel.',tour:[
 {f:function(){return byText('Ma journée',{up:2})},note:'Votre journée en un coup d’œil',text:'Le cercle : votre avancée du jour. À côté, le rythme du jour et le rythme global.'},
 {f:function(){return byText('engagements en retard',{up:1})},note:'Les retards ressortent seuls',text:'Ling met en évidence ce qui est en retard, sans que vous cherchiez.'},
 {f:function(){return byText('Réalisées',{up:2})},note:'Réalisé · en cours · à venir · en retard',text:'Quatre compteurs pour savoir où vous en êtes.'},
 {f:function(){return byText('Actions de la journée',{up:1})},note:'Vos engagements du jour',text:'Chaque engagement a son rythme, son avancement, son action directe.'}],
 tasks:[{k:'open',ask:'À vous de jouer ! Ouvrez un engagement, par exemple « Pompes ».',ok:'Bien joué ! Chaque engagement a sa fenêtre.',hint:'Touchez la carte « Pompes ».',note:'Touchez ici',f:function(){return byText('Pompes',{up:3})||byText('Poids',{up:3})},test:{route:function(p){return p!=='/journee'&&p!=='/'}}}],
 end:'Vous voyez ? Retards, avancement, rythme : tout est là d’un coup d’œil.'},
{n:'Exécuter un engagement',route:'/CounterExecutionScreen?taskId=eau',intro:'Voici la vraie fenêtre d’exécution d’un compteur : « Verres d’eau ».',tour:[
 {f:function(){return above(byText('verres',{exact:true,nth:1})||byText('+1 verres'),200,200)},note:'Un geste = une exécution',text:'Le gros bouton ajoute une unité. Simple, même en marchant.'},
 {f:function(){return byText('Objectif',{up:3})},note:'Objectif, progression, reste',text:'Votre avancement se met à jour tout de suite.'},
 {f:function(){return byText('Commentaire',{up:2})},note:'Un mot pour le rapport',text:'Vous pouvez ajouter un commentaire à votre exécution.'}],
 tasks:[{k:'ex_save',ask:'Touchez « + », puis « Enregistrer ».',ok:'Parfait ! Votre progression vient d’être actualisée.',hint:'Le gros + au centre, puis Enregistrer en bas.',note:'Enregistrez',f:function(){return byText('Enregistrer',{exact:true,up:1})},test:{write:ex(/tasks\/eau\//)}}],
 end:'Regardez ce que Ling en a fait : montez voir le total.'},
{n:'Le rapport',route:'/LingReportsScreen?taskId=eau',intro:'Ling transforme chaque exécution en rapport. Voici le journal des rapports de cette Ling.',tour:[
 {f:function(){return byText('JOURNAL DES RAPPORTS',{up:2})},note:'Tous vos rapports envoyés',text:'Chaque ligne ouvre le rapport exact de l’exécution.'}],
 tasks:[{k:'rep_open',ask:'Ouvrez le rapport le plus récent.',ok:'Excellent ! Vous lisez votre rapport.',hint:'Touchez la première ligne.',note:'Ouvrez-le',f:function(){return byText('Envoyé',{nth:0,up:3})},test:{route:function(p){return /reportDetail/.test(p)}}}],
 end:'Valeur ajoutée, total, rythme, commentaire : le rapport raconte l’exécution.'},
{n:'Le tableau de bord',route:'/LingDashboardScreen?taskId=eau&page=dashboard',intro:'Voici le vrai tableau de bord de « Verres d’eau », avec plusieurs semaines d’historique.',tour:[
 {f:function(){return byText('Réalisé',{up:2})},note:'Où vous en êtes',text:'Le réalisé, l’objectif, le pourcentage et ce qui était attendu à ce jour.'},
 {f:function(){return byText('Rythme du jour',{up:1})},note:'Au rythme ?',text:'Ling dit si vous avancez assez vite pour atteindre l’objectif.'},
 {f:function(){return byText('Évolution',{up:2})},note:'Réel contre attendu',text:'La courbe réelle face à la courbe attendue.'}],
 tasks:[{k:'dash_view',ask:'Touchez « Tableau » pour voir les autres vues.',ok:'Bien joué ! Le même suivi, sous plusieurs angles.',hint:'Le bouton doré en haut.',note:'Changez de vue',f:function(){return byText('Tableau',{exact:true,up:1})},test:{click:function(t){return !!inside(t,function(n){return norm(n.textContent)==='tableau'})}}}],
 end:'Ling ne dit pas seulement ce qui a été fait, mais si vous allez assez vite.'},
{n:'Mes Ling',route:'/mesling',intro:'« Mes Ling » rassemble tous vos engagements, y compris les associations.',tour:[
 {f:function(){return byText('Toutes mes Ling',{up:1})},note:'Toutes vos Ling',text:'Filtrez, cherchez, classez : actives, terminées, archivées.'},
 {f:function(){return byText('Ma vie de prière',{up:2})},note:'Une association',text:'Ici, trois Ling réunies sous un même objectif.'}],
 tasks:[{k:'asso_open',ask:'Ouvrez l’association « Ma vie de prière ».',ok:'Parfait ! Voyons ce qu’elle consolide.',hint:'La carte avec l’icône des couches.',note:'Ouvrez',f:function(){return byText('Ma vie de prière',{up:2})},test:{route:function(p){return /Combination/.test(p)}}}],
 end:'Plusieurs Ling, une vision.'},
{n:'Les associations',route:'/CombinationWindowScreen?combinationId=c1',intro:'Une association relie plusieurs Ling et consolide leurs résultats.',tour:[
 {f:function(){return byText('Lien entre les Ling',{up:2})},note:'Comment elles se lient',text:'Indépendance, contribution, performance, régularité, temps total, calcul.'},
 {f:function(){return byText('Tableau de bord de la combinaison',{up:2})},note:'La vision globale',text:'Les résultats de toutes les Ling réunies, d’un coup d’œil.'}],
 tasks:[{k:'asso_rel',ask:'Touchez « Contribution » : les Ling s’additionnent.',ok:'Bien vu ! Les Ling de même type s’empilent.',hint:'La carte « Contribution ».',note:'Essayez',f:function(){return byText('Contribution',{nth:0,up:2})},test:{click:function(t){return /contribution/.test(norm((t.closest('[role=button],div')||t).textContent||''))}}}],
 end:'Voilà comment plusieurs engagements nourrissent un seul objectif.'},
{n:'Les outils',route:'/QuickToolsScreen',intro:'Les Outils : une fenêtre d’exécution directe pour chaque type de Ling, sans rien créer.',tour:[
 {f:function(){return byText('LISTES',{up:0})},note:'Listes',text:'Calcul List, Nb list, Check List, Calcul Pointage.'},
 {f:function(){return byText('TEMPS',{up:0})},note:'Temps',text:'Chrono, Nb Chrono, Tracking Time, Rechute.'},
 {f:function(){return byText('VALEURS',{up:0})},note:'Valeurs',text:'V Simple, Comptage, Exécution.'}],
 tasks:[{k:'tool_open',ask:'Ouvrez l’outil « Chrono ».',ok:'Parfait ! Le chronomètre s’ouvre, prêt à servir.',hint:'La carte Chrono, dans Temps.',note:'Touchez',f:function(){return byText('Chrono',{exact:true,up:2})},test:{route:function(p){return /Chronometer/.test(p)}}}],
 endF:function(){return byText('Terminer',{exact:true})},endNote:'Réglages ⚙ · Terminer → rapport',end:'En haut : ⚙ pour les réglages, « Terminer » pour le rapport, puis « Suivre en Ling ? ».'},
{n:'TAF',route:'/QuickDirectScreen?tool=todo',intro:'TAF : organiser et cocher des travaux à faire.',tour:[
 {f:function(){return byText('Organiser et cocher',{up:2})},note:'Vos travaux à faire',text:'Un résumé : actions réalisées.'},
 {f:function(){return byPlaceholder('Action')},note:'Action | responsable | date',text:'Écrivez une action, son responsable et sa date, séparés par une barre.'}],
 tasks:[{k:'taf_add',ask:'Écrivez une action puis touchez « Ajouter l’action ».',ok:'Bien joué ! L’action est dans la liste.',hint:'Par exemple : Envoyer le devis | Estelle | demain.',note:'Ajoutez',f:function(){return byText('Ajouter l’action',{up:1})},test:{click:function(t){return !!inside(t,function(n){return /ajouter l.action/.test(norm(n.textContent||''))&&n.textContent.length<30})}}}],
 end:'Chaque action suit son circuit : à faire, à valider, validée.'},
{n:'Le groupe',route:'/GroupDetailScreen?groupId=g1',intro:'Voici un vrai groupe actif : « Les Sentinelles », six membres.',tour:[
 {f:function(){return byText('Performance',{up:2})},note:'Le pouls du groupe',text:'Performance, rapports reçus, attention : trois chiffres clés.'},
 {f:function(){return byText('Exécuter en groupe',{up:2})},note:'Saisir pour les membres',text:'Le superviseur peut saisir la participation de chacun.'},
 {f:function(){return byText('Membres',{up:1})},note:'Qui fait quoi',text:'Chaque membre, son rôle, son taux et ses rapports.'}],
 tasks:[{k:'grp_scores',ask:'Touchez « Scores ».',ok:'Parfait ! Le classement du groupe.',hint:'Le bouton à droite sous « Exécuter en groupe ».',note:'Touchez',f:function(){return byText('Scores',{exact:true,up:2})},test:{route:function(p){return /GroupRanking/.test(p)}}}],
 end:'Suivre ses engagements, ou accompagner plusieurs personnes : deux métiers.'},
{n:'Classement et rapport',route:'/GroupRankingScreen?groupId=g1',intro:'Le classement par membre, avec plusieurs critères.',tour:[
 {f:function(){return byText('Scores par membre',{up:2})},note:'Qui avance, qui décroche',text:'Awa en tête, Marc en difficulté : on le voit tout de suite.'}],
 tasks:[{k:'rank_tab',ask:'Changez de critère : touchez « Ponctualité ».',ok:'Bien joué ! Le classement change de critère.',hint:'Les petites pastilles sous le titre.',note:'Essayez',f:function(){return byText('Ponctualité',{exact:true,up:1})},test:{click:function(t){return !!inside(t,function(n){return norm(n.textContent||'')==='ponctualite'})}}}],
 end:'Un critère à la fois, jamais de score magique.'},
{n:'Le rapport du groupe',route:'/GroupReportScreen?groupId=g1',intro:'Le rapport du groupe : essentiel, individuel, collectif, comparatif.',tour:[
 {f:function(){return byText('Essentiel',{exact:true,up:1})},note:'Quatre lectures du même groupe',text:'Essentiel, Individuel, Collectif et Comparatif.'},
 {f:function(){return byText('rapports reçus',{up:3})},note:'Reçus contre attendus',text:'Ling compare ce qui est reçu à ce qui était attendu.'}],
 tasks:[{k:'grp_comp',ask:'Touchez « Comparatif ».',ok:'Excellent ! Les membres comparés.',hint:'Le bouton en haut à droite.',note:'Touchez',f:function(){return byText('Comparatif',{exact:true,up:1})},test:{click:function(t){return !!inside(t,function(n){return norm(n.textContent||'')==='comparatif'})}}}],
 end:'Une synthèse prête à lire, jamais à construire.'},
{n:'La supervision',route:'/GroupAttentionScreen?groupId=g1',intro:'Mon attention : Ling signale les rapports manquants ou en retard.',tour:[
 {f:function(){return byText('situations à traiter',{up:3})},note:'Supervision par exception',text:'Vous traitez seulement ce qui doit l’être.'}],
 tasks:[{k:'sup_act',ask:'Relancez Marc : touchez la cloche ou le message de sa ligne.',ok:'Bien joué ! Accompagner, c’est relancer au bon moment.',hint:'Les deux petits boutons à droite de Marc.',note:'Relancez',f:function(){var m=byText('Marc',{exact:true,up:3});return m},test:{click:function(t){var b=t.closest('[role=button],button');if(!b)return false;var n=b.parentElement;for(var i=0;i<4&&n;i++){if(norm(n.textContent||'').indexOf('marc')>=0&&norm(n.textContent||'').length<80)return true;n=n.parentElement}return false}}}],
 end:'Message, relance, intervention : tout est tracé.'},
{n:'Un membre',route:'/GroupMemberScreen?groupId=g1&taskId=gshare&memberId=m6',intro:'La fiche d’un membre : sa participation et son historique.',tour:[
 {f:function(){return byText('PARTICIPATION',{up:2})},note:'Sa contribution',text:'Total, pourcentage, rapports enregistrés.'},
 {f:function(){return byText('Historique',{up:0})},note:'Son historique',text:'Chaque rapport, jour après jour.'}],
 tasks:[{k:'mem_hist',ask:'Ouvrez une ligne de son historique.',ok:'Bien joué ! Vous savez retrouver la contribution d’un membre.',hint:'Touchez une date.',note:'Ouvrez',f:function(){return byText('Terminé',{nth:0,up:3})},test:{route:function(p){return !/GroupMember/.test(p)}}}],
 end:'Vous voyez tout le détail d’un membre, sans lui demander.'},
{n:'Vous savez utiliser Ling !',route:'/journee',intro:'Cinq petites missions, sans note ni chrono. Utilisez simplement Ling.',noHl:true,tasks:[
 {k:'m1',ask:'Mission 1 · Enregistrez une exécution (n’importe laquelle).',ok:'Parfait ! Exécution enregistrée.',hint:'Ouvrez un engagement et enregistrez.',f:function(){return byText('Actions de la journée',{up:1})},test:{write:ex()}},
 {k:'m2',ask:'Mission 2 · Retrouvez un rapport : onglet Rapports, puis une ligne.',ok:'Bien joué ! Rapport retrouvé.',hint:'En bas, l’onglet Rapports.',f:function(){return byText('Rapports',{exact:true,up:1})},test:{route:function(p){return /reportDetail/.test(p)}}},
 {k:'m3',ask:'Mission 3 · Sur Accueil, quel signal indique les engagements en retard ? Touchez-le.',ok:'Exact : le bandeau des retards.',hint:'Un bandeau avec un éclair.',f:function(){return byText('engagements en retard',{up:1})},test:{click:function(t){return !!inside(t,function(n){return /engagements? en retard/.test(norm(n.textContent||''))&&(n.textContent||'').length<40})},needs:function(){return path()==='/journee'}}},
 {k:'m4',ask:'Mission 4 · Retrouvez le groupe : Profil, Groupes, puis « Les Sentinelles ».',ok:'Vous trouvez un groupe en quelques gestes.',hint:'Profil > Groupes.',f:function(){return byText('Profil',{exact:true,up:1})},test:{route:function(p){return /GroupDetail/.test(p)}}},
 {k:'m5',ask:'Mission 5 · Ouvrez la fiche de Joël (dans les membres).',ok:'Bien joué ! Contribution de Joël retrouvée.',hint:'Dans « Membres », touchez Joël.',f:null,test:{route:function(p){return /GroupMember/.test(p)&&/memberId=m4/.test(search())}}}],
 end:'Vous voyez ? Vous utilisez déjà Ling avec facilité.'}];
var N=STEPS.length-1;
var PAID=[['Maîtriser chaque type de Ling','12 parcours détaillés, un par type'],['Paramétrage avancé','Seuils, fréquences, horaires, rappels'],['Fonctions intelligentes','Objectifs automatiques, saisie assistée'],['Reporting avancé','Rapports de suivi et exports'],['Associations et consolidations','Regrouper, empiler, comparer'],['Gérer un groupe','Supervision, validation, accompagnement']];
function taskOf(k){for(var i=1;i<=N;i++)for(var j=0;j<STEPS[i].tasks.length;j++)if(STEPS[i].tasks[j].k===k)return STEPS[i].tasks[j]}
function curTask(){var s=STEPS[S.step];if(!s)return null;for(var i=0;i<s.tasks.length;i++)if(!S.done[s.tasks[i].k])return s.tasks[i];return null}
function tourOn(){var s=STEPS[S.step];return s&&s.tour&&(S.tp[S.step]||0)<s.tour.length}
function stepDone(n){return STEPS[n].tasks.every(function(t){return S.done[t.k]})}
/* ---------- progression ---------- */
function toast(t){var e=document.createElement('div');e.className='toast';e.textContent=t;gd.appendChild(e);setTimeout(function(){e.remove()},2300)}
function mark(k){if(S.done[k])return;S.done[k]=true;var t=taskOf(k);S.msg=t?t.ok:'Bien joué !';S.msgT=Date.now();S.hint=0;S._hl=null;if(t)toast('✓ '+t.ok.split(/[.!]/)[0]);save();paint();setTimeout(paint,4300)}
function check(kind,arg1,arg2){var t=curTask();if(!t||!t.test||S.sheet)return;var T=t.test;
 if(T.needs&&!T.needs())return;
 if(kind==='write'&&T.write&&T.write(arg1,arg2))mark(t.k);
 else if(kind==='route'&&T.route&&T.route(path()))mark(t.k);
 else if(kind==='click'&&T.click&&T.click(arg1))mark(t.k)}
window.addEventListener('ling-write',function(e){check('write',e.detail.path,e.detail.data)});
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('#gd'))return;check('click',e.target);setTimeout(function(){check('route')},250);setTimeout(function(){check('route')},900)},true);
window.addEventListener('popstate',function(){setTimeout(function(){check('route');paintSoon()},300)});
var _ps=history.pushState;history.pushState=function(){var r=_ps.apply(this,arguments);setTimeout(function(){check('route');paintSoon()},300);return r};
var _rs=history.replaceState;history.replaceState=function(){var r=_rs.apply(this,arguments);setTimeout(paintSoon,300);return r};
function enter(n){S.step=n;S.hint=0;S.msg=null;S.sheet=null;S._hl=null;S.tp[n]=0;var s=STEPS[n];save();if(s.route&&(path()+search())!==s.route)go(s.route);setTimeout(paint,600);setTimeout(paint,1500)}
function next(){var n=S.step;S.seen[n]=true;if(n>=N){S.step=N+1;S.sheet={k:'final'};save();paint()}else enter(n+1)}
/* ---------- rendu ---------- */
function frame(){var r=root();if(!r)return;var b=r.getBoundingClientRect();gd.style.left=b.left+'px';gd.style.top=b.top+'px';gd.style.width=b.width+'px';gd.style.height=b.height+'px';gd.className=document.body.className.indexOf('dark')>=0?'night':''}
var pT=null;function paintSoon(){clearTimeout(pT);pT=setTimeout(paint,150)}
function targetEl(){var s=STEPS[S.step];if(!s)return{};
 if(tourOn()){var it=s.tour[S.tp[S.step]||0];return{el:it.f&&it.f(),note:it.note,text:it.text,tour:true}}
 var t=curTask();if(t){if(s.noHl&&S.hint<2)return{text:t.ask};return{el:t.f&&t.f(),note:t.note||'À vous !',text:t.ask,hint:t.hint,task:true}}
 return{el:s.endF&&s.endF(),note:s.endNote,text:s.end,end:true}}
function coachHTML(tg){var s=STEPS[S.step];if(!s)return'';
 if(S.min)return'<div class="coach" style="right:auto;cursor:pointer;padding:6px 10px;border-radius:99px" data-g="min"><div class="row" style="align-items:center"><div class="av">L</div><b style="font-size:13px">Étape '+S.step+'/'+N+'</b></div></div>';
 var fresh=S.msg&&Date.now()-S.msgT<4200,txt=fresh?'<span class="praise">'+S.msg+'</span>':(tg.text||'');
 if(tg.task&&S.hint>=1&&tg.hint)txt+='<br><i style="opacity:.8">Indice : '+tg.hint+'</i>';
 var first=!tg.tour&&!fresh&&tg.task&&!s.tour&&!S.seen['i'+S.step]&&Object.keys(S.done).filter(function(k){return s.tasks.some(function(t){return t.k===k})}).length===0&&!S.introDone;
 var tourN=s.tour?s.tour.length:0,tp=S.tp[S.step]||0;
 var dots='';if(tg.tour){dots='<span class="dots">';for(var i=0;i<tourN;i++)dots+='<i class="'+(i<=tp?'on':'')+'"></i>';dots+='</span>'}
 var intro=(tg.tour&&tp===0)?'<b>'+s.intro+'</b><br>':'';
 var acts='';
 if(tg.tour)acts='<button class="cb" data-g="prev" '+(tp?'':'disabled')+'>‹</button><div class="sp"></div><button class="cb" data-g="skiptour">Passer la visite</button><button class="cb go" data-g="tnext">Suivant ▸</button>';
 else acts='<button class="cb" data-g="hint" '+(tg.task?'':'disabled')+'>Un indice ?</button><div class="sp"></div><button class="cb" data-g="skip">Passer</button><button class="cb go '+(tg.task?'':'rdy')+'" data-g="next" '+(tg.task?'disabled':'')+'>'+(S.step===N?'Terminer':'Suivant →')+'</button>';
 var cnt=s.tasks.length?(s.tasks.filter(function(t){return S.done[t.k]}).length+'/'+s.tasks.length+' action'+(s.tasks.length>1?'s':'')):'';
 return '<div class="coach" id="gcoach"><div class="row"><div class="av">L</div><div style="flex:1"><div class="stepl">Étape '+S.step+'/'+N+' · '+s.n+dots+(tg.task||tg.end?' · '+cnt:'')+'</div><p>'+intro+txt+'</p></div><button class="cb" data-g="min" style="padding:3px 9px">–</button></div><div class="acts">'+acts+'</div></div>'}
var lastPos=null;
function paint(){frame();var r=root();if(!r)return;
 var sheet=S.sheet?sheetHTML():'';
 var tg=S.step>=1&&S.step<=N?targetEl():{};
 var h='<button class="gbtn" data-g="menu">Guide</button>';
 if(S.step===0&&!S.sheet){h+=introHTML()}
 else if(S.step>=1&&S.step<=N){h+=coachHTML(tg)}
 gd.innerHTML=h+sheet;
 if(S.step<1||S.step>N||S.sheet||S.min&&false)return;
 positionAndSketch(tg)}
function positionAndSketch(tg){var c=document.getElementById('gcoach'),W=gd.clientWidth,H=gd.clientHeight,rb=gd.getBoundingClientRect();if(!c)return;
 var el=tg.el,top=false;
 if(el){var r0=el.getBoundingClientRect();top=(r0.top+r0.height/2-rb.top)>H*0.5}
 var ch=c.offsetHeight;c.style[top?'top':'bottom']=top?'84px':'76px';
 if(!el)return;
 var m=document.querySelector('#root');
 /* faire défiler la cible dans la zone libre */
 var zoneTop=top?84+ch+14:84,zoneBot=top?H-70:H-76-ch-14;
 var sc=scrollParent(el instanceof Element?el:null);
 var r=el.getBoundingClientRect(),y=r.top-rb.top;
 if(sc&&S._hl!==sel(tg)&&(y<zoneTop||r.bottom-rb.top>zoneBot)){S._hl=sel(tg);sc.scrollTop+=y-(zoneTop+zoneBot)/2+r.height/2;setTimeout(function(){draw(tg,top,ch)},120)}
 else{S._hl=sel(tg);draw(tg,top,ch)}}
function sel(tg){return (STEPS[S.step].n)+'|'+(tourOn()?S.tp[S.step]:'t'+(curTask()?curTask().k:'end'))}
function scrollParent(e){while(e&&e!==document.body){var cs=getComputedStyle(e);if((cs.overflowY==='auto'||cs.overflowY==='scroll')&&e.scrollHeight>e.clientHeight+4)return e;e=e.parentElement}return null}
function zTop0(top,ch){return top?84+ch+14:84}
function rnd(a){return (Math.random()-.5)*a}
function draw(tg,top,ch){var el=tg.el;if(!el||(el instanceof Element&&!document.body.contains(el)))return;
 var rb=gd.getBoundingClientRect(),W=gd.clientWidth,H=gd.clientHeight,r=el.getBoundingClientRect();
 var x=r.left-rb.left-6,y=r.top-rb.top-6,w=r.width+12,h=r.height+12;if(w<20||h<10)return;
 if(h>150){var yy=Math.max(y,zTop0(top,ch));h=Math.min(130,Math.max(60,(r.bottom-rb.top)-yy));y=yy}
 if(x<6){w-=6-x;x=6}if(x+w>W-6)w=W-6-x;
 if(y+h<0||y>H)return;
 var cx=x+w/2,cy=y+h/2,a=w/2,b=h/2,n=(w>150?4.2:2.2),pts=[],steps=44;
 for(var i=0;i<=steps+4;i++){var t=i/steps*Math.PI*2+0.4,ct=Math.cos(t),st=Math.sin(t);
  var px=cx+a*1.04*Math.sign(ct)*Math.pow(Math.abs(ct),2/n)+rnd(2.4),py=cy+b*1.1*Math.sign(st)*Math.pow(Math.abs(st),2/n)+rnd(2.4);pts.push([px,py])}
 var d='M'+pts.map(function(p){return p[0].toFixed(1)+' '+p[1].toFixed(1)}).join(' L');
 /* note */
 var note=tg.note,nW=Math.min(190,W-24),nx,ny,zoneTop=top?84+ch+10:88,zoneBot=top?H-60:H-76-ch-8,above=y-zoneTop>56,below=zoneBot-(y+h)>56;
 var sk='<svg class="sk" viewBox="0 0 '+W+' '+H+'"><path class="c" pathLength="1" d="'+d+'"/>';
 var html='';
 if(note){var nh=40;
  if(above||!below){ny=Math.max(zoneTop,y-nh-26)}else{ny=y+h+24}
  nx=Math.min(W-nW-8,Math.max(8,cx-nW/2));
  var fromY=ny<y?ny+nh:ny,toY=ny<y?y-2:y+h+2,fromX=nx+nW/2,toX=cx;
  var mx=(fromX+toX)/2+30,my=(fromY+toY)/2;
  sk+='<path class="a" pathLength="1" d="M'+fromX+' '+fromY+' Q'+mx+' '+my+' '+toX+' '+toY+'"/>';
  var ang=Math.atan2(toY-my,toX-mx),ah=11;
  sk+='<path class="a" pathLength="1" d="M'+toX+' '+toY+' L'+(toX-ah*Math.cos(ang-.5))+' '+(toY-ah*Math.sin(ang-.5))+' M'+toX+' '+toY+' L'+(toX-ah*Math.cos(ang+.5))+' '+(toY-ah*Math.sin(ang+.5))+'"/>';
  html='<div class="note" style="left:'+nx+'px;top:'+ny+'px;width:'+nW+'px">'+note+'</div>'}
 sk+='</svg>';
 var las=document.createElement('div');las.className='laser';
 var lp=lastPos||{x:W/2,y:H/2};las.style.left=lp.x+'px';las.style.top=lp.y+'px';
 gd.insertAdjacentHTML('afterbegin',sk+html);gd.appendChild(las);
 var tx=cx+a*.55,ty=cy;requestAnimationFrame(function(){requestAnimationFrame(function(){las.style.left=tx+'px';las.style.top=ty+'px'})});lastPos={x:tx,y:ty}}
/* ---------- feuilles ---------- */
function introHTML(){var sv=S.saved&&S.saved.step>0&&S.saved.step<=N;return '<div class="sheet"><div class="panel" style="text-align:center"><div style="font:900 40px Georgia,serif;color:#9A6F08">Ling</div><div class="big" style="margin:8px 0">Ne pas simplement présenter Ling.<br>La faire vivre.</div><p style="font-size:14px;color:#5b6478;line-height:1.45">Module 1 · Découvrir Ling · gratuit · environ 10 minutes. Vous êtes dans la vraie application Ling, avec des données fictives. Cliquez, saisissez : tout répond.</p><button class="pbtn" data-g="start">Commencer la visite</button>'+(sv?'<button class="pbtn g" data-g="resume">Reprendre à l’étape '+S.saved.step+'</button>':'')+'</div></div>'}
var gq='';
var INDEX=[['Ma journée, retards, rythme',1],['Exécuter un engagement',2],['Rapports d’exécution',3],['Tableau de bord, courbe, rythme',4],['Mes Ling',5],['Associations, consolidation',6],['Outils, chrono, listes',7],['TAF, travaux à faire',8],['Groupe, membres',9],['Classement du groupe',10],['Rapport du groupe',11],['Supervision, relancer',12],['Fiche d’un membre',13],['Missions',14]];
function results(){var q=norm(gq).split(' ').filter(Boolean);var r=INDEX.filter(function(x){return q.every(function(t){return norm(x[0]).indexOf(t)>=0})});return r.length?r.map(function(x){return '<div class="item" data-g="goto" data-n="'+x[1]+'"><span style="flex:1">'+x[0]+'</span><span class="chip">Étape '+x[1]+'</span></div>'}).join(''):'<div style="padding:10px 0;color:#5b6478">Aucun résultat.</div>'}
function sheetHTML(){var s=S.sheet;
 if(s.k==='menu')return '<div class="sheet" data-g="close"><div class="panel" data-stop="1"><div style="display:flex"><h2 style="flex:1">Guide d’utilisation</h2><button class="cb" style="background:#E2DACA;color:#14213D" data-g="close">Fermer</button></div><input id="gqi" placeholder="Rechercher : rapport, groupe, outil…" value="'+gq+'"><div id="gres">'+results()+'</div><h2 style="font-size:15px;margin-top:12px">Module 1 · gratuit</h2>'+STEPS.slice(1).map(function(st,i){return '<div class="item" data-g="goto" data-n="'+(i+1)+'"><span class="chip '+(stepDone(i+1)?'ok':'')+'">'+(i+1)+'</span><span style="flex:1">'+st.n+'</span><span style="font-size:12px;color:#5b6478">'+(stepDone(i+1)?'✓':S.step===i+1?'en cours':'')+'</span></div>'}).join('')+'<div style="display:flex;gap:6px;margin-top:10px"><button class="pbtn" style="margin:0" data-g="replay">Rejouer cette étape</button><button class="pbtn g" style="margin:0" data-g="reset">Réinitialiser</button></div><h2 style="font-size:15px;margin-top:14px">Modules suivants <span class="chip">payant</span></h2>'+PAID.map(function(p){return '<div class="item lock"><span>🔒</span><span>'+p[0]+'</span></div>'}).join('')+'</div></div>';
 if(s.k==='final'){var keys=Object.keys(S.done).length,tot=0;STEPS.slice(1).forEach(function(x){tot+=x.tasks.length});
  return '<div class="sheet"><div class="panel" style="max-height:92%"><div style="text-align:center;font-size:40px">🎉</div><div class="big">Félicitations !</div><p style="text-align:center;color:#5b6478;font-size:13.5px;line-height:1.45">Vous venez de découvrir une nouvelle manière de suivre vos engagements. Vous savez déjà exécuter, consulter des rapports, suivre votre progression et découvrir les performances d’un groupe. Et pourtant, vous n’avez découvert qu’une partie des possibilités de Ling.</p><div class="kp"><div><b>'+keys+'/'+tot+'</b>actions réussies</div><div><b>'+N+'/'+N+'</b>étapes</div><div><b>100%</b>parcours</div></div><h2 style="font-size:15px">Aller plus loin <span class="chip">après souscription</span></h2>'+PAID.map(function(p){return '<div class="item lock"><span>🔒</span><div><div>'+p[0]+'</div><div style="font-weight:500;font-size:12px;color:#5b6478">'+p[1]+'</div></div></div>'}).join('')+'<button class="pbtn" data-g="sub">Souscrire et aller plus loin</button><button class="pbtn g" data-g="close2">Commencer à utiliser Ling</button></div></div>'}
 if(s.k==='sub')return '<div class="sheet" data-g="close2"><div class="panel" data-stop="1"><h2>Souscrire à Ling</h2><p style="color:#5b6478;font-size:14px;line-height:1.45">Dans la vraie application, cette étape ouvrira l’abonnement. Ici, c’est une simulation : aucun paiement.</p><button class="pbtn" data-g="close2">Compris</button></div></div>';
 return''}
gd.addEventListener('click',function(e){var b=e.target.closest('[data-g]');if(!b)return;var a=b.getAttribute('data-g');
 if(b.parentElement&&b.getAttribute('data-stop'))return;
 var map={start:function(){S.done={};S.tp={};S.seen={};enter(1)},resume:function(){var sv=S.saved;S.done=sv.done||{};S.tp=sv.tp||{};S.seen=sv.seen||{};enter(sv.step)},
  min:function(){S.min=!S.min;paint()},hint:function(){S.hint=Math.min(2,S.hint+1);S._hl=null;paint()},
  tnext:function(){S.tp[S.step]=(S.tp[S.step]||0)+1;S._hl=null;save();paint()},prev:function(){S.tp[S.step]=Math.max(0,(S.tp[S.step]||0)-1);S._hl=null;paint()},
  skiptour:function(){S.tp[S.step]=STEPS[S.step].tour.length;S._hl=null;save();paint()},
  skip:function(){next()},next:function(){next()},menu:function(){gq='';S.sheet={k:'menu'};paint()},close:function(){S.sheet=null;paint()},
  close2:function(){S.sheet=null;S.step=N+1;paint()},sub:function(){S.sheet={k:'sub'};paint()},
  goto:function(){var n=+b.getAttribute('data-n');var s=STEPS[n];S.sheet=null;for(var i=n;i<=N;i++)STEPS[i].tasks.forEach(function(t){delete S.done[t.k]});enter(n)},
  replay:function(){var n=Math.max(1,S.step);STEPS[n].tasks.forEach(function(t){delete S.done[t.k]});S.sheet=null;enter(n)},
  reset:function(){try{localStorage.removeItem(SAVE)}catch(x){}S={step:0,done:{},tp:{},seen:{},hint:0,min:false,sheet:null,msg:null,msgT:0};go('/journee');paint()}};
 if(map[a]){e.stopPropagation();map[a]()}});
gd.addEventListener('input',function(e){if(e.target.id==='gqi'){gq=e.target.value;var g=document.getElementById('gres');if(g)g.innerHTML=results()}});
/* ---------- amorçage ---------- */
function autoClose(){var t=document.body.innerText||'';if(t.indexOf('Votre bilan du soir')>=0){var f=byText('Fermer',{exact:true});if(f){try{press(f)}catch(e){}}}}
window.addEventListener('resize',paintSoon);
var mo=new MutationObserver(function(){paintSoonLight()});var lt=null;function paintSoonLight(){if(lt)return;lt=setTimeout(function(){lt=null;autoClose();if(S.step>=1&&S.step<=N&&!S.sheet){var tg=targetEl();var key=sel(tg);if(tg.el&&!document.getElementById('gd').querySelector('.sk')&&root().contains(tg.el instanceof Element?tg.el:root())){paint()}}},500)}
function boot(){if(!root()){return setTimeout(boot,300)}mo.observe(root(),{childList:true,subtree:true});frame();paint();setInterval(function(){frame();autoClose()},1500)}
boot();
window.__ling_guide={S:S,STEPS:STEPS,enter:enter,paint:paint,targetEl:targetEl,go:go};
})();
