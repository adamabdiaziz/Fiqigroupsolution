/**
 * Sugaya — decisions waiting. Approvers see expenses to approve (never their
 * own); everyone sees words of support and fundraiser pages to moderate and
 * families due a follow-up. A treasurer also sees what happened to their
 * own submissions.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { CaseRow, StaffHeader, StaffScroll } from '@/components/staff';
import { useDesk } from '@/lib/desk';
import { ago, money, today } from '@/lib/format';
import { useSession } from '@/lib/session';
import { friendly, supabase } from '@/lib/supabase';
import { Button, Card, Empty, Tag, Txt, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

const EXP_STATUS: Record<string, [string, 'ok' | 'warn' | 'bad' | 'mute']> = { qabyo: ['Qabyo', 'mute'], 'la gudbiyay': ['Sugaya', 'warn'], 'la ansixiyay': ['La ansixiyay', 'ok'], 'la diiday': ['La diiday', 'bad'] };

export default function Waiting() {
  const t = useTheme();
  const toast = useToast();
  const { profile } = useSession();
  const { desk, refreshing, refresh } = useDesk();
  const [busy, setBusy] = useState<string | null>(null);
  const approver = profile!.role === 'maamule' || profile!.role === 'guddi';
  const toApprove = (desk?.expenses || []).filter((e) => e.recorded_by !== profile!.id);
  const follow = (desk?.cases || []).filter((c) => c.status === 'la caawiyay' && c.follow_up_on && c.follow_up_on <= today());

  const moderate = async (table: string, id: string, status: string) => {
    setBusy(id + status);
    const { error } = await supabase.from(table).update({ status }).eq('id', id);
    setBusy(null);
    if (error) return toast(friendly(error, error.message), 'bad');
    toast(status === 'la ansixiyay' ? 'Waa la ansixiyay — dadweynaha ayaa arkaya' : 'Waa la diiday');
    refresh();
  };

  return (
    <StaffScroll refreshing={refreshing} onRefresh={refresh} header={<StaffHeader eyebrow="Go’aanno" title="Sugaya" sub="Kuwa ugu da’da weyn ayaa kor ka jira." />}>
      {approver ? (
        <View style={{ gap: 10 }}>
          <Txt v="eyebrow">Kharash sugaya ansixin · {toApprove.length}</Txt>
          {toApprove.length ? toApprove.map((e, i) => (
            <Animated.View key={e.id} entering={FadeInDown.delay(i * 40)}>
              <Card onPress={() => router.push({ pathname: '/portal/kharash/[id]', params: { id: e.id } })}>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Txt v="h3">{e.title}</Txt>
                    <Txt v="small">{[desk?.campaign[e.campaign_id], e.fund, desk?.person[e.recorded_by || '']].filter(Boolean).join(' · ')}</Txt>
                    {!e.receipt_url ? <Txt v="small" color={t.warn}>Rasiid lama lifaaqin</Txt> : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Txt v="num" style={{ fontSize: 17 }}>{money(e.amount, e.currency)}</Txt>
                    <Txt v="small">{ago(e.created_at)}</Txt>
                  </View>
                </View>
              </Card>
            </Animated.View>
          )) : <Card><Empty icon="checkCircle" title="Kharash sugaya ma jiro" /></Card>}
        </View>
      ) : null}

      {!approver && desk?.mine.length ? (
        <View style={{ gap: 10 }}>
          <Txt v="eyebrow">Kharashyadii aan gudbiyay</Txt>
          {desk.mine.slice(0, 10).map((e) => {
            const [l, tone] = EXP_STATUS[e.status] || [e.status, 'mute'];
            return (
              <Card key={e.id} pad={14}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                  <Txt v="h3" style={{ flex: 1 }}>{e.title}</Txt>
                  <Txt v="num">{money(e.amount, e.currency)}</Txt>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}><Tag text={l} tone={tone} /><Txt v="small">{desk.campaign[e.campaign_id]}</Txt></View>
              </Card>
            );
          })}
        </View>
      ) : null}

      {desk?.moderation.length ? (
        <View style={{ gap: 10 }}>
          <Txt v="eyebrow">Sugaya ansixin dadweyne · {desk.moderation.length}</Txt>
          {desk.moderation.map((m) => (
            <Card key={m.id} style={{ gap: 8 }}>
              <Txt v="h3">{m.title}</Txt>
              {m.text ? <Txt style={{ fontSize: 14.5, fontStyle: 'italic' }} numberOfLines={5}>“{m.text}”</Txt> : null}
              <Txt v="small">{desk.campaign[m.campaign_id]} · {ago(m.created_at)}</Txt>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title="Diid" kind="secondary" icon="x" small style={{ flex: 1 }} loading={busy === m.id + 'la diiday'} onPress={() => moderate(m.table, m.id, 'la diiday')} />
                <Button title={m.table === 'fundraisers' ? 'Ansixi' : 'Muuji'} icon="check" small style={{ flex: 1 }} loading={busy === m.id + 'la ansixiyay'} onPress={() => moderate(m.table, m.id, 'la ansixiyay')} />
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      <View style={{ gap: 10 }}>
        <Txt v="eyebrow">Dib u eegid maanta · {follow.length}</Txt>
        {follow.length ? follow.map((c) => <CaseRow key={c.id} c={c} />) : <Card><Empty icon="calendar" title="Dib u eegid maanta ma jirto" text="Marka caawimaad la bixiyo, qor taariikhda dib u eegidda — halkan ayay ka soo muuqanaysaa." /></Card>}
      </View>
    </StaffScroll>
  );
}
