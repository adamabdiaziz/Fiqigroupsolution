/**
 * The tab bar shared by the public app and the staff workspace: white, a
 * soft line above, labels always shown (removing them hurts usability), and
 * the chosen tab sitting in a raised light-green key. Count badges are red.
 */
import { Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fonts } from '@/constants/theme';
import { Icon, type IconName } from './icon';
import { tap, useTheme } from './kit';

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
    <View style={{ backgroundColor: t.bg, borderTopWidth: 2, borderTopColor: t.line, paddingBottom: Math.max(ins.bottom, Platform.OS === 'web' ? 8 : 6) }}>
      <View style={{ flexDirection: 'row', maxWidth: 640, width: '100%', alignSelf: 'center', paddingHorizontal: 6, paddingTop: 6 }} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          const def = tabs.find((x) => x.name === route.name);
          if (!def) return null;
          const focused = state.index === i;
          return (
            <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: focused }}
              accessibilityLabel={def.badge ? `${def.title}, ${def.badge} cusub` : def.title}
              onPress={() => {
                const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !e?.defaultPrevented) { tap(); navigateToTab(route.key); }
              }}
              style={{ flex: 1, alignItems: 'center', gap: 2 }}>
              <View style={{ width: 54, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
                backgroundColor: focused ? t.priSoft : 'transparent', borderWidth: focused ? 2 : 0, borderBottomWidth: focused ? 3 : 0, borderColor: focused ? '#A8E3C5' : 'transparent' }}>
                <Icon name={def.icon} size={23} color={focused ? t.pri2 : t.muted} width={focused ? 2.4 : 1.9} />
                {def.badge ? (
                  <View style={{ position: 'absolute', top: -5, right: 2, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 5, backgroundColor: t.badBright,
                    alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: t.bg }}>
                    <Text style={{ color: '#fff', fontSize: 10.5, fontFamily: Fonts.black }}>{def.badge > 99 ? '99+' : def.badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text numberOfLines={1} style={{ fontSize: 11, fontFamily: focused ? Fonts.heavy : Fonts.bold, color: focused ? t.pri2 : t.muted }}>{def.title}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
