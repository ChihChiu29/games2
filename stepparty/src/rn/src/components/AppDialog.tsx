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
  const isStained = uiTheme === 'stained';
  const isDark = isCelestial || isPixel || isStained;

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
            borderRadius: isPixel ? 4 : isStained ? 10 : isSketch ? 14 : isClassic ? 18 : 24,
            borderWidth: isStained ? 3 : isPixel ? 2 : isSketch ? 2 : 1.5,
            borderBottomWidth: isStained ? 5 : isPixel ? 4 : isSketch ? 4 : 1.5,
            borderColor: isStained ? '#07070B' : isPixel ? '#53675E' : isSketch ? '#483D6B' : COLORS.border,
          },
        ]}
      >
        <View
          style={[
            dialogStyles.header,
            isCelestial && {
              backgroundColor: '#121116',
              borderBottomColor: 'rgba(232, 217, 178, 0.30)',
            },
            isPixel && {
              backgroundColor: '#111816',
              borderBottomColor: '#4D6057',
              borderBottomWidth: 2,
            },
            isStained && {
              backgroundColor: '#1A2454',
              borderBottomColor: '#07070B',
              borderBottomWidth: 2.5,
            },
          ]}
        >
          <View style={dialogStyles.headerLeft}>
            {!!icon && (
              <View
                style={[
                  dialogStyles.iconCircle,
                  { backgroundColor: COLORS.peach },
                  isPixel && { borderRadius: 3, borderWidth: 1.5, borderColor: '#53675E' },
                  isStained && { borderRadius: 7, borderWidth: 2, borderColor: '#07070B' },
                ]}
              >
                <Text style={{ fontSize: 18 }}>{icon}</Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  dialogStyles.title,
                  { color: isPixel ? '#E8D494' : COLORS.espresso },
                ]}
                numberOfLines={2}
              >
                {title}
              </Text>
              {!!subtitle && (
                <Text
                  style={[
                    dialogStyles.subtitle,
                    { color: COLORS.muted },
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
                isCelestial && { backgroundColor: 'rgba(232, 217, 178, 0.14)' },
                isPixel && {
                  backgroundColor: '#C85A50',
                  borderRadius: 3,
                  borderWidth: 1.5,
                  borderColor: '#0B0F0E',
                },
                isStained && {
                  backgroundColor: '#D92B3A',
                  borderRadius: 7,
                  borderWidth: 2,
                  borderColor: '#07070B',
                },
              ]}
            >
              <Text
                style={[
                  dialogStyles.closeBtnText,
                  { color: isDark ? '#FFFDF8' : COLORS.muted },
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
                backgroundColor: '#0A090E',
                borderTopColor: 'rgba(232, 217, 178, 0.24)',
              },
              isPixel && {
                backgroundColor: '#121917',
                borderTopColor: '#4D6057',
                borderTopWidth: 2,
              },
              isStained && {
                backgroundColor: '#0F1328',
                borderTopColor: '#07070B',
                borderTopWidth: 2.5,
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
