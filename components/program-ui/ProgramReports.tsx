import { StyleSheet, Text, View } from 'react-native';

import { activePalette as p } from '@/utils/activePalette';
import { numericDate } from '@/components/program-ui/programUtils';
import type { finalReport, historyRows, interReport, sessionReport } from '@/utils/programReports';

import { cardLook } from '@/components/kit/elevation';
/** Vues des rapports du Programme : séance, inter-séance, historique, rapport final. */
const fr = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(n);

function Hero({ eyebrow, big, hint }: { eyebrow: string; big: string; hint?: string }) {
  return <View style={s.hero}>
    <Text style={s.heroEyebrow}>{eyebrow}</Text>
    <Text style={s.heroBig}>{big}</Text>
    {hint ? <Text style={s.heroHint}>{hint}</Text> : null}
  </View>;
}

function Note({ title, text }: { title: string; text: string }) {
  return text ? <View style={s.note}><Text style={s.noteTitle}>{title}</Text><Text style={s.noteText}>{text}</Text></View> : null;
}

function Table({ head, rows, total }: { head: string[]; rows: string[][]; total?: string[] }) {
  const cell = (value: string, index: number, last: boolean, bold = false) => <Text key={index} numberOfLines={2}
    style={[s.td, index === 0 ? s.tdFirst : s.tdValue, bold && s.bold, last && index > 0 && s.tdRight]}>{value}</Text>;
  return <View style={s.table}>
    <View style={[s.tr, s.trHead]}>{head.map((h, i) => <Text key={i} style={[s.th, i === 0 ? s.tdFirst : s.tdValue, i === head.length - 1 && i > 0 && s.tdRight]}>{h}</Text>)}</View>
    {rows.map((row, r) => <View key={r} style={[s.tr, r < rows.length - 1 || total ? s.trLine : undefined]}>{row.map((v, i) => cell(v, i, i === row.length - 1))}</View>)}
    {total ? <View style={[s.tr, s.trTotal]}>{total.map((v, i) => cell(v, i, i === total.length - 1, true))}</View> : null}
  </View>;
}

export function SessionReportView({ report, title }: { report: ReturnType<typeof sessionReport>; title: string }) {
  return <View style={s.stack}>
    <Hero eyebrow={`${title} réalisée`} big={`+1 | ${report.cumulDone}/${report.total}`} hint={`Valeur ajoutée : ${fr(report.added)} % du programme · Cumul : ${report.cumulPercent} %`} />
    {report.rows.length ? <Table head={['INDICATEUR', 'RÉSULTAT']} rows={report.rows.map((r) => [r.label, r.value])} /> : null}
    <Note title="APPRÉCIATION" text={report.appreciation} />
    <Note title="COMMENTAIRE" text={report.comment} />
    {report.next ? <Text style={s.next}>Prochaine étape : {report.next}</Text> : null}
  </View>;
}

export function InterReportView({ report }: { report: ReturnType<typeof interReport> }) {
  return <View style={s.stack}>
    <Hero eyebrow={report.title} big={report.performance == null ? '—' : `${fr(report.performance)} %`} hint="Performance globale des engagements entre les séances" />
    {report.rows.length ? <Table head={['OBJECTIF', 'RÉALISÉ', 'PERF.']} rows={report.rows.map((r) => [r.label, r.value, r.perf])} /> : <Text style={s.empty}>Aucune activité définie entre ces séances.</Text>}
    <Note title="TRAVAUX RÉALISÉS" text={report.done} />
    <Note title="APPRÉCIATION" text={report.remaining} />
    {report.nextLabel ? <Text style={s.next}>Prochaine séance : {report.nextLabel}</Text> : null}
  </View>;
}

export function HistoryTable({ history }: { history: ReturnType<typeof historyRows> }) {
  if (!history.rows.length) return <Text style={s.empty}>Aucune séance terminée pour l’instant.</Text>;
  return <Table head={['S', 'DATE', 'DÉBUT', 'FIN', 'DURÉE', 'RETARD']}
    rows={history.rows.map((r) => [String(r.n), numericDate(r.date).slice(0, 5), r.start, r.end, String(r.minutes), String(r.delay)])}
    total={['Total', '', '', '', String(history.minutes), String(history.delay)]} />;
}

export function InterTable({ rows }: { rows: { label: string; count: string; perf: string }[] }) {
  if (!rows.length) return <Text style={s.empty}>Aucun engagement d’inter-séance défini.</Text>;
  return <Table head={['ENTRE', 'ACTIVITÉS', 'PERF.']} rows={rows.map((r) => [r.label, r.count, r.perf])} />;
}

export function FinalReportView({ report, name }: { report: ReturnType<typeof finalReport>; name: string }) {
  return <View style={s.stack}>
    <Hero eyebrow={name} big={`${report.percent} %`} hint={`${report.done} séance${report.done > 1 ? 's' : ''} sur ${report.total} réalisée${report.done > 1 ? 's' : ''}`} />
    {report.rows.length ? <Table head={['OBJECTIF', 'RÉSULTAT']} rows={report.rows.map((r) => [r.label, r.value])} /> : null}
    <Note title="POINTS FORTS" text={report.strong.length ? `Respectés : ${report.strong.join(', ')}.` : ''} />
    <Note title="AXES D’AMÉLIORATION" text={report.weak.length ? `À renforcer : ${report.weak.join(', ')}.` : ''} />
    <Text style={s.next}>L’achèvement du programme ne signifie pas que tous les objectifs sont atteints.</Text>
  </View>;
}

const s = StyleSheet.create({
  stack: { gap: 10 },
  hero: { backgroundColor: p.primaryContainer, borderColor: p.primary, borderRadius: 16, borderWidth: 1, gap: 2, padding: 14 },
  heroEyebrow: { color: p.primary, fontSize: 12, fontWeight: '800' },
  heroBig: { color: p.primary, fontSize: 34, fontWeight: '800' },
  heroHint: { color: p.textSecondary, fontSize: 12 },
  table: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, overflow: 'hidden', ...cardLook(1) },
  tr: { alignItems: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 10, paddingVertical: 9 },
  trHead: { borderBottomColor: p.border, borderBottomWidth: 1, paddingVertical: 7 },
  trLine: { borderBottomColor: p.border, borderBottomWidth: StyleSheet.hairlineWidth },
  trTotal: { backgroundColor: p.primaryContainer },
  th: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  td: { color: p.text, fontSize: 12.5 },
  tdFirst: { flex: 1.4, minWidth: 0 },
  tdValue: { flex: 1, minWidth: 0 },
  tdRight: { textAlign: 'right' },
  bold: { fontWeight: '800' },
  note: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, gap: 2, padding: 11 },
  noteTitle: { color: p.primary, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8 },
  noteText: { color: p.text, fontSize: 13, lineHeight: 18 },
  next: { color: p.textSecondary, fontSize: 12.5 },
  empty: { color: p.textSecondary, fontSize: 13.5, paddingVertical: 6 },
});
