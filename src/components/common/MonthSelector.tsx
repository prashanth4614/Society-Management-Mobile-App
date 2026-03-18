import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Text } from 'react-native-paper';
import { COLORS } from '../../lib/constants';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface MonthSelectorProps {
  year: number;
  month: number;
  onChange: (year: number, month: number) => void;
}

export function MonthSelector({ year, month, onChange }: MonthSelectorProps) {
  function prev() { month === 1 ? onChange(year - 1, 12) : onChange(year, month - 1); }
  function next() { month === 12 ? onChange(year + 1, 1) : onChange(year, month + 1); }

  return (
    <View style={s.container}>
      <TouchableOpacity onPress={prev} style={s.arrowBtn} activeOpacity={0.6}>
        <Text style={s.arrowText}>‹</Text>
      </TouchableOpacity>

      <View style={s.center}>
        <Text style={s.month}>{MONTHS[month - 1]}</Text>
        <Text style={s.year}>{year}</Text>
      </View>

      <TouchableOpacity onPress={next} style={s.arrowBtn} activeOpacity={0.6}>
        <Text style={s.arrowText}>›</Text>
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: '#eef3f8',
    borderRadius: 10,
    paddingVertical: 4,
    paddingHorizontal: 3,
  },
  arrowBtn: {
    width: 36, height: 36, borderRadius: 8,
    backgroundColor: COLORS.secondary + '10',
    justifyContent: 'center', alignItems: 'center',
  },
  arrowText: {
    fontSize: 28, color: COLORS.secondary, fontWeight: '300', marginTop: -2,
  },
  center: {
    flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6,
    paddingHorizontal: 20,
  },
  month: {
    fontSize: 17, fontWeight: '800', color: COLORS.primary, letterSpacing: 0.3,
  },
  year: {
    fontSize: 14, fontWeight: '500', color: COLORS.textLight,
  },
});
