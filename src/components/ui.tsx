import React, { ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { categoryIcons, categoryLabels, colors, fonts, radius, shadow, spacing } from '../theme';
import type { Category, WardrobeItem } from '../types';

export function Screen({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <SafeAreaView style={[styles.screen, style]} edges={['top', 'left', 'right']}>{children}</SafeAreaView>;
}

export function Logo({ size = 34, light = false }: { size?: number; light?: boolean }) {
  return (
    <View style={styles.logoRow}>
      <View style={[styles.logoMark, { width: size * 0.82, height: size * 0.82, borderRadius: size * 0.28 }]}>
        <Ionicons name="sparkles" size={size * 0.42} color={light ? colors.white : colors.primary} />
      </View>
      <Text style={[styles.logoText, { fontSize: size, color: light ? colors.white : colors.ink }]}>wardrop</Text>
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'light';
  icon?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const content = loading ? (
    <ActivityIndicator color={variant === 'primary' ? colors.white : colors.primary} />
  ) : (
    <View style={styles.buttonContent}>
      {icon ? <Ionicons name={icon} size={18} color={variant === 'primary' ? colors.white : colors.primary} /> : null}
      <Text style={[styles.buttonText, variant !== 'primary' && styles.buttonTextSecondary]}>{title}</Text>
    </View>
  );
  if (variant === 'primary') {
    return (
      <Pressable disabled={disabled || loading} onPress={onPress} style={({ pressed }) => [styles.buttonWrap, style, pressed && styles.pressed, disabled && styles.disabled]}>
        <LinearGradient colors={['#AC6C80', '#884A60']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.button}>
          {content}
        </LinearGradient>
      </Pressable>
    );
  }
  return (
    <Pressable
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'ghost' && styles.buttonGhost,
        variant === 'light' && styles.buttonLight,
        style,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {content}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, active }: { icon: keyof typeof Ionicons.glyphMap; onPress?: () => void; label?: string; active?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.iconButton, active && styles.iconButtonActive, pressed && styles.pressed]}>
      <Ionicons name={icon} size={20} color={active ? colors.white : colors.ink} />
      {label ? <Text style={[styles.iconButtonLabel, active && { color: colors.white }]}>{label}</Text> : null}
    </Pressable>
  );
}

export function TextField({ label, style, ...props }: TextInputProps & { label?: string; style?: StyleProp<TextStyle> }) {
  return (
    <View style={styles.fieldWrap}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.softMuted}
        style={[styles.input, style]}
        {...props}
      />
    </View>
  );
}

export function Chip({ title, active, onPress, icon }: { title: string; active?: boolean; onPress?: () => void; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      {icon ? <Ionicons name={icon} size={14} color={active ? colors.white : colors.muted} /> : null}
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{title}</Text>
    </Pressable>
  );
}

export function SectionTitle({ title, subtitle, action, onAction }: { title: string; subtitle?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {action ? <Pressable onPress={onAction}><Text style={styles.sectionAction}>{action}</Text></Pressable> : null}
    </View>
  );
}

export function EmptyState({ icon, title, text, action, onAction }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}><Ionicons name={icon} size={30} color={colors.primary} /></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
      {action ? <Button title={action} onPress={onAction} variant="secondary" style={{ marginTop: 18, minWidth: 170 }} /> : null}
    </View>
  );
}

export function ItemCard({ item, onPress, selected, compact }: { item: WardrobeItem; onPress?: () => void; selected?: boolean; compact?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.itemCard, compact && styles.itemCardCompact, selected && styles.itemCardSelected, pressed && styles.pressed]}>
      <View style={[styles.itemImageWrap, compact && styles.itemImageCompact]}>
        {item.image_url ? (
          <Image source={{ uri: item.image_url }} style={styles.itemImage} resizeMode="cover" />
        ) : (
          <LinearGradient colors={[item.color || colors.blush, colors.surfaceWarm]} style={styles.itemImage}>
            <Ionicons name={(categoryIcons[item.category] || 'shirt-outline') as keyof typeof Ionicons.glyphMap} size={compact ? 26 : 34} color="rgba(65,42,51,0.48)" />
          </LinearGradient>
        )}
        {selected ? <View style={styles.selectedBadge}><Ionicons name="checkmark" size={14} color={colors.white} /></View> : null}
        {item.owner_name ? <View style={styles.ownerBadge}><Text style={styles.ownerBadgeText}>{item.owner_name}</Text></View> : null}
      </View>
      <View style={styles.itemMeta}>
        <Text numberOfLines={1} style={styles.itemName}>{item.name}</Text>
        <Text numberOfLines={1} style={styles.itemSub}>{item.brand || categoryLabels[item.category]}</Text>
      </View>
    </Pressable>
  );
}

export function ColorDot({ color, selected, onPress }: { color: string; selected?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.colorDot, { backgroundColor: color }, selected && styles.colorDotSelected]}>
      {selected ? <Ionicons name="checkmark" size={14} color={color === '#F3F0EA' || color === '#E7D7C9' ? colors.ink : colors.white} /> : null}
    </Pressable>
  );
}

export function CategoryIcon({ category, size = 22 }: { category: Category; size?: number }) {
  return <Ionicons name={(categoryIcons[category] || 'shirt-outline') as keyof typeof Ionicons.glyphMap} size={size} color={colors.primary} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  logoMark: { backgroundColor: colors.blush, alignItems: 'center', justifyContent: 'center' },
  logoText: { fontFamily: fonts.display, letterSpacing: -1.1 },
  buttonWrap: { borderRadius: radius.full, overflow: 'hidden' },
  button: { minHeight: 52, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  buttonContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonText: { color: colors.white, fontFamily: fonts.semibold, fontSize: 15 },
  buttonTextSecondary: { color: colors.primary },
  buttonSecondary: { backgroundColor: colors.blush },
  buttonGhost: { backgroundColor: 'transparent', minHeight: 42 },
  buttonLight: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  pressed: { opacity: 0.76, transform: [{ scale: 0.99 }] },
  disabled: { opacity: 0.5 },
  iconButton: { minWidth: 42, height: 42, borderRadius: 21, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 12 },
  iconButtonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  iconButtonLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.ink },
  fieldWrap: { gap: 7 },
  fieldLabel: { fontFamily: fonts.medium, color: colors.ink, fontSize: 13, marginLeft: 3 },
  input: { minHeight: 52, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, paddingHorizontal: 16, color: colors.ink, fontFamily: fonts.regular, fontSize: 15 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontFamily: fonts.medium, color: colors.muted, fontSize: 12 },
  chipTextActive: { color: colors.white },
  sectionRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  sectionTitle: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 19, letterSpacing: -0.35 },
  sectionSubtitle: { fontFamily: fonts.regular, color: colors.muted, fontSize: 12, marginTop: 3 },
  sectionAction: { fontFamily: fonts.semibold, color: colors.primary, fontSize: 13 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 46, paddingHorizontal: 30 },
  emptyIcon: { width: 68, height: 68, borderRadius: 24, backgroundColor: colors.blush, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { fontFamily: fonts.semibold, fontSize: 18, color: colors.ink },
  emptyText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted, textAlign: 'center', marginTop: 7 },
  itemCard: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 7, borderWidth: 1, borderColor: colors.line, ...shadow },
  itemCardCompact: { width: 126, flex: 0, marginRight: 10 },
  itemCardSelected: { borderColor: colors.primary, borderWidth: 2 },
  itemImageWrap: { aspectRatio: 0.86, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceWarm },
  itemImageCompact: { aspectRatio: 0.9 },
  itemImage: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  itemMeta: { paddingHorizontal: 5, paddingTop: 9, paddingBottom: 5 },
  itemName: { fontFamily: fonts.semibold, fontSize: 12, color: colors.ink },
  itemSub: { fontFamily: fonts.regular, fontSize: 10, color: colors.muted, marginTop: 3 },
  selectedBadge: { position: 'absolute', right: 8, top: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  ownerBadge: { position: 'absolute', left: 7, bottom: 7, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 10, paddingHorizontal: 7,paddingVertical: 4 },
  ownerBadgeText: { fontFamily: fonts.medium, fontSize: 9, color: colors.primaryDark },
  colorDot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.white },
  colorDotSelected: { borderColor: colors.primaryDark, transform: [{ scale: 1.08 }] },
});