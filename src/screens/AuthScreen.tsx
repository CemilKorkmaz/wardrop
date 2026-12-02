import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Logo, TextField } from '../components/ui';
import { useWardrobe } from '../context/WardrobeContext';
import { colors, fonts, radius, spacing } from '../theme';

export default function AuthScreen() {
  const { signIn, signUp, continueAsGuest } = useWardrobe();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'welcome' | 'signin' | 'signup'>('welcome');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email.trim() || password.length < 6) {
      Alert.alert('Bilgilerini kontrol et', 'Geçerli bir e-posta ve en az 6 karakterli bir şifre gir.');
      return;
    }
    if (mode === 'signup' && (!displayName.trim() || !username.trim())) {
      Alert.alert('Profilini tamamla', 'Adını ve bir kullanıcı adı seçmelisin.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup') await signUp(email, password, displayName, username);
      else await signIn(email, password);
    } catch (error: any) {
      Alert.alert(mode === 'signup' ? 'Hesap oluşturulamadı' : 'Giriş yapılamadı', error?.message ?? 'Lütfen tekrar dene.');
    } finally {
      setBusy(false);
    }
  }

  async function guest() {
    setBusy(true);
    try { await continueAsGuest(); } finally { setBusy(false); }
  }

  if (mode === 'welcome') {
    return (
      <View style={styles.welcome}>
        <LinearGradient colors={['#F4E5E7', '#F8F2EE', '#FAF7F6']} style={StyleSheet.absoluteFill} />
        <View style={[styles.welcomeTop, { paddingTop: insets.top + 24 }]}>
          <Logo size={31} />
          <View style={styles.beta}><Text style={styles.betaText}>ÖZEL BETA</Text></View>
        </View>
        <View style={styles.hero}>
          <View style={styles.heroOrb}><Ionicons name="sparkles" size={28} color={colors.primary} /></View>
          <Text style={styles.heroKicker}>DOLABININ YENİ HÂLİ</Text>
          <Text style={styles.heroTitle}>Giymeden önce{'\n'}<Text style={styles.heroTitleAccent}>kendinde gör.</Text></Text>
          <Text style={styles.heroText}>Kıyafetlerini dijitale taşı, 3D avatarında kombinle, arkadaşlarının dolabından ilham al.</Text>
        </View>
        <View style={[styles.welcomeActions, { paddingBottom: insets.bottom + 24 }]}>
          <Button title="Wardrop'a katıl" onPress={() => setMode('signup')} icon="arrow-forward" />
          <Button title="Zaten hesabım var" onPress={() => setMode('signin')} variant="light" />
          <Pressable onPress={guest} disabled={busy} style={styles.guestButton}><Text style={styles.guestText}>Önce keşfet · Misafir olarak devam et</Text></Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#F3E3E6', '#FAF7F6']} style={styles.formHero} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[styles.formContent, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 30 }]} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => setMode('welcome')} style={styles.back}><Ionicons name="chevron-back" size={22} color={colors.ink} /></Pressable>
          <Logo size={29} />
          <Text style={styles.formTitle}>{mode === 'signup' ? 'Stil profilini oluştur' : 'Tekrar hoş geldin'}</Text>
          <Text style={styles.formSubtitle}>{mode === 'signup' ? 'Dolabın, kombinlerin ve arkadaşların seninle kalsın.' : 'Dolabına ve kayıtlı kombinlerine kaldığın yerden devam et.'}</Text>
          <View style={styles.form}>
            {mode === 'signup' ? (
              <>
                <TextField label="Adın" value={displayName} onChangeText={setDisplayName} placeholder="Örn. Zeynep" autoCapitalize="words" />
                <TextField label="Kullanıcı adı" value={username} onChangeText={(v) => setUsername(v.toLowerCase())} placeholder="zeynep.style" autoCapitalize="none" autoCorrect={false} />
              </>
            ) : null}
            <TextField label="E-posta" value={email} onChangeText={setEmail} placeholder="sen@ornek.com" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
            <TextField label="Şifre" value={password} onChangeText={setPassword} placeholder="En az 6 karakter" secureTextEntry />
            <Button title={mode === 'signup' ? 'Hesabımı oluştur' : 'Giriş yap'} onPress={submit} loading={busy} icon={mode === 'signup' ? 'sparkles-outline' : 'arrow-forward'} />
          </View>
          <Pressable onPress={() => setMode(mode === 'signup' ? 'signin' : 'signup')} style={styles.switchMode}>
            <Text style={styles.switchText}>{mode === 'signup' ? 'Zaten hesabın var mı? ' : 'Wardrop’ta yeni misin? '}<Text style={styles.switchStrong}>{mode === 'signup' ? 'Giriş yap' : 'Hesap oluştur'}</Text></Text>
          </Pressable>
          <View style={styles.privacy}><Ionicons name="lock-closed-outline" size={14} color={colors.muted} /><Text style={styles.privacyText}>Dolabın yalnızca senin ve izin verdiğin arkadaşların arasında.</Text></View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  welcome: { flex: 1, backgroundColor: colors.background },
  welcomeTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  beta: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.full, backgroundColor: 'rgba(255,255,255,0.7)' },
  betaText: { fontFamily: fonts.bold, fontSize: 9, color: colors.primary, letterSpacing: 1.1 },
  hero: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.lg },
  heroOrb: { width: 64, height: 64, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.8)', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  heroKicker: { fontFamily: fonts.bold, fontSize: 10, color: colors.primary, letterSpacing: 2, marginBottom: 12 },
  heroTitle: { fontFamily: fonts.display, fontSize: 42, lineHeight: 49, color: colors.ink, letterSpacing: -1.3 },
  heroTitleAccent: { color: colors.primary, fontStyle: 'italic' },
  heroText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 24, color: colors.muted, marginTop: 20, maxWidth: 330 },
  welcomeActions: { paddingHorizontal: spacing.lg, gap: 11 },
  guestButton: { alignItems: 'center', paddingVertical: 13 },
  guestText: { fontFamily: fonts.medium, color: colors.muted, fontSize: 12 },
  container: { flex: 1, backgroundColor: colors.background },
  formHero: { position: 'absolute', top: 0, left: 0, right: 0, height: 250 },
  formContent: { paddingHorizontal: spacing.lg },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.75)', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  formTitle: { fontFamily: fonts.display, fontSize: 31, color: colors.ink, marginTop: 28, letterSpacing: -0.6 },
  formSubtitle: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.muted, marginTop: 8 },
  form: { gap: 16, marginTop: 28 },
  switchMode: { alignItems: 'center', marginTop: 24 },
  switchText: { fontFamily: fonts.regular, color: colors.muted, fontSize: 13 },
  switchStrong: { fontFamily: fonts.semibold, color: colors.primary },
  privacy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 32 },
  privacyText: { fontFamily: fonts.regular, color: colors.muted, fontSize: 10 },
});