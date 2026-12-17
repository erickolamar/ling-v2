import { useEffect, useMemo, useState } from 'react';
import { DateInput } from '@/components/kit/DateTimeInput';
import { ActivityIndicator, Alert, Platform, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';

import { ModalSheet } from '@/components/kit/ModalSheet';
import { LingGlyph, glyphForText } from '@/components/kit/LingGlyph';
import { AdaptView, DaysView, MoreView, ObjectiveView, ProgramHome, RhythmView, SessionsView, TimeView } from '@/components/intelligence/EngagementProgram';
import { Press } from '@/components/kit/Press';
import { cardLook } from '@/components/kit/elevation';
import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate, todayKey } from '@/utils/date';
import {
  createEngagement,
  draftFromParse,
  durationBetween,
  endDateOf,
  missingFor,
  periodLabel,
  rhythmLabel,
  supportsAdapt,
  supportsRhythm,
  supportsMore,
  SPECIFIC_WINDOW,
  typeLabelOf,
  type EngagementDraft,
  type Origin,
} from '@/utils/engagementDraft';
import type { SmartParse } from '@/utils/smartInput';
import type { Task } from '@/utils/types';

type Props = {
  visible: boolean;
  parse: SmartParse | null;
  onClose: () => void;
  /** Phrase modifiée : renvoie une nouvelle lecture de la phrase. */
  reparse?: (raw: string) => SmartParse;
  /** La Ling vient d'être créée : l'ouvrir en exécution. */
  onCreated: (task: Task) => void;
  /** « Continuer le paramétrage » : la suite est décidée par l'écran appelant. */
  onContinue: (draft: EngagementDraft, parse: SmartParse, autoCreate?: boolean) => void;
};

/** Marque d'origine discrète : point = compris dans la phrase, trait = modifié par vous. */
export function OriginMark({ origin }: { origin: Origin }) {
  if (origin === 'default') return null;
  return <View style={origin === 'understood' ? styles.markDot : styles.markBar} />;
}

/**
 * Modale 1 · Mon engagement.
 * Une phrase → « Ling a compris » → « Créer et commencer » (la Ling s'ouvre en exécution)
 * ou « Continuer le paramétrage ».
 */
export function EngagementSheet({ visible, parse, onClose, reparse, onCreated, onContinue }: Props) {
  const [phrase, setPhrase] = useState('');
  const [current, setCurrent] = useState<SmartParse | null>(null);
  const [draft, setDraft] = useState<EngagementDraft | null>(null);
  const [view, setView] = useState<'main' | 'period' | 'program' | 'objective' | 'days' | 'time' | 'sessions' | 'more' | 'adapt' | 'rhythm'>('main');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible || !parse) return;
    setCurrent(parse);
    setPhrase(parse.raw);
    setDraft(draftFromParse(parse));
    setView('main');
    setBusy(false);
  }, [visible, parse]);

  const missing = useMemo(() => (draft ? missingFor(draft) : []), [draft]);
  if (!draft || !current) return <ModalSheet visible={false} onClose={onClose}>{null}</ModalSheet>;

  const rephrase = (raw: string) => {
    setPhrase(raw);
    if (!reparse) return;
    const next = reparse(raw);
    setCurrent(next);
    setDraft(draftFromParse(next));
  };

  const start = async () => {
    if (busy || missing.length) return;
    if (SPECIFIC_WINDOW[draft.type]) { onContinue(draft, current, true); return; }
    setBusy(true);
    try {
      const task = await createEngagement(draft);
      onCreated(task);
    } catch (error) {
      Alert.alert('Création impossible', error instanceof Error ? error.message : 'Réessayez.');
      setBusy(false);
    }
  };

  const glyph = glyphForText(`${draft.title} ${draft.unit ?? ''}`);
  const valueTag = draft.value !== undefined ? `${draft.value}${draft.unit ? ` ${draft.unit}` : ''}` : null;

  return (
    <ModalSheet visible={visible} onClose={onClose}>
      {view === 'main' ? (
        <>
          <View style={styles.top}>
            <LingGlyph name="ling" size={20} color={p.text} />
            <Text accessibilityRole="header" style={styles.topTitle}>Nouvelle Ling</Text>
            <View style={styles.dots}><View style={[styles.dot, styles.dotOn]} /><View style={styles.dot} /><View style={styles.dot} /></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Fermer" hitSlop={8} onPress={onClose} style={styles.x}><LingGlyph name="x" size={15} color={p.text} /></Pressable>
          </View>

          <View style={styles.inputBox}>
            <TextInput
              effect="trait"
              accessibilityLabel="Votre engagement"
              autoFocus
              multiline
              returnKeyType="done"
              submitBehavior="submit"
              onSubmitEditing={() => { if (!missing.length && !busy) void start(); }}
              onKeyPress={(e) => {
                // Web : Entrée valide (Maj+Entrée = nouvelle ligne), sans toucher à la fenêtre.
                const ev = e as unknown as { nativeEvent: { key?: string; shiftKey?: boolean }; preventDefault?: () => void };
                if (Platform.OS === 'web' && ev.nativeEvent.key === 'Enter' && !ev.nativeEvent.shiftKey) {
                  ev.preventDefault?.();
                  if (!missing.length && !busy) void start();
                }
              }}
              onChangeText={rephrase}
              placeholder="Décrivez simplement votre engagement…"
              placeholderTextColor={p.textMuted}
              style={styles.input}
              value={phrase}
            />
          </View>

          <View style={[styles.und, cardLook(1)]}>
            <View style={styles.undHead}><View style={styles.markDot} /><Text style={styles.undLabel}>LING A COMPRIS</Text></View>
            <View style={styles.nameRow}>
              <View style={styles.nameIcon}><LingGlyph name={glyph} size={19} color={p.text} /></View>
              <Text numberOfLines={2} style={styles.name}>{draft.title}</Text>
            </View>
            <View style={styles.tags}>
              {valueTag ? <Tag label={valueTag} origin={draft.origins.value} /> : null}
              <Tag label={rhythmLabel(draft)} origin={draft.origins.frequency} />
              {typeLabelOf(draft) ? <Tag label={typeLabelOf(draft) as string} origin="default" /> : null}
            </View>
            <Press accessibilityRole="button" accessibilityLabel="Modifier la période" onPress={() => setView('period')} style={styles.dates}>
              <LingGlyph name="days" size={16} color={p.text} />
              <Text style={styles.datesText}>{periodLabel(draft)}</Text>
              <OriginMark origin={draft.origins.duration} />
              <LingGlyph name="chev" size={13} color={p.primary} />
            </Press>
          </View>

          {missing.length ? (
            <View style={[styles.ready, styles.readyWarn]}><Text style={[styles.readyText, { color: p.primary }]}>Il manque : {missing.join(', ')}</Text></View>
          ) : (
            <View style={styles.ready}><LingGlyph name="check" size={14} color="#1B7F5A" /><Text style={styles.readyText}>Votre suivi est prêt !</Text></View>
          )}

          <Press accessibilityRole="button" accessibilityState={{ disabled: Boolean(missing.length) || busy }} disabled={Boolean(missing.length) || busy} onPress={start} style={[styles.cta, (missing.length > 0 || busy) && styles.ctaOff]}>
            {busy ? <ActivityIndicator color={p.background} /> : <LingGlyph name="check" size={16} color={p.background} />}
            <Text style={styles.ctaText}>Créer et commencer</Text>
          </Press>
          <Press accessibilityRole="button" onPress={() => (SPECIFIC_WINDOW[draft.type] ? onContinue(draft, current) : setView('program'))} style={styles.cta2}>
            <Text style={styles.cta2Text}>Continuer le paramétrage</Text>
            <LingGlyph name="go" size={14} color={p.primary} />
          </Press>
          <Text style={styles.foot}>Vous pourrez toujours modifier vos paramètres plus tard.</Text>
        </>
      ) : view === 'period' ? (
        <PeriodView draft={draft} onChange={setDraft} onBack={() => setView('main')} onClose={onClose} />
      ) : view === 'program' ? (
        <ProgramHome draft={draft} onClose={onClose} onBack={() => setView('main')} onOpen={setView} onStart={start} onMore={supportsMore(draft.type) ? () => setView('more') : undefined} onAdapt={supportsAdapt(draft.type) ? () => setView('adapt') : undefined} onRhythm={supportsRhythm(draft.type) ? () => setView('rhythm') : undefined} busy={busy} missing={missing} />
      ) : view === 'objective' ? (
        <ObjectiveView draft={draft} onChange={setDraft} onClose={onClose} onBack={() => setView('program')} />
      ) : view === 'days' ? (
        <DaysView draft={draft} onChange={setDraft} onClose={onClose} onBack={() => setView('program')} />
      ) : view === 'time' ? (
        <TimeView draft={draft} onChange={setDraft} onClose={onClose} onBack={() => setView('program')} />
      ) : view === 'rhythm' ? (
        <RhythmView draft={draft} onChange={setDraft} onClose={onClose} onBack={() => setView('program')} />
      ) : view === 'adapt' ? (
        <AdaptView draft={draft} onChange={setDraft} onClose={onClose} onBack={() => setView('program')} />
      ) : view === 'more' ? (
        <MoreView draft={draft} onChange={setDraft} onClose={onClose} onBack={() => setView('program')} onStart={start} busy={busy} missing={missing} />
      ) : (
        <SessionsView draft={draft} onChange={setDraft} onClose={onClose} onBack={() => setView('program')} />
      )}
    </ModalSheet>
  );
}

function Tag({ label, origin }: { label: string; origin: Origin }) {
  return (
    <View style={styles.tag}><Text style={styles.tagText}>{label}</Text><OriginMark origin={origin} /></View>
  );
}

/** Période : durée ⇄ date de fin. On modifie ce qu'on connaît, l'autre se calcule. */
function PeriodView({ draft, onChange, onBack, onClose }: { draft: EngagementDraft; onChange: (d: EngagementDraft) => void; onBack: () => void; onClose: () => void }) {
  const [source, setSource] = useState<'duration' | 'end'>('duration');
  const end = endDateOf(draft.startDate, draft.durationDays);
  const [durationText, setDurationText] = useState(String(draft.durationDays));
  const [endText, setEndText] = useState(end);

  const setDuration = (days: number) => {
    const safe = Math.max(1, Math.min(3650, Math.round(days)));
    setSource('duration');
    setDurationText(String(safe));
    setEndText(endDateOf(draft.startDate, safe));
    onChange({ ...draft, durationDays: safe, origins: { ...draft.origins, duration: 'edited' } });
  };
  const onDurationText = (text: string) => {
    const clean = text.replace(/[^0-9]/g, '');
    setSource('duration');
    setDurationText(clean);
    const n = Number(clean);
    if (n > 0) { setEndText(endDateOf(draft.startDate, n)); onChange({ ...draft, durationDays: Math.min(3650, n), origins: { ...draft.origins, duration: 'edited' } }); }
  };
  const onEndText = (text: string) => {
    setSource('end');
    setEndText(text);
    if (/^\d{4}-\d{2}-\d{2}$/.test(text) && text >= draft.startDate) {
      const n = Math.min(3650, durationBetween(draft.startDate, text));
      setDurationText(String(n));
      onChange({ ...draft, durationDays: n, origins: { ...draft.origins, duration: 'edited' } });
    }
  };
  const presets: [string, number][] = [['7 j', 7], ['30 j', 30], ['90 j', 90], ['1 an', 365]];

  return (
    <>
      <View style={styles.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="Retour" hitSlop={8} onPress={onBack}><LingGlyph name="back" size={20} color={p.text} /></Pressable>
        <Text accessibilityRole="header" style={styles.topTitle}>Période</Text>
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer" hitSlop={8} onPress={onClose} style={styles.x}><LingGlyph name="x" size={15} color={p.text} /></Pressable>
      </View>
      <View style={styles.fl}>
        <Text style={styles.flLabel}>DÉBUT</Text>
        <View style={styles.box}><Text style={styles.boxText}>{draft.startDate === todayKey() ? 'Aujourd’hui · ' : ''}{formatHumanDate(draft.startDate)}</Text></View>
      </View>
      <View style={styles.pair}>
        <View style={[styles.fl, { flex: 1 }]}>
          <Text style={styles.flLabel}>DURÉE (JOURS)</Text>
          <View style={[styles.box, source === 'duration' ? styles.boxSrc : styles.boxCalc]}>
            <TextInput effect="trait" accessibilityLabel="Durée en jours" keyboardType="number-pad" onChangeText={onDurationText} style={styles.boxInput} value={durationText} />
            {source === 'end' ? <Text style={styles.calc}>calculée</Text> : null}
          </View>
        </View>
        <View style={styles.swap}><LingGlyph name="swap" size={17} color={p.primary} /></View>
        <View style={[styles.fl, { flex: 1.25 }]}>
          <Text style={styles.flLabel}>FIN</Text>
          <View style={[styles.box, source === 'end' ? styles.boxSrc : styles.boxCalc]}>
            <DateInput accessibilityLabel="Date de fin" onChangeText={onEndText} placeholderTextColor={p.textMuted} style={styles.boxInput} value={endText} />
            {source === 'duration' ? <Text style={styles.calc}>calculée</Text> : null}
          </View>
        </View>
      </View>
      <Text style={styles.hint}>{formatHumanDate(end)} · modifiez l’une, l’autre se recalcule.</Text>
      <View style={styles.presets}>
        {presets.map(([label, days]) => (
          <Press accessibilityRole="button" feedback="select" key={label} onPress={() => setDuration(days)} style={[styles.chip, draft.durationDays === days && styles.chipOn]}>
            <Text style={[styles.chipText, draft.durationDays === days && styles.chipTextOn]}>{label}</Text>
          </Press>
        ))}
      </View>
      <Press accessibilityRole="button" onPress={onBack} style={styles.cta}>
        <LingGlyph name="check" size={16} color={p.background} /><Text style={styles.ctaText}>Valider</Text>
      </Press>
    </>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topTitle: { color: p.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  dots: { flexDirection: 'row', gap: 4, marginLeft: 6, flex: 1 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: p.border },
  dotOn: { backgroundColor: p.primary },
  x: { width: 28, height: 28, borderRadius: 14, backgroundColor: p.surfaceSecondary, alignItems: 'center', justifyContent: 'center' },
  inputBox: { borderWidth: 1.5, borderColor: p.primary, backgroundColor: p.surface, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  input: { color: p.text, fontSize: 14, minHeight: 22, padding: 0 },
  und: { backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 15, padding: 12, gap: 9 },
  undHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  undLabel: { color: p.primary, fontSize: 12, fontWeight: '800', letterSpacing: 0.9 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  nameIcon: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: p.border, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, color: p.text, fontSize: 16, fontWeight: '800' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: p.surfaceSecondary, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5 },
  tagText: { color: p.text, fontSize: 12, fontWeight: '700' },
  markDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: p.primary },
  markBar: { width: 8, height: 2, borderRadius: 2, backgroundColor: p.primary },
  dates: { flexDirection: 'row', alignItems: 'center', gap: 7, borderTopWidth: 1, borderTopColor: p.border, paddingTop: 9 },
  datesText: { flex: 1, color: p.text, fontSize: 12.5, fontWeight: '700' },
  ready: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#DDF3E9', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 },
  readyWarn: { backgroundColor: p.primaryContainer },
  readyText: { color: '#1B7F5A', fontSize: 12, fontWeight: '800' },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: p.primary, borderRadius: 13, paddingVertical: 13 },
  ctaOff: { opacity: 0.45 },
  ctaText: { color: p.background, fontSize: 14, fontWeight: '800' },
  cta2: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: p.primary, backgroundColor: p.surface, borderRadius: 13, paddingVertical: 12 },
  cta2Text: { color: p.primary, fontSize: 13.5, fontWeight: '800' },
  foot: { color: p.textMuted, fontSize: 12, textAlign: 'center' },
  fl: { gap: 3 },
  flLabel: { color: p.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  box: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface, borderRadius: 11, paddingHorizontal: 11, minHeight: 40 },
  boxSrc: { borderColor: p.primary },
  boxCalc: { backgroundColor: p.surfaceSecondary, borderStyle: 'dashed' },
  boxText: { color: p.text, fontSize: 13, fontWeight: '800' },
  boxInput: { flex: 1, color: p.text, fontSize: 20, fontWeight: '800', padding: 0, minHeight: 60 },
  calc: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  swap: { width: 22, height: 40, alignItems: 'center', justifyContent: 'center' },
  hint: { color: p.textMuted, fontSize: 12, lineHeight: 16 },
  presets: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  chip: { borderWidth: 1, borderColor: p.border, backgroundColor: p.surface, borderRadius: 99, paddingHorizontal: 13, paddingVertical: 7 },
  chipOn: { backgroundColor: p.primary, borderColor: p.primary },
  chipText: { color: p.text, fontSize: 12, fontWeight: '700' },
  chipTextOn: { color: p.background },
});

