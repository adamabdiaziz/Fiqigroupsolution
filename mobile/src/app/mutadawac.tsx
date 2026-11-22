/** Noqo mutadawac — volunteer sign-up through submit_volunteer(). */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Share, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Space } from '@/constants/theme';
import { SITE } from '@/lib/config';
import { digits, isEmail } from '@/lib/format';
import { friendly, supabase } from '@/lib/supabase';
import { Icon } from '@/ui/icon';
import { Button, Card, Check, Chip, Field, Notice, Screen, tap, Txt, useTheme } from '@/ui/kit';

const SKILLS = ['Caafimaad', 'Waxbarasho', 'Gaadiid', 'Qaybinta gargaarka', 'Farsamada', 'Wacyigelin iyo nabad', 'Turjumaad', 'Xisaabaadka', 'Dhismo iyo dayactir', 'Wax kale'];
const WHEN = ['Subaxda', 'Galabta', 'Fiidka', 'Dhammaadka toddobaadka', 'Xaaladaha degdegga'];

export default function Volunteer() {
  const t = useTheme();
  const [skills, setSkills] = useState<string[]>([]);
  const [when, setWhen] = useState<string[]>([]);
  const [f, setF] = useState({ name: '', phone: '', email: '', area: '', note: '' });
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const toggle = (list: string[], set: (x: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const submit = async () => {
    setErr(null);
    if (!skills.length) return setErr('Dooro ugu yaraan hal xirfad.');
    if (f.name.trim().length < 2) return setErr('Geli magacaaga.');
    const d = digits(f.phone);
    if (d.length < 7 || d.length > 15) return setErr('Geli taleefan sax ah.');
    if (f.email.trim() && !isEmail(f.email)) return setErr('Iimaylku sax ma aha.');
    if (!consent) return setErr('Fadlan calaamadee oggolaanshaha.');
    setBusy(true);
    const { data, error } = await supabase.rpc('submit_volunteer', {
      p_full_name: f.name.trim(), p_phone: f.phone.trim(), p_email: f.email.trim() || null, p_area: f.area.trim() || null,
      p_skills: skills, p_availability: when, p_note: f.note.trim() || null, p_consent: true,
    });
    setBusy(false);
    if (error) { tap('warning'); return setErr(friendly(error, 'Lama diri karin. Isku day mar kale.')); }
    tap('success');
    setDone(String(data));
  };

  if (done) {
    return (
      <Screen top>
        <Animated.View entering={FadeIn.duration(260)} style={{ alignItems: 'center', gap: 14, paddingTop: 30 }}>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: t.pri, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="check" size={40} color={t.onPri} width={2.6} />
          </View>
          <Txt v="display" center>{done === 'la cusboonaysiiyay' ? 'Waa la cusboonaysiiyay' : `Mahadsanid, ${f.name.trim().split(' ')[0]}`}</Txt>
          <Txt center>{done === 'la cusboonaysiiyay' ? 'Horay ayaad isu diiwaan gelisay — waxaan ku darnay isbeddelladaada.' : 'Waad ku biirtay mutadawiciinta Fiqi Group. Xubin guddi ayaa kugu soo wacaysa toddobaad gudihiis.'}</Txt>
        </Animated.View>
        <Button title="Saaxiibbadaa u sheeg" icon="share" onPress={() => Share.share({ message: `Waxaan isu diiwaan geliyay mutadawac Fiqi Group. Adna ku soo biir: ${SITE}/mutadawac.html` })} />
        <Button title="Dib u noqo" kind="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen top>
      <Card pad={0} style={{ overflow: 'hidden' }}>
        <Image source={require('@/assets/images/photos/dhallinyaro-kulan.webp')} style={{ width: '100%', height: 190 }} contentFit="cover" />
        <View style={{ padding: Space.lg, gap: 6 }}>
          <Txt v="h1">Waqtigaaga ayaa nolol beddeli kara</Txt>
          <Txt>Dhakhtar, macallin, darawal, farsamo yaqaan ama gacmo shaqeeya — bulshadu way kuu baahan tahay.</Txt>
          <Txt v="small">Sawir tusaale ah · Muqdisho 2016 · AMISOM, CC0</Txt>
        </View>
      </Card>

      <View style={{ gap: 10 }}>
        <Txt v="h3">Maxaad ku caawin kartaa?</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {SKILLS.map((s) => <Chip key={s} label={s} on={skills.includes(s)} onPress={() => toggle(skills, setSkills, s)} />)}
        </View>
      </View>
      <View style={{ gap: 10 }}>
        <Txt v="h3">Goorma ayaad diyaar tahay?</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {WHEN.map((s) => <Chip key={s} label={s} on={when.includes(s)} onPress={() => toggle(when, setWhen, s)} />)}
        </View>
      </View>
      <Field label="Magacaaga" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} autoComplete="name" />
      <Field label="Taleefankaaga" value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} keyboardType="phone-pad" placeholder="61 xxx xxxx" />
      <Field label="Iimaylkaaga" optional value={f.email} onChangeText={(v) => setF({ ...f, email: v })} keyboardType="email-address" autoCapitalize="none" />
      <Field label="Halka aad joogto" optional value={f.area} onChangeText={(v) => setF({ ...f, area: v })} placeholder="Garoowe, Nugaal" />
      <Field label="Wax kale oo aad noo sheegto" optional multiline value={f.note} onChangeText={(v) => setF({ ...f, note: v })} />
      <Check value={consent} onChange={setConsent} label="Waxaan oggolahay in Fiqi Group ay xogtan u isticmaasho inay ila soo xiriirto oo ay hawl ii qorsheyso." />
      {err ? <Notice tone="bad" text={err} /> : null}
      <Button title="Isu diiwaan geli" icon="hand" loading={busy} onPress={submit} haptic="medium" />
    </Screen>
  );
}
