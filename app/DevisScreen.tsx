import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Press } from '@/components/kit/Press';
import { getQuote, respondToQuote } from '@/services/quotesService';
import { diffQuote, QUOTE_STATUS_LABEL, quoteTotal, type Quote, type QuoteLine } from '@/utils/quote';

/**
 * La page du destinataire (maquette V4, écran 3) : ouverte par le lien, sans compte Ling.
 * Il change les quantités, laisse un mot, puis valide, modifie ou refuse.
 * Palette claire fixe : la page doit se lire partout, quelle que soit la préférence de l'émetteur.
 */
const fmt = (v: number) => Math.round(v).toLocaleString('fr-FR').replace(/\s/g, '.');
const C = { bg: '#F6F2E8', card: '#FFFFFF', line: '#E3DCCB', text: '#0A1530', mu: '#6F7A90', gold: '#DFA23C', ok: '#1E9E6A', no: '#C0392B', navy: '#0A1530' };

export default function DevisScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useLocalSearchParams<{ t?: string }>();
  const token = Array.isArray(t) ? t[0] : t;
  const [quote, setQuote] = useState<Quote | null | undefined>(undefined);
  const [lines, setLines] = useState<QuoteLine[]>([]);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [draftQty, setDraftQty] = useState('1');

  useEffect(() => {
    if (!token) { setQuote(null); return; }
    getQuote(token).then((q) => { setQuote(q ?? null); setLines(q?.response?.lines ?? q?.lines ?? []); }).catch(() => setQuote(null));
  }, [token]);

  if (quote === undefined) return <View style={[st.root, st.center]}><ActivityIndicator color={C.gold} /></View>;
  if (!quote) return <View style={[st.root, st.center]}><Text style={st.title}>Lien introuvable</Text><Text style={st.mu}>Ce lien n’existe pas ou n’est plus valable.</Text></View>;

  const besoin = quote.kind === 'besoin';
  const expired = quote.expiresAt && quote.expiresAt < new Date().toISOString().slice(0, 10);
  const closed = quote.status !== 'sent' || !!expired;
  const changed = lines.some((l) => quote.lines.find((x) => x.id === l.id)?.quantity !== l.quantity);
  const total = quoteTotal(lines);

  const setQty = (id: string, q: number) => setLines((cur) => cur.map((l) => (l.id === id ? { ...l, quantity: Math.max(0, q) } : l)));
  async function answer(decision: 'validate' | 'modify' | 'refuse') {
    if (!token || !quote) return;
    setBusy(true);
    try {
      await respondToQuote(token, { decision, lines: decision === 'refuse' ? quote.lines : lines, comment: comment.trim(), respondedAt: new Date().toISOString() });
      setDone(decision === 'validate' ? 'Merci, c’est validé.' : decision === 'modify' ? 'Merci, vos modifications ont été envoyées.' : 'Votre refus a été transmis.');
    } catch { setDone('Réponse impossible pour le moment. Réessayez plus tard.'); }
    finally { setBusy(false); }
  }

  return (
    <View style={st.root}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[st.top, { paddingTop: 14 + insets.top }]}><View><Text style={st.brand}>LING</Text><Text style={st.sub}>{besoin ? 'LISTE DE BESOIN À VALIDER' : 'DEVIS À VALIDER'}</Text></View></View>
      <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={{ padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center', paddingBottom: 140 }}>
        <View style={st.card}>
          <Text style={st.k}>{besoin ? 'LISTE' : 'DEVIS'} N° {quote.number} · VALABLE {quote.validityDays} JOURS</Text>
          <Text style={st.big}>{fmt(total)} {quote.currency}</Text>
          <Text style={st.mu}>De la part de {quote.issuerName || quote.title} · {quote.issuedAt}</Text>
          {quote.recipientName ? <Text style={st.mu}>Pour {quote.recipientName}</Text> : null}
        </View>

        {closed ? (
          <View style={[st.card, { borderColor: C.gold }]}>
            <Text style={st.k}>{expired && quote.status === 'sent' ? 'DEVIS EXPIRÉ' : 'DÉJÀ TRAITÉ'}</Text>
            <Text style={st.text}>{expired && quote.status === 'sent' ? 'La date de validité est dépassée.' : `Réponse enregistrée : ${QUOTE_STATUS_LABEL[quote.status]}.`}</Text>
          </View>
        ) : null}

        <View style={st.card}>
          <Text style={[st.k, { marginBottom: 4 }]}>LES {lines.length} LIGNES{closed ? '' : ' · TOUCHEZ UNE LIGNE POUR LA VOIR OU LA MODIFIER'}</Text>
          {lines.map((l) => {
            const was = quote.lines.find((x) => x.id === l.id)?.quantity;
            const edited = was !== undefined && was !== l.quantity;
            return (
              <Press key={l.id} onPress={() => { setOpenId(l.id); setDraftQty(String(l.quantity)); }} style={st.row}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[st.name, l.quantity === 0 && { textDecorationLine: 'line-through', color: C.mu }]} numberOfLines={2}>{l.name}</Text>
                  <Text style={st.mu} numberOfLines={1}>{l.quantity !== 1 || edited ? `${l.quantity} × ` : ''}{l.unitPrice > 0 ? `${fmt(l.unitPrice)} l’unité` : ''}{edited ? ` · ● modifiée (avant : ${was})` : ''}</Text>
                </View>
                {l.unitPrice > 0 ? <Text style={[st.amount, l.quantity === 0 && { textDecorationLine: 'line-through', color: C.mu }]}>{fmt(l.quantity * l.unitPrice)}</Text> : null}
                <Text style={{ color: C.mu, fontSize: 18 }}>›</Text>
              </Press>
            );
          })}
        </View>

        {!closed ? (
          <View style={st.card}>
            <Text style={st.k}>UN MOT POUR L’ÉMETTEUR</Text>
            <TextInput value={comment} onChangeText={setComment} placeholder="Facultatif…" placeholderTextColor={C.mu} multiline style={st.input} />
          </View>
        ) : null}
        <View style={[st.card, { backgroundColor: '#FBECD5', borderColor: C.gold }]}>
          <Text style={st.k}>CE LIEN</Text>
          <Text style={st.text}>Ne montre que ce {besoin ? 'document' : 'devis'}. Il n’ouvre pas la Ling et expire avec la validité.</Text>
        </View>
      </ScrollView>

      <Modal visible={openId !== null} transparent animationType="slide" onRequestClose={() => setOpenId(null)}>
        <Press onPress={() => setOpenId(null)} style={st.scrim}>
          {(() => {
            const cur = lines.find((l) => l.id === openId);
            if (!cur) return <View />;
            const q = Math.max(0, Math.round(Number(draftQty.replace(',', '.')) * 100) / 100 || 0);
            return (
              <Press onPress={() => undefined} style={st.sheet}>
                <Text style={st.k}>LA LIGNE</Text>
                <Text style={st.title}>{cur.name}</Text>
                {cur.unitPrice > 0 ? <Text style={st.mu}>{fmt(cur.unitPrice)} l’unité</Text> : null}
                <Text style={[st.k, { marginTop: 10 }]}>QUANTITÉ</Text>
                <TextInput value={draftQty} onChangeText={setDraftQty} editable={!closed} keyboardType="decimal-pad" selectTextOnFocus style={st.qInput} />
                {cur.unitPrice > 0 ? <Text style={st.big}>{fmt(q * cur.unitPrice)} {quote.currency}</Text> : null}
                {closed ? (
                  <Press onPress={() => setOpenId(null)} style={[st.btn, { marginTop: 10 }]}><Text style={st.btnT}>Fermer</Text></Press>
                ) : (
                  <>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                      <Press onPress={() => { setQty(cur.id, 0); setOpenId(null); }} style={[st.btn, { borderColor: C.no }]}><Text style={[st.btnT, { color: C.no }]}>Retirer</Text></Press>
                      <Press onPress={() => { setQty(cur.id, q); setOpenId(null); }} style={[st.btn, { backgroundColor: C.navy, borderColor: C.navy }]}><Text style={[st.btnT, { color: '#fff' }]}>Enregistrer</Text></Press>
                    </View>
                    <Press onPress={() => setOpenId(null)}><Text style={[st.mu, { textAlign: 'center', marginTop: 10 }]}>Annuler</Text></Press>
                  </>
                )}
              </Press>
            );
          })()}
        </Press>
      </Modal>

      {done ? (
        <View style={st.doneBox}><Text style={st.doneT}>{done}</Text></View>
      ) : !closed ? (
        <View style={st.foot}>
          <Press disabled={busy} onPress={() => answer('refuse')} style={[st.btn, { borderColor: C.no }]}><Text style={[st.btnT, { color: C.no }]}>Refuser</Text></Press>
          <Press disabled={busy || !changed} onPress={() => answer('modify')} style={[st.btn, !changed && { opacity: 0.4 }]}><Text style={st.btnT}>Modifier</Text></Press>
          <Press disabled={busy || changed} onPress={() => answer('validate')} style={[st.btn, { backgroundColor: C.ok, borderColor: C.ok }, changed && { opacity: 0.4 }]}><Text style={[st.btnT, { color: '#fff' }]}>Valider</Text></Press>
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: 6, padding: 24 },
  top: { backgroundColor: C.navy, paddingHorizontal: 18, paddingVertical: 14 },
  brand: { color: C.gold, fontSize: 20, fontWeight: '800', letterSpacing: 2 },
  sub: { color: '#9AA7C0', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  card: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 14, padding: 14, gap: 3 },
  k: { color: C.mu, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  big: { color: C.text, fontSize: 30, fontWeight: '800' },
  title: { color: C.text, fontSize: 20, fontWeight: '800' },
  mu: { color: C.mu, fontSize: 12.5, fontWeight: '600' },
  text: { color: C.text, fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.line },
  name: { color: C.text, fontSize: 15, fontWeight: '800' },
  qty: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  scrim: { flex: 1, backgroundColor: 'rgba(10,21,48,0.55)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, gap: 4, paddingBottom: 28 },
  qInput: { color: C.text, fontSize: 28, fontWeight: '800', borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: C.bg },
  qb: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  qbT: { color: C.text, fontSize: 18, fontWeight: '800' },
  qv: { minWidth: 22, textAlign: 'center', color: C.text, fontSize: 16, fontWeight: '800' },
  amount: { minWidth: 62, textAlign: 'right', color: C.text, fontSize: 15, fontWeight: '800' },
  input: { color: C.text, minHeight: 56, fontSize: 15, fontWeight: '600', padding: 0 },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 8, padding: 14, backgroundColor: C.card, borderTopColor: C.line, borderTopWidth: 1 },
  btn: { flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card },
  btnT: { color: C.text, fontSize: 15, fontWeight: '800' },
  doneBox: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20, backgroundColor: C.navy },
  doneT: { color: '#fff', fontSize: 16, fontWeight: '800', textAlign: 'center' },
});
