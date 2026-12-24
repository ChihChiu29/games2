import React, { useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { PetSprite } from '../components/PetSprite';
import { t3 } from '../i18n';
import { PawPartyBridge } from '../nativeBridge';
import { styles } from '../theme';
import type { PawPartyState } from '../types';

interface OnboardingScreenProps {
  state: PawPartyState;
}

export function OnboardingScreen({ state }: OnboardingScreenProps) {
  const lang = state.language;
  const [setupName, setSetupName] = useState(state.profile.displayName || '');
  const [setupRoom, setSetupRoom] = useState(state.profile.roomId || '');
  const [setupAvatarId, setSetupAvatarId] = useState('shiba');

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.pad}>
        <View style={styles.rowBetween}>
          <Text style={styles.brandTitle}>🐾 {t3(lang, 'PawParty', '爪步派對', '포파티')}</Text>
          <TouchableOpacity style={styles.iconPill} onPress={() => PawPartyBridge.toggleLanguage()}>
            <Text style={styles.iconPillText}>{lang === 'zh' ? '中文' : lang === 'ko' ? '한' : 'EN'}</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.mutedText}>
          {t3(
            lang,
            'Create your cute runner & join a room (no login)',
            '建立你的可愛角色並輸入房間代碼（免登入）',
            '귀여운 캐릭터를 만들고 방 코드를 입력하세요 (로그인 불필요)',
          )}
        </Text>
        {!!state.errorMessage && <Text style={styles.errorText}>{state.errorMessage}</Text>}
        <View style={[styles.card, { marginTop: 12 }]}>
          <Text style={styles.sectionTitle}>{t3(lang, 'Display Name', '暱稱', '닉네임')}</Text>
          <TextInput
            style={[styles.input, { marginTop: 6 }]}
            value={setupName}
            onChangeText={setSetupName}
            placeholder={t3(lang, 'e.g. Alex', '例如：小明', '예: 민수')}
            maxLength={24}
          />
          <Text style={[styles.sectionTitle, { marginTop: 12 }]}>{t3(lang, 'Room ID', '房間代碼', '방 코드')}</Text>
          <TextInput
            style={[styles.input, { marginTop: 6 }]}
            value={setupRoom}
            onChangeText={t => setSetupRoom(t.toUpperCase())}
            placeholder="e.g. WALKGROUP"
            autoCapitalize="characters"
            maxLength={20}
          />
          <Text style={[styles.sectionTitle, { marginTop: 12 }]}>{t3(lang, 'Choose Starter Pet', '選擇夥伴', '스타터 펫 선택')}</Text>
          <View style={styles.grid4}>
            {state.starterPresets.map(p => (
              <TouchableOpacity
                key={p.id}
                onPress={() => setSetupAvatarId(p.id)}
                style={[styles.petTile, setupAvatarId === p.id && styles.petTileActive]}
              >
                <PetSprite avatarType="preset" avatarId={p.id} size={44} animate={setupAvatarId === p.id} />
                <Text style={styles.tileLabel} numberOfLines={1}>{p.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity
            disabled={state.isLoading}
            style={[styles.primaryBtn, { marginTop: 16 }, state.isLoading && styles.disabledBtn]}
            onPress={() =>
              PawPartyBridge.completeOnboarding({
                displayName: setupName.trim() || 'Walker',
                avatarType: 'preset',
                avatarId: setupAvatarId,
                customMessages: ['', '', '', '', ''],
                roomId: setupRoom.trim() || 'WALKGROUP',
              })
            }
          >
            <Text style={styles.primaryBtnText}>
              {state.isLoading ? '...' : t3(lang, 'Start PawParty!', '開始爪步派對！', '포파티 시작하기!')}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
