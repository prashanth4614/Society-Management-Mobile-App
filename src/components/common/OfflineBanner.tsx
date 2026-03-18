import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { Text } from 'react-native-paper';
import { useSyncContext } from '../../providers/SyncProvider';
import { COLORS } from '../../lib/constants';

export function OfflineBanner() {
  const { isOnline, isSyncing, pendingChanges } = useSyncContext();
  const slideAnim = useRef(new Animated.Value(-40)).current;

  const showBanner = !isOnline || isSyncing || (pendingChanges > 0 && isOnline);

  useEffect(() => {
    Animated.timing(slideAnim, {
      toValue: showBanner ? 0 : -40,
      duration: 250,
      useNativeDriver: true,
    }).start();
  }, [showBanner]);

  if (!showBanner) return null;

  let bg: string = COLORS.warning;
  let label = "You're offline \u2014 changes saved locally";

  if (isOnline && isSyncing) {
    bg = COLORS.secondary;
    label = 'Syncing...';
  } else if (isOnline && pendingChanges > 0) {
    bg = COLORS.secondary;
    label = `${pendingChanges} change${pendingChanges !== 1 ? 's' : ''} pending sync`;
  }

  return (
    <Animated.View style={[styles.banner, { backgroundColor: bg, transform: [{ translateY: slideAnim }] }]}>
      <Text style={styles.text}>{label}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    paddingVertical: 4,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  text: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
});
