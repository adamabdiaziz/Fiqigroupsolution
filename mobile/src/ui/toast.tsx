/** A calm confirmation banner that slides in from the top, then leaves. */
import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from './icon';
import { tap, useTheme } from './kit';

type Toast = { id: number; text: string; tone: 'ok' | 'bad' };
const Ctx = createContext<(text: string, tone?: 'ok' | 'bad') => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const n = useRef(0);
  const ins = useSafeAreaInsets();
  const t = useTheme();
  const show = useCallback((text: string, tone: 'ok' | 'bad' = 'ok') => {
    const id = ++n.current;
    tap(tone === 'ok' ? 'success' : 'warning');
    setList((l) => [...l.slice(-1), { id, text, tone }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 2800);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <View pointerEvents="none" style={{ position: 'absolute', top: ins.top + 8, left: 16, right: 16, alignItems: 'center', gap: 8 }}>
        {list.map((x) => (
          <Animated.View key={x.id} entering={FadeInUp.springify().damping(18)} exiting={FadeOutUp.duration(200)}
            accessibilityLiveRegion="polite"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 520, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16,
              backgroundColor: x.tone === 'ok' ? (t.dark ? '#1E3A30' : '#1C3A30') : t.bad,
              shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 }}>
            <Icon name={x.tone === 'ok' ? 'checkCircle' : 'alert'} size={18} color="#fff" />
            <Text style={{ color: '#fff', fontSize: 14.5, fontWeight: '600', flexShrink: 1 }}>{x.text}</Text>
          </Animated.View>
        ))}
      </View>
    </Ctx.Provider>
  );
}
