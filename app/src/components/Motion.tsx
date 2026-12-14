import { Children, isValidElement, type ComponentProps, type ReactNode } from 'react';
import { Dimensions, Easing as RNEasing, type StyleProp, type ViewStyle } from 'react-native';
import { List } from 'react-native-paper';
import Animated, { Easing, FadeIn, Keyframe } from 'react-native-reanimated';

// AOSP motion. Activity transitions follow Android 14's frameworks/base/core/res/res/anim/activity_{open,close}_enter.xml:
// the incoming window shifts 10% of the width on the emphasized curve over 450 ms and fades in early.
// Only the incoming screen animates: the outgoing one is already unmounted, so there's no z-order to fight.
// Reanimated skips all of this when the phone's "Remove animations" setting is on (ReduceMotion.System).
export const EMPHASIZED = Easing.bezier(0.2, 0, 0, 1);
// Same curve for Paper's own (RN Animated) transitions, e.g. the bottom-bar scene switch.
export const EMPHASIZED_RN = RNEasing.bezier(0.2, 0, 0, 1);
const DURATION = 450;

export function screenEnter(back = false) {
  const dx = Dimensions.get('window').width * 0.1 * (back ? -1 : 1);
  return new Keyframe({
    0: { opacity: 0, transform: [{ translateX: dx }] },
    30: { opacity: 1, easing: Easing.linear },
    100: { transform: [{ translateX: 0 }], easing: EMPHASIZED },
  }).duration(DURATION);
}

// Content arriving inside a screen (first load, an expanded row): AOSP's short fade.
export const contentIn = FadeIn.duration(200).easing(EMPHASIZED);

// Paper indents accordion rows that have no left/right of their own. Copying those props onto the wrapper keeps
// Paper's decision (and the indent style it passes) exactly as it was without the animation.
function Fade({ style, children }: { style?: StyleProp<ViewStyle>; left?: unknown; right?: unknown; children: ReactNode }) {
  return <Animated.View entering={contentIn} style={style}>{children}</Animated.View>;
}

// List.Accordion whose rows fade in when it opens. Drop-in replacement.
export function Accordion({ children, ...props }: ComponentProps<typeof List.Accordion>) {
  return (
    <List.Accordion {...props}>
      {Children.map(children, (c) => isValidElement<{ left?: unknown; right?: unknown }>(c)
        ? <Fade left={c.props.left} right={c.props.right}>{c}</Fade> : c)}
    </List.Accordion>
  );
}
