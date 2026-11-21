/**
 * The floating tab bar shared by the public app and the staff workspace:
 * a rounded, blurred pill above the home indicator, with an animated
 * highlight behind the active icon and an optional count badge.
 */
import { BlurView } from 'expo-blur';
import { Platform, Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './icon';
import { tap, useTheme } from './kit';

export type TabDef = { name: string; title: string; icon: IconName; badge?: number };
/** The part of React Navigation's tab-bar props this bar uses. */
type BarProps = {
  state: { index: number; routes: { key: string; name: string }[] };
  emitter: { emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented?: boolean } };
  navigateToTab: (routeKey: string) => void;
};

export function PillTabBar({ state, emitter, navigateToTab, tabs, accent }: BarProps & { tabs: TabDef[]; accent?: 'staff' }) {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  const staff = accent === 'staff';
  const bg = staff ? (t.dark ? '#0F1E19' : '#14261F') : t.surface;
  const ink = staff ? 'rgba(255,255,255,0.62)' : t.muted;
  const on = staff ? '#E8C987' : t.pri;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(ins.bottom, 10) + 4, alignItems: 'center' }}>
      <View style={{ width: '92%', maxWidth: 560, borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: staff ? 'rgba(255,255,255,0.08)' : t.line,
        shadowColor: '#000', shadowOpacity: t.dark ? 0.5 : 0.14, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 12,
        backgroundColor: Platform.OS === 'ios' && !staff ? 'transparent' : bg }}>
        {Platform.OS === 'ios' && !staff ? <BlurView tint={t.dark ? 'dark' : 'light'} intensity={90} style={{ position: 'absolute', inset: 0 }} /> : null}
        <View style={{ flexDirection: 'row', paddingHorizontal: 6, paddingVertical: 7 }}>
          {state.routes.map((route, i) => {
            const def = tabs.find((x) => x.name === route.name);
            if (!def) return null;
            const focused = state.index === i;
            return (
              <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={def.title}
                onPress={() => {
                  tap();
                  const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!focused && !e?.defaultPrevented) navigateToTab(route.key);
                }}
                style={{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 }}>
                <Highlight focused={focused} color={staff ? 'rgba(232,201,135,0.16)' : t.priSoft}>
                  <Icon name={def.icon} size={21} color={focused ? on : ink} width={focused ? 2.1 : 1.7} />
                  {def.badge ? (
                    <View style={{ position: 'absolute', top: -8, right: -15, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, backgroundColor: staff ? '#E8C987' : t.bad,
                      alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: bg }}>
                      <Text style={{ color: staff ? '#14261F' : '#fff', fontSize: 10, fontWeight: '800' }}>{def.badge > 99 ? '99+' : def.badge}</Text>
                    </View>
                  ) : null}
                </Highlight>
                <Text numberOfLines={1} style={{ fontSize: 10.5, fontWeight: focused ? '800' : '600', color: focused ? (staff ? '#fff' : t.ink) : ink }}>{def.title}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function Highlight({ focused, color, children }: { focused: boolean; color: string; children: React.ReactNode }) {
  const st = useAnimatedStyle(() => ({ opacity: withSpring(focused ? 1 : 0), transform: [{ scaleX: withSpring(focused ? 1 : 0.6) }] }));
  return (
    <View style={{ width: 52, height: 30, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ position: 'absolute', inset: 0, borderRadius: 15, backgroundColor: color, zIndex: 0 }, st]} />
      <View style={{ zIndex: 1, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
    </View>
  );
}
