import React, { useState, useCallback } from 'react';
import { View, StyleSheet, FlatList, RefreshControl, Alert } from 'react-native';
import { Text, Card, IconButton, FAB } from 'react-native-paper';
import { useFocusEffect } from 'expo-router';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { documentService } from '../../../src/services/document.service';
import { COLORS } from '../../../src/lib/constants';
import type { Document } from '../../../src/types';

export default function DocumentsScreen() {
  const { currentSociety, isAdmin } = useSociety();
  const [documents, setDocuments] = useState<Document[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  async function loadData() {
    if (!currentSociety) return;
    setDocuments(await documentService.getDocuments(currentSociety.id));
  }

  useFocusEffect(useCallback(() => { loadData(); }, [currentSociety]));

  async function onRefresh() { setRefreshing(true); await loadData(); setRefreshing(false); }

  function handleDelete(doc: Document) {
    Alert.alert('Delete Document', `Delete "${doc.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        await documentService.deleteDocument(doc.id);
        loadData();
      }},
    ]);
  }

  return (
    <View style={s.container}>
      <FlatList
        data={documents}
        keyExtractor={(item) => item.id}
        contentContainerStyle={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        renderItem={({ item }) => (
          <Card style={s.card}>
            <Card.Content style={s.cardRow}>
              <View style={s.icon}><Text style={s.iconText}>📄</Text></View>
              <View style={{ flex: 1 }}>
                <Text variant="titleSmall" style={s.docName}>{item.name}</Text>
                <Text style={s.docDate}>{new Date(item.uploaded_at).toLocaleDateString()}</Text>
                {item.mime_type && <Text style={s.docMeta}>{item.mime_type}</Text>}
              </View>
              {isAdmin && <IconButton icon="delete" iconColor={COLORS.danger} size={20} onPress={() => handleDelete(item)} />}
            </Card.Content>
          </Card>
        )}
        ListEmptyComponent={
          <View style={s.empty}><Text style={s.emptyIcon}>📂</Text><Text style={s.emptyText}>No documents yet</Text></View>
        }
        ListHeaderComponent={<Text style={s.count}>{documents.length} document{documents.length !== 1 ? 's' : ''}</Text>}
      />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  list: { padding: 16, paddingBottom: 80 },
  count: { color: COLORS.textLight, fontSize: 12, marginBottom: 8 },
  card: { marginBottom: 8, backgroundColor: COLORS.card, borderRadius: 12 },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  icon: { width: 40, height: 40, borderRadius: 8, backgroundColor: COLORS.secondary + '15', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  iconText: { fontSize: 20 },
  docName: { color: COLORS.text, fontWeight: '600' },
  docDate: { color: COLORS.textLight, fontSize: 12, marginTop: 2 },
  docMeta: { color: COLORS.textLight, fontSize: 11 },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { color: COLORS.textLight, fontSize: 16 },
});
