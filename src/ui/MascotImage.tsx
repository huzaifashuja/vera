import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { dur, radius } from '../theme';
import { useReduceMotion } from './useReduceMotion';

/** Suki's poses, cut from the team's pose sheets by scripts/make-poses.mjs. */
export type MascotPose =
  | 'happy'
  | 'celebrate'
  | 'love'
  | 'joy'
  | 'sad'
  | 'bored'
  | 'angry'
  | 'singing'
  | 'dance'
  | 'study'
  | 'sleepy'
  | 'idea'
  | 'scared'
  | 'shy'
  | 'proud'
  | 'confused'
  | 'playful'
  | 'wink'
  | 'running'
  | 'sneeze';

type Props = {
  size?: number;
  /** Which pose to show. Sad, angry and sneeze are kept in assets but not used for user states. */
  pose?: MascotPose;
  /**
   * 'full' is the whole body, for large spots (break result, Welcome, empty states, setup).
   * 'face' is the head-and-shoulders close-up, for round avatars. Poses without a close-up
   * (sad, angry, sneeze) show the full file either way.
   */
  variant?: 'full' | 'face';
  /** Gentle vertical bob, 3.6 second cycle. Used only on the model setup screen. */
  bob?: boolean;
  style?: StyleProp<ViewStyle>;
};

const CAMEL = require('../../assets/mascot/camel.png');
const POSES: Record<MascotPose, number> = {
  happy: require('../../assets/mascot/poses/happy.png'),
  celebrate: require('../../assets/mascot/poses/celebrate.png'),
  love: require('../../assets/mascot/poses/love.png'),
  joy: require('../../assets/mascot/poses/joy.png'),
  sad: require('../../assets/mascot/poses/sad.png'),
  bored: require('../../assets/mascot/poses/bored.png'),
  angry: require('../../assets/mascot/poses/angry.png'),
  singing: require('../../assets/mascot/poses/singing.png'),
  dance: require('../../assets/mascot/poses/dance.png'),
  study: require('../../assets/mascot/poses/study.png'),
  sleepy: require('../../assets/mascot/poses/sleepy.png'),
  idea: require('../../assets/mascot/poses/idea.png'),
  scared: require('../../assets/mascot/poses/scared.png'),
  shy: require('../../assets/mascot/poses/shy.png'),
  proud: require('../../assets/mascot/poses/proud.png'),
  confused: require('../../assets/mascot/poses/confused.png'),
  playful: require('../../assets/mascot/poses/playful.png'),
  wink: require('../../assets/mascot/poses/wink.png'),
  running: require('../../assets/mascot/poses/running.png'),
  sneeze: require('../../assets/mascot/poses/sneeze.png'),
};
const FACES: Partial<Record<MascotPose, number>> = {
  happy: require('../../assets/mascot/poses/happy-face.png'),
  celebrate: require('../../assets/mascot/poses/celebrate-face.png'),
  love: require('../../assets/mascot/poses/love-face.png'),
  joy: require('../../assets/mascot/poses/joy-face.png'),
  bored: require('../../assets/mascot/poses/bored-face.png'),
  singing: require('../../assets/mascot/poses/singing-face.png'),
  dance: require('../../assets/mascot/poses/dance-face.png'),
  study: require('../../assets/mascot/poses/study-face.png'),
  sleepy: require('../../assets/mascot/poses/sleepy-face.png'),
  idea: require('../../assets/mascot/poses/idea-face.png'),
  scared: require('../../assets/mascot/poses/scared-face.png'),
  shy: require('../../assets/mascot/poses/shy-face.png'),
  proud: require('../../assets/mascot/poses/proud-face.png'),
  confused: require('../../assets/mascot/poses/confused-face.png'),
  playful: require('../../assets/mascot/poses/playful-face.png'),
  wink: require('../../assets/mascot/poses/wink-face.png'),
  running: require('../../assets/mascot/poses/running-face.png'),
};
const CYCLE = 3600;

/**
 * Suki the camel in one of the poses. The pose files are transparent cut-outs, so they sit
 * straight on whatever is behind them; a caller that wants a round crop passes the radius.
 */
export function MascotImage({ size = 160, pose = 'happy', variant = 'full', bob = false, style }: Props) {
  const reduce = useReduceMotion();
  const y = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!bob || reduce) {
      y.setValue(0);
      return;
    }
    const half = CYCLE / 2;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(y, { toValue: -6, duration: half, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(y, { toValue: 0, duration: half, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [bob, reduce, y]);

  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[{ width: size, height: size, borderRadius: radius.panel, overflow: 'hidden', transform: [{ translateY: y }] }, style]}
    >
      <Image source={(variant === 'face' ? FACES[pose] : undefined) ?? POSES[pose] ?? CAMEL} style={styles.image} resizeMode="contain" fadeDuration={dur.short} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  image: { width: '100%', height: '100%' },
});
