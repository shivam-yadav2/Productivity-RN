import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, Alert, Image, LayoutChangeEvent } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Search, X, FolderOpen, Plus } from 'lucide-react-native';
import { useDatabaseTables } from '../context/DatabaseContext';
import type { TableName } from '../database/db';
import { AppDocument } from '../types';
import { DocumentTile, estimateTileHeight, isImageDocument } from '../components/documents/DocumentTile';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { VaultView } from '../components/vault/VaultView';
import { RenameDocumentModal } from '../components/documents/RenameDocumentModal';
import { DocumentPreviewModal } from '../components/documents/DocumentPreviewModal';
import { Button, buttonIconColor, buttonTextColor } from '../components/ui/Button';
import { useTheme } from '../context/ThemeContext';
import { Spinner } from '../components/ui/Spinner';
import { HeaderActions } from '../components/ui/HeaderActions';
import { documentRepository } from '../database/repositories/documentRepo';
import { pickAndSaveDocument, shareDocument, deleteDocument } from '../services/documentStorage';
import { audioService } from '../services/audioService';
import { cn } from '../utils/cn';
import { ink } from '../utils/theme';
import { compareKeys } from '../utils/compare';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['documents'];

interface DocumentsScreenProps {
  /**
   * A document to open in the preview, e.g. one picked from global search. The nonce
   * makes picking the same document twice in a row still count as a new request.
   */
  previewRequest?: { documentId: string; nonce: number } | null;
}

const GAP = 10;

const DocumentsScreenImpl: React.FC<DocumentsScreenProps> = ({ previewRequest }) => {
  const db = useDatabaseTables(TABLES);
  const isDark = useTheme().resolvedTheme === 'dark';
  const [section, setSection] = useState<'FILES' | 'VAULT'>('FILES');
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingDoc, setRenamingDoc] = useState<AppDocument | null>(null);
  const [previewDoc, setPreviewDoc] = useState<AppDocument | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [boardWidth, setBoardWidth] = useState(0);
  // width / height of each image, measured once so tiles take their real proportions.
  const [aspects, setAspects] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!previewRequest) return;
    const doc = db.documents[previewRequest.documentId];
    if (doc) {
      setSection('FILES');
      setPreviewDoc(doc);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewRequest]);

  const documents = useMemo(() => {
    const all = Object.values(db.documents).sort((a, b) => compareKeys(b.createdAt, a.createdAt));
    if (!searchQuery.trim()) return all;
    const q = searchQuery.trim().toLowerCase();
    return all.filter((d) => d.name.toLowerCase().includes(q));
  }, [db.documents, searchQuery]);

  useEffect(() => {
    documents.forEach((d) => {
      if (!isImageDocument(d) || aspects[d.id] !== undefined) return;
      Image.getSize(
        d.uri,
        (w, h) => h > 0 && setAspects((prev) => (prev[d.id] ? prev : { ...prev, [d.id]: Math.min(2.2, Math.max(0.55, w / h)) })),
        () => setAspects((prev) => ({ ...prev, [d.id]: 1.3 }))
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documents]);

  const columnWidth = boardWidth > 0 ? (boardWidth - GAP) / 2 : 0;

  // Masonry: each tile goes to whichever column is currently shorter.
  const columns = useMemo(() => {
    const cols: { items: AppDocument[]; height: number }[] = [
      { items: [], height: 0 },
      { items: [], height: 0 },
    ];
    for (const d of documents) {
      const target = cols[0].height <= cols[1].height ? cols[0] : cols[1];
      target.items.push(d);
      target.height += estimateTileHeight(d, columnWidth || 160, aspects[d.id]) + GAP;
    }
    return cols;
  }, [documents, aspects, columnWidth]);

  const handleAddDocument = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const saved = await pickAndSaveDocument();
      if (saved) {
        audioService.playSuccessTone();
      }
    } catch (error: any) {
      Alert.alert('Could not add document', error?.message || 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRenameSave = (name: string) => {
    if (!renamingDoc) return;
    try {
      documentRepository.rename(renamingDoc.id, name);
      audioService.playSuccessTone();
      setRenamingDoc(null);
    } catch (error: any) {
      Alert.alert('Could not rename document', error?.message || 'Please try again.');
    }
  };

  const handleDelete = useCallback((doc: AppDocument) => {
    Alert.alert('Delete document?', `"${doc.name}" will be permanently removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteDocument(doc);
          audioService.triggerHaptic('light');
          setPreviewDoc((prev) => (prev?.id === doc.id ? null : prev));
        },
      },
    ]);
  }, []);

  // The preview modal is opened with a snapshot of the tapped document — re-derive it from
  // the live list so a rename made from inside the preview shows up immediately.
  const livePreviewDoc = previewDoc ? documents.find((d) => d.id === previewDoc.id) || null : null;

  return (
    <View className="flex-1">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: section === 'FILES' ? 96 : 32, gap: 12 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="flex-row items-center justify-between pt-1">
          <View className="flex-col flex-1">
            <Text accessibilityRole="header" className="text-xl font-bold text-ink-900 dark:text-ink-100 tracking-tight">
              Documents
            </Text>
            <Text className="text-xs text-ink-600 dark:text-ink-500">
              {section === 'FILES'
                ? `${documents.length} saved ${documents.length === 1 ? 'document' : 'documents'}`
                : 'Encrypted logins and passwords'}
            </Text>
          </View>
          <HeaderActions />
        </View>

        <SegmentedControl
          size="sm"
          accessibilityLabel="Documents section"
          segments={[
            { key: 'FILES', label: 'Files' },
            { key: 'VAULT', label: 'Vault' },
          ]}
          value={section}
          onChange={setSection}
        />

        {section === 'VAULT' ? (
          <VaultView />
        ) : (
          <>
            <View className="relative justify-center">
              <View className="absolute left-3 z-10">
                <Search size={16} color={ink[500]} />
              </View>
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search documents..."
                placeholderTextColor={ink[500]}
                accessibilityLabel="Search documents"
                className="w-full pl-9 pr-10 py-2.5 text-sm bg-surface dark:bg-surface-dark border border-ink-200 dark:border-ink-800 rounded-xl text-ink-900 dark:text-ink-100"
              />
              {searchQuery ? (
                <Pressable
                  onPress={() => setSearchQuery('')}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  hitSlop={12}
                  className="absolute right-1 p-1.5"
                >
                  <X size={16} color={ink[500]} />
                </Pressable>
              ) : null}
            </View>

            {documents.length === 0 ? (
              <View className="py-12 items-center justify-center bg-ink-50 dark:bg-ink-800/30 rounded-2xl border border-ink-200/60 dark:border-ink-800">
                <FolderOpen size={32} color={ink[500]} />
                <Text className="text-xs text-ink-600 dark:text-ink-400 mt-2 text-center px-6">
                  {searchQuery ? 'No documents match your search.' : 'No documents saved yet. Add one to get started.'}
                </Text>
              </View>
            ) : (
              <View
                onLayout={(e: LayoutChangeEvent) => setBoardWidth(e.nativeEvent.layout.width)}
                style={{ flexDirection: 'row', gap: GAP, alignItems: 'flex-start' }}
              >
                {columnWidth > 0 &&
                  columns.map((col, c) => (
                    <View key={c} style={{ width: columnWidth, gap: GAP }}>
                      {col.items.map((d) => (
                        <DocumentTile
                          key={d.id}
                          document={d}
                          width={columnWidth}
                          imageAspect={aspects[d.id]}
                          onPress={() => setPreviewDoc(d)}
                          onRename={() => setRenamingDoc(d)}
                          onDelete={() => handleDelete(d)}
                        />
                      ))}
                    </View>
                  ))}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {section === 'FILES' && (
        <Animated.View
          entering={FadeInDown.springify().damping(20).mass(0.9)}
          style={{ position: 'absolute', bottom: 16, left: 16, right: 16 }}
        >
          <View
            className="bg-surface/90 dark:bg-surface-dark/90 p-2 rounded-3xl border border-ink-200/80 dark:border-ink-800/80"
            style={{ elevation: 6, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8 }}
          >
            <Button variant="primary" onPress={handleAddDocument} disabled={isSaving} className="rounded-xl">
              {isSaving ? (
                <Spinner size={16} color={buttonIconColor('primary', isDark)} trackColor={isDark ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.3)'} />
              ) : (
                <Plus size={16} color={buttonIconColor('primary', isDark)} />
              )}
              <Text className={cn('text-sm font-bold ml-1', buttonTextColor.primary)}>
                {isSaving ? 'Adding…' : 'Add Document'}
              </Text>
            </Button>
          </View>
        </Animated.View>
      )}

      <RenameDocumentModal
        document={renamingDoc}
        isOpen={Boolean(renamingDoc)}
        onClose={() => setRenamingDoc(null)}
        onSave={handleRenameSave}
      />

      <DocumentPreviewModal
        document={livePreviewDoc}
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        onShare={() => livePreviewDoc && shareDocument(livePreviewDoc)}
        onRename={() => livePreviewDoc && setRenamingDoc(livePreviewDoc)}
        onDelete={() => livePreviewDoc && handleDelete(livePreviewDoc)}
      />
    </View>
  );
};

// Memoised: App re-renders whenever a sheet opens or closes, and that should not
// re-render every mounted tab behind it. App passes stable callbacks, so this holds.
export const DocumentsScreen = React.memo(DocumentsScreenImpl);
