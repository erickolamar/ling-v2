import {initializeApp} from 'firebase/app';
import {getAuth,signInWithEmailAndPassword} from 'firebase/auth';
import {getFirestore,doc,setDoc,getDocFromServer,deleteDoc} from 'firebase/firestore';
const e=process.env,config={apiKey:e.EXPO_PUBLIC_FIREBASE_API_KEY,authDomain:e.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,projectId:e.EXPO_PUBLIC_FIREBASE_PROJECT_ID};
const app=initializeApp(config,'audit-owner'),guest=initializeApp(config,'audit-public');
const {user}=await signInWithEmailAndPassword(getAuth(app),e.LING_QA_EMAIL,e.LING_QA_PASSWORD);
const db=getFirestore(app),publicDb=getFirestore(guest),id='qa-link-audit-'+Date.now(),group=doc(db,'groups',id),invite=doc(db,'groupInvites',id),member=doc(db,'groups',id,'members',user.uid);
const made=[];
for(const [name,ref,data] of [['group',group,{ownerId:user.uid,name:'Audit temporaire lien',memberIds:[user.uid]}],['member',member,{ownerId:user.uid,userId:user.uid,role:'member',status:'active'}],['invite',invite,{ownerId:user.uid,groupId:id,email:'',role:'member',status:'active'}]]){
 try{await setDoc(ref,data);made.push(ref);console.log(name+' write: OK');}catch(error){console.log(name+' write: '+error.code);}
}
if(made.includes(invite)){try{const r=await getDocFromServer(doc(publicDb,'groupInvites',id));console.log('public invite read: '+r.exists());}catch(error){console.log('public invite read: '+error.code);}}
for(const ref of made.reverse()){try{await deleteDoc(ref);}catch(error){console.log('cleanup '+ref.path+': '+error.code);}}
console.log('Audit terminé; fixtures retirées.');process.exit(0);
