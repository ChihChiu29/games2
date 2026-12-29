import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS, getUiTheme } from '../theme';

export interface AppDialogProps {
  icon?: string;
  title: string;
  subtitle?: string;
  dismissible?: boolean;
  onClose?: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
  centerBody?: boolean;
  scrollEnabled?: boolean;
}

/**
 * Unified dialog visual template (design_principle.md §3):
 * Consistent rounded card, warm surface, standardized header with icon/title/X,
 * KeyboardAvoidingView + ScrollView body, and optional sticky footer.
 */
export function AppDialog({
  icon,
  title,
  subtitle,
  dismissible = true,
  onClose,
  footer,
  children,
  centerBody = false,
  scrollEnabled = true,
}: AppDialogProps) {
  const uiTheme = getUiTheme();
  const isSketch = uiTheme === 'sketch';
  const isClassic = uiTheme === 'classic';
  const isCelestial = uiTheme === 'celestial';
  const isPixel = uiTheme === 'pixel';

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={dialogStyles.kav}
    >
      <View
        style={[
          dialogStyles.card,
          {
            backgroundColor: COLORS.dialogSurface,
            borderRadius: isPixel ? 5 : isSketch ? 14 : isClassic ? 18 : 24,
            borderWidth: isPixel ? 2.5 : isSketch ? 2 : 1.5,
            borderBottomWidth: isPixel ? 5 : isSketch ? 4 : 1.5,
            borderColor: isPixel ? '#222639' : isSketch ? '#483D6B' : COLORS.border,
          },
        ]}
      >
        <View
          style={[
            dialogStyles.header,
            isCelestial && {
              backgroundColor: '#1B214A',
              borderBottomColor: 'rgba(240, 204, 118, 0.32)',
            },
            isPixel && {
              backgroundColor: '#2B3047',
              borderBottomColor: '#222639',
              borderBottomWidth: 2,
            },
          ]}
        >
          <View style={dialogStyles.headerLeft}>
            {!!icon && (
              <View
                style={[
                  dialogStyles.iconCircle,
                  { backgroundColor: COLORS.peach },
                  isPixel && { borderRadius: 4, borderWidth: 1.5, borderColor: '#222639' },
                ]}
              >
                <Text style={{ fontSize: 18 }}>{icon}</Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  dialogStyles.title,
                  { color: isPixel ? '#FFF7CC' : COLORS.espresso },
                ]}
                numberOfLines={2}
              >
                {title}
              </Text>
              {!!subtitle && (
                <Text
                  style={[
                    dialogStyles.subtitle,
                    { color: isPixel ? '#C5D0E6' : COLORS.muted },
                  ]}
                  numberOfLines={2}
                >
                  {subtitle}
                </Text>
              )}
            </View>
          </View>
          {dismissible && onClose && (
            <TouchableOpacity
              accessibilityLabel="Close"
              onPress={onClose}
              style={[
                dialogStyles.closeBtn,
                isCelestial && { backgroundColor: 'rgba(255, 255, 255, 0.12)' },
                isPixel && {
                  backgroundColor: '#E84A5F',
                  borderRadius: 3,
                  borderWidth: 1.5,
                  borderColor: '#222639',
                },
              ]}
            >
              <Text
                style={[
                  dialogStyles.closeBtnText,
                  { color: isPixel ? '#FFF' : COLORS.muted },
                ]}
              >
                ✕
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          style={dialogStyles.scroll}
          scrollEnabled={scrollEnabled}
          contentContainerStyle={[
            dialogStyles.body,
            centerBody && { alignItems: 'center' },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>

        {!!footer && (
          <View
            style={[
              dialogStyles.footer,
              isCelestial && {
                backgroundColor: '#131736',
                borderTopColor: 'rgba(240, 204, 118, 0.28)',
              },
              isPixel && {
                backgroundColor: '#EFECE0',
                borderTopColor: '#222639',
                borderTopWidth: 2,
              },
            ]}
          >
            {footer}
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const dialogStyles = StyleSheet.create({
  kav: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    maxHeight: '100%',
    backgroundColor: COLORS.dialogSurface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    elevation: 10,
    shadowColor: '#2B1810',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F5E8DE',
    backgroundColor: '#FFF9F4',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.peach,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.espresso,
  },
  subtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F5ECE5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.muted,
  },
  scroll: {
    width: '100%',
  },
  body: {
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  footer: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#F5E8DE',
    backgroundColor: '#FFFDF9',
  },
});
