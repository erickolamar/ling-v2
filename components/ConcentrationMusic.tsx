import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAudioPlayer } from 'expo-audio';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { OptionGroup, OptionsSheet } from '@/components/kit/OptionsSheet';
import { activePalette as p } from '@/utils/activePalette';

/** Sons de concentration générés (sans droit d'auteur), joués en boucle pendant une exécution de durée. */
const SOURCES = {
  pluie: require('../assets/sounds/pluie.wav'),
  bruit_brun: require('../assets/sounds/bruit_brun.wav'),
  tonalite_douce: require('../assets/sounds/tonalite_douce.wav'),
  vagues: require('../assets/sounds/vagues.wav'),
} as const;
type SoundId = keyof typeof SOURCES | 'none';
type VolumeId = 'low' | 'mid' | 'high';
const VOLUMES: Record<VolumeId, number> = { low: 0.25, mid: 0.5, high: 0.85 };
const KEY = 'ling.concentrationMusic.v1';

export function useConcentrationMusic(running: boolean) {
  const [sound, setSound] = useState<SoundId>('none');
  const [volume, setVolume] = useState<VolumeId>('mid');
  const [ready, setReady] = useState(false);
  const player = useAudioPlayer(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => {
      if (raw) { try { const v = JSON.parse(raw); if (v.sound) setSound(v.sound); if (v.volume) setVolume(v.volume); } catch { /* ignoré */ } }
    }).catch(() => undefined).finally(() => setReady(true));
  }, []);
  useEffect(() => { if (ready) AsyncStorage.setItem(KEY, JSON.stringify({ sound, volume })).catch(() => undefined); }, [ready, sound, volume]);

  useEffect(() => {
    try {
      if (sound === 'none') { player.pause(); return; }
      player.replace(SOURCES[sound]);
      player.loop = true;
      player.volume = VOLUMES[volume];
      if (running) player.play(); else player.pause();
    } catch { /* l'audio est facultatif */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sound]);
  useEffect(() => {
    try {
      player.volume = VOLUMES[volume];
      if (sound !== 'none' && running) player.play(); else player.pause();
    } catch { /* l'audio est facultatif */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, volume]);

  return { sound, setSound, volume, setVolume };
}

/** Bouton ♪ + feuille de choix. */
export function MusicButton({ music }: { music: ReturnType<typeof useConcentrationMusic> }) {
  const [open, setOpen] = useState(false);
  const on = music.sound !== 'none';
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Musique de concentration" onPress={() => setOpen(true)} style={styles.btn}>
        <Ionicons name={on ? 'musical-notes' : 'musical-notes-outline'} size={22} color={on ? p.gold : p.textMuted} />
      </Pressable>
      <OptionsSheet visible={open} onClose={() => setOpen(false)} title="Musique de concentration">
        <OptionGroup<SoundId> label="Son" value={music.sound} onChange={music.setSound} options={[
          { id: 'none', label: 'Aucune' }, { id: 'pluie', label: 'Pluie' }, { id: 'bruit_brun', label: 'Bruit brun' },
          { id: 'tonalite_douce', label: 'Tonalité douce' }, { id: 'vagues', label: 'Vagues' },
        ]} />
        <OptionGroup<VolumeId> label="Volume" value={music.volume} onChange={music.setVolume} options={[
          { id: 'low', label: 'Doux' }, { id: 'mid', label: 'Moyen' }, { id: 'high', label: 'Fort' },
        ]} />
      </OptionsSheet>
    </>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: 'center', height: 40, justifyContent: 'center', width: 40 },
});
