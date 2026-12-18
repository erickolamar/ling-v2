import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { openLingFiche } from '@/components/LingFicheSheet';
import { Press } from '@/components/kit/Press';
import { QuoteResponseCard } from '@/components/reports/QuoteResponseCard';
import { ShareModeSheet } from '@/components/reports/ShareModeSheet';
import { subscribeQuotesForTask } from '@/services/quotesService';
import type { Quote } from '@/utils/quote';
import { PaperSheet } from '@/components/reports/PaperSheet';
import { currentPaper, shareListReport, type ListReportModel, type ReportFact, type ReportLine, type ReportVerdict } from '@/utils/listReportPaper';
import { subscribeExecutionsForTask, subscribeTaskById, updateExecution } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { formatCashierAmount } from '@/utils/cashier';
import { remember, remembered } from '@/utils/lingMemory';
import { executionRoute } from '@/utils/executionNavigation';
import { formatHumanDate } from '@/utils/date';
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
  const revisions = task.valueConfig.listeRevisions?.length ?? 0;
  const daysLeft = task.endDate ? Math.max(0, Math.round((Date.parse(`${task.endDate}T12:00:00Z`) - Date.parse(`${execution.date}T12:00:00Z`)) / 86400000)) : 0;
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

  /* ---- La valeur ajoutée du rapport : jours, lignes, rythme, appréciation ---- */
  const prev = done.filter((e) => rank(e) < rank(execution)).pop();
  const dayDiff = prev ? Math.round((Date.parse(`${execution.date}T12:00:00Z`) - Date.parse(`${prev.date}T12:00:00Z`)) / 86400000) : null;
  const since = dayDiff == null ? 'premier rapport' : dayDiff <= 0 ? 'le même jour' : dayDiff === 1 ? 'hier' : `il y a ${dayDiff} jours`;
  const upto = done.filter((e) => rank(e) <= rank(execution));
  const everyLine = upto.flatMap((e) => (e.cashierItems ?? []).filter((l) => !l.parentId).map((l) => ({ l, mine: e.id === execution.id })));
  const [linesMode, setLinesMode] = useState<'added' | 'all'>(remembered('reportLines', task.id));
  const [page, setPage] = useState(0);
  const [wordOpen, setWordOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const hasDates = !!(task.startDate && task.endDate && task.startDate !== task.endDate);
  const periodDays = hasDates ? Math.max(1, Math.round((Date.parse(`${task.endDate}T12:00:00Z`) - Date.parse(`${task.startDate}T12:00:00Z`)) / 86400000) + 1) : 0;
  const elapsedDays = hasDates ? Math.min(periodDays, Math.max(0, Math.round((Date.parse(`${execution.date}T12:00:00Z`) - Date.parse(`${task.startDate}T12:00:00Z`)) / 86400000) + 1)) : 0;
  const needPerDay = hasRef && remaining > 0 && daysLeft > 0 ? Math.round(remaining / daysLeft) : 0;
  const paceDiff = cumul - expected; // > 0 : en avance (objectif) ou dépense en avance (budget)

  const facts: ReportFact[] = [];
  if (grouped) {
    facts.push({ label: 'Entrées · compté en plus', value: fmt(entries), tone: 'ok' }, { label: 'Sorties · compté en moins', value: fmt(exits), tone: 'wa' }, { label: `Cumul · ${done.length} séance${done.length > 1 ? 's' : ''}`, value: fmt(cumul) });
  } else if (hasRef) {
    facts.push({ label: isBudget ? 'Budget' : 'Objectif', value: `${fmt(target)}${u}` });
    facts.push(isBudget
      ? { label: over ? 'Dépassement' : 'Solde restant', value: over ? fmt(-remaining) : `${fmt(remaining)} · ${Math.max(0, 100 - percent)} %`, tone: over ? 'ko' : tight ? 'wa' : 'ok' }
      : { label: remaining <= 0 ? 'Objectif' : 'Reste à faire', value: remaining <= 0 ? 'atteint' : `${fmt(remaining)} · ${percent} % fait`, tone: remaining <= 0 ? 'ok' : undefined });
    if (hasDates) {
      facts.push(isBudget
        ? { label: `Rythme · ${elapsedDays}/${periodDays} j`, value: paceDiff > 0 ? `${fmt(paceDiff)} au-dessus` : `${fmt(-paceDiff)} en dessous`, tone: paceDiff > 0 ? 'wa' : 'ok' }
        : { label: `Rythme · ${elapsedDays}/${periodDays} j`, value: paceDiff >= 0 ? `+${fmt(paceDiff)} en avance` : `−${fmt(-paceDiff)} en retard`, tone: paceDiff >= 0 ? 'ok' : 'wa' });
      if (needPerDay) facts.push({ label: isBudget ? 'Possible par jour' : 'Requis pour finir', value: `${fmt(needPerDay)} / jour` });
    }
  } else {
    facts.push({ label: 'Cumul', value: `${fmt(cumul)}${u}` });
  }

  /* L'appréciation : calculée, puis modifiable d'un appui. */
  const autoLevel: ReportVerdict['level'] | null = grouped || !hasRef ? null
    : isBudget ? (over ? 'hors' : tight || (hasDates && paceDiff > 0) ? 'surveiller' : 'bon')
      : remaining <= 0 ? 'bon'
        : hasDates ? (paceDiff >= 0 ? 'bon' : paceDiff > -0.1 * target ? 'surveiller' : 'hors') : null;
  const autoText = !autoLevel ? ''
    : isBudget
      ? (over ? `Budget dépassé de ${fmt(-remaining)}.` : tight ? `Limite proche : il reste ${fmt(remaining)}.` : hasDates && paceDiff > 0 ? `Dépenses au-dessus du rythme prévu de ${fmt(paceDiff)}.` : hasDates ? `Dépenses sous le rythme prévu. Le budget tient jusqu’au ${formatHumanDate(task.endDate ?? '')}.` : `Dans l’enveloppe : il reste ${fmt(remaining)}.`)
      : remaining <= 0 ? 'Objectif atteint.'
        : paceDiff >= 0 ? `Au rythme, avec ${fmt(paceDiff)} d’avance.` : `${paceDiff > -0.1 * target ? 'Léger retard' : 'Retard'} de ${fmt(-paceDiff)} sur le rythme.`;
  const level = (execution.appreciationLevel || autoLevel) as ReportVerdict['level'] | null;
  const levelLabel = { bon: '★ Bonne séance', surveiller: '● À surveiller', hors: '▲ Hors rythme' } as const;
  const verdictText = [execution.appreciationNote?.trim(), !execution.appreciationNote?.trim() || !execution.appreciationLevel ? autoText : ''].filter(Boolean).join(' ');
  const verdict: ReportVerdict | undefined = level ? { level, label: levelLabel[level], text: verdictText } : undefined;
  const cycleLevel = () => {
    const order: ('' | 'bon' | 'surveiller' | 'hors')[] = ['', 'bon', 'surveiller', 'hors'];
    const next = order[(order.indexOf((execution.appreciationLevel ?? '') as never) + 1) % order.length];
    updateExecution(task.id, execution.id, { appreciationLevel: next }).catch(() => Alert.alert('Appréciation', 'Changement impossible pour le moment.'));
  };
  const [word, setWord] = useState(execution.appreciationNote ?? '');
  const saveWord = () => { updateExecution(task.id, execution.id, { appreciationNote: word.trim() }).catch(() => undefined); };

  /* Les lignes montrées : celles de l'exécution, ou toutes (jusqu'à cette exécution). */
  const showAll = linesMode === 'all' && !grouped;
  const pickMode = (m: 'added' | 'all') => { setLinesMode(m); setPage(0); remember('reportLines', m, task.id); };
  const addedList: ReportLine[] = ordered.map(({ l, n }) => {
    const subs = subOf(l.id);
    return { name: l.product || '—', sub: subs.length ? `${subs.length} sous-ligne${subs.length > 1 ? 's' : ''}` : l.quantity && l.quantity !== 1 && l.unitPrice ? `${l.quantity} × ${fmt(Number(l.unitPrice))}` : '', amount: fmt(Number(l.total) || 0), added: true, n };
  });
  const allNumbered = everyLine.map(({ l, mine }, i) => ({ l, mine, n: i + 1 }));
  const allList: ReportLine[] = (entryAtBottom ? allNumbered : [...allNumbered].reverse()).map(({ l, mine, n }) => ({
    name: l.product || '—', sub: mine ? (l.quantity && l.quantity !== 1 && l.unitPrice ? `${l.quantity} × ${fmt(Number(l.unitPrice))}` : '') : formatHumanDate((upto.find((e) => (e.cashierItems ?? []).some((x) => x.id === l.id))?.date) ?? '').replace(/ \d{4}$/, ''),
    amount: fmt(Number(l.total) || 0), added: mine, n,
  }));
  const reportLinesList = showAll ? allList : addedList;
  const countsText = `${lines.length} ajoutée${lines.length > 1 ? 's' : ''} · ${everyLine.length} au total`;
  const PAGE1 = 6;
  const PAGEN = 10;
  const pageCount = 1 + Math.max(0, Math.ceil((reportLinesList.length - PAGE1) / PAGEN));
  const pageIndex = Math.min(page, pageCount - 1);
  const pageSlice = pageIndex === 0 ? reportLinesList.slice(0, PAGE1) : reportLinesList.slice(PAGE1 + (pageIndex - 1) * PAGEN, PAGE1 + pageIndex * PAGEN);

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
    dateLabel,
    meta: `${task.title !== (title || task.title) ? `${task.title} · ` : ''}${dateLabel} · ${ordinal(index)} exécution`,
    total: `${fmt(total)}${u}`,
    totalLabel: grouped ? `SOLDE DE LA SÉANCE ${index}` : 'TOTAL DE LA SÉANCE',
    refLabel: hasRef ? `${isBudget ? 'BUDGET' : 'OBJECTIF'} ${fmt(target)}${u}` : undefined,
    refSub: hasRef ? `${percent} %${isBudget ? (over ? ` · DÉPASSÉ DE ${fmt(-remaining)}` : ` · RESTE ${fmt(remaining)}`) : ` · RESTE ${fmt(Math.max(0, remaining))}`}` : undefined,
    percent,
    facts: hasRef ? facts.slice(1) : facts,
    verdict,
    since,
    counts: countsText,
    lines: reportLinesList,
    linesLabel: showAll ? `TOUTES LES LIGNES · ${everyLine.length}` : `LES LIGNES DE CETTE EXÉCUTION · ${lines.length}`,
    linesTotal: showAll ? fmt(cumul) : fmt(total),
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

  const barColor = over ? p.danger : tight ? p.warning : p.primary;
  const levelColor = level === 'bon' ? p.success : level === 'hors' ? p.danger : p.warning;
  const levelBg = level === 'bon' ? p.successContainer : level === 'hors' ? p.dangerContainer : p.warningContainer;
  const toneOf = (t?: 'ok' | 'wa' | 'ko') => (t === 'ok' ? p.success : t === 'ko' ? p.danger : t === 'wa' ? p.warning : p.text);
  const Seg = () => (
    <View style={st.seg}>
      {([['added', `Ajoutées · ${lines.length}`], ['all', `Toutes · ${everyLine.length}`]] as const).map(([m, label]) => (
        <Press key={m} onPress={() => pickMode(m)} style={[st.segI, (showAll ? 'all' : 'added') === m && st.segOn]}>
          <Text style={[st.segT, (showAll ? 'all' : 'added') === m && { color: p.primaryText }]}>{label}</Text>
        </Press>
      ))}
    </View>
  );
  const LineRow = ({ l, i }: { l: ReportLine; i: number }) => (
    <Press onPress={toLine} style={[st.ln, i > 0 ? st.lnSep : null]}>
      <View style={[st.cr, showAll && !l.added && { backgroundColor: p.surfaceSecondary }]}><Text style={[st.crT, showAll && !l.added && { color: p.textMuted }]}>{l.n}</Text></View>
      <View style={{ flex: 1, maxWidth: '78%', minWidth: 0 }}>
        <Text style={[st.nm, l.name.length > 22 && { fontSize: 14, lineHeight: 18 }, showAll && !l.added && { color: p.textMuted }]} numberOfLines={2}>{l.name}</Text>
        {l.sub || (showAll && l.added) ? <Text style={st.small} numberOfLines={1}>{showAll && l.added ? `● ajoutée${l.sub ? ` · ${l.sub}` : ''}` : l.sub}</Text> : null}
      </View>
      <View style={st.amBox}><Text style={[st.am, showAll && !l.added && { color: p.textMuted }]} numberOfLines={1}>{l.amount}</Text></View>
      <Text style={st.chev}>›</Text>
    </Press>
  );

  return (
    <View style={[st.root, { paddingTop: insets.top }]}>
      <View style={st.bar}>
        <Press accessibilityRole="button" accessibilityLabel="Retour" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/accueil' as never))} style={st.ic}>
          <Ionicons name="chevron-back" size={20} color={p.text} />
        </Press>
        <Press accessibilityRole="link" onPress={() => openLingFiche(task.id)} style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.title} numberOfLines={1}>{grouped ? `Séance ${index}` : title || task.title}</Text>
          <Text style={st.sub} numberOfLines={1}>{pageIndex > 0 ? `Suite · page ${pageIndex + 1}/${pageCount}` : `${title ? `${task.title} · ` : ''}${dateLabel}${hhmm(execution.createdAt) ? ` · ${hhmm(execution.createdAt)}` : ''}`}</Text>
        </Press>
        <Press accessibilityLabel="Partager" onPress={() => setModeOpen(true)} style={st.ic}><Ionicons name="share-outline" size={18} color={p.text} /></Press>
        <Press accessibilityLabel="Plus d’options" onPress={() => setMenuOpen(true)} style={st.ic}><Ionicons name="ellipsis-horizontal" size={18} color={p.text} /></Press>
      </View>

      <ScrollView style={{ flex: 1, minHeight: 0 }} showsVerticalScrollIndicator contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 12 }}>
        {pageIndex === 0 ? (
          <>
            <Press onPress={toDashboard} style={[st.card, st.hero]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.k}>{grouped ? `SOLDE DE LA SÉANCE ${index}` : 'TOTAL DE LA SÉANCE'}</Text>
                <Text style={st.big} numberOfLines={1}>{total < 0 ? '−' : ''}{fmt(Math.abs(total))}<Text style={st.bigSub}>{u}</Text></Text>
                {hasRef ? (
                  <>
                    <View style={st.track}><View style={[st.fill, { width: `${percent}%`, backgroundColor: barColor }]} /></View>
                    <Text style={st.sm}>{isBudget ? 'Budget' : 'Objectif'} {fmt(target)} · {percent} %</Text>
                  </>
                ) : null}
              </View>
              <View style={[st.chip, { backgroundColor: toneBg(status) }]}><Text style={[st.chipT, { color: toneColor(status) }]}>{statusLabel}</Text></View>
            </Press>

            {incomplete ? (
              <View style={[st.card, { borderColor: p.warning, backgroundColor: p.warningContainer }]}>
                <Text style={{ color: p.warning, fontWeight: '800', fontSize: 13 }}>Liste à compléter — elle n’est pas encore retenue dans le cumul de la période.</Text>
              </View>
            ) : null}

            <View style={st.card}>
              {(hasRef && !grouped ? facts.slice(1) : facts).map((f, i) => (
                <Press key={f.label} onPress={isBudget && f.label === 'Budget' ? toRef : toDashboard} style={[st.fact, i > 0 ? st.lnSep : null]}>
                  <Text style={st.factK} numberOfLines={1}>{f.label}</Text>
                  <Text style={[st.factV, { color: toneOf(f.tone) }]} numberOfLines={1}>{f.value}</Text>
                </Press>
              ))}
              {revisions && isBudget ? <Press onPress={toRef}><Text style={st.link}>⇅ {revisions} révision{revisions > 1 ? 's' : ''} du budget ›</Text></Press> : null}
            </View>

            {verdict ? (
              <View style={st.card}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Press onPress={cycleLevel} accessibilityLabel="Changer l’appréciation" style={[st.chip, { backgroundColor: levelBg }]}><Text style={[st.chipT, { color: levelColor }]}>{verdict.label}</Text></Press>
                  <Text style={[st.small, { flex: 1 }]}>{verdict.text}</Text>
                </View>
                {wordOpen ? (
                  <TextInput value={word} onChangeText={setWord} onBlur={() => { saveWord(); setWordOpen(false); }} autoFocus placeholder="Mon mot sur cette séance…" placeholderTextColor={p.textMuted} style={st.word} />
                ) : (
                  <Press onPress={() => setWordOpen(true)}><Text style={st.link}>{execution.appreciationNote?.trim() ? '✎ Modifier mon mot' : '+ Ajouter mon mot'}</Text></Press>
                )}
              </View>
            ) : null}

            <View style={st.k3}>
              <View style={st.kpi}><Text style={st.k}>DERNIER RAPPORT</Text><Text style={st.kv} numberOfLines={1}>{since}</Text></View>
              <View style={st.kpi}><Text style={st.k}>LIGNES</Text><Text style={st.kv} numberOfLines={2}>{countsText}</Text></View>
            </View>

            {quoteErr ? <View style={st.card}><Text style={st.k}>RÉPONSES AU DEVIS</Text><Text style={st.sm}>Impossible de lire les réponses pour le moment. Vérifiez que les règles Firestore (bloc « quotes ») sont déployées.</Text></View> : null}
            {quotes.filter((q) => !q.executionId || q.executionId === execution.id).map((q) => (
              <QuoteResponseCard key={q.token} quote={q} onRenegotiate={() => setModeOpen(true)} />
            ))}
          </>
        ) : null}

        {grouped ? null : <Seg />}

        {grouped && pageIndex === 0 ? (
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

        <View style={st.sec}>
          <Text style={st.h4}>{grouped ? 'Le détail de la séance' : showAll ? `Toutes les lignes · ${everyLine.length}` : lines.length > 1 ? `Les ${lines.length} lignes` : lines.length === 1 ? 'La ligne' : 'Les lignes'}</Text>
          <Text style={st.secR}>{showAll ? fmt(cumul) : fmt(total)}</Text>
        </View>
        <View style={st.box}>
          {reportLinesList.length === 0 ? <Text style={[st.sm, { padding: 14 }]}>Aucune ligne détaillée dans cette exécution.</Text> : null}
          {pageSlice.map((l, i) => <LineRow key={`${l.n}-${i}`} l={l} i={i} />)}
        </View>

        {pageCount > 1 ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {pageIndex > 0 ? <Press onPress={() => setPage(pageIndex - 1)} style={[st.btn, { minHeight: 40 }]}><Text style={st.btnT}>‹ Page {pageIndex}</Text></Press> : null}
            {pageIndex < pageCount - 1 ? <Press onPress={() => setPage(pageIndex + 1)} style={[st.btn, { minHeight: 40 }]}><Text style={[st.btnT, { color: p.primary }]}>Suite · page {pageIndex + 2}/{pageCount} ›</Text></Press> : null}
          </View>
        ) : null}

        {pageIndex === pageCount - 1 && execution.note?.trim() ? (
          <View style={st.card}><Text style={st.k}>OBSERVATION</Text><Text style={st.obs}>{execution.note.trim()}</Text></View>
        ) : null}
        {pageIndex === pageCount - 1 && proof ? <View style={[st.card, { flexDirection: 'row', gap: 8 }]}><Text style={{ color: p.primary, fontWeight: '800' }}>◉</Text><Text style={st.sm}>Preuve jointe</Text></View> : null}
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

      <Modal visible={menuOpen} transparent animationType="slide" onRequestClose={() => setMenuOpen(false)}>
        <Press onPress={() => setMenuOpen(false)} style={st.menuScrim}>
          <View style={[st.menu, { paddingBottom: Math.max(insets.bottom, 14) + 6 }]}>
            {([
              ['image-outline', 'Aperçu de l’image 9:16', () => setPreview(true)],
              ['document-text-outline', 'Papier du rapport', () => setPaperOpen(true)],
              ['time-outline', 'Historique des exécutions', toHistory],
              ['calendar-outline', 'Voir dans le calendrier', toCalendar],
              ['grid-outline', 'Tableau de bord', toDashboard],
            ] as const).map(([icon, label, act]) => (
              <Press key={label} onPress={() => { setMenuOpen(false); act(); }} style={st.menuRow}>
                <Ionicons name={icon} size={20} color={p.primary} /><Text style={st.menuT}>{label}</Text>
              </Press>
            ))}
          </View>
        </Press>
      </Modal>

      <Modal visible={preview} transparent animationType="fade" onRequestClose={() => setPreview(false)}>
        <View style={st.scrim}>
          <View style={st.pub}>
            <View style={st.rowBetween}>
              <View><Text style={st.pubLogo}>LING</Text><Text style={st.pubTag}>RÉUSSIR TOUT SIMPLEMENT</Text></View>
              <Text style={st.pubDate}>{dateLabel}</Text>
            </View>
            <Text style={st.pubTitle} numberOfLines={1}>{title || task.title}</Text>
            <Text style={st.pubTag}>{`${ordinal(index)} exécution · ${since}`.toUpperCase()}</Text>
            <Text style={[st.pubTag, { marginTop: 8 }]}>{reportModel.totalLabel}</Text>
            <Text style={st.pubTot} numberOfLines={1}>{fmt(total)}{u}</Text>
            {hasRef ? <View style={[st.track, { backgroundColor: 'rgba(255,255,255,0.12)' }]}><View style={[st.fill, { width: `${percent}%`, backgroundColor: GOLD }]} /></View> : null}
            {(reportModel.facts ?? []).slice(0, 3).map((f) => (
              <View key={f.label} style={st.pubRow}><Text style={[st.pubName, { color: '#9FB0CF' }]} numberOfLines={1}>{f.label}</Text><Text style={[st.pubAm, { color: f.tone === 'ok' ? '#37D399' : f.tone === 'ko' ? '#FF6B7A' : f.tone === 'wa' ? '#F5B544' : '#fff' }]} numberOfLines={1}>{f.value}</Text></View>
            ))}
            {verdict ? <View style={[st.chip, { backgroundColor: level === 'bon' ? '#37D399' : level === 'hors' ? '#FF6B7A' : '#F5B544', alignSelf: 'flex-start' }]}><Text style={[st.chipT, { color: NAVY }]}>{verdict.label}</Text></View> : null}
            <Text style={st.pubLab}>{(reportModel.linesLabel ?? '').toUpperCase()}</Text>
            {reportLinesList.slice(0, 5).map((l, i) => (
              <View key={`${l.n}-${i}`} style={st.pubRow}>
                <Text style={st.pubName} numberOfLines={1}>{l.n}. {l.name}</Text>
                <Text style={st.pubAm}>{l.amount}</Text>
              </View>
            ))}
            {reportLinesList.length > 5 ? <Text style={st.pubTag}>et {reportLinesList.length - 5} autres…</Text> : null}
            <Text style={[st.pubTag, { textAlign: 'center', marginTop: 10 }]}>RÉUSSIR TOUT SIMPLEMENT</Text>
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
  pub: { backgroundColor: NAVY, borderRadius: 18, padding: 18, gap: 8, borderWidth: 1, borderColor: GOLD, aspectRatio: 9 / 16, maxHeight: '78%', alignSelf: 'center', width: '100%', maxWidth: 340 },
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
  seg: { flexDirection: 'row', backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, borderRadius: 12, padding: 3 },
  segI: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 9, paddingVertical: 8 },
  segOn: { backgroundColor: p.primary },
  segT: { color: p.textMuted, fontSize: 13, fontWeight: '800' },
  fact: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, paddingVertical: 8 },
  factK: { color: p.textMuted, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  factV: { fontSize: 14.5, fontWeight: '800', flexShrink: 1, textAlign: 'right' },
  word: { color: p.text, borderColor: p.border, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, fontWeight: '600', marginTop: 6 },
  menuScrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  menu: { backgroundColor: p.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 14, gap: 2 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 6 },
  menuT: { color: p.text, fontSize: 15.5, fontWeight: '700' },
  pubRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  pubName: { color: '#fff', fontSize: 13, fontWeight: '600', flex: 1 },
  pubAm: { color: '#fff', fontSize: 13, fontWeight: '800' },
});
