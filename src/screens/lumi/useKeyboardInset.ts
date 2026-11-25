import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, type LayoutChangeEvent } from 'react-native';

/**
 * How much of the screen's bottom the keyboard covers, for a chat composer. Android draws edge to
 * edge here, so the window may or may not shrink when the keyboard opens; this measures both: the
 * keyboard height minus whatever the root view already lost, never below 0. Attach [onLayout] to
 * the screen's root view.
 */
export function useKeyboardInset(): { inset: number; open: boolean; onLayout: (e: LayoutChangeEvent) => void } {
  const [kb, setKb] = useState(0);
  const [height, setHeight] = useState(0);
  const full = useRef(0);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => setKb(e.endCoordinates?.height ?? 0));
    const hide = Keyboard.addListener(hideEvt, () => setKb(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height;
      // The tallest height seen with the keyboard closed is the full window.
      if (kb === 0 || h > full.current) full.current = Math.max(full.current, h);
      setHeight(h);
    },
    [kb],
  );

  const lost = full.current > 0 && height > 0 ? Math.max(0, full.current - height) : 0;
  const inset = kb > 0 ? Math.max(0, kb - lost) : 0;
  return { inset, open: kb > 0, onLayout };
}
