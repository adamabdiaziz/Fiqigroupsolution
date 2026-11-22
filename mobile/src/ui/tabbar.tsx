/**
 * The tab bar shared by the public app and the staff workspace. It sits
 * flush with the bottom edge like a system bar: paper background, one
 * hairline above, icons that thicken and darken when chosen. No floating
 * pill, no blur, no animated blob: it should feel like it belongs to the
 * phone, and get out of the way.
 */
import { Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './icon';
import { hair, tap, useTheme } from './kit';

export type TabDef = { name: string; title: string; icon: IconName; badge?: number };
/** The part of React Navigation's tab-bar props this bar uses. */
type BarProps = {
  state: { index: number; routes: { key: string; name: string }[] };
  emitter: { emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented?: boolean } };
  navigateToTab: (routeKey: string) => void;
};

export function PillTabBar({ state, emitter, navigateToTab, tabs }: BarProps & { tabs: TabDef[]; accent?: 'staff' }) {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: t.bg, borderTopWidth: hair, borderTopColor: t.line2, paddingBottom: Math.max(ins.bottom, Platform.OS === 'web' ? 8 : 6) }}>
      <View style={{ flexDirection: 'row', maxWidth: 640, width: '100%', alignSelf: 'center' }} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          const def = tabs.find((x) => x.name === route.name);
          if (!def) return null;
          const focused = state.index === i;
          const color = focused ? t.ink : t.muted;
          return (
            <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: focused }}
              accessibilityLabel={def.badge ? `${def.title}, ${def.badge} cusub` : def.title}
              onPress={() => {
                const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !e?.defaultPrevented) { tap(); navigateToTab(route.key); }
              }}
              style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 3, paddingTop: 8, paddingBottom: 2, opacity: pressed ? 0.6 : 1 })}>
              <View>
                <Icon name={def.icon} size={23} color={color} width={focused ? 2 : 1.5} />
                {def.badge ? (
                  <View style={{ position: 'absolute', top: -4, left: 15, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, backgroundColor: t.bad,
                    alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: t.bg }}>
                    <Text style={{ color: '#fff', fontSize: 10, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{def.badge > 99 ? '99+' : def.badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text numberOfLines={1} style={{ fontSize: 10.5, fontWeight: focused ? '600' : '400', color, letterSpacing: 0.1 }}>{def.title}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
