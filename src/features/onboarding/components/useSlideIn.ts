import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, useWindowDimensions } from 'react-native';

export const SLIDE_MS = 260;

/**
 * Horizontal slide for the onboarding steps: each time `stepKey` changes the content starts one
 * screen width to the right (forward) or left (back) and slides to rest. Skipped when the user
 * has Reduce Motion on. Uses React Native's own Animated (native driver), which is all a
 * one-off translate needs.
 */
export function useSlideIn(stepKey: string, direction: 1 | -1) {
  const { width } = useWindowDimensions();
  const [offset] = useState(() => new Animated.Value(0));
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(enabled);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    offset.setValue(direction * width);
    const animation = Animated.timing(offset, {
      toValue: 0,
      duration: SLIDE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
    // Only a step change should slide; width and direction are read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey]);

  return { transform: [{ translateX: offset }] };
}
