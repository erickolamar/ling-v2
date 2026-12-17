import { Ionicons } from '@expo/vector-icons';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { OptionLink, OptionsSheet } from '@/components/kit/OptionsSheet';
import { activePalette as p } from '@/utils/activePalette';
import { iconForPath, pinWindow, recordWindow, unpinWindow, usePinnedWindows, windowKey, type WindowRef } from '@/utils/pinnedWindows';

/** Paramètres de la fenêtre courante, réduits à des chaînes. */
export function useWindowRef(title: string, opts?: { subtitle?: string; params?: Record<string, string>; liveParams?: Record<string, string> }): WindowRef {
  const pathname = usePathname();
  const search = useGlobalSearchParams();
  const base = useMemo(() => {
    const out: Record<string, string> = {};
    Object.entries(search).forEach(([k, v]) => { if (typeof v === 'string' && k !== 'returnTo') out[k] = v; });
    return out;
  }, [search]);
  const params = opts?.params ?? base;
  return {
    key: windowKey(pathname, params),
    title, subtitle: opts?.subtitle, pathname, params, liveParams: opts?.liveParams, icon: iconForPath(pathname),
  };
}

/**
 * Petite punaise discrète : épingle la fenêtre telle qu'elle est réglée (période, onglet…).
 * Ce n'est pas une capture : la fenêtre se recharge à chaque ouverture. Elle alimente aussi « Reprendre » sur l'Accueil.
 */
export function PinButton({ title, subtitle, params, liveParams }: { title: string; subtitle?: string; params?: Record<string, string>; liveParams?: Record<string, string> }) {
  const ref = useWindowRef(title, { subtitle, params, liveParams });
  const pins = usePinnedWindows();
  const [choose, setChoose] = useState(false);
  const pinned = pins.some((item) => item.key === ref.key) || (!!liveParams && pins.some((item) => item.follow && item.pathname === ref.pathname && item.title === ref.title));
  const sig = JSON.stringify([ref.key, ref.subtitle, ref.title]);
  useEffect(() => { recordWindow(ref); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [sig]);

  const toggle = () => {
    if (pinned) {
      pins.filter((item) => item.key === ref.key || (item.follow && item.pathname === ref.pathname && item.title === ref.title)).forEach((item) => unpinWindow(item.key));
      return;
    }
    if (liveParams) setChoose(true); else pinWindow(ref);
  };
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={pinned ? 'Retirer l’épingle' : 'Épingler cette fenêtre'} accessibilityState={{ selected: pinned }}
        hitSlop={8} onPress={toggle} style={[s.btn, pinned && s.on]}>
        <Ionicons name={pinned ? 'pin' : 'pin-outline'} size={17} color={pinned ? p.primary : p.textMuted} />
      </Pressable>
      <OptionsSheet visible={choose} onClose={() => setChoose(false)} title="Épingler cette fenêtre">
        <OptionLink icon="pin-outline" label="Telle qu’elle est réglée" hint={`${title}${subtitle ? ' · ' + subtitle : ''}`}
          onPress={() => { setChoose(false); pinWindow({ ...ref, follow: false }); }} />
        <OptionLink icon="refresh-outline" label="Toujours la période en cours" hint="Rouvre la période d’aujourd’hui"
          onPress={() => { setChoose(false); pinWindow({ ...ref, key: windowKey(ref.pathname, liveParams) + '#live', subtitle: undefined, follow: true }); }} />
      </OptionsSheet>
    </>
  );
}

const s = StyleSheet.create({
  btn: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: p.primaryContainer },
});
