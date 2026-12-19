import { StyleSheet, Text, View } from 'react-native';

import { OptionLink, OptionsSheet } from '@/components/kit/OptionsSheet';
import { activePalette as p } from '@/utils/activePalette';

export type NumberOrigin = {
  /** Nom du chiffre, p. ex. « TOTAL LISTE ». */
  label: string;
  /** Le chiffre tel qu'affiché. */
  value: string;
  /** Où tu en es, en une phrase concrète (respect de l'objectif, retard, avance…). */
  status: string;
  tone?: 'ok' | 'warn' | 'plain';
  /** Pistes pour s'améliorer : 0 à 2 phrases concrètes. */
  tips?: string[];
  /** Ce que « Régler » modifie : « l'objectif », « le budget », « la liste »… */
  settingsHint?: string;
};

/**
 * « Tout chemin mène à Rome » : toucher un chiffre dit où tu en es, comment t'améliorer,
 * et mène aux exécutions ou au réglage concerné. Pas de formules.
 */
export function NumberOriginSheet({ data, onClose, onSettings, onReports, onObjective }: {
  data: NumberOrigin | null;
  onClose: () => void;
  onSettings: () => void;
  onReports: () => void;
  /** Revoir l'objectif sur place (feuille Objectif), proposé quand le chiffre touché dépend de l'objectif. */
  onObjective?: () => void;
}) {
  const tone = data?.tone === 'ok' ? p.success : data?.tone === 'warn' ? p.warning : p.text;
  return (
    <OptionsSheet visible={!!data} onClose={onClose} title={data?.label ?? ''}>
      <Text style={st.value}>{data?.value}</Text>
      <Text style={[st.status, { color: tone }]}>{data?.status}</Text>
      {data?.tips?.length ? (
        <View style={st.block}>
          <Text style={st.k}>POUR T’AMÉLIORER</Text>
          {data.tips.slice(0, 2).map((line) => <Text key={line} style={st.t}>{`• ${line}`}</Text>)}
        </View>
      ) : null}
      <OptionLink icon="time-outline" label="Voir mes exécutions" hint="le détail, le corriger" onPress={() => { onClose(); onReports(); }} />
      {onObjective && /objectif|budget/i.test(data?.settingsHint ?? '') ? <OptionLink icon="flag-outline" label="Revoir l’objectif" hint="plus haut, plus bas, depuis quand" onPress={() => { onClose(); onObjective(); }} /> : null}
      <OptionLink icon="settings-outline" label={`Régler ${data?.settingsHint ?? 'cette Ling'}`} hint="modifier le paramétrage" onPress={() => { onClose(); onSettings(); }} />
    </OptionsSheet>
  );
}

const st = StyleSheet.create({
  value: { color: p.text, fontSize: 28, fontWeight: '800' },
  status: { fontSize: 14.5, fontWeight: '800', lineHeight: 20 },
  block: { gap: 3 },
  k: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  t: { color: p.text, fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
});
