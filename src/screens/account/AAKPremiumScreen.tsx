import React, {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type {SettingsStackParamList} from '../../App';
import AccountScreenLayout, {
  AccountGlassCard,
} from '../../components/account/AccountScreenLayout';
import AppText from '../../components/ui/Text';
import {TVFocusable} from '../../components/tv';
import {useAAKTheme, useM3Colors} from '../../theme/M3PaletteContext';
import {
  AAK_BRAND,
  AAK_DARK_GLASS,
  AAK_LIGHT_GLASS,
} from '../../theme/tokens';
import {
  AAK_PREMIUM_PLANS,
  DEMO_PAYMENT_HISTORY_PREVIEW,
} from '../../lib/account/accountService';
import {useAccountStore} from '../../lib/zustand/accountStore';
import {showAppDialog} from '../../lib/zustand/appDialogStore';

type Props = NativeStackScreenProps<SettingsStackParamList, 'AAKPremium'>;

const COMPARISON_ROWS = [
  {
    feature: '4K / HDR Playback, Subtitles & Downloads',
    free: 'Included',
    premium: 'Included',
  },
  {
    feature: 'Offline Hardware Device Activation',
    free: 'Included',
    premium: 'Included',
  },
  {
    feature: 'Cloud Watch History & Library Sync',
    free: 'Local Only',
    premium: 'Coming Soon',
  },
  {
    feature: 'AAK Control Center Multi-Device Slots',
    free: '1 Device',
    premium: 'Up to 5 Devices',
  },
  {
    feature: 'Supporter Crown Badge & Cloud Backups',
    free: '—',
    premium: 'Included',
  },
] as const;

export default function AAKPremiumScreen({navigation: _navigation}: Props) {
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;

  const membership = useAccountStore(state => state.membership);
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'annual'>('annual');

  const activePlan =
    AAK_PREMIUM_PLANS.find(p => p.id === selectedPlan) ?? AAK_PREMIUM_PLANS[1];

  const handleBillingComingSoon = (actionTitle: string) => {
    showAppDialog({
      title: `${actionTitle} · Coming Soon`,
      message:
        'Subscription checkout (bKash, Nagad, Cards) and server-side AAK Control Center entitlement verification will launch in the cloud backend phase. No charges or fake upgrades are active.',
      actions: [{label: 'Got It', variant: 'primary'}],
    });
  };

  return (
    <AccountScreenLayout
      title="AAK Premium"
      subtitle="Membership & Cloud Benefits"
      badgeText="Coming Soon">
      {/* Hero Introduction Card */}
      <AccountGlassCard
        style={{
          backgroundColor: isDark
            ? 'rgba(217, 155, 48, 0.14)'
            : 'rgba(217, 155, 48, 0.12)',
          borderColor: 'rgba(217, 155, 48, 0.42)',
        }}>
        <View style={styles.heroHeader}>
          <View style={styles.crownCircle}>
            <MaterialCommunityIcons name="crown" size={26} color="#1A1305" />
          </View>
          <View style={{flex: 1}}>
            <AppText role="titleLargeEmphasized" style={{color: colors.onSurface}}>
              AAK Stream Premium
            </AppText>
            <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
              Designed for seamless multi-device cinema across phone, tablet & TV
            </AppText>
          </View>
        </View>
        <AppText role="bodySmall" style={{color: colors.onSurface, lineHeight: 19}}>
          All core local streaming, HDR playback, offline downloads, and provider
          extensions stay unlocked in Guest Mode. AAK Premium will add cloud
          synchronization, device management, and encrypted profile backups once
          our backend launches.
        </AppText>
      </AccountGlassCard>

      {/* Subscription Status Presentation */}
      <AccountGlassCard>
        <View style={styles.statusHeader}>
          <View style={{flex: 1}}>
            <AppText role="labelMedium" style={{color: colors.onSurfaceVariant}}>
              Current Subscription Status
            </AppText>
            <AppText role="titleMediumEmphasized" style={{color: colors.onSurface}}>
              {membership.isEntitled ? 'AAK Premium Active' : 'Free / Guest Access'}
            </AppText>
          </View>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: glass.pillFill,
                borderColor: glass.borderStrong,
              },
            ]}>
            <AppText role="labelSmall" style={{color: AAK_BRAND.accentGold}}>
              Billing Coming Soon
            </AppText>
          </View>
        </View>
        <View style={styles.renewalRow}>
          <TVFocusable
            onPress={() => handleBillingComingSoon('Manage Renewal')}
            borderRadius={12}
            style={[
              styles.smallStateBtn,
              {backgroundColor: glass.pillFill, borderColor: glass.border},
            ]}>
            <AppText role="labelMedium" style={{color: colors.onSurface}}>
              Renewal State
            </AppText>
          </TVFocusable>
          <TVFocusable
            onPress={() => handleBillingComingSoon('Cancel Subscription')}
            borderRadius={12}
            style={[
              styles.smallStateBtn,
              {backgroundColor: glass.pillFill, borderColor: glass.border},
            ]}>
            <AppText role="labelMedium" style={{color: colors.onSurfaceVariant}}>
              Cancellation State
            </AppText>
          </TVFocusable>
        </View>
      </AccountGlassCard>

      {/* Monthly & Annual Plan Presentation */}
      <View style={styles.planSelectorRow}>
        {AAK_PREMIUM_PLANS.map(plan => {
          const isSelected = plan.id === selectedPlan;
          return (
            <TVFocusable
              key={plan.id}
              onPress={() => setSelectedPlan(plan.id)}
              borderRadius={20}
              style={[
                styles.planCard,
                {
                  backgroundColor: isSelected
                    ? colors.primaryContainer
                    : glass.fillStrong,
                  borderColor: isSelected
                    ? AAK_BRAND.accentGold
                    : glass.borderStrong,
                },
              ]}>
              <View style={styles.planTopRow}>
                <AppText
                  role="labelLargeEmphasized"
                  style={{
                    color: isSelected
                      ? colors.onPrimaryContainer
                      : colors.onSurface,
                  }}>
                  {plan.id === 'annual' ? 'Annual' : 'Monthly'}
                </AppText>
                {plan.badge ? (
                  <View style={styles.valueBadge}>
                    <AppText
                      role="labelSmall"
                      style={{color: '#1A1305', fontWeight: '700'}}>
                      {plan.badge}
                    </AppText>
                  </View>
                ) : null}
              </View>
              <AppText
                role="titleLargeEmphasized"
                style={{
                  color: isSelected
                    ? colors.onPrimaryContainer
                    : colors.onSurface,
                }}>
                {plan.priceLabel}
              </AppText>
              <AppText
                role="labelSmall"
                style={{
                  color: isSelected
                    ? colors.onPrimaryContainer
                    : colors.onSurfaceVariant,
                }}>
                {plan.periodLabel}
              </AppText>
            </TVFocusable>
          );
        })}
      </View>

      {/* Membership Benefits */}
      <AccountGlassCard>
        <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
          {activePlan.name} Benefits
        </AppText>
        {activePlan.highlights.map(item => (
          <View key={item} style={styles.benefitRow}>
            <MaterialCommunityIcons
              name="check-decagram"
              size={18}
              color={AAK_BRAND.accentGold}
            />
            <AppText
              role="bodySmall"
              style={{color: colors.onSurface, flex: 1, lineHeight: 18}}>
              {item}
            </AppText>
          </View>
        ))}

        <TVFocusable
          onPress={() => handleBillingComingSoon(activePlan.name)}
          borderRadius={16}
          style={[styles.upgradeCta, {backgroundColor: AAK_BRAND.accentGold}]}>
          <MaterialCommunityIcons name="crown" size={19} color="#1A1305" />
          <AppText
            role="titleSmallEmphasized"
            style={{color: '#1A1305'}}>
            Continue with {activePlan.id === 'annual' ? 'Annual' : 'Monthly'} (Coming Soon)
          </AppText>
        </TVFocusable>
      </AccountGlassCard>

      {/* Plan Comparison */}
      <AccountGlassCard>
        <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
          Plan Comparison
        </AppText>
        <View style={[styles.compareHead, {borderBottomColor: glass.border}]}>
          <AppText
            role="labelSmall"
            style={{flex: 1.8, color: colors.onSurfaceVariant}}>
            Feature
          </AppText>
          <AppText
            role="labelSmall"
            style={{flex: 0.9, textAlign: 'center', color: colors.onSurfaceVariant}}>
            Free
          </AppText>
          <AppText
            role="labelSmall"
            style={{flex: 1, textAlign: 'right', color: AAK_BRAND.accentGold}}>
            Premium
          </AppText>
        </View>
        {COMPARISON_ROWS.map(row => (
          <View key={row.feature} style={styles.compareRow}>
            <AppText
              role="bodySmall"
              style={{flex: 1.8, color: colors.onSurface}}>
              {row.feature}
            </AppText>
            <AppText
              role="labelSmall"
              style={{
                flex: 0.9,
                textAlign: 'center',
                color: colors.onSurfaceVariant,
              }}>
              {row.free}
            </AppText>
            <AppText
              role="labelSmall"
              style={{
                flex: 1,
                textAlign: 'right',
                color: colors.onSurface,
              }}>
              {row.premium}
            </AppText>
          </View>
        ))}
      </AccountGlassCard>

      {/* Payment History UI */}
      <AccountGlassCard>
        <View style={styles.statusHeader}>
          <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
            Payment History
          </AppText>
          <AppText role="labelSmall" style={{color: colors.onSurfaceVariant}}>
            UI Preview
          </AppText>
        </View>
        {DEMO_PAYMENT_HISTORY_PREVIEW.map(entry => (
          <View
            key={entry.id}
            style={[
              styles.historyCard,
              {backgroundColor: glass.pillFill, borderColor: glass.border},
            ]}>
            <View style={{flex: 1, gap: 2}}>
              <AppText role="labelLargeEmphasized" style={{color: colors.onSurface}}>
                {entry.planLabel}
              </AppText>
              <AppText role="labelSmall" style={{color: colors.onSurfaceVariant}}>
                {entry.methodLabel} · {entry.dateLabel}
              </AppText>
            </View>
            <View style={{alignItems: 'flex-end'}}>
              <AppText role="labelMediumEmphasized" style={{color: colors.onSurface}}>
                {entry.amountLabel}
              </AppText>
              <AppText role="labelSmall" style={{color: AAK_BRAND.accentGold}}>
                {entry.statusLabel}
              </AppText>
            </View>
          </View>
        ))}
      </AccountGlassCard>
    </AccountScreenLayout>
  );
}

const styles = StyleSheet.create({
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  crownCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: AAK_BRAND.accentGold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  renewalRow: {
    flexDirection: 'row',
    gap: 10,
  },
  smallStateBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  planSelectorRow: {
    flexDirection: 'row',
    gap: 10,
  },
  planCard: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 14,
    gap: 4,
  },
  planTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  valueBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: AAK_BRAND.accentGold,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  upgradeCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    marginTop: 6,
  },
  compareHead: {
    flexDirection: 'row',
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    gap: 6,
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
