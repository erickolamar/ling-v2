import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/providers/AuthProvider';
import { getTaskById } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { notifyClockChange, onClockChange } from '@/utils/clockEvents';
import { activeMilliseconds, type ClockSession } from '@/hooks/useLingClock';

const TAB_PATHS = ['/', '/accueil', '/journee', '/mesling', '/executions', '/profil', '/reporting', '/focus'];
type Active = { key: string; taskId: string; session: ClockSession };

const hms = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60;
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':');
};

/**
 * Chrono flottant : tant qu'une session de chrono n'est pas terminée, une petite pastille reste sur toutes les fenêtres.
 * Un appui l'agrandit (on continue de naviguer derrière) ; on peut la rabattre.
 */
export function FloatingChrono() {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [clocks, setClocks] = useState<Active[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [now, setNow] = useState(Date.now());
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string>();
  const uid = user?.uid;

  const refresh = useCallback(async () => {
    if (!uid) { setClocks([]); return; }
    try {
      const prefix = `ling-clock-${uid}-`;
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
      const rows = keys.length ? await AsyncStorage.multiGet(keys) : [];
      const list: Active[] = [];
      for (const [key, raw] of rows) {
        if (!raw) continue;
        try {
          const session = JSON.parse(raw) as ClockSession;
          if (session && session.finishedAt == null && (session.runningSince != null || session.accumulatedMs > 0)) list.push({ key, taskId: key.slice(prefix.length), session });
        } catch { /* session illisible : ignorée */ }
      }
      list.sort((a, b) => b.session.startedAt - a.session.startedAt);
      setClocks(list);
    } catch { setClocks([]); }
  }, [uid]);

  useEffect(() => { void refresh(); return onClockChange(() => void refresh()); }, [refresh, pathname]);
  useEffect(() => {
    if (!clocks.some((c) => c.session.runningSince != null)) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [clocks]);
  useEffect(() => {
    clocks.forEach((c) => {
      if (titles[c.taskId]) return;
      getTaskById(c.taskId).then((task) => setTitles((old) => ({ ...old, [c.taskId]: task?.title ?? 'Chronomètre' }))).catch(() => undefined);
    });
  }, [clocks, titles]);

  const visible = clocks.filter((c) => !(pathname === '/ChronometerScreen'));
  useEffect(() => { if (!visible.length) setOpen(false); }, [visible.length]);
  if (!uid || !visible.length) return null;
  const active = visible.find((c) => c.taskId === current) ?? visible[0];
  const running = active.session.runningSince != null;
  const ms = activeMilliseconds(active.session, now);
  const title = titles[active.taskId] ?? 'Chronomètre';
  const bottom = (TAB_PATHS.includes(pathname) ? 84 : 14) + Math.max(insets.bottom, 0);

  const toggle = async () => {
    const at = Date.now();
    const next: ClockSession = running
      ? { ...active.session, accumulatedMs: activeMilliseconds(active.session, at), runningSince: null }
      : { ...active.session, runningSince: at };
    await AsyncStorage.setItem(active.key, JSON.stringify(next)).catch(() => undefined);
    notifyClockChange();
  };
  const openFull = () => { setOpen(false); router.push({ pathname: '/ChronometerScreen', params: { taskId: active.taskId } } as never); };

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {open ? (
        <View style={[s.big, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
          <View style={s.grab} />
          {visible.length > 1 ? (
            <View style={s.tabs}>{visible.map((c) => (
              <Pressable key={c.key} accessibilityRole="button" onPress={() => setCurrent(c.taskId)} style={[s.tab, c.taskId === active.taskId && s.tabOn]}>
                <Text style={[s.tabText, c.taskId === active.taskId && { color: '#fff' }]} numberOfLines={1}>{titles[c.taskId] ?? 'Chronomètre'}</Text>
              </Pressable>))}
            </View>
          ) : null}
          <Text style={s.name} numberOfLines={1}>{titles[active.taskId] ? `${title} · Chronomètre` : 'Chronomètre'}</Text>
          <Text style={s.sub}>{running ? 'En cours' : 'En pause'} · démarré à {new Date(active.session.startedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</Text>
          <Text accessibilityLabel={`Temps écoulé ${hms(ms)}`} style={s.time}>{hms(ms)}</Text>
          <View style={s.btns}>
            <Pressable accessibilityRole="button" onPress={() => void toggle()} style={[s.btn, s.primary]}>
              <Ionicons name={running ? 'pause' : 'play'} size={16} color={p.primaryText} /><Text style={[s.btnText, { color: p.primaryText }]}>{running ? 'Pause' : 'Reprendre'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={openFull} style={s.btn}><Ionicons name="stop" size={15} color={p.text} /><Text style={s.btnText}>Ouvrir pour terminer</Text></Pressable>
          </View>
          <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={s.fold}><Ionicons name="chevron-down" size={16} color={p.textMuted} /><Text style={s.foldText}>Rabattre · la navigation reste libre</Text></Pressable>
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={`Chrono ${title} ${hms(ms)}, agrandir`} onPress={() => setOpen(true)} style={[s.pill, { bottom }]}>
          <View style={[s.dot, { backgroundColor: running ? '#4ADE80' : '#F5C86A' }]} />
          <Text style={s.pillTime}>{hms(ms)}</Text>
          <Text numberOfLines={1} style={s.pillName}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={running ? 'Pause' : 'Reprendre'} onPress={() => void toggle()} style={[s.round, { backgroundColor: p.primary }]} hitSlop={4}>
            <Ionicons name={running ? 'pause' : 'play'} size={15} color={p.primaryText} />
          </Pressable>
          <View style={s.round}><Ionicons name="chevron-up" size={16} color="#fff" /></View>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  pill: { position: 'absolute', left: 14, right: 14, height: 52, borderRadius: 26, backgroundColor: '#14213D', flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 7, elevation: 12, shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, zIndex: 50 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  pillTime: { color: '#fff', fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pillName: { color: 'rgba(255,255,255,0.8)', fontSize: 12, flex: 1 },
  round: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  big: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: p.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 18, paddingTop: 10, alignItems: 'center', elevation: 16, shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 16, shadowOffset: { width: 0, height: -6 }, borderColor: p.border, borderWidth: StyleSheet.hairlineWidth, zIndex: 50 },
  grab: { width: 38, height: 4, borderRadius: 4, backgroundColor: p.border, marginBottom: 8 },
  tabs: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  tab: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, backgroundColor: p.surfaceSecondary, maxWidth: 140 },
  tabOn: { backgroundColor: '#14213D' },
  tabText: { color: p.textSecondary, fontSize: 12, fontWeight: '800' },
  name: { color: p.text, fontSize: 16, fontWeight: '800' },
  sub: { color: p.textMuted, fontSize: 12, marginTop: 2 },
  time: { color: p.text, fontSize: 50, fontWeight: '800', letterSpacing: -2, fontVariant: ['tabular-nums'], marginVertical: 6 },
  btns: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', marginTop: 6 },
  btn: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 14, paddingVertical: 12, borderWidth: 1, borderColor: p.border },
  primary: { backgroundColor: p.primary, borderColor: p.primary },
  btnText: { color: p.text, fontWeight: '800', fontSize: 13.5 },
  fold: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 12 },
  foldText: { color: p.textMuted, fontSize: 12, fontWeight: '600' },
});
