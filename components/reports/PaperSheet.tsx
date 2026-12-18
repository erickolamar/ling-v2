import { createElement, useState } from 'react';
import { Modal, Platform, StyleSheet, Text, TextInput, View } from 'react-native';

import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import { buildListReportHtml, currentPaper, PAPER_LABEL, type ListReportModel, type PaperChoice, type ShareFormat } from '@/utils/listReportPaper';
import { remember, remembered } from '@/utils/lingMemory';

/** « Papier du rapport » : le modèle, votre logo et le nom, le format — en trois rangées. Mémorisé pour toutes vos Ling. */
export function PaperSheet({ visible, onClose, model }: { visible: boolean; onClose: () => void; model: ListReportModel }) {
  const [choice, setChoice] = useState<PaperChoice>(() => currentPaper());
  const [format, setFormat] = useState<ShareFormat>(() => remembered('shareFormat'));
  const [naming, setNaming] = useState(false);
  const [preview, setPreview] = useState(false);

  const set = (patch: Partial<PaperChoice>) => setChoice((c) => ({ ...c, ...patch }));
  const effective: PaperChoice = choice;

  async function addLogo() {
    if (Platform.OS === 'web') {
      const input = document.createElement('input');
      input.type = 'file'; input.accept = 'image/png,image/jpeg,image/svg+xml';
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => set({ logoUri: String(reader.result), paper: 'mien' });
        reader.readAsDataURL(file);
      };
      input.click();
      return;
    }
    const Picker = await import('expo-image-picker');
    const res = await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.8 });
    const asset = res.assets?.[0];
    if (!res.canceled && asset?.base64) set({ logoUri: `data:${asset.mimeType ?? 'image/png'};base64,${asset.base64}`, paper: 'mien' });
  }

  async function showPreview() {
    if (Platform.OS === 'web') { setPreview(true); return; }
    const Print = await import('expo-print');
    await Print.printAsync({ html: buildListReportHtml(model, effective) });
  }
  function apply() {
    remember('paper', effective.paper);
    remember('paperLogoUri', effective.logoUri);
    remember('paperName', effective.name.trim());
    remember('shareFormat', format);
    onClose();
  }

  const Ch = ({ label, hint, on, onPress }: { label: string; hint: string; on?: boolean; onPress: () => void }) => (
    <Press onPress={onPress} style={[st.ch, on && st.chOn]}>
      <Text style={[st.chB, on && { color: p.primary }]} numberOfLines={1}>{label}</Text>
      <Text style={st.chS} numberOfLines={1}>{hint}</Text>
    </Press>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={st.scrim}>
        <Press style={{ flex: 1 }} onPress={onClose} />
        <View style={st.sheet}>
          <View style={st.grab} />
          <Text style={st.h}>Papier du rapport</Text>
          <Text style={st.t}>LE MODÈLE</Text>
          <View style={st.grid}>
            {(['clair', 'marine', 'sobre'] as const).map((k) => (
              <Ch key={k} label={PAPER_LABEL[k]} hint={k === 'clair' ? 'par défaut' : k === 'marine' ? 'bandeau' : 'sans bandeau'} on={choice.paper === k} onPress={() => set({ paper: k })} />
            ))}
          </View>
          <Text style={st.t}>VOTRE LOGO ET LE NOM</Text>
          <View style={st.grid}>
            <Ch label="Ajouter" hint={choice.logoUri ? 'logo ajouté ✓' : 'png ou svg'} on={choice.paper === 'mien' && !!choice.logoUri} onPress={addLogo} />
            <Ch label="Aucun" hint="logo Ling" on={!choice.logoUri && choice.paper !== 'mien'} onPress={() => set({ logoUri: '', paper: choice.paper === 'mien' ? 'clair' : choice.paper })} />
            <Ch label="Le nom" hint={choice.name ? `${choice.name} ✎` : 'Votre enseigne ✎'} on={!!choice.name} onPress={() => setNaming((v) => !v)} />
          </View>
          {naming ? (
            <TextInput value={choice.name} onChangeText={(v) => set({ name: v, paper: choice.logoUri || v ? 'mien' : choice.paper })} placeholder="Nom affiché (votre enseigne)" placeholderTextColor={p.textMuted} style={st.input} autoFocus />
          ) : null}
          <Text style={st.t}>LE FORMAT</Text>
          <View style={st.grid}>
            <Ch label="PDF" hint="A4" on={format === 'pdf'} onPress={() => setFormat('pdf')} />
            <Ch label="Image" hint="carrée" on={format === 'image'} onPress={() => setFormat('image')} />
            <Ch label="Les deux" hint="au partage" on={format === 'both'} onPress={() => setFormat('both')} />
          </View>
          <Text style={st.memo}><Text style={{ fontWeight: '800', color: p.text }}>Mémorisé.</Text> Ce papier vaut pour toutes vos Ling. Une Ling peut garder le sien depuis son paramétrage.</Text>
          <View style={st.btns}>
            <Press onPress={showPreview} style={st.btn}><Text style={st.btnT}>Aperçu</Text></Press>
            <Press onPress={apply} style={[st.btn, st.pr]}><Text style={[st.btnT, { color: p.primaryText }]}>Appliquer</Text></Press>
          </View>
        </View>
      </View>
      <Modal visible={preview} animationType="fade" onRequestClose={() => setPreview(false)}>
        <View style={{ flex: 1, backgroundColor: '#fff' }}>
          <Press onPress={() => setPreview(false)} style={{ margin: 10, minHeight: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: p.surface }}><Text style={st.btnT}>‹ Fermer l’aperçu</Text></Press>
          {Platform.OS === 'web' ? createElement('iframe', { srcDoc: buildListReportHtml(model, effective), style: { flex: 1, border: 0, width: '100%' } }) : null}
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
  t: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7, marginTop: 8 },
  grid: { flexDirection: 'row', gap: 8 },
  ch: { flex: 1, borderRadius: 12, borderWidth: 1, borderColor: p.border, backgroundColor: p.surfaceSecondary, padding: 9, minWidth: 0 },
  chOn: { borderColor: p.primary, backgroundColor: p.primaryContainer },
  chB: { color: p.text, fontSize: 13.5, fontWeight: '800' },
  chS: { color: p.textMuted, fontSize: 11, fontWeight: '600' },
  input: { color: p.text, borderColor: p.border, borderWidth: 1, borderRadius: 10, padding: 10, fontSize: 16, fontWeight: '700' },
  memo: { color: p.textMuted, fontSize: 12, lineHeight: 17, marginTop: 8 },
  btns: { flexDirection: 'row', gap: 8, marginTop: 8 },
  btn: { flex: 1, minHeight: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: p.border, backgroundColor: p.surfaceSecondary },
  pr: { backgroundColor: p.primary, borderColor: p.primary },
  btnT: { color: p.text, fontWeight: '800', fontSize: 14 },
});
