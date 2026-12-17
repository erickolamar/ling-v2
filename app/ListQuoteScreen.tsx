import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Print from 'expo-print';

import { subscribeExecutionsForTask, subscribeTaskById } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { formatCashierAmount } from '@/utils/cashier';
import { todayKey } from '@/utils/date';
import type { Execution, Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
const IDENTITY_KEY = '@ling/quote-identity-v1';

type Identity = {
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  clientName: string;
  clientAddress: string;
  clientPhone: string;
  conditions: string;
};

const EMPTY_IDENTITY: Identity = {
  companyName: 'Ling',
  companyAddress: '',
  companyPhone: '',
  companyEmail: '',
  clientName: '',
  clientAddress: '',
  clientPhone: '',
  conditions: 'Devis valable 30 jours.',
};

type Line = {
  id: string;
  date: string;
  product: string;
  quantity: number;
  unitPrice: number;
  total: number;
  currency: string;
  executionId: string;
};

const money = (value: number, currency = 'FCFA') =>
  `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(value)} ${currency}`;

export default function ListQuoteScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [identity, setIdentity] = useState<Identity>(EMPTY_IDENTITY);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [quoteNumber, setQuoteNumber] = useState(`DEV-${todayKey().replaceAll('-', '')}`);
  const [quoteDate, setQuoteDate] = useState(todayKey());
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(IDENTITY_KEY)
      .then((raw) => { if (raw) setIdentity({ ...EMPTY_IDENTITY, ...JSON.parse(raw) }); })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!taskId) return undefined;
    const stopTask = subscribeTaskById(taskId, (next) => {
      setTask(next ?? null);
      setLoading(false);
    });
    const stopExecutions = subscribeExecutionsForTask(taskId, setExecutions);
    return () => { stopTask(); stopExecutions(); };
  }, [taskId]);

  const lines = useMemo<Line[]>(() =>
    executions.flatMap((execution) =>
      (execution.cashierItems ?? []).map((line, index) => ({
        id: `${execution.id}-${line.id ?? index}`,
        date: line.dateExecution ?? execution.date,
        product: line.product,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        total: line.total,
        currency: line.currency,
        executionId: execution.id,
      })),
    ).sort((a, b) => `${a.date}${a.id}`.localeCompare(`${b.date}${b.id}`)),
  [executions]);

  useEffect(() => {
    if (!lines.length) return;
    setSelected((current) => {
      if (Object.keys(current).length) return current;
      return Object.fromEntries(lines.map((line) => [line.id, true]));
    });
  }, [lines]);

  const chosen = lines.filter((line) => selected[line.id]);
  const total = chosen.reduce((sum, line) => sum + line.total, 0);
  const currency = lines[0]?.currency || 'FCFA';

  const saveIdentity = async (next: Identity) => {
    setIdentity(next);
    await AsyncStorage.setItem(IDENTITY_KEY, JSON.stringify(next)).catch(() => undefined);
  };

  const exportPdf = async () => {
    if (!chosen.length) {
      Alert.alert('Devis vide', 'Sélectionnez au moins une ligne.');
      return;
    }
    setExporting(true);
    try {
      const rows = chosen.map((line) => `
        <tr>
          <td>${escapeHtml(line.product)}</td>
          <td class="num">${line.quantity}</td>
          <td class="num">${money(line.unitPrice, line.currency)}</td>
          <td class="num">${money(line.total, line.currency)}</td>
        </tr>`).join('');
      const html = `<!doctype html><html><head><meta charset="utf-8"/>
        <style>
          body { font-family: Arial, sans-serif; color:#111; padding:32px; }
          h1 { margin:0; font-size:24px; }
          .muted { color:#666; font-size:12px; }
          .top { display:flex; justify-content:space-between; margin-bottom:24px; }
          .box { border:1px solid #ddd; border-radius:8px; padding:12px; width:45%; }
          table { width:100%; border-collapse:collapse; margin-top:18px; }
          th, td { border-bottom:1px solid #ddd; padding:8px; text-align:left; font-size:12px; }
          th { background:#f4f4f4; }
          .num { text-align:right; }
          .total { margin-top:16px; text-align:right; font-size:18px; font-weight:bold; }
          .conditions { margin-top:28px; font-size:11px; color:#555; white-space:pre-wrap; }
        </style></head><body>
        <div class="top">
          <div class="box"><h1>${escapeHtml(identity.companyName || 'Entreprise')}</h1>
            <div class="muted">${escapeHtml(identity.companyAddress)}</div>
            <div class="muted">${escapeHtml(identity.companyPhone)} · ${escapeHtml(identity.companyEmail)}</div></div>
          <div class="box"><strong>Devis ${escapeHtml(quoteNumber)}</strong>
            <div class="muted">Date : ${escapeHtml(quoteDate)}</div>
            <div class="muted">Client : ${escapeHtml(identity.clientName || '—')}</div>
            <div class="muted">${escapeHtml(identity.clientAddress)}</div>
            <div class="muted">${escapeHtml(identity.clientPhone)}</div></div>
        </div>
        <table><thead><tr><th>Désignation</th><th class="num">Qté</th><th class="num">PU</th><th class="num">Montant</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="total">Total : ${money(total, currency)}</div>
        <div class="conditions">${escapeHtml(identity.conditions)}</div>
        </body></html>`;
      await Print.printAsync({ html });
    } catch (error) {
      Alert.alert('Export impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color={p.primary} /></View>;
  }

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={p.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>DEVIS</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>{task?.title ?? 'Document'}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Entreprise</Text>
          <Field label="Raison sociale" value={identity.companyName} onChange={(v) => void saveIdentity({ ...identity, companyName: v })} />
          <Field label="Adresse" value={identity.companyAddress} onChange={(v) => void saveIdentity({ ...identity, companyAddress: v })} />
          <Field label="Téléphone" value={identity.companyPhone} onChange={(v) => void saveIdentity({ ...identity, companyPhone: v })} />
          <Field label="Email" value={identity.companyEmail} onChange={(v) => void saveIdentity({ ...identity, companyEmail: v })} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Client</Text>
          <Field label="Nom du client" value={identity.clientName} onChange={(v) => void saveIdentity({ ...identity, clientName: v })} />
          <Field label="Adresse" value={identity.clientAddress} onChange={(v) => void saveIdentity({ ...identity, clientAddress: v })} />
          <Field label="Téléphone" value={identity.clientPhone} onChange={(v) => void saveIdentity({ ...identity, clientPhone: v })} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Document</Text>
          <Field label="Numéro" value={quoteNumber} onChange={setQuoteNumber} />
          <Field label="Date" value={quoteDate} onChange={setQuoteDate} />
          <Field label="Conditions" value={identity.conditions} onChange={(v) => void saveIdentity({ ...identity, conditions: v })} multiline />
        </View>

        <Text style={styles.sectionTitle}>Lignes à inclure</Text>
        {lines.length === 0 ? <Text style={styles.empty}>Aucune ligne enregistrée.</Text> : lines.map((line) => (
          <Pressable
            key={line.id}
            onPress={() => setSelected((current) => ({ ...current, [line.id]: !current[line.id] }))}
            style={[styles.lineRow, selected[line.id] && styles.lineSelected]}
          >
            <Ionicons name={selected[line.id] ? 'checkbox' : 'square-outline'} size={18} color={selected[line.id] ? p.primary : p.textMuted} />
            <View style={{ flex: 1 }}>
              <Text style={styles.lineName}>{line.product}</Text>
              <Text style={styles.lineMeta}>{line.date} · {line.quantity > 1 ? `${line.quantity} × ${formatCashierAmount(line.unitPrice, line.currency)}` : 'Montant direct'}</Text>
            </View>
            <Text style={styles.lineAmount}>{formatCashierAmount(line.total, line.currency)}</Text>
          </Pressable>
        ))}

        <View style={styles.totalCard}>
          <Text style={styles.totalLabel}>{chosen.length} ligne{chosen.length > 1 ? 's' : ''} sélectionnée{chosen.length > 1 ? 's' : ''}</Text>
          <Text style={styles.totalValue}>{money(total, currency)}</Text>
        </View>

        <Pressable onPress={exportPdf} disabled={exporting} style={styles.primaryButton}>
          {exporting ? <ActivityIndicator color={p.background} /> : <Ionicons name="download-outline" size={17} color={p.background} />}
          <Text style={styles.primaryText}>Exporter le devis PDF</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function Field({ label, value, onChange, multiline }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        multiline={multiline}
        placeholder={label}
        placeholderTextColor={p.textMuted}
        style={[styles.input, multiline && styles.inputMultiline]}
      />
    </View>
  );
}

function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  center: { alignItems: 'center', backgroundColor: p.background, flex: 1, justifyContent: 'center' },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10, paddingBottom: 8 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerEyebrow: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  headerTitle: { color: p.text, fontSize: 18, fontWeight: '900', marginTop: 1 },
  content: { gap: 8, padding: 16, paddingTop: 4, paddingBottom: 32 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, gap: 4, padding: 11, ...cardLook(1) },
  cardTitle: { color: p.text, fontSize: 12, fontWeight: '900', marginBottom: 2 },
  field: { gap: 2 },
  label: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  input: { backgroundColor: 'rgba(0,0,0,0.14)', borderColor: p.border, borderRadius: 7, borderWidth: 1, color: p.text, fontSize: 20, height: 60, paddingHorizontal: 8, fontWeight: '700', },
  inputMultiline: { height: 60, paddingTop: 7, textAlignVertical: 'top', fontSize: 20, fontWeight: '700', },
  sectionTitle: { color: p.text, fontSize: 14, fontWeight: '900', marginTop: 5 },
  empty: { color: p.textMuted, fontSize: 12 },
  lineRow: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 9, borderWidth: 1, flexDirection: 'row', gap: 7, minHeight: 48, padding: 7 },
  lineSelected: { borderColor: p.primary },
  lineName: { color: p.text, fontSize: 12, fontWeight: '800' },
  lineMeta: { color: p.textMuted, fontSize: 12, marginTop: 1 },
  lineAmount: { color: p.text, fontSize: 12, fontWeight: '800' },
  totalCard: { alignItems: 'center', backgroundColor: p.primaryContainer, borderColor: p.border, borderRadius: 11, borderWidth: 1, flexDirection: 'row', justifyContent: 'space-between', padding: 11 },
  totalLabel: { color: p.textSecondary, fontSize: 12 },
  totalValue: { color: p.text, fontSize: 17, fontWeight: '900' },
  primaryButton: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 10, flexDirection: 'row', gap: 6, height: 46, justifyContent: 'center' },
  primaryText: { color: p.background, fontSize: 12, fontWeight: '900' },
});
