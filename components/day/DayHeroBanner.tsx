import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Animated, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { dayColors } from '@/utils/dayTheme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function DayHeroBanner({
  bannerUri,
  bannerEnter,
  scrollY,
  ringProgress,
  completionPercent,
  completedCount,
  totalActions,
  onPickBanner,
  onRemoveBanner,
}: {
  bannerUri: string | null;
  bannerEnter: Animated.Value;
  scrollY: Animated.Value;
  ringProgress: Animated.Value;
  completionPercent: number;
  completedCount: number;
  totalActions: number;
  onPickBanner: () => void;
  onRemoveBanner: () => void;
}) {
  const { width } = useWindowDimensions();
  const ringSize = 92;
  const stroke = 6;
  const radius = ringSize / 2 - stroke / 2 - 2;
  const circumference = 2 * Math.PI * radius;

  const height = scrollY.interpolate({
    inputRange: [0, 150],
    outputRange: [236, 56],
    extrapolate: 'clamp',
  });
  const copyOpacity = scrollY.interpolate({
    inputRange: [0, 80],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const compactOpacity = scrollY.interpolate({
    inputRange: [55, 130],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const ringScale = scrollY.interpolate({
    inputRange: [0, 150],
    outputRange: [1, 0.58],
    extrapolate: 'clamp',
  });
  const scrimOpacity = scrollY.interpolate({
    inputRange: [0, 150],
    outputRange: [0, 0.56],
    extrapolate: 'clamp',
  });
  const ringOffset = ringProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [circumference, circumference - (Math.min(completionPercent, 100) / 100) * circumference],
  });

  return (
    <Animated.View
      style={[
        styles.hero,
        {
          height,
          opacity: bannerEnter,
          transform: [
            {
              translateY: bannerEnter.interpolate({
                inputRange: [0, 1],
                outputRange: [8, 0],
              }),
            },
          ],
        },
      ]}
    >
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFillObject}>
        <Defs>
          <LinearGradient id="heroGradient" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#08253B" />
            <Stop offset="0.58" stopColor="#061A2A" />
            <Stop offset="1" stopColor="#0B2030" />
          </LinearGradient>
          <LinearGradient id="goldCurve" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#F4C542" stopOpacity="0" />
            <Stop offset="0.55" stopColor="#F4C542" stopOpacity="0.8" />
            <Stop offset="1" stopColor="#F4C542" stopOpacity="0.1" />
          </LinearGradient>
        </Defs>
        <Path d={`M0 0 H${width} V236 H0 Z`} fill="url(#heroGradient)" />
        <Path
          d={`M0 204 C${width * 0.28} 236 ${width * 0.55} 190 ${width} 202`}
          fill="none"
          stroke="url(#goldCurve)"
          strokeWidth={3}
        />
        <Path
          d={`M0 218 C${width * 0.35} 244 ${width * 0.62} 204 ${width} 214`}
          fill="none"
          stroke="#F4C542"
          strokeOpacity={0.18}
          strokeWidth={1.5}
        />
      </Svg>

      {bannerUri ? (
        <Image source={{ uri: bannerUri }} style={StyleSheet.absoluteFillObject} contentFit="cover" />
      ) : null}
      <View style={styles.darkVeil} />
      <Animated.View style={[styles.darkVeil, { backgroundColor: '#000', opacity: scrimOpacity }]} />

      <Pressable onPress={onPickBanner} style={styles.imageButton} accessibilityLabel="Changer l’image de la bannière">
        <Ionicons name="image-outline" size={19} color="#FFFFFF" />
      </Pressable>
      {bannerUri ? (
        <Pressable onPress={onRemoveBanner} style={styles.removeButton} accessibilityLabel="Retirer l’image">
          <Ionicons name="close" size={14} color="#FFFFFF" />
        </Pressable>
      ) : null}

      <Animated.View style={[styles.copy, { opacity: copyOpacity }]}>
        <Text style={styles.greeting}>Bienvenue</Text>
        <Text style={styles.subtitle}>Votre journée avance bien !</Text>
      </Animated.View>

      <Animated.View style={[styles.ring, { transform: [{ scale: ringScale }] }]}>
        <Svg width={ringSize} height={ringSize}>
          <Circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth={stroke}
          />
          <AnimatedCircle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            fill="none"
            stroke={dayColors.gold}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={ringOffset}
            transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
          />
        </Svg>
        <View style={styles.ringCopy}>
          <Text style={styles.ringValue}>{completionPercent}%</Text>
          <Text style={styles.ringLabel}>{completedCount}/{totalActions}</Text>
        </View>
      </Animated.View>

      <Animated.View pointerEvents="none" style={[styles.compact, { opacity: compactOpacity }]}>
        <View style={styles.compactDot} />
        <Text style={styles.compactText}>Ma journée · {completionPercent}%</Text>
        <View style={styles.compactTrack}>
          <View style={[styles.compactFill, { width: `${completionPercent}%` }]} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: dayColors.card,
    borderColor: dayColors.border,
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  darkVeil: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  imageButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(3,17,31,0.55)',
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 999,
    borderWidth: 1,
    height: 34,
    justifyContent: 'center',
    position: 'absolute',
    right: 14,
    top: 14,
    width: 34,
  },
  removeButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(3,17,31,0.72)',
    borderRadius: 999,
    height: 24,
    justifyContent: 'center',
    position: 'absolute',
    right: 52,
    top: 19,
    width: 24,
  },
  copy: {
    bottom: 78,
    left: 17,
    position: 'absolute',
    right: 110,
  },
  greeting: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.7,
    lineHeight: 35,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 13,
    marginTop: 3,
  },
  ring: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
    right: 17,
    top: 72,
  },
  ringCopy: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
  },
  ringValue: {
    color: '#FFFFFF',
    fontSize: 23,
    fontWeight: '800',
  },
  ringLabel: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 12,
    marginTop: 1,
  },
  compact: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    left: 14,
    position: 'absolute',
    right: 14,
    top: 16,
  },
  compactDot: {
    backgroundColor: dayColors.gold,
    borderRadius: 999,
    height: 8,
    width: 8,
  },
  compactText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  compactTrack: {
    backgroundColor: 'rgba(255,255,255,0.20)',
    borderRadius: 99,
    flex: 1,
    height: 4,
    overflow: 'hidden',
  },
  compactFill: {
    backgroundColor: dayColors.gold,
    borderRadius: 99,
    height: '100%',
  },
});
