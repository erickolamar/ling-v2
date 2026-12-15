import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Text as SvgText } from 'react-native-svg';

import { activePalette as p } from '@/utils/activePalette';

type Tab = 'suivi' | 'parametres' | 'execution' | 'rapport';

const PEOPLE = [
  { nom: 'Jean Dupont', detail: '699 11 22 33 · Bâtir SARL', ville: 'Douala', initiales: 'JD' },
  { nom: 'Amina Njoya', detail: '677 44 55 66 · Clinique Horizon', ville: 'Yaoundé', initiales: 'AN' },
  { nom: 'Patrick Ewane', detail: '695 20 10 30 · Ewane Services', ville: 'Bafoussam', initiales: 'PE' },
  { nom: 'Sarah Ndizi', detail: '682 88 77 12 · Nova Market', ville: 'Douala', initiales: 'SN' },
  { nom: 'Bruno Talla', detail: '680 10 20 40 · Nova Market', ville: 'Yaoundé', initiales: 'BT' },
];

function Shell({ tab, children }: { tab: Tab; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={p.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>{tab === 'parametres' ? 'PARAMÉTRAGE' : 'LISTE COMPTAGE'}</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {tab === 'parametres' ? 'Liste comptage' : 'Prospection commerciale'}
          </Text>
        </View>
        {tab === 'parametres' ? <Text style={styles.stepText}>1/3</Text> : <View style={styles.activePill}><Text style={styles.activeText}>Active</Text></View>}
      </View>
      {tab === 'parametres' ? (
        <View style={styles.stepTrack}><View style={styles.stepFill} /></View>
      ) : (
        <View style={styles.tabs}>
          {[
            ['suivi', 'Suivi'],
            ['execution', 'Exécution'],
            ['rapport', 'Rapports'],
          ].map(([key, label]) => (
            <View key={key} style={[styles.tab, tab === key && styles.tabActive]}>
              <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
            </View>
          ))}
        </View>
      )}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>{children}</ScrollView>
    </View>
  );
}

function Suivi() {
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const percent = 32;
  return (
    <Shell tab="suivi">
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.heroIcon}><Ionicons name="list-outline" size={22} color={p.background} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroType}>LISTE COMPTAGE · 25 JUILLET 2026</Text>
            <Text style={styles.heroTitle}>Prospection commerciale</Text>
          </View>
        </View>
        <View style={styles.ringRow}>
          <View style={styles.sideStat}><Text style={styles.sideLabel}>Objectif</Text><Text style={styles.sideValue}>100</Text></View>
          <View style={styles.ringWrap}>
            <Svg width={154} height={154} viewBox="0 0 154 154">
              <Circle cx="77" cy="77" r={radius} stroke="rgba(255,255,255,0.11)" strokeWidth="10" fill="none" />
              <Circle cx="77" cy="77" r={radius} stroke={p.primary} strokeWidth="10" fill="none" strokeDasharray={`${circumference * (percent / 100)} ${circumference}`} strokeLinecap="round" transform="rotate(-90 77 77)" />
              <SvgText x="77" y="73" textAnchor="middle" fill={p.text} fontSize="34" fontWeight="900">32</SvgText>
              <SvgText x="77" y="88" textAnchor="middle" fill={p.textMuted} fontSize="9">LIGNES</SvgText>
            </Svg>
            <Text style={styles.ringMeta}>32 % de l’objectif</Text>
          </View>
          <View style={styles.sideStat}><Text style={styles.sideLabel}>Meilleure valeur</Text><Text style={styles.sideValue}>68</Text><Text style={styles.sideSmall}>Atteint le 15 juin</Text></View>
        </View>
        <View style={styles.heroFooter}>
          <View><Text style={styles.footerLabel}>Ajouts aujourd’hui</Text><Text style={styles.footerValue}>12</Text></View>
          <View><Text style={styles.footerLabel}>Rythme</Text><Text style={styles.footerValue}>32 / 42</Text></View>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeaderRow}><Text style={styles.cardTitle}>Évolution du comptage</Text><Text style={styles.cardLink}>Semaine · Mois</Text></View>
        <View style={styles.chart}>
          {[31, 39, 35, 46, 57, 47, 64].map((h, i) => (
            <View key={i} style={styles.chartCol}><View style={[styles.chartBar, { height: h, opacity: i === 6 ? 1 : 0.42 }]} /><Text style={styles.chartLabel}>{['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'][i]}</Text></View>
          ))}
        </View>
      </View>

      <View style={styles.listHead}><Text style={styles.listTitle}>Ma liste</Text><Pressable style={styles.seeAll}><Text style={styles.seeAllText}>Voir plus</Text></Pressable></View>
      {PEOPLE.slice(0, 4).map((person) => (
        <View key={person.nom} style={styles.personRow}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{person.initiales}</Text></View>
          <View style={{ flex: 1 }}><Text style={styles.personName}>{person.nom}</Text><Text style={styles.personMeta}>{person.detail}</Text></View>
          <Text style={styles.personCity}>{person.ville}</Text>
          <Ionicons name="chevron-forward" size={17} color={p.textMuted} />
        </View>
      ))}
      <Pressable style={styles.primaryButton}><Ionicons name="add-circle" size={19} color={p.background} /><Text style={styles.primaryButtonText}>Ajouter un prospect</Text></Pressable>
    </Shell>
  );
}

function Parametres() {
  const rows = [
    { index: 1, label: 'Nom du prospect', required: true, primary: true },
    { index: 2, label: 'Ville', required: true, primary: true },
    { index: 3, label: 'Téléphone', required: false, primary: false },
    { index: 4, label: 'Entreprise', required: false, primary: false },
  ];
  return (
    <Shell tab="parametres">
      <View style={styles.card}>
        <Text style={styles.fieldLabel}>Nom de la liste</Text>
        <View style={styles.input}><Text style={styles.inputText}>Prospection commerciale</Text></View>
        <Text style={styles.fieldLabel}>Objectif (nombre de lignes)</Text>
        <View style={styles.objectiveRow}>
          <View style={[styles.input, { flex: 1 }]}><Text style={styles.inputText}>100</Text></View>
          <Text style={styles.objectiveHint}>lignes à atteindre</Text>
        </View>
        <Text style={styles.hint}>La valeur suivie correspond au nombre de lignes ajoutées.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Choix des colonnes de la liste</Text>
        <Text style={styles.hint}>Maximum 5 colonnes : 2 principales + 3 secondaires.</Text>
        <Text style={styles.groupTitle}>Informations principales <Text style={styles.groupCount}>2/2</Text></Text>
        {rows.filter((row) => row.primary).map((row) => (
          <View key={row.index} style={styles.columnRow}>
            <View style={styles.columnIndex}><Text style={styles.columnIndexText}>{row.index}</Text></View>
            <Text style={styles.columnLabel}>{row.label}</Text>
            <View style={styles.requiredPill}><Text style={styles.requiredText}>Obligatoire</Text></View>
            <Ionicons name="menu" size={18} color={p.textMuted} />
          </View>
        ))}
        <Text style={styles.groupTitle}>Informations secondaires <Text style={styles.groupCount}>2/3</Text></Text>
        {rows.filter((row) => !row.primary).map((row) => (
          <View key={row.index} style={styles.columnRow}>
            <View style={styles.columnIndex}><Text style={styles.columnIndexText}>{row.index}</Text></View>
            <Text style={styles.columnLabel}>{row.label}</Text>
            <View style={[styles.requiredPill, styles.optionalPill]}><Text style={styles.optionalText}>Optionnelle</Text></View>
            <Ionicons name="menu" size={18} color={p.textMuted} />
          </View>
        ))}
        <View style={styles.addOutline}><Ionicons name="add" size={16} color={p.primary} /><Text style={styles.addOutlineText}>Ajouter une colonne secondaire</Text></View>
      </View>

      <View style={styles.card}>
        <Text style={styles.groupTitle}>Aperçu affichage</Text>
        <View style={styles.previewRow}>
          <View style={styles.avatar}><Text style={styles.avatarText}>JD</Text></View>
          <View style={{ flex: 1 }}><Text style={styles.personName}>Jean Dupont</Text><Text style={styles.personMeta}>699 11 22 33 · Bâtir SARL</Text></View>
          <Text style={styles.personCity}>Douala</Text>
        </View>
      </View>
      <Pressable style={styles.primaryButton}><Text style={styles.primaryButtonText}>CONTINUER</Text><Ionicons name="chevron-forward" size={18} color={p.background} /></Pressable>
    </Shell>
  );
}

function Execution() {
  return (
    <Shell tab="execution">
      <View style={styles.stats3}>
        <Stat value="32" label="Total lignes" />
        <Stat value="12" label="Ajoutées aujourd’hui" />
        <Stat value="31" label="Cible à ce jour" />
      </View>
      <View style={styles.sequentialCard}>
        <View style={styles.sequentialHead}><Ionicons name="flash" size={14} color={p.primary} /><Text style={styles.sequentialTitle}>SAISIE SÉQUENTIELLE</Text><View style={styles.columnPill}><Text style={styles.columnPillText}>Colonne 1/4</Text></View></View>
        <Text style={styles.sequentialLabel}>Nom complet *</Text>
        <View style={styles.sequentialInput}><Text style={styles.inputText}>Jean Dupont</Text><View style={styles.cursor} /></View>
        <Text style={styles.sequentialHint}>Appuyez sur Entrée ↵ pour passer à la colonne suivante</Text>
        <View style={styles.dots}>{[0, 1, 2, 3].map((dot) => <View key={dot} style={[styles.dot, dot === 0 && styles.dotActive]} />)}</View>
      </View>
      <View style={styles.listHead}><Text style={styles.listTitle}>Ma liste</Text><Pressable style={styles.seeAll}><Ionicons name="add" size={13} color={p.primary} /><Text style={styles.seeAllText}>Ajouter un</Text></Pressable></View>
      {PEOPLE.map((person) => (
        <View key={person.nom} style={styles.personRow}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{person.initiales}</Text></View>
          <View style={{ flex: 1 }}><Text style={styles.personName}>{person.nom}</Text><Text style={styles.personMeta}>{person.detail}</Text></View>
          <Text style={styles.personCity}>{person.ville}</Text>
          <Ionicons name="chevron-forward" size={17} color={p.textMuted} />
        </View>
      ))}
      <Pressable style={styles.primaryButton}><Ionicons name="send" size={17} color={p.background} /><Text style={styles.primaryButtonText}>ENVOYER RAPPORT</Text></Pressable>
    </Shell>
  );
}

function Rapport() {
  return (
    <Shell tab="rapport">
      <View style={styles.card}>
        <Text style={styles.reportTitle}>Rapport exécution</Text>
        <Text style={styles.reportSub}>Prospection commerciale</Text>
        <View style={styles.linesAdded}>
          <View style={styles.linesAddedIcon}><Ionicons name="people" size={18} color={p.primary} /></View>
          <Text style={styles.linesAddedLabel}>Nbre ajoutées</Text>
          <Text style={styles.linesAddedValue}>2</Text>
          <Text style={styles.linesAddedDate}>15 août 2026</Text>
        </View>
        <View style={styles.stats3}>
          <Stat value="32" label="Total réalisé" />
          <Stat value="100" label="Objectif" />
          <Stat value="32 %" label="% Réalisation" />
        </View>
        <View style={styles.reportMeta}><Text style={styles.reportMetaText}>Rythme : 32</Text><Text style={styles.reportEcart}>Écart : +26</Text></View>
        <Text style={styles.groupTitle}>Liste ajoutée</Text>
        {PEOPLE.slice(0, 2).map((person) => (
          <View key={person.nom} style={styles.reportPerson}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{person.initiales}</Text></View>
            <View style={{ flex: 1 }}><Text style={styles.personName}>{person.nom}</Text><Text style={styles.personMeta}>{person.detail}</Text></View>
            <Text style={styles.personCity}>{person.ville}</Text>
          </View>
        ))}
        <Text style={styles.fieldLabel}>Commentaire</Text>
        <View style={[styles.input, styles.commentBox]}><Text style={styles.inputText}>Prospection du quartier Makepe.</Text></View>
        <Pressable style={styles.primaryButton}><Ionicons name="send" size={17} color={p.background} /><Text style={styles.primaryButtonText}>Envoyer</Text></Pressable>
      </View>
    </Shell>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

export default function PreviewCountingScreen() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  if (tab === 'parametres') return <Parametres />;
  if (tab === 'execution') return <Execution />;
  if (tab === 'rapport') return <Rapport />;
  return <Suivi />;
}

const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1, paddingTop: 44 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 10 },
  headerButton: { alignItems: 'center', height: 34, justifyContent: 'center', width: 30 },
  headerEyebrow: { color: p.primary, fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  headerTitle: { color: p.text, fontSize: 19, fontWeight: '900', marginTop: 1 },
  activePill: { backgroundColor: p.primaryContainer, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 4 },
  activeText: { color: p.primary, fontSize: 8, fontWeight: '800' },
  stepText: { color: p.primary, fontSize: 10, fontWeight: '900' },
  stepTrack: { backgroundColor: p.surfaceSecondary, height: 3, marginHorizontal: 16 }, stepFill: { backgroundColor: p.primary, height: 3, width: '33%' },
  tabs: { backgroundColor: p.surfaceSecondary, borderRadius: 99, flexDirection: 'row', marginHorizontal: 16, padding: 3 },
  tab: { alignItems: 'center', borderRadius: 99, flex: 1, paddingVertical: 7 }, tabActive: { backgroundColor: p.surface },
  tabText: { color: p.textMuted, fontSize: 10, fontWeight: '700' }, tabTextActive: { color: p.text, fontWeight: '900' },
  content: { gap: 10, padding: 16, paddingBottom: 30 },
  hero: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, gap: 8, padding: 13 },
  heroTop: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  heroIcon: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 9, height: 36, justifyContent: 'center', width: 36 },
  heroType: { color: p.primary, fontSize: 7.5, fontWeight: '900', letterSpacing: 0.6 },
  heroTitle: { color: p.text, fontSize: 15, fontWeight: '900', marginTop: 2 },
  ringRow: { alignItems: 'center', flexDirection: 'row', gap: 5, justifyContent: 'space-between' },
  sideStat: { flex: 1, gap: 1 }, sideLabel: { color: p.textMuted, fontSize: 8 }, sideValue: { color: p.primary, fontSize: 22, fontWeight: '900' }, sideSmall: { color: p.textMuted, fontSize: 6.5 },
  ringWrap: { alignItems: 'center' }, ringMeta: { color: p.primary, fontSize: 8, fontWeight: '700', marginTop: -5 },
  heroFooter: { borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-around', paddingTop: 8 },
  footerLabel: { color: p.textMuted, fontSize: 7.5 }, footerValue: { color: p.text, fontSize: 15, fontWeight: '900' },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 13, borderWidth: 1, gap: 7, padding: 12 },
  cardHeaderRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  cardTitle: { color: p.text, fontSize: 12, fontWeight: '900' }, cardLink: { color: p.primary, fontSize: 8.5, fontWeight: '700' },
  chart: { alignItems: 'flex-end', flexDirection: 'row', gap: 6, height: 100, marginTop: 4 },
  chartCol: { alignItems: 'center', flex: 1, justifyContent: 'flex-end' }, chartBar: { backgroundColor: p.primary, borderRadius: 3, width: '68%' }, chartLabel: { color: p.textMuted, fontSize: 7, marginTop: 4 },
  listHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 },
  listTitle: { color: p.text, fontSize: 14, fontWeight: '900' }, seeAll: { alignItems: 'center', borderColor: p.primary, borderRadius: 99, borderWidth: 1, flexDirection: 'row', gap: 3, paddingHorizontal: 8, paddingVertical: 4 },
  seeAllText: { color: p.primary, fontSize: 8, fontWeight: '800' },
  personRow: { alignItems: 'center', borderBottomColor: p.border, borderBottomWidth: 1, flexDirection: 'row', gap: 8, paddingVertical: 8 },
  avatar: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 99, height: 34, justifyContent: 'center', width: 34 }, avatarText: { color: p.primary, fontSize: 9, fontWeight: '900' },
  personName: { color: p.text, fontSize: 10, fontWeight: '800' }, personMeta: { color: p.textMuted, fontSize: 8, marginTop: 1 },
  personCity: { color: p.textSecondary, fontSize: 8.5, maxWidth: 70 },
  primaryButton: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 11, flexDirection: 'row', gap: 6, justifyContent: 'center', minHeight: 46, marginTop: 2 },
  primaryButtonText: { color: p.background, fontSize: 10.5, fontWeight: '900' },
  fieldLabel: { color: p.textMuted, fontSize: 8.5, fontWeight: '700', marginTop: 3 },
  input: { backgroundColor: 'rgba(0,0,0,0.14)', borderColor: p.border, borderRadius: 8, borderWidth: 1, minHeight: 38, paddingHorizontal: 9, paddingVertical: 9 },
  inputText: { color: p.text, fontSize: 10.5 },
  objectiveRow: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  objectiveHint: { color: p.textMuted, fontSize: 8.5 },
  hint: { color: p.textMuted, fontSize: 8.5, lineHeight: 13 },
  sectionTitle: { color: p.primary, fontSize: 11, fontWeight: '900' },
  groupTitle: { color: p.text, fontSize: 10.5, fontWeight: '900', marginTop: 4 }, groupCount: { color: p.primary, fontSize: 8.5 },
  columnRow: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 9, borderWidth: 1, flexDirection: 'row', gap: 7, padding: 7 },
  columnIndex: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 99, height: 24, justifyContent: 'center', width: 24 }, columnIndexText: { color: p.primary, fontSize: 8.5, fontWeight: '900' },
  columnLabel: { color: p.text, flex: 1, fontSize: 9.5 },
  requiredPill: { backgroundColor: p.primary, borderRadius: 99, paddingHorizontal: 7, paddingVertical: 4 }, requiredText: { color: p.background, fontSize: 7, fontWeight: '800' },
  optionalPill: { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1 }, optionalText: { color: p.textMuted, fontSize: 7, fontWeight: '700' },
  addOutline: { alignItems: 'center', borderColor: p.primary, borderRadius: 9, borderStyle: 'dashed', borderWidth: 1, flexDirection: 'row', gap: 5, justifyContent: 'center', minHeight: 38 },
  addOutlineText: { color: p.primary, fontSize: 9, fontWeight: '800' },
  previewRow: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderRadius: 9, flexDirection: 'row', gap: 8, padding: 8 },
  stats3: { flexDirection: 'row', gap: 6 },
  stat: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1, flex: 1, padding: 9 },
  statValue: { color: p.text, fontSize: 19, fontWeight: '900' }, statLabel: { color: p.textMuted, fontSize: 7.5, marginTop: 1 },
  sequentialCard: { backgroundColor: p.surface, borderColor: p.primary, borderRadius: 13, borderWidth: 1, gap: 7, padding: 12 },
  sequentialHead: { alignItems: 'center', flexDirection: 'row', gap: 5 }, sequentialTitle: { color: p.primary, fontSize: 8, fontWeight: '900', letterSpacing: 0.6 },
  columnPill: { backgroundColor: p.primaryContainer, borderRadius: 99, marginLeft: 'auto', paddingHorizontal: 7, paddingVertical: 4 }, columnPillText: { color: p.primary, fontSize: 7.5, fontWeight: '800' },
  sequentialLabel: { color: p.text, fontSize: 9.5, fontWeight: '800' },
  sequentialInput: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderColor: p.primary, borderRadius: 8, borderWidth: 1, flexDirection: 'row', minHeight: 44, paddingHorizontal: 10 },
  cursor: { backgroundColor: p.primary, height: 18, marginLeft: 2, width: 2 },
  sequentialHint: { color: p.textMuted, fontSize: 8.5 },
  dots: { flexDirection: 'row', gap: 4, marginTop: 2 }, dot: { backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 99, flex: 1, height: 3 }, dotActive: { backgroundColor: p.primary },
  reportTitle: { color: p.text, fontSize: 21, fontWeight: '900' }, reportSub: { color: p.textMuted, fontSize: 10 },
  linesAdded: { alignItems: 'center', backgroundColor: p.primaryContainer, borderColor: p.primary, borderRadius: 10, borderWidth: 1, gap: 2, padding: 10 },
  linesAddedIcon: { alignItems: 'center', backgroundColor: p.surface, borderRadius: 99, height: 30, justifyContent: 'center', width: 30 },
  linesAddedLabel: { color: p.primary, fontSize: 9, fontWeight: '900' }, linesAddedValue: { color: p.text, fontSize: 30, fontWeight: '900' }, linesAddedDate: { color: p.textSecondary, fontSize: 8 },
  reportMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }, reportMetaText: { color: p.textSecondary, fontSize: 9 }, reportEcart: { color: p.primary, fontSize: 9, fontWeight: '800' },
  reportPerson: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', gap: 8, paddingTop: 7 },
  commentBox: { minHeight: 55 },
});
