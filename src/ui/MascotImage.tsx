import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { dur, radius } from '../theme';
import { useReduceMotion } from './useReduceMotion';

/**
 * Lumi's poses, cut from the team's pose sheet by scripts/make-poses.py. The sheet has ten poses;
 * the other names (kept so callers can say what they mean) show the closest of the ten.
 */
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

type DrawnPose = 'happy' | 'celebrate' | 'love' | 'joy' | 'sad' | 'bored' | 'angry' | 'singing' | 'dance' | 'study';

type Props = {
  size?: number;
  /** Which pose to show. Sad and angry are kept for check-ins, not for the user's own states. */
  pose?: MascotPose;
  /**
   * 'full' is the whole body, for large spots (break result, Welcome, empty states, setup).
   * 'face' is the head-and-shoulders close-up, for round avatars.
   */
  variant?: 'full' | 'face';
  /** Gentle vertical bob, 3.6 second cycle. Used only on the model setup screen. */
  bob?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Names without their own art, and the pose that stands in for each. */
const ALIAS: Record<Exclude<MascotPose, DrawnPose>, DrawnPose> = {
  sleepy: 'bored', // lying down, heavy eyes
  idea: 'study', // thinking with a book
  confused: 'study',
  scared: 'sad',
  shy: 'happy',
  proud: 'dance', // one arm up
  playful: 'dance',
  wink: 'happy',
  running: 'love', // mid-stride
  sneeze: 'bored',
};

const LUMI = require('../../assets/mascot/lumi.png');
const POSES: Record<DrawnPose, number> = {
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
};
const FACES: Record<DrawnPose, number> = {
  happy: require('../../assets/mascot/poses/happy-face.png'),
  celebrate: require('../../assets/mascot/poses/celebrate-face.png'),
  love: require('../../assets/mascot/poses/love-face.png'),
  joy: require('../../assets/mascot/poses/joy-face.png'),
  sad: require('../../assets/mascot/poses/sad-face.png'),
  bored: require('../../assets/mascot/poses/bored-face.png'),
  angry: require('../../assets/mascot/poses/angry-face.png'),
  singing: require('../../assets/mascot/poses/singing-face.png'),
  dance: require('../../assets/mascot/poses/dance-face.png'),
  study: require('../../assets/mascot/poses/study-face.png'),
};

function drawn(pose: MascotPose): DrawnPose {
  return pose in POSES ? (pose as DrawnPose) : ALIAS[pose as Exclude<MascotPose, DrawnPose>];
}
const CYCLE = 3600;

/**
 * Lumi the red panda in one of the poses. The pose files are transparent cut-outs, so they sit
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
      <Image source={(variant === 'face' ? FACES : POSES)[drawn(pose)] ?? LUMI} style={styles.image} resizeMode="contain" fadeDuration={dur.short} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  image: { width: '100%', height: '100%' },
});
