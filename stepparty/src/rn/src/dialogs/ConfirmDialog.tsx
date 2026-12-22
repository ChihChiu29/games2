import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { COLORS, styles } from '../theme';

export interface ConfirmDialogProps {
  icon?: string;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm?: () => void;
  onClose: () => void;
}

/** Standardized confirmation / info dialog replacing raw OS Alert.alert everywhere. */
export function ConfirmDialog({
  icon = '💬',
  title,
  message,
  confirmLabel = 'OK',
  cancelLabel,
  destructive = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <AppDialog
      icon={icon}
      title={title}
      onClose={onClose}
      footer={
        <View style={[styles.rowBetween, { gap: 8 }]}>
          {!!cancelLabel && (
            <TouchableOpacity style={[styles.outlineBtn, { flex: 1 }]} onPress={onClose}>
              <Text style={styles.outlineBtnText}>{cancelLabel}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[
              styles.primaryBtn,
              { flex: 1 },
              destructive && { backgroundColor: '#C0392B' },
            ]}
            onPress={() => {
              onClose();
              onConfirm?.();
            }}
          >
            <Text style={styles.primaryBtnText}>{confirmLabel}</Text>
          </TouchableOpacity>
        </View>
      }
    >
      <Text style={[styles.postBody, { marginTop: 0, color: COLORS.espresso }]}>{message}</Text>
    </AppDialog>
  );
}
