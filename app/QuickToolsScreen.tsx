import {useRouter} from 'expo-router';
import {useEffect,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {FocusButton,FocusDetails} from '@/components/FocusLayout';
import {createNativeTool} from '@/services/nativeToolService';
import {subscribeTasks} from '@/services/tasksService';
import {executionRoute} from '@/utils/executionNavigation';
import {getTrackingTypeLabel,type Task,type TrackingType} from '@/utils/types';
import {activePalette as p} from '@/utils/activePalette';

const groups:{title:string;types:TrackingType[]}[]=[
 {title:'Listes',types:['list_calculated','counting_list','pointage','pointage_calculation']},
 {title:'Temps',types:['chronometer','chronocompta','simple','rechute']},
 {title:'Valeurs',types:['valeur_simple','counter','execution']},
 {title:'Programme',types:['program']},
];
export default function QuickToolsScreen(){
 const router=useRouter();
 const [tasks,setTasks]=useState<Task[]>([]);
 const [selected,setSelected]=useState<TrackingType>();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 useEffect(()=>subscribeTasks(setTasks,()=>setError('Impossible de charger les Ling.'),true),[]);
 function execute(task:Task){
  setSelected(undefined);
  router.push(executionRoute(task,{openExecution:true}) as never);
 }
 async function create(){
  if(!selected||busy)return;
  setBusy(true);setError('');
  try{execute(await createNativeTool(selected));}
  catch(failure){setError(failure instanceof Error?failure.message:'Impossible d’ouvrir cet outil.');}
  finally{setBusy(false);}
 }
 const matches=tasks.filter((task)=>task.trackingType===selected&&!task.archived);
 return <SafeAreaView style={styles.root} edges={['top','left','right']}>
  <View style={styles.header}><FocusButton label="‹ Retour" onPress={()=>router.canGoBack()?router.back():router.replace('/journee')} />
   <Text accessibilityRole="header" style={styles.title}>Mes outils</Text></View>
  <ScrollView contentContainerStyle={styles.content}>
   {groups.map((group)=><View key={group.title} style={{gap:8}}>
    <Text style={styles.heading}>{group.title}</Text>
    <View style={styles.grid}>{group.types.map((type)=><Pressable key={type} accessibilityRole="button"
     accessibilityLabel={getTrackingTypeLabel(type)} onPress={()=>{setError('');setSelected(type);}}
     style={({pressed})=>[styles.card,pressed&&{opacity:0.7}]}>
     <Text style={styles.heading}>{getTrackingTypeLabel(type)}</Text>
    </Pressable>)}</View>
   </View>)}
   <View style={{gap:8}}><Text style={styles.heading}>Actions</Text><Pressable accessibilityRole="button" accessibilityLabel="TAF" style={styles.card}
     onPress={()=>router.push({pathname:'/QuickDirectScreen',params:{tool:'todo'}} as never)}><Text style={styles.heading}>TAF</Text></Pressable></View>
   {error&&!selected?<Text accessibilityRole="alert" style={styles.text}>{error}</Text>:null}
   <FocusButton label="Anciens brouillons et résultats rapides" onPress={()=>router.push('/QuickLegacyScreen' as never)} />
  </ScrollView>
  <FocusDetails visible={!!selected} title={selected?getTrackingTypeLabel(selected):'Outil'} onClose={()=>{if(!busy)setSelected(undefined);}}>
   <FocusButton primary label={busy?'Ouverture…':'Nouvelle utilisation'} disabled={busy} onPress={()=>void create()} />
   {matches.map((task)=><View key={task.id} style={styles.card}>
    <Text style={styles.heading}>{task.title}</Text>
    <View style={styles.grid}>
     <FocusButton label="Exécuter" onPress={()=>execute(task)} />
     <FocusButton label="Options" onPress={()=>{setSelected(undefined);router.push(task.trackingType==='program'?{pathname:'/ProgramCreateScreen',params:{taskId:task.id}}:{pathname:'/Parameters',params:{taskId:task.id,toolMode:'window'}});}} />
    </View>
   </View>)}
   {error?<Text accessibilityRole="alert" style={styles.text}>{error}</Text>:null}
  </FocusDetails>
 </SafeAreaView>;
}
const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:p.background},
 header:{padding:14,flexDirection:'row',alignItems:'center',gap:10,borderBottomWidth:1,borderColor:p.border},
 title:{fontSize:26,fontWeight:'900',color:p.text},
 content:{width:'100%',maxWidth:660,alignSelf:'center',padding:14,gap:15},
 heading:{fontSize:16,fontWeight:'800',color:p.text},
 text:{fontSize:14,color:p.textSecondary},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:8},
 card:{flexBasis:'46%',flexGrow:1,minWidth:0,padding:12,gap:8,borderWidth:1,borderColor:p.border,borderRadius:12,backgroundColor:p.surface},
});

