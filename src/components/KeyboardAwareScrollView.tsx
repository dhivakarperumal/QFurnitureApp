import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
} from 'react-native';
import type { ScrollViewInstance } from 'react-native';

type KeyboardAwareScrollViewProps = Omit<
  React.ComponentProps<typeof ScrollView>,
  'ref'
>;

export default function KeyboardAwareScrollView({
  contentContainerStyle,
  keyboardShouldPersistTaps,
  horizontal = false,
  ...props
}: KeyboardAwareScrollViewProps) {
  const scrollViewRef = useRef<ScrollViewInstance | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const keyboardDidShow = Keyboard.addListener('keyboardDidShow', event => {
      setKeyboardHeight(event.endCoordinates.height);
      if (horizontal) return;

      const focusedInput = TextInput.State.currentlyFocusedInput();
      if (focusedInput) {
        requestAnimationFrame(() =>
          scrollViewRef.current?.scrollResponderScrollNativeHandleToKeyboard(
            focusedInput,
            120,
            true,
          ),
        );
      }
    });
    const keyboardDidHide = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
    });

    return () => {
      keyboardDidShow.remove();
      keyboardDidHide.remove();
    };
  }, [horizontal]);

  const adjustedContentStyle = useMemo(() => {
    if (horizontal || !keyboardHeight) return contentContainerStyle;

    const currentStyle = StyleSheet.flatten(contentContainerStyle);
    const currentPadding =
      typeof currentStyle?.paddingBottom === 'number'
        ? currentStyle.paddingBottom
        : 0;

    return [
      contentContainerStyle,
      { paddingBottom: Math.max(currentPadding, keyboardHeight + 16) },
    ];
  }, [contentContainerStyle, horizontal, keyboardHeight]);

  return (
    <ScrollView
      {...props}
      ref={scrollViewRef}
      horizontal={horizontal}
      keyboardShouldPersistTaps={keyboardShouldPersistTaps ?? 'handled'}
      automaticallyAdjustKeyboardInsets={
        props.automaticallyAdjustKeyboardInsets ?? Platform.OS === 'ios'
      }
      contentContainerStyle={adjustedContentStyle}
    />
  );
}
