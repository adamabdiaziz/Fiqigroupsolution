/** The public app: five short, concrete tabs (Apple HIG: navigation only, few items, always visible). */
import { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';

import { chatSeen, myChat, readPublic } from '@/lib/chat';
import { PillTabBar, type TabDef } from '@/ui/tabbar';

export default function PublicTabs() {
  const [unread, setUnread] = useState(0);
  // A small badge when the organisation has replied to this phone's chat.
  useEffect(() => {
    let alive = true;
    const check = async () => {
      const c = myChat();
      if (!c) return;
      try {
        const msgs = await readPublic(c.token, chatSeen.get());
        if (alive) setUnread(msgs.filter((m) => m.sender === 'shaqaale').length);
      } catch { /* offline */ }
    };
    check();
    const id = setInterval(check, 30_000);
    return () => { alive = false; clearInterval(id); };
  }, []);
  const tabs: TabDef[] = [
    { name: 'index', title: 'Hoyga', icon: 'home' },
    { name: 'ololeyaasha', title: 'Ololeyaal', icon: 'flag' },
    { name: 'bulshada', title: 'Bulshada', icon: 'people' },
    { name: 'wadahadal', title: 'Wada-hadal', icon: 'chat', badge: unread },
    { name: 'aniga', title: 'Aniga', icon: 'user' },
  ];
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <PillTabBar {...p} tabs={tabs} />}>
      {tabs.map((x) => <Tabs.Screen key={x.name} name={x.name} options={{ title: x.title }} listeners={x.name === 'wadahadal' ? { tabPress: () => setUnread(0) } : undefined} />)}
    </Tabs>
  );
}
