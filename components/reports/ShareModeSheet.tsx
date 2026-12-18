import { createElement, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Press } from '@/components/kit/Press';
import { createQuote, subscribeOwnerQuoteNumbers } from '@/services/quotesService';
import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import { remember, remembered } from '@/utils/lingMemory';
import { buildQuoteHtml, currentPaper, shareQuote } from '@/utils/listReportPaper';
import { newQuoteToken, nextQuoteNumber, type Quote, type QuoteKind, type QuoteLine } from '@/utils/quote';

type Mode = 'rapport' | QuoteKind;

/** « Envoyer en » : Rapport, Devis ou Liste de besoin. Le devis ajoute numéro, validité, TVA, destinataire — et son lien. */
export function ShareModeSheet({ visible, onClose, taskId, executionId, title, currency, lines, onShareReport, issuedOn }: {
  visible: boolean; onClose: () => void; taskId: string; executionId: string; title: string; currency: string;
  lines: { id: string; name: string; quantity: number; unitPrice: number }[]; onShareReport: () => void; issuedOn: string;
}) {
  const [mode, setMode] = useState<Mode>('rapport');
  const [numbers, setNumbers] = useState<string[]>([]);
  const [validity, setValidity] = useState(remembered('quoteValidityDays'));
  const [vat, setVat] = useState(remembered('quoteVatPercent'));
  const [name, setName] = useState(remembered('lastRecipientName'));
  const [contact, setContact] = useState(remembered('lastRecipientContact'));
  const [form, setForm] = useState<'pdf+lien' | 'pdf' | 'lien'>('pdf+lien');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('');
  const [link, setLink] = useState('');

  useEffect(() => {
    if (!visible) return undefined;
    try { return subscribeOwnerQuoteNumbers(setNumbers); } catch { return undefined; }
  }, [visible]);

  const number = useMemo(() => nextQuoteNumber(numbers), [numbers]);
  const quoteLines: QuoteLine[] = lines.map((l) => ({ id: l.id, name: l.name, quantity: l.quantity, unitPrice: l.unitPrice }));
  const total = quoteLines.reduce((n, l) => n + l.quantity * l.unitPrice, 0);
  const fmt = (v: number) => Math.round(v).toLocaleString('fr-FR').replace(/\s/g, '.');
  const origin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'https://ling-eta.vercel.app';

  const draft = (token: string): Quote => ({
    token, ownerId: '', taskId, executionId: '', kind: mode === 'besoin' ? 'besoin' : 'devis', number, title, currency,
    issuedAt: formatHumanDate(issuedOn), validityDays: validity, expiresAt: new Date(Date.now() + validity * 86400000).toISOString().slice(0, 10),
    vatPercent: vat, recipientName: name.trim(), recipientContact: contact.trim(), issuerName: currentPaper(taskId).name,
    conditions: 'Règlement à la livraison. Les prix peuvent changer après la date de validité. Toute modification des quantités donne lieu à un nouveau total.',
    lines: quoteLines, status: 'sent',
  });

  async function preview_() {
    const html = buildQuoteHtml(draft('apercu'), currentPaper(taskId));
    if (Platform.OS === 'web') { setPreview(html); return; }
    const Print = await import('expo-print');
    await Print.printAsync({ html });
  }

  async function send() {
    if (mode === 'rapport') { onClose(); onShareReport(); return; }
    setBusy(true);
    try {
      const token = newQuoteToken(number);
      const quote = { ...draft(token), executionId };
      const url = `${origin}/DevisScreen?t=${token}`;
      const saved = await createQuote({ ...quote });
      remember('quoteValidityDays', validity); remember('quoteVatPercent', vat);
      remember('lastRecipientName', name.trim()); remember('lastRecipientContact', contact.trim());
      setLink(url);
      await shareQuote(saved, currentPaper(taskId), form, url);
      Alert.alert(mode === 'besoin' ? 'Liste de besoin envoyée' : 'Devis envoyé', `Lien de validation : ${url}`);
      onClose();
    } catch (e) {
      Alert.alert('Envoi impossible', e instanceof Error ? e.message : 'Réessayez.');
    } finally { setBusy(false); }
  }

  const Ch = ({ label, hint, on, onPress }: { label: string; hint: string; on?: boolean; onPress: () => void }) => (
    <Press onPress={onPress} style={[st.ch, on && st.chOn]}>
      <Text style={[st.chB, on && { color: p.primary }]} numberOfLines={1}>{label}</Text>
      <Text style={st.chS} numberOfLines={1}>{hint}</Text>
    </Press>
  );
  const cycle = <T,>(list: T[], v: T, set: (x: T) => void) => set(list[(list.indexOf(v) + 1) % list.length] ?? list[0]);
  const isQuote = mode !== 'rapport';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={st.scrim}>
        <Press style={{ flex: 1 }} onPress={onClose} />
        <View style={st.sheet}>
          <View style={st.grab} />
          <Text style={st.h}>Partager cette saisie</Text>
          <Text style={st.sm}>{fmt(total)} {currency} · {lines.length} ligne{lines.length > 1 ? 's' : ''} · {title}</Text>
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 6 }}>
            <Text style={st.t}>ENVOYER EN</Text>
            <View style={st.grid}>
              <Ch label="Rapport" hint="ce qui est fait" on={mode === 'rapport'} onPress={() => setMode('rapport')} />
              <Ch label="Devis" hint="à valider" on={mode === 'devis'} onPress={() => setMode('devis')} />
              <Ch label="Liste de besoin" hint="sans prix" on={mode === 'besoin'} onPress={() => setMode('besoin')} />
            </View>
            {isQuote ? (
              <>
                <Text style={st.t}>{mode === 'besoin' ? 'LA LISTE' : 'LE DEVIS'}</Text>
                <View style={st.grid}>
                  <Ch label={`N° ${number}`} hint="auto" on onPress={() => undefined} />
                  <Ch label="Validité" hint={`${validity} jours ✎`} onPress={() => cycle([7, 15, 30, 60], validity, setValidity)} />
                  <Ch label="TVA" hint={vat ? `${vat} % ✎` : 'aucune ✎'} onPress={() => cycle([0, 19.25], vat, setVat)} />
                </View>
                <Text style={st.t}>LE DESTINATAIRE</Text>
                <TextInput value={name} onChangeText={setName} placeholder="Nom du destinataire" placeholderTextColor={p.textMuted} style={st.input} />
                <TextInput value={contact} onChangeText={setContact} placeholder="Téléphone ou e-mail (facultatif)" placeholderTextColor={p.textMuted} style={st.input} />
                <Text style={st.t}>LA FORME</Text>
                <View style={st.grid}>
                  <Ch label="PDF + lien" hint="recommandé" on={form === 'pdf+lien'} onPress={() => setForm('pdf+lien')} />
                  <Ch label="PDF seul" hint="pièce jointe" on={form === 'pdf'} onPress={() => setForm('pdf')} />
                  <Ch label="Lien seul" hint="à valider" on={form === 'lien'} onPress={() => setForm('lien')} />
                </View>
                <View style={st.card}>
                  <Text style={st.t}>LE LIEN DE VALIDATION</Text>
                  <Text style={st.link}>{link || `${origin.replace(/^https?:\/\//, '')}/DevisScreen?t=…`}</Text>
                  <Text style={st.sm}>Ne donne accès qu’à ce devis, pas à la Ling. Expire avec la validité.</Text>
                </View>
              </>
            ) : null}
          </ScrollView>
          <View style={st.btns}>
            {isQuote ? <Press onPress={preview_} style={st.btn}><Text style={st.btnT}>Aperçu</Text></Press> : <Press onPress={onClose} style={st.btn}><Text style={st.btnT}>Annuler</Text></Press>}
            <Press disabled={busy || (isQuote && !lines.length)} onPress={send} style={[st.btn, st.pr]}>
              {busy ? <ActivityIndicator color={p.primaryText} /> : <Text style={[st.btnT, { color: p.primaryText }]}>{mode === 'rapport' ? '↗ Partager le rapport' : mode === 'besoin' ? '✉ Envoyer la liste' : '✉ Envoyer le devis'}</Text>}
            </Press>
          </View>
        </View>
      </View>
      <Modal visible={!!preview} animationType="fade" onRequestClose={() => setPreview('')}>
        <View style={{ flex: 1, backgroundColor: '#fff' }}>
          <Press onPress={() => setPreview('')} style={{ margin: 10, minHeight: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: p.surface }}><Text style={st.btnT}>‹ Fermer l’aperçu</Text></Press>
          {Platform.OS === 'web' ? createElement('iframe', { srcDoc: preview, style: { flex: 1, border: 0, width: '100%' } }) : null}
        </View>
      </Modal>
    </Modal>
  );
}

const st = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 24, gap: 6 },
  grab: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: p.border, marginBottom: 6 },
  h: { color: p.text, fontSize: 18, fontWeight: '800' },
  sm: { color: p.textMuted, fontSize: 12.5, fontWeight: '600' },
  t: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7, marginTop: 8 },
  grid: { flexDirection: 'row', gap: 8 },
  ch: { flex: 1, borderRadius: 12, borderWidth: 1, borderColor: p.border, backgroundColor: p.surfaceSecondary, padding: 9, minWidth: 0 },
  chOn: { borderColor: p.primary, backgroundColor: p.primaryContainer },
  chB: { color: p.text, fontSize: 13.5, fontWeight: '800' },
  chS: { color: p.textMuted, fontSize: 11, fontWeight: '600' },
  input: { color: p.text, borderColor: p.border, borderWidth: 1, borderRadius: 10, padding: 10, fontSize: 16, fontWeight: '700' },
  card: { borderRadius: 12, borderWidth: 1, borderColor: p.border, padding: 10, gap: 3, marginTop: 4 },
  link: { color: p.primary, fontWeight: '800', fontSize: 13 },
  btns: { flexDirection: 'row', gap: 8, marginTop: 8 },
  btn: { flex: 1, minHeight: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: p.border, backgroundColor: p.surfaceSecondary, paddingHorizontal: 6 },
  pr: { backgroundColor: p.primary, borderColor: p.primary },
  btnT: { color: p.text, fontWeight: '800', fontSize: 13.5, textAlign: 'center' },
});
