import React from 'react';
import { View, Text, Pressable, Image } from 'react-native';
import { Edit2, Trash2 } from 'lucide-react-native';
import { AppDocument } from '../../types';
import { IconHelper } from '../ui/IconHelper';
import { PressableScale } from '../ui/PressableScale';
import { getDocumentIconName } from '../../services/documentStorage';
import { formatDateDisplay } from '../../utils/date';
import { useTheme } from '../../context/ThemeContext';
import { accent, inkMuted } from '../../utils/theme';

/** Height of the title / meta strip under each tile's preview. */
export const TILE_FOOTER_HEIGHT = 62;

export const isImageDocument = (d: AppDocument) =>
  d.mimeType.startsWith('image/') || /\.(png|jpe?g|gif|webp|heic)$/i.test(d.originalFileName);

type Palette = keyof typeof accent;

/** Non-image files get a coloured block, its colour and proportions set by file type. */
function blockFor(d: AppDocument): { palette: Palette; aspect: number } {
  const hint = `${d.mimeType} ${d.originalFileName}`;
  if (/pdf/i.test(hint)) return { palette: 'pink', aspect: 0.8 };
  if (/sheet|excel|csv|\.xlsx?$/i.test(hint)) return { palette: 'orange', aspect: 1.2 };
  if (/word|\.docx?$|text|markdown|json|\.txt$|\.md$/i.test(hint)) return { palette: 'blue', aspect: 0.95 };
  return { palette: 'purple', aspect: 1.1 };
}

/**
 * Estimated total height of a tile at `width` — what the masonry uses to decide which
 * column a tile goes in. Images use their real proportions once known (see the screen).
 */
export function estimateTileHeight(d: AppDocument, width: number, imageAspect: number | undefined): number {
  const aspect = isImageDocument(d) ? imageAspect ?? 1.3 : blockFor(d).aspect;
  return width / aspect + TILE_FOOTER_HEIGHT;
}

interface DocumentTileProps {
  document: AppDocument;
  width: number;
  /** width / height of the image, once measured. */
  imageAspect?: number;
  onPress: () => void;
  onRename: () => void;
  onDelete: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const DocumentTile: React.FC<DocumentTileProps> = React.memo(
  ({ document, width, imageAspect, onPress, onRename, onDelete }) => {
    const isDark = useTheme().resolvedTheme === 'dark';
    const image = isImageDocument(document);
    const { palette, aspect } = blockFor(document);
    const previewHeight = width / (image ? imageAspect ?? 1.3 : aspect);
    const colours = accent[palette];

    return (
      <PressableScale
        onPress={onPress}
        activeScale={0.98}
        dim={false}
        accessibilityRole="button"
        accessibilityLabel={`${document.name}, ${formatFileSize(document.sizeBytes)}`}
        accessibilityHint="Opens a preview"
        style={{ width }}
        className="rounded-3xl overflow-hidden bg-surface dark:bg-surface-dark border border-ink-200/70 dark:border-ink-800"
      >
        {image ? (
          <Image
            source={{ uri: document.uri }}
            style={{ width, height: previewHeight }}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
        ) : (
          <View
            style={{ width, height: previewHeight, backgroundColor: isDark ? colours.deep : colours.bg }}
            className="items-center justify-center"
          >
            <IconHelper
              name={getDocumentIconName(document.mimeType, document.originalFileName)}
              size={Math.min(44, width / 3)}
              color={isDark ? colours.bg : colours.deep}
            />
            <Text
              style={{ color: isDark ? colours.bg : colours.deep }}
              className="text-[11px] font-bold uppercase tracking-wider mt-2 opacity-70"
            >
              {(document.originalFileName.split('.').pop() || 'file').slice(0, 5)}
            </Text>
          </View>
        )}

        <View style={{ height: TILE_FOOTER_HEIGHT }} className="flex-row items-center pl-3 pr-1">
          <View className="flex-1 min-w-0">
            <Text numberOfLines={1} className="text-[13px] font-semibold text-ink-900 dark:text-ink-100">
              {document.name}
            </Text>
            <Text numberOfLines={1} className="text-[11px] text-ink-600 dark:text-ink-400 mt-0.5">
              {formatFileSize(document.sizeBytes)} · {formatDateDisplay(document.createdAt.split('T')[0])}
            </Text>
          </View>
          <View className="flex-row">
            <Pressable
              onPress={onRename}
              accessibilityRole="button"
              accessibilityLabel={`Rename ${document.name}`}
              className="w-9 h-11 items-center justify-center"
            >
              <Edit2 size={15} color={inkMuted(isDark)} />
            </Pressable>
            <Pressable
              onPress={onDelete}
              accessibilityRole="button"
              accessibilityLabel={`Delete ${document.name}`}
              className="w-9 h-11 items-center justify-center"
            >
              <Trash2 size={15} color={inkMuted(isDark)} />
            </Pressable>
          </View>
        </View>
      </PressableScale>
    );
  }
);

DocumentTile.displayName = 'DocumentTile';
