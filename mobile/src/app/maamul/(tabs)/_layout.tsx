/** Staff tabs — the same five-tab rhythm as the public app, in the dark workspace style, with live counts. */
import { Tabs } from 'expo-router';

import { useDesk } from '@/lib/desk';
import { PillTabBar, type TabDef } from '@/ui/tabbar';

export default function StaffTabs() {
  const { counts } = useDesk();
  const tabs: TabDef[] = [
    { name: 'index', title: 'Guudmar', icon: 'grid' },
    { name: 'sugaya', title: 'Sugaya', icon: 'inbox', badge: counts.approve + counts.follow },
    { name: 'codsiyada', title: 'Codsiyada', icon: 'hand', badge: counts.cases },
    { name: 'wadahadal', title: 'Wada-hadal', icon: 'chat', badge: counts.chat },
    { name: 'aniga', title: 'Aniga', icon: 'user' },
  ];
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <PillTabBar {...p} tabs={tabs} accent="staff" />}>
      {tabs.map((x) => <Tabs.Screen key={x.name} name={x.name} options={{ title: x.title }} />)}
    </Tabs>
  );
}
