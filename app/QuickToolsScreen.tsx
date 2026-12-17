import {Ionicons} from '@expo/vector-icons';
import {useRouter} from 'expo-router';
import {useEffect,useState} from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import {SafeAreaView} from 'react-native-safe-area-context';
import {FocusButton} from '@/components/FocusLayout';
import {toolIcon} from '@/components/ToolIcon';
import {createNativeTool} from '@/services/nativeToolService';
import {subscribeTasks} from '@/services/tasksService';
import {executionRoute} from '@/utils/executionNavigation';
import {quickTools} from '@/utils/quickExecution';
import {getTrackingTypeLabel,type Task,type TrackingType} from '@/utils/types';
import {activePalette as p} from '@/utils/activePalette';

const SHORT:Partial<Record<TrackingType,string>>={
 list_calculated:'Calculer un total',counting_list:'Compter des lignes',pointage:'Évaluer ou cocher',pointage_calculation:'Points valorisés',
 chronometer:'Mesurer le temps actif',chronocompta:'Compter des paliers',simple:'Mesurer un intervalle',rechute:'Temps entre événements',
 valeur_simple:'Mesurer ou cumuler',counter:'Ajouter 1 à chaque fois',execution:'Déclarer une action',program:'Préparer et réaliser des séances',
};
const groups:{title:string;types:TrackingType[]}[]=[
 {title:'Listes',types:['list_calculated','counting_list','pointage','pointage_calculation']},
 {title:'Temps',types:['chronometer','chronocompta','simple','rechute']},
 {title:'Valeurs',types:['valeur_simple','counter','execution']},
 {title:'Programme',types:['program']},
];
export default function QuickToolsScreen(){
 const router=useRouter();
 const [tasks,setTasks]=useState<Task[]>([]);
 const [busy,setBusy]=useState<TrackingType|undefined>();
 const [error,setError]=useState('');
 const [showArchive,setShowArchive]=useState(false);
 useEffect(()=>subscribeTasks(setTasks,()=>setError('Impossible de charger les outils archivés.'),true),[]);
 function execute(task:Task){router.push(executionRoute(task,{openExecution:true}) as never);}
 async function open(type:TrackingType){
  if(busy)return;
  setBusy(type);setError('');
  try{execute(await createNativeTool(type));}
  catch(failure){setError(failure instanceof Error?failure.message:'Impossible d’ouvrir cet outil.');}
  finally{setBusy(undefined);}
 }
 const archived=tasks.filter((task)=>task.toolOnly&&task.archived);
 return <SafeAreaView style={styles.root} edges={['top','left','right']}>
  <View style={styles.header}><FocusButton label="‹ Retour" onPress={()=>router.canGoBack()?router.back():router.replace('/journee')} />
   <Text accessibilityRole="header" style={styles.title}>Outils</Text></View>
  <ScrollView contentContainerStyle={styles.content}>
   <Text style={styles.text}>Choisissez un outil, il s’ouvre tout de suite, prêt à servir.</Text>
   {groups.map((group)=><View key={group.title} style={{gap:8}}>
    <Text style={styles.group}>{group.title.toUpperCase()}</Text>
    <View style={styles.grid}>{group.types.map((type)=><Pressable key={type} accessibilityRole="button"
     accessibilityLabel={getTrackingTypeLabel(type)} disabled={!!busy} onPress={()=>void open(type)}
     style={({pressed})=>[styles.card,group.types.length===1&&{flexBasis:'100%'},pressed&&{opacity:0.7}]}>
     <View style={styles.icon}>{busy===type?<ActivityIndicator color={p.primary} />:<Ionicons name={toolIcon(type)} size={24} color={p.primary} />}</View>
     <Text style={styles.name}>{getTrackingTypeLabel(type)}</Text>
     <Text style={styles.text}>{SHORT[type]??quickTools[type as keyof typeof quickTools]?.short??''}</Text>
    </Pressable>)}</View>
   </View>)}
   <View style={{gap:8}}><Text style={styles.group}>ACTIONS</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="TAF" style={({pressed})=>[styles.card,{flexBasis:'100%'},pressed&&{opacity:0.7}]}
     onPress={()=>router.push({pathname:'/QuickDirectScreen',params:{tool:'todo'}} as never)}>
     <View style={styles.icon}><Ionicons name="checkmark-circle-outline" size={24} color={p.primary} /></View>
     <Text style={styles.name}>TAF</Text><Text style={styles.text}>Organiser et cocher des actions</Text></Pressable></View>
   {error?<Text accessibilityRole="alert" style={[styles.text,{color:p.danger}]}>{error}</Text>:null}
   <Pressable accessibilityRole="button" style={styles.link} onPress={()=>setShowArchive((v)=>!v)}>
    <Text style={styles.linkText}>Archive des outils ({archived.length}) {showArchive?'▴':'▾'}</Text></Pressable>
   {showArchive?(archived.length?archived.map((task)=><View key={task.id} style={[styles.card,{flexBasis:'100%',flexDirection:'row',alignItems:'center'}]}>
     <View style={styles.icon}><Ionicons name={toolIcon(task.trackingType)} size={22} color={p.primary} /></View>
     <View style={{flex:1}}><Text style={styles.name}>{task.title}</Text><Text style={styles.text}>{getTrackingTypeLabel(task.trackingType)} · {task.startDate}</Text></View>
     <FocusButton label="Ouvrir" onPress={()=>execute(task)} /></View>)
    :<Text style={styles.text}>Rien d’archivé pour le moment.</Text>):null}
   <FocusButton label="Anciens brouillons et résultats rapides" onPress={()=>router.push('/QuickLegacyScreen' as never)} />
  </ScrollView>
 </SafeAreaView>;
}
const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:p.background},
 header:{padding:14,flexDirection:'row',alignItems:'center',gap:10,borderBottomWidth:1,borderColor:p.border},
 title:{fontSize:26,fontWeight:'900',color:p.text},
 content:{width:'100%',maxWidth:660,alignSelf:'center',padding:14,gap:15},
 group:{fontSize:11,letterSpacing:1.6,fontWeight:'800',color:p.primary},
 name:{fontSize:15,fontWeight:'800',color:p.text},
 text:{fontSize:12.5,color:p.textSecondary,lineHeight:17},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:9},
 icon:{width:42,height:42,borderRadius:13,backgroundColor:p.primaryContainer,alignItems:'center',justifyContent:'center'},
 card:{flexBasis:'47%',flexGrow:1,minWidth:0,padding:12,gap:8,borderWidth:1,borderColor:p.border,borderRadius:16,backgroundColor:p.surface},
 link:{borderWidth:1,borderStyle:'dashed',borderColor:p.border,borderRadius:14,padding:12,alignItems:'center'},
 linkText:{fontSize:13,fontWeight:'700',color:p.textSecondary},
});
