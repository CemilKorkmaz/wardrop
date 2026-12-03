import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../theme';

interface Props {
  uri?: string | null;
  color?: string | null;
  name?: string | null;
  size?: number;
}

export default function ProfileAvatar({ uri, color, name, size = 48 }: Props) {
  const initial = name?.trim()?.[0]?.toLocaleUpperCase('tr-TR') || '?';
  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color || colors.blush,
        },
      ]}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
      ) : (
        <Text style={[styles.initial, { fontSize: Math.max(14, size * 0.38) }]}>{initial}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  initial: { color: colors.primaryDark, fontFamily: fonts.semibold },
});