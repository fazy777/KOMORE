import React, {useState} from 'react';
import {Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootStackParamList} from '../../types/navigation';
import {supabase} from '../../config/supabase';
import {EMAIL_CONFIRMATION_REDIRECT} from '../../config/authLinks';
import {Button} from '../../components/Button';

type Props = NativeStackScreenProps<RootStackParamList, 'Auth'>;

export const AuthScreen: React.FC<Props> = ({navigation}) => {
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const resendConfirmation = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      Alert.alert('Check your email', 'Enter the email address you used to create your account.');
      return;
    }
    setBusy(true);
    try {
      const {error} = await supabase.auth.resend({
        type: 'signup',
        email: normalizedEmail,
        options: {emailRedirectTo: EMAIL_CONFIRMATION_REDIRECT},
      });
      if (error) throw error;
      Alert.alert('Confirmation email sent', 'Open the newest confirmation link on this device to return to Komore.');
    } catch (error: any) {
      Alert.alert('Could not resend email', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      Alert.alert('Check your email', 'Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      Alert.alert('Password too short', 'Use at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup') {
        const {data, error} = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {emailRedirectTo: EMAIL_CONFIRMATION_REDIRECT},
        });
        if (error) throw error;
        if (!data.session) {
          Alert.alert('Check your inbox', 'We sent a confirmation link. Open it on this device; it should return you to Komore. If you are not signed in automatically, choose “I have an account” and sign in.');
          setMode('signin');
          return;
        }
        navigation.replace('Onboarding');
      } else {
        const {error} = await supabase.auth.signInWithPassword({email: normalizedEmail, password});
        if (error) throw error;
        navigation.replace('Onboarding');
      }
    } catch (error: any) {
      Alert.alert(mode === 'signup' ? 'Could not create account' : 'Could not sign in', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.mark}><Text style={styles.leaf}>✦</Text></View>
        <Text style={styles.eyebrow}>KOMORE · YOUR STUDY SPACE</Text>
        <Text style={styles.title}>{mode === 'signup' ? 'Create your account' : 'Welcome back'}</Text>
        <Text style={styles.copy}>Your profile and study data will be linked to this account and available when you sign in on another device.</Text>
        <Text style={styles.label}>Email</Text>
        <TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" placeholder="you@example.com" placeholderTextColor="#8A9287" />
        <Text style={styles.label}>Password</Text>
        <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry textContentType={mode === 'signup' ? 'newPassword' : 'password'} placeholder="At least 8 characters" placeholderTextColor="#8A9287" />
        <Button title={mode === 'signup' ? 'Create account' : 'Sign in'} onPress={() => void submit()} loading={busy} style={styles.submit} />
        <TouchableOpacity style={styles.modeButton} onPress={() => setMode(mode === 'signup' ? 'signin' : 'signup')}>
          <Text style={styles.modeText}>{mode === 'signup' ? 'Already registered? Sign in' : 'New to Komore? Create an account'}</Text>
        </TouchableOpacity>
        {mode === 'signin' && (
          <TouchableOpacity style={styles.resendButton} onPress={() => void resendConfirmation()} disabled={busy}>
            <Text style={styles.resendText}>Resend confirmation email</Text>
          </TouchableOpacity>
        )}
        <View style={styles.notice}><Text style={styles.noticeTitle}>Email confirmation is on</Text><Text style={styles.noticeCopy}>New accounts must confirm their email before signing in. This helps keep each person’s data private.</Text></View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#F7F5EE'},
  content: {flexGrow: 1, justifyContent: 'center', padding: 24, paddingBottom: 36},
  mark: {alignSelf: 'center', width: 72, height: 72, borderRadius: 24, backgroundColor: '#28422B', alignItems: 'center', justifyContent: 'center', marginBottom: 22},
  leaf: {color: '#F2C14E', fontSize: 36},
  eyebrow: {textAlign: 'center', color: '#805A14', fontSize: 11, fontWeight: '800', letterSpacing: 1.5},
  title: {color: '#28422B', fontSize: 29, lineHeight: 36, fontWeight: '900', textAlign: 'center', marginTop: 10},
  copy: {color: '#6B786B', fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 9, marginBottom: 22},
  label: {color: '#28422B', fontSize: 13, fontWeight: '700', marginTop: 10, marginBottom: 4},
  input: {backgroundColor: '#FFFFFF', borderColor: '#E5E2D8', borderWidth: 1, borderRadius: 12, color: '#28422B', paddingHorizontal: 14, paddingVertical: 13},
  submit: {marginTop: 20},
  modeButton: {alignItems: 'center', padding: 14},
  modeText: {color: '#588157', fontWeight: '700'},
  resendButton: {alignItems: 'center', padding: 10},
  resendText: {color: '#805A14', fontSize: 13, fontWeight: '700'},
  notice: {backgroundColor: '#FFF4D8', borderColor: '#E5A93B', borderWidth: 1, borderRadius: 12, padding: 13, marginTop: 12},
  noticeTitle: {color: '#68480F', fontSize: 13, fontWeight: '800'},
  noticeCopy: {color: '#6B786B', fontSize: 12, lineHeight: 17, marginTop: 4},
});
