import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Modal, Platform, StyleSheet, View } from 'react-native';
import { ToastOverlay } from '../notifications/NotificationCenter';
import type { PawPartyState } from '../types';

export interface DialogEntry {
  id: string;
  dismissible?: boolean | (() => boolean);
  onDismiss?: () => void;
  render: (close: () => void, liveState: PawPartyState | null) => React.ReactNode;
}

function isEntryDismissible(entry: DialogEntry | undefined): boolean {
  if (!entry) return false;
  if (typeof entry.dismissible === 'function') return entry.dismissible();
  return entry.dismissible !== false;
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
 * - Renders ONE native <Modal> container for the entire app so stacking dialogs
 *   works cleanly on Android with zero double-backdrop glitches.
 * - Renders ToastOverlay INSIDE the Modal when stack.length > 0 (and outside when
 *   empty) so poke/pat/action toasts are ALWAYS visible above dialogs on Android.
 * - Invokes onDismiss side-effects OUTSIDE React state updaters (StrictMode safe).
 */
export function DialogProvider({
  liveState,
  children,
}: {
  liveState: PawPartyState | null;
  children: React.ReactNode;
}) {
  const [stack, setStack] = useState<DialogEntry[]>([]);
  const stackRef = useRef<DialogEntry[]>(stack);
  stackRef.current = stack;

  const openDialog = useCallback((entry: DialogEntry) => {
    setStack(prev => {
      const idx = prev.findIndex(d => d.id === entry.id);
      if (idx >= 0) {
        const next = prev.filter(d => d.id !== entry.id);
        return [...next, entry];
      }
      return [...prev, entry];
    });
  }, []);

  const closeDialog = useCallback((id?: string) => {
    const cur = stackRef.current;
    if (cur.length === 0) return;
    const target = id ? cur.find(d => d.id === id) : cur[cur.length - 1];
    if (!target) return;
    setStack(prev => prev.filter(d => d.id !== target.id));
    target.onDismiss?.();
  }, []);

  const replaceDialog = useCallback((entry: DialogEntry) => {
    setStack(prev => {
      if (prev.length === 0) return [entry];
      return [...prev.slice(0, -1), entry];
    });
  }, []);

  const hasDialog = useCallback((id: string) => stackRef.current.some(d => d.id === id), []);

  // Android hardware back button dismisses topmost dismissible dialog
  useEffect(() => {
    if (Platform.OS !== 'android' || stack.length === 0) return;
    const sub = BackHandler?.addEventListener?.('hardwareBackPress', () => {
      const top = stackRef.current[stackRef.current.length - 1];
      if (top && isEntryDismissible(top)) {
        closeDialog(top.id);
      }
      return true;
    });
    return () => sub?.remove?.();
  }, [stack.length, closeDialog]);

  const value = useMemo(
    () => ({ stack, openDialog, closeDialog, replaceDialog, hasDialog }),
    [stack, openDialog, closeDialog, replaceDialog, hasDialog],
  );

  return (
    <DialogContext.Provider value={value}>
      {children}
      {stack.length === 0 && <ToastOverlay />}
      <Modal
        visible={stack.length > 0}
        transparent
        animationType="fade"
        onRequestClose={() => {
          const top = stackRef.current[stackRef.current.length - 1];
          if (top && isEntryDismissible(top)) {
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
          <ToastOverlay inModal />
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
