import React from 'react';
import { Searchbar } from 'react-native-paper';
import { StyleSheet } from 'react-native';
import { COLORS } from '../../lib/constants';

interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}

export function SearchBar({ value, onChangeText, placeholder = 'Search...' }: SearchBarProps) {
  return (
    <Searchbar
      placeholder={placeholder}
      onChangeText={onChangeText}
      value={value}
      style={s.bar}
      inputStyle={s.input}
    />
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: COLORS.card, borderRadius: 12, elevation: 1, marginBottom: 12 },
  input: { fontSize: 14 },
});
