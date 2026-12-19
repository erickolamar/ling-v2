import { StyleSheet, Text, View } from 'react-native';

import { OptionLink, OptionsSheet } from '@/components/kit/OptionsSheet';
import { activePalette as p } from '@/utils/activePalette';

export type NumberOrigin = {
  /** Nom du chiffre, p. ex. « TOTAL LISTE ». */
  label: string;
  /** Le chiffre tel qu'affiché. */
  value: string;
  /** Ce que c'est, en une phrase. */
  what: string;
  /** D'où il vient : 2 ou 3 lignes (règle de calcul, nombre d'éléments, objectif). */
  origin: string[];
};

/**
 * « Tout chemin mène à Rome » : toucher un chiffre dit ce que c'est, d'où il vient,
 * et propose de le modifier (réglages) ou de voir le détail (rapports).
 */
export function NumberOriginSheet({ data, onClose, onSettings, onReports }: {
  data: NumberOrigin | null;
  onClose: () => void;
  onSettings: () => void;
  onReports: () => void;
}) {
  return (
    <OptionsSheet visible={!!data} onClose={onClose} title={data?.label ?? ''}>
      <Text style={st.value}>{data?.value}</Text>
      <View style={st.block}>
        <Text style={st.k}>CE QUE C’EST</Text>
        <Text style={st.t}>{data?.what}</Text>
      </View>
      <View style={st.block}>
        <Text style={st.k}>D’OÙ ÇA VIENT</Text>
        {(data?.origin ?? []).slice(0, 3).map((line) => <Text key={line} style={st.t}>{`• ${line}`}</Text>)}
      </View>
      <OptionLink icon="settings-outline" label="Modifier dans les réglages" hint="objectif, unité, règle" onPress={() => { onClose(); onSettings(); }} />
      <OptionLink icon="document-text-outline" label="Corriger dans le rapport" hint="lignes et exécutions" onPress={() => { onClose(); onReports(); }} />
    </OptionsSheet>
  );
}

const st = StyleSheet.create({
  value: { color: p.text, fontSize: 28, fontWeight: '800' },
  block: { gap: 3 },
  k: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  t: { color: p.text, fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
});
