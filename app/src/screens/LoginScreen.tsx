import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { Button, HelperText, Text, TextInput } from 'react-native-paper';
import { signIn } from '../api/auth';
import type { LoginSession } from '../api/client';

export default function LoginScreen({ onDone }: { onDone: (s: LoginSession) => void }) {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true); setErr(null);
    try { onDone(await signIn(user.trim(), pass)); }
    catch (e: any) { setErr(e?.message ?? 'Giriş başarısız'); }
    finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.body}>
        <Text variant="displaySmall" style={styles.title}>İTÜ'm</Text>
        <Text variant="bodyMedium" style={styles.sub}>İTÜ hesabınla bir kez giriş yap.</Text>
        <TextInput mode="outlined" label="Kullanıcı adı" value={user} onChangeText={setUser}
          autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" right={<TextInput.Affix text="@itu.edu.tr" />} />
        <TextInput mode="outlined" label="Şifre" value={pass} onChangeText={setPass} secureTextEntry={!show}
          autoComplete="password" textContentType="password" onSubmitEditing={submit}
          right={<TextInput.Icon icon={show ? 'eye-off' : 'eye'} onPress={() => setShow(!show)} accessibilityLabel="Şifreyi göster" />} />
        <HelperText type="error" visible={!!err}>{err}</HelperText>
        <Button mode="contained" onPress={submit} loading={busy} disabled={busy || !user || !pass}>Giriş yap</Button>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontWeight: '700' },
  sub: { opacity: 0.7, marginBottom: 12 },
});
