import { StyleSheet, Text, View } from 'react-native';

import { activePalette as p } from '@/utils/activePalette';
import { getCashierExecutionTotal } from '@/utils/cashier';
import type { Execution } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
const k = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const hm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '');

/** Rapport d'un Pointage calculé : score, état de chaque ligne, écart avec le prévu. */
export function PointageCalcReport({ report }: { report: Execution }) {
  const items = report.cashierItems ?? [];
  if (!items.length) return null;
  let planned = 0; let value = 0; let neg = 0; let pos = 0; let done = 0; let partial = 0;
  for (const it of items) {
    const pl = it.originalTotal ?? it.total; const actual = getCashierExecutionTotal(it);
    planned += pl;
    if (it.priceValidated === true) { value += pl; done += 1; pos += Math.max(0, actual - pl); }
    else if (it.priceValidated === false) { const v = Math.min(pl, actual); value += v; partial += 1; neg += Math.max(0, pl - v); }
  }
  const pct = planned ? Math.round((value / planned) * 100) : 0;
  return (
    <>
      <View style={s.score}>
        <Text style={s.label}>SCORE DU CONTRÔLE</Text>
        <Text style={s.value}>{k(value)} <Text style={s.of}>/ {k(planned)} points</Text></Text>
        <View style={s.track}><View style={[s.fill, { width: `${Math.max(2, pct)}%` }]} /></View>
        <View style={s.foot}><Text style={s.small}>{done} / {items.length} pointée{done > 1 ? 's' : ''}{partial ? ` · ${partial} partielle${partial > 1 ? 's' : ''}` : ''}</Text><Text style={s.small}>{planned - value > 0 ? `il manque ${k(planned - value)}` : 'complet'}</Text></View>
      </View>
      <View style={s.list}>
        {items.map((it) => {
          const pl = it.originalTotal ?? it.total; const actual = getCashierExecutionTotal(it);
          const st = it.priceValidated === true ? 'done' : it.priceValidated === false ? 'partial' : 'pending';
          return (
            <View key={it.id} style={s.row}>
              <View style={[s.dot, st === 'done' && { backgroundColor: p.success, borderColor: p.success }, st === 'partial' && { backgroundColor: p.warning, borderColor: p.warning }]}><Text style={s.dotText}>{st === 'done' ? '✓' : st === 'partial' ? '!' : ''}</Text></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.name}>{it.product}</Text>
                <Text style={[s.small, st === 'partial' && { color: p.warning }]}>{st === 'done' ? `Pointé${it.pointedAt ? ` à ${hm(it.pointedAt)}` : ''}` : st === 'partial' ? `${k(actual)} sur ${k(pl)} · reste ${k(Math.max(0, pl - actual))}` : 'non pointé'}</Text>
              </View>
              <Text style={[s.amount, st === 'done' && { color: p.success }, st === 'partial' && { color: p.warning }]}>{k(st === 'partial' ? Math.min(pl, actual) : pl)}</Text>
            </View>
          );
        })}
      </View>
      <View style={s.list}>
        <View style={s.row}><Text style={[s.small, { flex: 1 }]}>Écart avec le prévu</Text><Text style={[s.name, { color: pos - neg < 0 ? p.warning : p.success }]}>{pos - neg >= 0 ? '+' : '−'}{k(Math.abs(pos - neg))}</Text></View>
      </View>
    </>
  );
}

const s = StyleSheet.create({
  score: { backgroundColor: p.surfaceSecondary, borderRadius: 16, gap: 4, paddingHorizontal: 14, paddingVertical: 10 },
  label: { color: p.textSecondary, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  value: { color: p.text, fontSize: 28, fontWeight: '800' },
  of: { color: p.textSecondary, fontSize: 13, fontWeight: '600' },
  track: { backgroundColor: p.border, borderRadius: 4, height: 7, overflow: 'hidden' },
  fill: { backgroundColor: p.success, borderRadius: 4, height: 7 },
  foot: { flexDirection: 'row', justifyContent: 'space-between' },
  small: { color: p.textSecondary, fontSize: 12, fontWeight: '600' },
  list: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, overflow: 'hidden', ...cardLook(1) },
  row: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  dot: { alignItems: 'center', borderColor: p.textSecondary, borderRadius: 13, borderWidth: 2, height: 26, justifyContent: 'center', width: 26 },
  dotText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  name: { color: p.text, fontSize: 14, fontWeight: '800' },
  amount: { color: p.text, fontSize: 14, fontWeight: '800' },
});
