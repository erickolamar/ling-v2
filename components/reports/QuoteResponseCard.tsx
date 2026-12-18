import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Press } from '@/components/kit/Press';
import { markQuoteConverted } from '@/services/quotesService';
import { saveTask } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { todayKey } from '@/utils/date';
import { executionRoute } from '@/utils/executionNavigation';
import { diffQuote, QUOTE_STATUS_LABEL, type Quote } from '@/utils/quote';
import { createEmptyTaskForm } from '@/utils/types';

const fmt = (v: number) => Math.round(v).toLocaleString('fr-FR').replace(/\s/g, '.');

/**
 * La réponse à un devis, dans les rapports (maquette V4, écran 4) : ce qui a changé, le détail, le mot du client.
 * « Exécuter » transforme la liste validée en liste de pointage (Calcul pointage).
 */
export function QuoteResponseCard({ quote, onRenegotiate }: { quote: Quote; onRenegotiate: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const { changes, before, after } = diffQuote(quote, quote.response);
  const tone = quote.status === 'validated' ? p.success : quote.status === 'refused' ? p.danger : quote.status === 'modified' ? p.warning : p.textMuted;
  const modified = changes.filter((c) => c.state !== 'same');
  const sentence = quote.status === 'sent'
    ? `En attente de la réponse de ${quote.recipientName || 'votre destinataire'}.`
    : quote.status === 'refused'
      ? `${quote.recipientName || 'Le destinataire'} a refusé.`
      : modified.length
        ? `${quote.recipientName || 'Le destinataire'} a ${modified.map((c) => (c.state === 'removed' ? `retiré ${c.name.toLowerCase()}` : `ramené ${c.name.toLowerCase()} de ${c.from} à ${c.to}`)).join(' et ')}. Nouveau total ${fmt(after)}, soit ${fmt(Math.abs(before - after))} de ${after <= before ? 'moins' : 'plus'}.`
        : `${quote.recipientName || 'Le destinataire'} a validé sans changement.`;

  async function execute() {
    if (!quote.response && quote.status === 'sent') return;
    setBusy(true);
    try {
      const kept = changes.filter((c) => c.state !== 'removed');
      const clean = (v: string) => v.replace(/[,:=]/g, ' ').replace(/\s+/g, ' ').trim();
      const form = {
        ...createEmptyTaskForm(),
        title: `${quote.title} · ${quote.kind === 'besoin' ? 'liste' : 'devis'} ${quote.number}`,
        description: `Issu du ${quote.kind === 'besoin' ? 'besoin' : 'devis'} ${quote.number}, validé par ${quote.recipientName || 'le destinataire'}.`,
        trackingType: 'pointage_calculation' as const,
        listItems: kept.map((c) => `${clean(c.name)}: ${Math.round(c.after)}`).join(', '),
        pointageTarget: String(Math.round(after)),
        pointageAllowPartial: true,
        valueUnit: quote.currency,
        startDate: todayKey(),
        endDate: quote.expiresAt && quote.expiresAt > todayKey() ? quote.expiresAt : todayKey(),
      };
      const task = await saveTask(form);
      await markQuoteConverted(quote.token).catch(() => undefined);
      router.push(executionRoute(task, { openExecution: true }) as never);
    } catch (e) {
      Alert.alert('Transformation impossible', e instanceof Error ? e.message : 'Réessayez.');
    } finally { setBusy(false); }
  }

  const canExecute = (quote.status === 'validated' || quote.status === 'modified') && !quote.converted;
  return (
    <View style={{ gap: 10 }}>
      <View style={[st.card, { borderColor: tone }]}>
        <View style={st.between}>
          <View style={{ flex: 1 }}>
            <Text style={st.k}>{quote.kind === 'besoin' ? 'LISTE DE BESOIN' : 'DEVIS'} {quote.number}</Text>
            <Text style={st.big}>{quote.kind === 'besoin' ? `${changes.filter((c) => c.state !== 'removed').length} lignes` : fmt(after)}{quote.kind === 'besoin' ? '' : <Text style={st.small}> {quote.currency}</Text>}</Text>
            <Text style={st.mu}>{quote.status === 'sent' ? `Envoyé à ${quote.recipientName || 'un destinataire'}` : `${quote.status === 'validated' ? 'Validé' : quote.status === 'modified' ? 'Validé avec modifications' : 'Refusé'}${quote.response ? ` · ${new Date(quote.response.respondedAt).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}`}</Text>
          </View>
          <View style={[st.chip, { borderColor: tone }]}><Text style={[st.chipT, { color: tone }]}>{QUOTE_STATUS_LABEL[quote.status]}</Text></View>
        </View>
      </View>
      <View style={st.card}><Text style={st.k}>CE QUI A CHANGÉ</Text><Text style={st.text}>{sentence}</Text></View>
      {quote.status !== 'sent' ? (
        <View style={st.box}>
          {changes.map((c, i) => (
            <View key={c.id} style={[st.row, i > 0 && st.sep]}>
              <Text style={{ color: c.state === 'same' ? p.success : c.state === 'qty' ? p.warning : p.danger, fontWeight: '800', width: 18 }}>{c.state === 'same' ? '✓' : c.state === 'qty' ? '!' : '✕'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={st.name} numberOfLines={2}>{c.name}</Text>
                <Text style={[st.mu, c.state !== 'same' && { color: p.warning }]}>{c.state === 'same' ? 'inchangé' : c.state === 'removed' ? 'retiré par le client' : `${c.from} → ${c.to} · ${c.after - c.before < 0 ? '−' : '+'}${fmt(Math.abs(c.after - c.before))}`}</Text>
              </View>
              <Text style={[st.amount, c.state === 'removed' && { textDecorationLine: 'line-through', color: p.textMuted }]}>{fmt(c.state === 'removed' ? c.before : c.after)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {quote.response?.comment ? <View style={st.card}><Text style={st.k}>LE MOT DU CLIENT</Text><Text style={st.text}>« {quote.response.comment} »</Text></View> : null}
      <View style={st.between}>
        <Press onPress={onRenegotiate} style={st.btn}><Text style={st.btnT}>Renégocier</Text></Press>
        {canExecute ? <Press disabled={busy} onPress={execute} style={[st.btn, st.pr]}><Text style={[st.btnT, { color: p.primaryText }]}>{busy ? '…' : '▶ Exécuter'}</Text></Press> : quote.converted ? <View style={st.btn}><Text style={st.mu}>Déjà exécuté</Text></View> : null}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, borderRadius: 16, padding: 14, gap: 4 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'space-between' },
  k: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  big: { color: p.text, fontSize: 30, fontWeight: '800' },
  small: { color: p.textMuted, fontSize: 13, fontWeight: '700' },
  mu: { color: p.textMuted, fontSize: 12.5, fontWeight: '600' },
  text: { color: p.text, fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipT: { fontSize: 11.5, fontWeight: '800' },
  box: { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, minHeight: 60 },
  sep: { borderTopWidth: 1, borderTopColor: p.border },
  name: { color: p.text, fontSize: 15, fontWeight: '800' },
  amount: { color: p.text, fontSize: 15, fontWeight: '800', minWidth: '20%', textAlign: 'right' },
  btn: { flex: 1, minHeight: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: p.surface, borderColor: p.border, borderWidth: 1 },
  pr: { backgroundColor: p.primary, borderColor: p.primary },
  btnT: { color: p.text, fontWeight: '800', fontSize: 14 },
});
