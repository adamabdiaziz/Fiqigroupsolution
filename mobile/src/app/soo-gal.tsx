/**
 * Soo gal — one sign-in for everyone with an account. What happens next
 * depends on the role the database holds for that email:
 *   maamule / xisaabiye / guddi  → the staff workspace (after the 6-digit code)
 *   xubin                        → back to the public app, with "Aniga" showing
 *                                  their gifts and membership
 */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Radius } from '@/constants/theme';
import { can, useSession } from '@/lib/session';
import { Icon } from '@/ui/icon';
import { Button, Field, Notice, Screen, tap, Txt, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

export default function SignInScreen() {
  const { ready, session, needsCode, profile } = useSession();
  const toast = useToast();
  // Once signed in (and verified), go where this role belongs.
  useEffect(() => {
    if (!ready || !session || needsCode || !profile) return;
    if (can.staff(profile)) { toast(`Ku soo dhawoow, ${profile.full_name.split(' ')[0]}`); router.replace('/maamul'); }
    else { toast('Waad soo gashay'); router.replace('/aniga'); }
  }, [ready, session, needsCode, profile, toast]);
  return session && needsCode ? <Code /> : <SignIn />;
}

function Hero({ title, text }: { title: string; text: string }) {
  return (
    <View style={{ borderRadius: Radius.xl, overflow: 'hidden', height: 220 }}>
      <Image source={require('@/assets/images/photos/about.webp')} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} contentFit="cover" />
      <LinearGradient colors={['rgba(14,28,23,0.3)', 'rgba(14,28,23,0.94)']} style={{ position: 'absolute', inset: 0 }} />
      <View style={{ flex: 1, justifyContent: 'flex-end', padding: 20, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="shield" size={18} color="#E8C987" />
          <Text style={{ color: '#E8C987', fontSize: 11.5, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase' }}>Akoonka Fiqi Group</Text>
        </View>
        <Text style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: 28 }}>{title}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 14, lineHeight: 20 }}>{text}</Text>
      </View>
    </View>
  );
}

function SignIn() {
  const t = useTheme();
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!email.trim() || !pw) return setErr('Geli iimaylka iyo furaha.');
    setBusy(true); setErr(null);
    const e = await signIn(email, pw);
    setBusy(false);
    if (e) { tap('warning'); setErr(e); } else tap('success');
  };
  return (
    <Screen>
      <Animated.View entering={FadeInDown.duration(400)}>
        <Hero title="Soo gal" text="Xubnaha: tabarucyadaada iyo xubinnimadaada. Shaqaalaha: ansixinta, codsiyada iyo wada-hadallada." />
      </Animated.View>
      <Field label="Iimaylka" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="username" />
      <View>
        <Field label="Furaha" value={pw} onChangeText={setPw} secureTextEntry={!show} autoComplete="password" textContentType="password" onSubmitEditing={go} returnKeyType="go" />
        <Text onPress={() => setShow((v) => !v)} style={{ position: 'absolute', right: 14, top: 40, color: t.pri, fontWeight: '700', fontSize: 13 }}>{show ? 'Qari' : 'Muuji'}</Text>
      </View>
      {err ? <Notice tone="bad" text={err} /> : null}
      <Button title="Soo gal" icon="lock" loading={busy} onPress={go} />
      <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: Radius.md, backgroundColor: t.surface2 }}>
        <Icon name="help" size={17} color={t.muted} />
        <Txt v="small" style={{ flex: 1 }}>Akoon cusub lama sameysto — maamulaha ayaa ku casuuma. Furaha ma ilaawday? Maamulaha ayaa kuu diri kara xiriir cusub.</Txt>
      </View>
    </Screen>
  );
}

function Code() {
  const t = useTheme();
  const { verify, signOut } = useSession();
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const go = async (c = code) => {
    if (c.replace(/\D/g, '').length !== 6) return setErr('Geli 6-da lambar.');
    setBusy(true); setErr(null);
    const e = await verify(c);
    setBusy(false);
    if (e) { tap('warning'); setErr(e); setCode(''); } else tap('success');
  };
  return (
    <Screen>
      <Hero title="Xaqiijinta labaad" text="Fur barnaamijka xaqiijinta (Google ama Microsoft Authenticator) oo geli 6-da lambar ee Fiqi Group." />
      <Pressable onPress={() => input.current?.focus()} accessibilityLabel="Geli koodhka" style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
        {Array.from({ length: 6 }).map((_, i) => (
          <View key={i} style={{ width: 46, height: 58, borderRadius: 14, borderWidth: 1.5, borderColor: i === code.length ? t.pri : t.line2, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 26, fontWeight: '800', color: t.ink }}>{code[i] || ''}</Text>
          </View>
        ))}
      </Pressable>
      <TextInput ref={input} value={code} onChangeText={(v) => { const d = v.replace(/\D/g, '').slice(0, 6); setCode(d); setErr(null); if (d.length === 6) go(d); }}
        keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} autoFocus accessibilityLabel="Koodhka 6-da lambar"
        style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
      <Text style={{ textAlign: 'center', color: t.muted, fontSize: 13 }}>Koodhku wuxuu isbeddelaa 30-kii ilbiriqsi.</Text>
      {err ? <Notice tone="bad" text={err} /> : null}
      <Button title="Xaqiiji" icon="shield" loading={busy} onPress={() => go()} />
      <Button title="Ka bax" kind="ghost" onPress={signOut} />
    </Screen>
  );
}
