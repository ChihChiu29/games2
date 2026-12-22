import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BackHandler, Modal, Platform, StyleSheet, View } from 'react-native';
import type { PawPartyState } from '../types';

export interface DialogEntry {
  id: string;
  dismissible?: boolean;
  onDismiss?: () => void;
  render: (close: () => void, liveState: PawPartyState | null) => React.ReactNode;
}

interface DialogContextValue {
  stack: DialogEntry[];
  openDialog: (entry: DialogEntry) => void;
  closeDialog: (id?: string) => void;
  replaceDialog: (entry: DialogEntry) => void;
  hasDialog: (id: string) => boolean;
}

const DialogContext = createContext<DialogContextValue | null>(null);

/**
 * Real single-modal Dialog Stack (design_principle.md §3):
 * Renders ONE native <Modal> container for the entire app so stacking dialogs
 * (e.g., an incoming postcard arriving while another dialog is open) works
 * cleanly on Android with zero double-backdrop glitches.
 */
export function DialogProvider({
  liveState,
  children,
}: {
  liveState: PawPartyState | null;
  children: React.ReactNode;
}) {
  const [stack, setStack] = useState<DialogEntry[]>([]);

  const openDialog = useCallback((entry: DialogEntry) => {
    setStack(prev => {
      const idx = prev.findIndex(d => d.id === entry.id);
      if (idx >= 0) {
        // Update existing entry in place and move to top
        const next = prev.filter(d => d.id !== entry.id);
        return [...next, entry];
      }
      return [...prev, entry];
    });
  }, []);

  const closeDialog = useCallback((id?: string) => {
    setStack(prev => {
      if (prev.length === 0) return prev;
      if (!id) {
        const top = prev[prev.length - 1];
        top.onDismiss?.();
        return prev.slice(0, -1);
      }
      const target = prev.find(d => d.id === id);
      target?.onDismiss?.();
      return prev.filter(d => d.id !== id);
    });
  }, []);

  const replaceDialog = useCallback((entry: DialogEntry) => {
    setStack(prev => {
      if (prev.length === 0) return [entry];
      return [...prev.slice(0, -1), entry];
    });
  }, []);

  const hasDialog = useCallback((id: string) => stack.some(d => d.id === id), [stack]);

  // Android hardware back button dismisses topmost dismissible dialog
  useEffect(() => {
    if (Platform.OS !== 'android' || stack.length === 0) return;
    const sub = BackHandler?.addEventListener?.('hardwareBackPress', () => {
      const top = stack[stack.length - 1];
      if (top && top.dismissible !== false) {
        closeDialog(top.id);
      }
      return true;
    });
    return () => sub?.remove?.();
  }, [stack, closeDialog]);

  const value = useMemo(
    () => ({ stack, openDialog, closeDialog, replaceDialog, hasDialog }),
    [stack, openDialog, closeDialog, replaceDialog, hasDialog],
  );

  return (
    <DialogContext.Provider value={value}>
      {children}
      <Modal
        visible={stack.length > 0}
        transparent
        animationType="fade"
        onRequestClose={() => {
          const top = stack[stack.length - 1];
          if (top && top.dismissible !== false) {
            closeDialog(top.id);
          }
        }}
      >
        <View style={hostStyles.backdrop}>
          {stack.map((entry, idx) => {
            const isTop = idx === stack.length - 1;
            return (
              <View
                key={entry.id}
                pointerEvents={isTop ? 'auto' : 'none'}
                style={[
                  hostStyles.layer,
                  !isTop && hostStyles.underLayer,
                ]}
              >
                {entry.render(() => closeDialog(entry.id), liveState)}
              </View>
            );
          })}
        </View>
      </Modal>
    </DialogContext.Provider>
  );
}

export function useDialog(): DialogContextValue {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialog must be used inside DialogProvider');
  return ctx;
}

const hostStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(24, 14, 10, 0.50)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  layer: {
    position: 'absolute',
    top: 16,
    bottom: 16,
    left: 16,
    right: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  underLayer: {
    opacity: 0.35,
    transform: [{ scale: 0.96 }],
  },
});
