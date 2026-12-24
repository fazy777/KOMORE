import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export type BadgeTone = 'info' | 'success' | 'warning' | 'purple' | 'neutral';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
}

export const Badge: React.FC<BadgeProps> = ({ label, tone = 'info' }) => {
  const getToneStyle = () => {
    switch (tone) {
      case 'success':
        return { bg: '#DCFCE7', text: '#15803D', border: '#86EFAC' };
      case 'warning':
        return { bg: '#FEF3C7', text: '#B45309', border: '#FCD34D' };
      case 'purple':
        return { bg: '#F3E8FF', text: '#7E22CE', border: '#D8B4FE' };
      case 'neutral':
        return { bg: '#F1F5F9', text: '#647363', border: '#D7D8CC' };
      case 'info':
      default:
        return { bg: 'rgba(88, 129, 87, 0.12)', text: '#588157', border: '#28422B' };
    }
  };

  const currentTone = getToneStyle();

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: currentTone.bg, borderColor: currentTone.border },
      ]}
    >
      <Text style={[styles.text, { color: currentTone.text }]}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 12,
    fontWeight: '600',
  },
});
