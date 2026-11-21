import { BlurView } from 'expo-blur';
import { Tabs } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';


import { Icon, type IconName } from '@/ui/icon';
import { tap, useTheme } from '@/ui/kit';

const TABS: [string, string, IconName][] = [
  ['index', 'Hoyga', 'home'],
  ['ololeyaasha', 'Ololeyaasha', 'flag'],
  ['caawimaad', 'Caawimaad', 'hand'],
  ['ka-qayb', 'Ka qayb', 'heart'],
  ['portal', 'Portal', 'lock'],
];

export default function TabLayout() {
  const t = useTheme();

  return (
    <Tabs
      screenListeners={{ tabPress: () => tap() }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.pri,
        tabBarInactiveTintColor: t.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.1 },
        tabBarStyle: { position: 'absolute', borderTopColor: t.line, backgroundColor: Platform.OS === 'ios' ? 'transparent' : t.surface, height: Platform.OS === 'web' ? 64 : undefined },
        tabBarBackground: () => Platform.OS === 'ios'
          ? <BlurView tint={t.dark ? 'dark' : 'light'} intensity={85} style={StyleSheet.absoluteFill} />
          : <View style={[StyleSheet.absoluteFill, { backgroundColor: t.surface }]} />,
      }}>
      {TABS.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{
          title,
          tabBarIcon: ({ color, focused }) => (
            <View style={{ alignItems: 'center', justifyContent: 'center', width: 44, height: 28, borderRadius: 14, backgroundColor: focused ? t.priSoft : 'transparent' }}>
              <Icon name={icon} size={21} color={String(color)} width={focused ? 2 : 1.7} />
            </View>
          ),
        }} />
      ))}
    </Tabs>
  );
}
