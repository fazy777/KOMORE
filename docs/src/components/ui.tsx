import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, radius, spacing, TOUCH, type } from '../theme';

export const Screen = ({ children }: { children: React.ReactNode }) => (
  <View style={{ flex: 1, backgroundColor: colors.cream }}>{children}</View>
);

export function Header({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <View style={s.header}>
      {onBack && (
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" hitSlop={12} style={{ minWidth: 32, minHeight: TOUCH, justifyContent: 'center' }}>
          <Text style={[type.title, { marginRight: spacing.md }]}>‹</Text>
        </Pressable>
      )}
      <Text style={type.title}>{title}</Text>
    </View>
  );
}

export const Card = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => (
  <View style={[s.card, style]}>{children}</View>
);

/** Baby-blue circle = tappable/identifying icon. Pass a glyph (swap for your icon set later). */
export const IconCircle = ({ glyph }: { glyph: string }) => (
  <View style={s.iconCircle}><Text style={{ color: colors.brown, fontSize: 14 }}>{glyph}</Text></View>
);

export function Stepper({ value, label, onMinus, onPlus, disabled }:
  { value: string; label: string; onMinus: () => void; onPlus: () => void; disabled?: boolean }) {
  return (
    <View style={s.row}>
      <Text style={[type.small, { flex: 1 }]}>{label}</Text>
      <StepBtn glyph="−" onPress={onMinus} disabled={disabled} a11y={`Decrease ${label}`} />
      <Text style={[type.body, s.stepValue]}>{value}</Text>
      <StepBtn glyph="+" onPress={onPlus} disabled={disabled} a11y={`Increase ${label}`} />
    </View>
  );
}
const StepBtn = ({ glyph, onPress, disabled, a11y }: { glyph: string; onPress: () => void; disabled?: boolean; a11y: string }) => (
  <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={a11y}
    style={[s.stepBtn, disabled && { opacity: 0.4 }]} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
    <Text style={{ color: colors.brown, fontSize: 16, fontWeight: '700' }}>{glyph}</Text>
  </Pressable>
);

export const PrimaryButton = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" style={[s.btn, { backgroundColor: colors.brown }]}>
    <Text style={[s.btnText, { color: colors.onBrown }]}>{label}</Text>
  </Pressable>
);
export const SecondaryButton = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" style={[s.btn, { backgroundColor: colors.babyBlue }]}>
    <Text style={[s.btnText, { color: colors.brown }]}>{label}</Text>
  </Pressable>
);
export const TextLink = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="link" style={{ alignSelf: 'center', minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: spacing.md }}>
    <Text style={[type.body, { fontWeight: '700', textDecorationLine: 'underline' }]}>{label}</Text>
  </Pressable>
);

export const ErrorNote = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <Card style={{ borderColor: colors.error }}>
    <Text style={[type.body, { color: colors.error }]}>{message}</Text>
    {onRetry && <TextLink label="Try again" onPress={onRetry} />}
  </Card>
);

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.md },
  card: { backgroundColor: colors.creamLight, borderRadius: radius.md, borderWidth: 1, borderColor: colors.creamBorder, padding: spacing.lg, marginHorizontal: spacing.lg, marginBottom: spacing.md },
  iconCircle: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: colors.babyBlue, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm },
  stepBtn: { width: 32, height: 32, borderRadius: radius.pill, backgroundColor: colors.babyBlue, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 64, textAlign: 'center', fontWeight: '700' },
  btn: { borderRadius: radius.md, minHeight: TOUCH, justifyContent: 'center', alignItems: 'center', marginHorizontal: spacing.lg, marginBottom: spacing.md },
  btnText: { fontSize: 16, fontWeight: '600' },
});
