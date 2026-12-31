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
  const isDarkGlass = uiTheme === 'darkglass';
  const isRelief = uiTheme === 'relief';
  const isSketch = uiTheme === 'sketch';
  const isClassic = uiTheme === 'classic';
  const isCelestial = uiTheme === 'celestial';
  const isUkiyoe = uiTheme === 'ukiyoe';
  const isStained = uiTheme === 'stained';
  const isDark = isCelestial || isDarkGlass;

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
            borderRadius: isUkiyoe ? 6 : isStained ? 10 : isSketch ? 14 : isRelief ? 28 : isClassic ? 18 : 24,
            borderWidth: isStained ? 3 : isUkiyoe ? 2 : isSketch ? 2 : isRelief ? 2 : 1.5,
            borderBottomWidth: isStained ? 5 : isUkiyoe ? 4 : isSketch ? 4 : isRelief ? 4.5 : 1.5,
            borderColor: isRelief ? '#FFFFFF' : isStained ? '#161824' : isUkiyoe ? '#1A2636' : isSketch ? '#483D6B' : COLORS.border,
            borderBottomColor: isRelief ? '#AFA699' : undefined,
            borderRightColor: isRelief ? '#BDB4A7' : undefined,
            ...(isRelief ? { borderRightWidth: 3, elevation: 10 } : {}),
          },
        ]}
      >
        <View
          style={[
            dialogStyles.header,
            isDarkGlass && {
              backgroundColor: 'rgba(22, 32, 58, 0.96)',
              borderBottomColor: 'rgba(186, 214, 255, 0.22)',
            },
            isRelief && {
              backgroundColor: '#ECE8E1',
              borderBottomColor: '#C8C0B4',
              borderBottomWidth: 1.5,
            },
            isCelestial && {
              backgroundColor: '#121116',
              borderBottomColor: 'rgba(232, 217, 178, 0.30)',
            },
            isUkiyoe && {
              backgroundColor: '#F4E8D0',
              borderBottomColor: '#1A2636',
              borderBottomWidth: 2,
            },
            isStained && {
              backgroundColor: '#F3F6FF',
              borderBottomColor: '#161824',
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
                  isUkiyoe && { borderRadius: 4, borderWidth: 1.5, borderColor: '#1A2636' },
                  isStained && { borderRadius: 7, borderWidth: 2, borderColor: '#07070B' },
                  isRelief && {
                    backgroundColor: '#FAF8F4',
                    borderRadius: 18,
                    borderWidth: 1.5,
                    borderColor: '#FFFFFF',
                    borderBottomWidth: 3,
                    borderBottomColor: '#AFA699',
                    borderRightWidth: 2,
                    borderRightColor: '#BDB4A7',
                    elevation: 3,
                  },
                ]}
              >
                <Text style={{ fontSize: 18 }}>{icon}</Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  dialogStyles.title,
                  { color: isUkiyoe ? '#163A5F' : COLORS.espresso },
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
                isDarkGlass && { backgroundColor: 'rgba(186, 214, 255, 0.16)' },
                isRelief && {
                  backgroundColor: '#FAF8F4',
                  borderWidth: 1.25,
                  borderColor: '#FFFFFF',
                  borderBottomWidth: 2.5,
                  borderBottomColor: '#AFA699',
                  borderRightWidth: 1.5,
                  borderRightColor: '#BDB4A7',
                  elevation: 3,
                },
                isCelestial && { backgroundColor: 'rgba(232, 217, 178, 0.14)' },
                isUkiyoe && {
                  backgroundColor: '#C83E2B',
                  borderRadius: 4,
                  borderWidth: 1.5,
                  borderColor: '#1A2636',
                },
                isStained && {
                  backgroundColor: '#D62839',
                  borderRadius: 7,
                  borderWidth: 2,
                  borderColor: '#161824',
                },
              ]}
            >
              <Text
                style={[
                  dialogStyles.closeBtnText,
                  { color: isDark || isStained || isUkiyoe ? '#FFFDF8' : COLORS.muted },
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
              isDarkGlass && {
                backgroundColor: 'rgba(14, 21, 40, 0.96)',
                borderTopColor: 'rgba(165, 200, 255, 0.20)',
              },
              isRelief && {
                backgroundColor: '#ECE8E1',
                borderTopColor: '#C8C0B4',
                borderTopWidth: 1.5,
              },
              isCelestial && {
                backgroundColor: '#0A090E',
                borderTopColor: 'rgba(232, 217, 178, 0.24)',
              },
              isUkiyoe && {
                backgroundColor: '#F4E8D0',
                borderTopColor: '#1A2636',
                borderTopWidth: 2,
              },
              isStained && {
                backgroundColor: '#FAF6EE',
                borderTopColor: '#161824',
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
