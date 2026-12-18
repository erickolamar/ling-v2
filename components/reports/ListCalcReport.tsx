import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { openLingFiche } from '@/components/LingFicheSheet';
import { Press } from '@/components/kit/Press';
import { QuoteResponseCard } from '@/components/reports/QuoteResponseCard';
import { ShareModeSheet } from '@/components/reports/ShareModeSheet';
import { subscribeQuotesForTask } from '@/services/quotesService';
import type { Quote } from '@/utils/quote';
import { PaperSheet } from '@/components/reports/PaperSheet';
import { currentPaper, shareListReport, type ListReportModel } from '@/utils/listReportPaper';
import { subscribeExecutionsForTask, subscribeTaskById, updateExecution } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { formatAmountStyle, formatCashierAmount } from '@/utils/cashier';
import { remembered } from '@/utils/lingMemory';
import { executionRoute } from '@/utils/executionNavigation';
import { formatHumanDate, todayKey } from '@/utils/date';
import { getElapsedRhythmTarget, getExecutionEffectiveValue, type Execution, type Task } from '@/utils/types';

/**
 * Rapport d'exécution d'une Calcul list — maquette « le rapport d'exécution v2 » :
 * total de l'exécution, repère (objectif ou budget), cumul, reste, avancement, lignes, observation, preuve,
 * puis Modifier / Partager / Envoyer. Chaque chiffre est touchable et mène à sa source.
 */
const fmt = (v: number) => formatCashierAmount(Math.round(v));
const hhmm = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
};
const ordinal = (n: number) => (n === 1 ? '1re' : `${n}e`);
const rank = (e: Execution) => `${e.date}${e.createdAt ?? ''}`;

export function ListCalcReport({ taskId, executionId }: { taskId: string; executionId: string }) {
  const [task, setTask] = useState<Task | null | undefined>(undefined);
  const [rows, setRows] = useState<Execution[]>([]);
  useEffect(() => {
    const a = subscribeTaskById(taskId, (t) => setTask(t ?? null), () => setTask(null));
    const b = subscribeExecutionsForTask(taskId, setRows, () => undefined);
    return () => { a(); b(); };
  }, [taskId]);
  if (task === undefined) return <View style={[st.root, st.center]}><ActivityIndicator color={p.primary} /></View>;
  const execution = rows.find((e) => e.id === executionId);
  if (!task || !execution) return null;
  return <Body task={task} rows={rows} execution={execution} />;
}

function Body({ task, rows, execution }: { task: Task; rows: Execution[]; execution: Execution }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [paperOpen, setPaperOpen] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [quoteErr, setQuoteErr] = useState(false);
  useEffect(() => {
    try { return subscribeQuotesForTask(task.id, setQuotes, () => setQuoteErr(true)); } catch { return undefined; }
  }, [task.id]);
  const currency = task.valueConfig.listeDevise?.trim() ?? '';
  const u = currency ? ` ${currency}` : '';

  const done = useMemo(() => rows.filter((e) => e.status !== 'pending').sort((a, b) => rank(a).localeCompare(rank(b))), [rows]);
  const index = Math.max(1, done.findIndex((e) => e.id === execution.id) + 1);
  const total = getExecutionEffectiveValue(execution);
  /* Une liste à compléter n'est pas encore retenue dans le cumul. */
  const retained = (e: Execution) => !(e.listIncomplete === true || e.listeStatut === 'a_completer');
  const cumul = done.filter((e) => retained(e) && rank(e) <= rank(execution)).reduce((n, e) => n + getExecutionEffectiveValue(e), 0);

  /* Même règle de repère que le tableau de bord et la fenêtre d'exécution. */
  const target = Math.max(0, task.targetValue || 0);
  const saved = task.valueConfig.listeReference;
  const reference = saved && saved !== 'aucune' ? saved : target > 0 ? 'objectif' : 'aucune';
  const hasRef = reference !== 'aucune' && target > 0;
  const isBudget = hasRef && reference === 'budget';
  const remaining = target - cumul;
  const percent = hasRef ? Math.min(100, Math.round((cumul / target) * 100)) : 0;
  const expected = Math.round(getElapsedRhythmTarget(task, new Date(`${execution.date}T23:59:00`)));
  const expectedPct = hasRef ? Math.min(100, Math.round((expected / target) * 100)) : 0;
  const gap = cumul - expected;
  const revisions = task.valueConfig.listeRevisions?.length ?? 0;
  const daysLeft = task.endDate ? Math.max(0, Math.round((Date.parse(`${task.endDate}T12:00:00Z`) - Date.parse(`${execution.date}T12:00:00Z`)) / 86400000)) : 0;
  const perDay = isBudget && remaining > 0 && daysLeft > 0 ? Math.round(remaining / daysLeft) : 0;
  const over = isBudget && remaining < 0;
  const tight = isBudget && !over && percent >= 90;

  const lines = [...(execution.cashierItems ?? [])].filter((l) => !l.parentId);
  /* Séance groupée : sous-listes comptées en plus ou en moins ; la séance retient le solde. */
  const grouped = lines.some((l) => !!l.groupeId);
  const groupRows = grouped
    ? [...new Map(lines.filter((l) => l.groupeId).map((l) => [l.groupeId as string, { id: l.groupeId as string, name: l.groupeNom || 'Sous-liste', sign: (l.groupeSign ?? 1) as 1 | -1 }])).values()].map((g) => {
        const own = lines.filter((l) => l.groupeId === g.id);
        return { ...g, count: own.length, amount: own.reduce((n, l) => n + (Number(l.total) || 0), 0) };
      })
    : [];
  const entries = groupRows.filter((g) => g.sign === 1).reduce((n, g) => n + g.amount, 0);
  const exits = groupRows.filter((g) => g.sign === -1).reduce((n, g) => n + g.amount, 0);
  const subOf = (id: string) => (execution.cashierItems ?? []).filter((l) => l.parentId === id);
  /* Même sens que la saisie : saisie en haut = dernière ligne en haut ; saisie en bas = dernière ligne en bas.
     Le numéro reste l'ordre de saisie. */
  const entryAtBottom = remembered('entryPosition', task.id) === 'bottom';
  const numbered = lines.map((l, i) => ({ l, n: i + 1 }));
  const ordered = entryAtBottom ? numbered : [...numbered].reverse();
  const incomplete = execution.listIncomplete === true || execution.listeStatut === 'a_completer';
  const status: 'wa' | 'ok' | 'mu' = execution.reportStatus === 'sent' ? 'ok' : execution.reportStatus ? 'wa' : 'mu';
  const statusLabel = status === 'ok' ? 'Envoyé' : status === 'wa' ? 'À envoyer' : 'Sans rapport';
  const title = (execution.listeTitre ?? execution.listTitle ?? '').trim();
  const dateLabel = formatHumanDate(execution.date);
  const proof = execution.proofImageUri;

  const toneColor = (t: 'ok' | 'wa' | 'mu') => (t === 'ok' ? p.success : t === 'wa' ? p.warning : p.textMuted);
  const toneBg = (t: 'ok' | 'wa' | 'mu') => (t === 'ok' ? p.successContainer : t === 'wa' ? p.warningContainer : p.surfaceSecondary);

  const go = (pathname: string, params: Record<string, string>) => router.push({ pathname, params } as never);
  const toDashboard = () => go('/LingDashboardScreen', { taskId: task.id, page: 'dashboard' });
  const toHistory = () => go('/LingDashboardScreen', { taskId: task.id, page: 'history' });
  const toRef = () => (isBudget ? go('/ListBudgetRevisionsScreen', { taskId: task.id }) : go('/LingDashboardScreen', { taskId: task.id, page: 'settings' }));
  const edit = () => router.push(executionRoute(task, { openExecution: true, smartDate: execution.date }) as never);
  const toLine = edit;
  const toCalendar = () => go('/LingDashboardScreen', { taskId: task.id, page: 'calendar' });

  const summaryText = [
    `${task.title}${title ? ` · ${title}` : ''} — ${dateLabel}`,
    `Total : ${fmt(total)}${u}`,
    hasRef ? `${isBudget ? 'Budget' : 'Objectif'} ${fmt(target)}${u} · cumul ${fmt(cumul)} · ${isBudget ? (over ? `dépassé de ${fmt(-remaining)}` : `reste ${fmt(remaining)}`) : `reste ${fmt(Math.max(0, remaining))}`}` : `Cumul ${fmt(cumul)}${u}`,
    '',
    ...lines.map((l) => `• ${l.product || '—'}${l.quantity && l.quantity !== 1 && l.unitPrice ? ` · ${l.quantity} × ${fmt(Number(l.unitPrice))}` : ''} : ${fmt(Number(l.total) || 0)}`),
    execution.note ? `\n${execution.note}` : '',
    '\nLing · Réussir tout simplement',
  ].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');

  const reportModel: ListReportModel = {
    title: title || task.title,
    dateLabel: dateLabel,
    meta: `${dateLabel} · ${ordinal(index)} exécution · Calcul list`,
    total: `${fmt(total)}${u}`,
    refLabel: hasRef ? `${isBudget ? 'BUDGET' : 'OBJECTIF'} ${fmt(target)}${u}` : undefined,
    refSub: hasRef ? (isBudget ? `${percent} % · ${over ? `DÉPASSÉ DE ${fmt(-remaining)}` : `RESTE ${fmt(remaining)}`}` : `${percent} % · RESTE ${fmt(Math.max(0, remaining))}`) : undefined,
    percent,
    tiles: [{ label: 'LIGNES', value: String(lines.length) }, { label: 'CUMUL', value: fmt(cumul) }, { label: hasRef ? 'RESTE' : 'EXÉCUTION', value: hasRef ? fmt(Math.max(0, remaining)) : ordinal(index) }],
    lines: lines.map((l) => ({
      name: l.product || '—',
      sub: l.quantity && l.quantity !== 1 && l.unitPrice ? `${l.quantity} × ${fmt(Number(l.unitPrice))}` : hhmm(execution.createdAt),
      amount: fmt(Number(l.total) || 0),
    })),
    linesTotal: fmt(total),
    note: execution.note?.trim() || undefined,
  };

  /* Partager : PDF sur le papier choisi, image carrée, ou les deux ; à défaut, le texte du rapport. */
  async function share(): Promise<boolean> {
    try {
      await shareListReport(reportModel, currentPaper(task.id), remembered('shareFormat', task.id), summaryText);
      return true;
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return false;
      try {
        if (Platform.OS === 'web' && navigator.clipboard?.writeText) { await navigator.clipboard.writeText(summaryText); Alert.alert('Rapport copié', 'Le texte du rapport est dans le presse-papiers : collez-le dans WhatsApp, un SMS ou un e-mail.'); return true; }
        await Share.share({ message: summaryText });
        return true;
      } catch { /* rien */ }
      Alert.alert('Partage impossible', 'Réessayez dans un instant.');
      return false;
    }
  }
  async function send() {
    setBusy(true);
    try {
      await updateExecution(task.id, execution.id, { reportStatus: 'sent' });
      await share();
    } catch (e) {
      Alert.alert('Envoi impossible', e instanceof Error ? e.message : 'Réessayez.');
    } finally { setBusy(false); }
  }

  const Kpi = ({ l, v, s, tone, onPress }: { l: string; v: string; s?: string; tone?: 'wa' | 'ok'; onPress?: () => void }) => (
    <Press onPress={onPress} style={st.kpi}>
      <Text style={st.k}>{l}</Text>
      <Text style={st.kv} numberOfLines={1}>{v}</Text>
      {s ? <Text style={[st.ks, tone ? { color: toneColor(tone) } : null]} numberOfLines={1}>{s}</Text> : null}
    </Press>
  );

  const barColor = over ? p.danger : tight ? p.warning : p.primary;

  return (
    <View style={[st.root, { paddingTop: insets.top }]}>
      <View style={st.bar}>
        <Press accessibilityRole="button" accessibilityLabel="Retour" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/accueil' as never))} style={st.ic}>
          <Ionicons name="chevron-back" size={20} color={p.text} />
        </Press>
        <Press accessibilityRole="link" onPress={() => openLingFiche(task.id)} style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.title} numberOfLines={1}>{title || task.title}</Text>
          <Text style={st.sub} numberOfLines={1}>Rapport d’exécution{title ? ` · ${task.title}` : ''}</Text>
        </Press>
        <Press accessibilityLabel="Partager" onPress={() => setModeOpen(true)} style={st.ic}><Ionicons name="share-outline" size={18} color={p.text} /></Press>
        <Press accessibilityLabel="Aperçu de l’image" onPress={() => setPreview(true)} style={st.ic}><Ionicons name="image-outline" size={18} color={p.text} /></Press>
        <Press accessibilityLabel="Papier du rapport" onPress={() => setPaperOpen(true)} style={st.ic}><Ionicons name="document-text-outline" size={18} color={p.text} /></Press>
      </View>

      <ScrollView style={{ flex: 1, minHeight: 0 }} showsVerticalScrollIndicator contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 12 }}>
        <Press onPress={toDashboard} style={[st.card, st.hero]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.k}>{grouped ? `SOLDE DE LA SÉANCE ${index}` : isBudget ? 'DÉPENSÉ DANS CETTE EXÉCUTION' : 'TOTAL DE CETTE EXÉCUTION'}</Text>
            <Text style={st.big}>{total < 0 ? '−' : ''}{fmt(Math.abs(total))}<Text style={st.bigSub}>{u}</Text></Text>
            <Press onPress={toHistory}><Text style={st.sm}>{ordinal(index)} exécution · {dateLabel}</Text></Press>
          </View>
          <View style={[st.chip, { backgroundColor: toneBg(status) }]}><Text style={[st.chipT, { color: toneColor(status) }]}>{statusLabel}</Text></View>
        </Press>

        {incomplete ? (
          <View style={[st.card, { borderColor: p.warning, backgroundColor: p.warningContainer }]}>
            <Text style={{ color: p.warning, fontWeight: '800', fontSize: 13 }}>Liste à compléter — elle n’est pas encore retenue dans le cumul de la période.</Text>
          </View>
        ) : null}

        {grouped ? (
          <View style={st.k3}>
            <Kpi l="Entrées" v={fmt(entries)} s="compté en plus" tone="ok" onPress={toDashboard} />
            <Kpi l="Sorties" v={fmt(exits)} s="compté en moins" tone="wa" onPress={toDashboard} />
            <Kpi l="Cumul séances" v={fmt(cumul)} s={`sur ${done.length} séance${done.length > 1 ? 's' : ''}`} onPress={toDashboard} />
          </View>
        ) : null}
        {!grouped && hasRef ? (
          <>
            <View style={st.k3}>
              {isBudget ? (
                <>
                  <Kpi l="Budget" v={fmt(target)} s={revisions ? `${revisions} révision${revisions > 1 ? 's' : ''}` : 'de la période'} onPress={toRef} />
                  <Kpi l={over ? 'Dépassé' : 'Reste'} v={fmt(Math.abs(remaining))} s={over ? 'au-delà du budget' : task.endDate ? `jusqu’au ${task.endDate.slice(8, 10).replace(/^0/, '')}` : 'dans l’enveloppe'} tone={over || tight ? 'wa' : undefined} onPress={toRef} />
                  <Kpi l="Par jour" v={perDay ? fmt(perDay) : '—'} s={perDay ? 'pour tenir' : 'sans échéance'} tone={perDay ? 'wa' : undefined} onPress={toDashboard} />
                </>
              ) : (
                <>
                  <Kpi l="Objectif" v={fmt(target)} s="de la période" onPress={toRef} />
                  <Kpi l="Cumul" v={fmt(cumul)} s={task.startDate ? `depuis le ${formatHumanDate(task.startDate).replace(/ \d{4}$/, '')}` : 'à ce jour'} onPress={toDashboard} />
                  <Kpi l="Reste" v={fmt(Math.max(0, remaining))} s={remaining <= 0 ? 'atteint' : 'à faire'} tone={remaining > 0 ? 'wa' : 'ok'} onPress={toDashboard} />
                </>
              )}
            </View>
            <Press onPress={toDashboard} style={st.card}>
              <Text style={st.k}>{isBudget ? 'ENVELOPPE CONSOMMÉE' : 'AVANCEMENT DE LA PÉRIODE'}</Text>
              <View style={st.rowBetween}>
                <Text style={st.sm}>{isBudget ? `${percent} % de ${fmt(target)}` : `${percent} % · attendu ${expectedPct} %`}</Text>
                <Text style={[st.sm, { color: over ? p.danger : tight || (!isBudget && gap < 0) ? p.warning : p.success, fontWeight: '800' }]}>
                  {isBudget ? (over ? 'budget dépassé' : tight ? 'limite proche' : 'dans l’enveloppe') : gap < 0 ? `retard ${fmt(-gap)}` : 'dans le rythme'}
                </Text>
              </View>
              <View style={st.track}><View style={[st.fill, { width: `${percent}%`, backgroundColor: barColor }]} /></View>
            </Press>
          </>
        ) : grouped ? null : (
          <Press onPress={toDashboard} style={st.card}>
            <Text style={st.k}>CUMUL</Text>
            <Text style={st.sm}>{fmt(cumul)}{u} depuis le début · aucun repère posé</Text>
          </Press>
        )}

        {grouped ? (
          <>
            <View style={st.sec}><Text style={st.h4}>Les sous-listes</Text><Text style={st.secR}>solde {fmt(total)}</Text></View>
            <View style={st.box}>
              {groupRows.map((g, i) => (
                <Press key={g.id} onPress={toLine} style={[st.ln, i > 0 ? st.lnSep : null]}>
                  <View style={[st.cr, { backgroundColor: g.sign === -1 ? p.dangerContainer : p.successContainer }]}><Text style={[st.crT, { color: g.sign === -1 ? p.danger : p.success, fontSize: 15 }]}>{g.sign === -1 ? '−' : '+'}</Text></View>
                  <View style={{ flex: 1, maxWidth: '78%', minWidth: 0 }}>
                    <Text style={st.nm} numberOfLines={2}>{g.name}</Text>
                    <Text style={st.small}>{g.count} ligne{g.count > 1 ? 's' : ''} · compté en {g.sign === -1 ? 'moins' : 'plus'}</Text>
                  </View>
                  <View style={st.amBox}><Text style={[st.am, { color: g.sign === -1 ? p.danger : p.success }]} numberOfLines={1}>{g.sign === -1 ? '−' : ''}{fmt(g.amount)}</Text></View>
                  <Text style={st.chev}>›</Text>
                </Press>
              ))}
            </View>
          </>
        ) : null}
        <View style={st.sec}><Text style={st.h4}>{grouped ? 'Le détail de la séance' : lines.length > 1 ? `Les ${lines.length} lignes` : lines.length === 1 ? 'La ligne' : 'Les lignes'}</Text><Text style={st.secR}>{fmt(total)}</Text></View>
        <View style={st.box}>
          {ordered.length === 0 ? <Text style={[st.sm, { padding: 14 }]}>Aucune ligne détaillée dans cette exécution.</Text> : null}
          {ordered.map(({ l, n }, i) => {
            const subs = subOf(l.id);
            const sub = subs.length ? `${subs.length} sous-ligne${subs.length > 1 ? 's' : ''}` : l.quantity && l.quantity !== 1 && l.unitPrice ? `${l.quantity} × ${fmt(Number(l.unitPrice))}` : 'Ajouté';
            const at = hhmm((l as { createdAt?: string }).createdAt) || hhmm(execution.createdAt);
            return (
              <Press key={l.id} onPress={toLine} style={[st.ln, i > 0 ? st.lnSep : null]}>
                <View style={st.cr}><Text style={st.crT}>{n}</Text></View>
                <View style={{ flex: 1, maxWidth: '78%', minWidth: 0 }}>
                  <Text style={[st.nm, (l.product ?? '').length > 22 && { fontSize: 14, lineHeight: 18 }]} numberOfLines={2}>{l.product || '—'}</Text>
                  <Text style={st.small}>{sub}{at ? ` · ${at}` : ''}</Text>
                </View>
                <View style={st.amBox}><Text style={st.am} numberOfLines={1}>{formatAmountStyle(Number(l.total) || 0, remembered('amountStyle', task.id))}</Text></View>
                <Text style={st.chev}>›</Text>
              </Press>
            );
          })}
        </View>

        {quoteErr ? <View style={st.card}><Text style={st.k}>RÉPONSES AU DEVIS</Text><Text style={st.sm}>Impossible de lire les réponses pour le moment. Vérifiez que les règles Firestore (bloc « quotes ») sont déployées.</Text></View> : null}
        {quotes.filter((q) => !q.executionId || q.executionId === execution.id).map((q) => (
          <QuoteResponseCard key={q.token} quote={q} onRenegotiate={() => setModeOpen(true)} />
        ))}

        {execution.note?.trim() ? (
          <View style={st.card}><Text style={st.k}>OBSERVATION</Text><Text style={st.obs}>{execution.note.trim()}</Text></View>
        ) : null}
        {proof ? <View style={[st.card, { flexDirection: 'row', gap: 8 }]}><Text style={{ color: p.primary, fontWeight: '800' }}>◉</Text><Text style={st.sm}>Preuve jointe</Text></View> : null}
        {execution.createdAt ? <Press onPress={toCalendar}><Text style={st.link}>Voir dans le calendrier ›</Text></Press> : null}
      </ScrollView>

      <View style={[st.foot, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Press onPress={edit} style={st.btn}><Text style={st.btnT}>✎ Modifier</Text></Press>
        <Press onPress={() => setModeOpen(true)} style={st.btn}><Text style={st.btnT}>↗ Partager</Text></Press>
        {status !== 'mu' && status !== 'ok' ? (
          <Press disabled={busy} onPress={send} style={[st.btn, st.btnPr]}><Text style={[st.btnT, { color: p.primaryText }]}>{busy ? 'Envoi…' : '✉ Envoyer'}</Text></Press>
        ) : null}
      </View>

      <ShareModeSheet visible={modeOpen} onClose={() => setModeOpen(false)} taskId={task.id} executionId={execution.id} title={title || task.title} currency={currency || 'FCFA'} issuedOn={execution.date}
        lines={lines.map((l) => ({ id: l.id, name: l.product || '—', quantity: Number(l.quantity) || 1, unitPrice: (Number(l.total) || 0) / (Number(l.quantity) || 1) }))}
        onShareReport={share} />
      <PaperSheet visible={paperOpen} onClose={() => setPaperOpen(false)} model={reportModel} />

      <Modal visible={preview} transparent animationType="fade" onRequestClose={() => setPreview(false)}>
        <View style={st.scrim}>
          <View style={st.pub}>
            <View style={st.rowBetween}>
              <View><Text style={st.pubLogo}>LING</Text><Text style={st.pubTag}>RÉUSSIR TOUT SIMPLEMENT</Text></View>
              <Text style={st.pubDate}>{dateLabel}</Text>
            </View>
            <Text style={st.pubTitle}>{title || task.title}</Text>
            <View style={st.rowBetween}>
              <Text style={st.pubTot}>{fmt(total)}{u}</Text>
              {hasRef ? <Text style={st.pubRef}>{isBudget ? 'BUDGET' : 'OBJECTIF'} {fmt(target)}{'\n'}{percent} %</Text> : null}
            </View>
            <View style={st.tiles}>
              {[['LIGNES', String(lines.length)], ['CUMUL', fmt(cumul)], [isBudget ? 'RESTE' : 'RESTE', hasRef ? fmt(Math.max(0, remaining)) : '—']].map(([a, b]) => (
                <View key={a} style={st.tile}><Text style={st.tileK}>{a}</Text><Text style={st.tileV}>{b}</Text></View>
              ))}
            </View>
            <Text style={st.pubLab}>LES LIGNES DE CETTE EXÉCUTION</Text>
            {lines.slice(0, 9).map((l) => (
              <View key={l.id} style={st.pubRow}>
                <Text style={st.pubName} numberOfLines={1}>{l.product || '—'}{l.quantity && l.quantity !== 1 && l.unitPrice ? ` · ${l.quantity} × ${fmt(Number(l.unitPrice))}` : ''}</Text>
                <Text style={st.pubAm}>{fmt(Number(l.total) || 0)}</Text>
              </View>
            ))}
            {lines.length > 9 ? <Text style={st.pubTag}>et {lines.length - 9} autres…</Text> : null}
            <Text style={[st.pubTag, { textAlign: 'center', marginTop: 10 }]}>Ling · Réussir tout simplement</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <Press onPress={() => setPreview(false)} style={st.btn}><Text style={[st.btnT, { color: '#fff' }]}>Fermer</Text></Press>
            <Press onPress={share} style={[st.btn, st.btnPr]}><Text style={[st.btnT, { color: p.primaryText }]}>↗ Partager</Text></Press>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const NAVY = '#0B1B3A';
const GOLD = '#E7B93B';
const st = StyleSheet.create({
  root: { flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: p.background },
  center: { alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  ic: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: p.surface, borderWidth: 1, borderColor: p.border },
  title: { color: p.text, fontSize: 18, fontWeight: '800' },
  sub: { color: p.textMuted, fontSize: 12, fontWeight: '600' },
  card: { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, borderRadius: 16, padding: 14, gap: 4 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 10, borderColor: p.primary },
  k: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  big: { color: p.text, fontSize: 42, fontWeight: '800' },
  bigSub: { fontSize: 14, color: p.textMuted, fontWeight: '700' },
  sm: { color: p.textMuted, fontSize: 12.5, fontWeight: '700' },
  small: { color: p.textMuted, fontSize: 12.5, fontWeight: '600' },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipT: { fontSize: 11.5, fontWeight: '800' },
  k3: { flexDirection: 'row', gap: 8 },
  kpi: { flex: 1, backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, borderRadius: 14, padding: 10, gap: 2 },
  kv: { color: p.text, fontSize: 19, fontWeight: '800' },
  ks: { color: p.textMuted, fontSize: 11, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  track: { height: 6, borderRadius: 3, backgroundColor: p.surfaceSecondary, overflow: 'hidden', marginTop: 6 },
  fill: { height: 6, borderRadius: 3 },
  sec: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 },
  h4: { color: p.text, fontSize: 15, fontWeight: '800' },
  secR: { color: p.textMuted, fontSize: 12.5, fontWeight: '800' },
  box: { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  ln: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, minHeight: 68 },
  amBox: { minWidth: '20%', alignItems: 'flex-end' },
  lnSep: { borderTopWidth: 1, borderTopColor: p.border },
  cr: { width: 24, height: 24, borderRadius: 12, backgroundColor: p.primaryContainer, alignItems: 'center', justifyContent: 'center' },
  crT: { color: p.primary, fontSize: 12, fontWeight: '800' },
  nm: { color: p.text, fontSize: 16.5, fontWeight: '800' },
  am: { color: p.text, fontSize: 16.5, fontWeight: '800' },
  chev: { color: p.textMuted, fontSize: 18 },
  obs: { color: p.text, fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
  link: { color: p.primary, fontWeight: '800', fontSize: 13 },
  foot: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1, borderTopColor: p.border, backgroundColor: p.background },
  btn: { flex: 1, minHeight: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: p.surface, borderColor: p.border, borderWidth: 1 },
  btnPr: { backgroundColor: p.primary, borderColor: p.primary },
  btnT: { color: p.text, fontWeight: '800', fontSize: 14 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 20 },
  pub: { backgroundColor: NAVY, borderRadius: 18, padding: 18, gap: 8, borderWidth: 1, borderColor: GOLD },
  pubLogo: { color: GOLD, fontSize: 18, fontWeight: '800', letterSpacing: 2 },
  pubTag: { color: '#9FB0CF', fontSize: 9.5, fontWeight: '700', letterSpacing: 0.8 },
  pubDate: { color: '#9FB0CF', fontSize: 12, fontWeight: '700' },
  pubTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  pubTot: { color: GOLD, fontSize: 28, fontWeight: '800' },
  pubRef: { color: '#9FB0CF', fontSize: 11, fontWeight: '800', textAlign: 'right' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 10, padding: 8 },
  tileK: { color: '#9FB0CF', fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  tileV: { color: '#fff', fontSize: 15, fontWeight: '800' },
  pubLab: { color: '#9FB0CF', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.8, marginTop: 4 },
  pubRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  pubName: { color: '#fff', fontSize: 13, fontWeight: '600', flex: 1 },
  pubAm: { color: '#fff', fontSize: 13, fontWeight: '800' },
});
