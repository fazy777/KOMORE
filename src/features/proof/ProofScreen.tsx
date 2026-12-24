import React, {useEffect, useState} from 'react';
import {Alert, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {NativeBlocking} from '../../services/nativeBlocking';
import {ProofReview, ProofReviewService} from '../../services/proofReviewService';

export const ProofScreen: React.FC = () => {
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [review, setReview] = useState<ProofReview | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  useEffect(() => {
    let alive = true;
    ProofReviewService.latestForCurrentUser().then(latest => {
      if (alive && latest) {
        setPhotoUri(latest.photoUrl);
        setTaskTitle(latest.taskTitle);
      }
    }).catch(() => undefined);
    return () => {alive = false;};
  }, []);

  const capturePhoto = async () => {
    setCapturing(true);
    try {
      const uri = await NativeBlocking.capturePhoto();
      if (!uri) return;
      setPhotoUri(uri);
      setReview(null);
    } catch (error: any) {
      Alert.alert('Could not open the camera', error?.message || 'Check that your phone has a camera app and try again.');
    } finally {
      setCapturing(false);
    }
  };

  const reviewPhoto = async () => {
    if (!photoUri) {
      Alert.alert('Add a photo first', 'Take a clear photo of the work you want Komore to check.');
      return;
    }
    if (!taskTitle.trim()) {
      Alert.alert('Add the task name', 'Enter a short task title so the AI knows what to look for.');
      return;
    }
    setReviewing(true);
    setReview(null);
    try {
      const result = await ProofReviewService.uploadAndReview(photoUri, taskTitle);
      setReview(result);
    } catch (error: any) {
      Alert.alert('Could not review this photo', error?.message || 'Check your connection and try again.');
    } finally {
      setReviewing(false);
    }
  };

  const resultLabel = review?.result === 'appears_relevant'
    ? 'Looks related to your task'
    : review?.result === 'not_relevant'
      ? 'Task evidence was not clear'
      : 'Needs a closer look';

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.eyebrow}>TASK VERIFICATION</Text>
      <Text style={styles.title}>Show your progress.</Text>
      <Text style={styles.copy}>Add the task name and a clear photo. Komore’s AI will describe whether the visible work appears relevant; it cannot verify authorship or correctness.</Text>

      <Text style={styles.label}>What task is this for?</Text>
      <TextInput
        style={styles.input}
        value={taskTitle}
        onChangeText={value => {setTaskTitle(value); setReview(null);}}
        placeholder="e.g. Complete calculus problem set"
        placeholderTextColor="#8A9287"
        maxLength={500}
      />

      <TouchableOpacity style={styles.captureButton} onPress={capturePhoto} disabled={capturing || reviewing} activeOpacity={0.82}>
        <Text style={styles.icon}>{capturing ? '…' : '📷'}</Text>
        <Text style={styles.buttonTitle}>{capturing ? 'Opening camera…' : photoUri ? 'Retake photo' : 'Open camera'}</Text>
        <Text style={styles.buttonHint}>Your Android camera app will open</Text>
      </TouchableOpacity>

      {photoUri ? (
        <View style={styles.previewCard}>
          <Image source={{uri: photoUri}} style={styles.preview} resizeMode="cover" accessibilityLabel="Task proof photo" />
          <View style={styles.savedRow}><View style={styles.savedDot} /><Text style={styles.savedText}>Private proof photo · only your account can access it</Text></View>
        </View>
      ) : (
        <View style={styles.privacyCard}>
          <Text style={styles.privacyTitle}>Your work, your proof</Text>
          <Text style={styles.privacyText}>Photos are uploaded to your private Supabase storage bucket before AI review.</Text>
        </View>
      )}

      <TouchableOpacity style={[styles.reviewButton, (!photoUri || reviewing || capturing) && styles.disabled]} onPress={() => void reviewPhoto()} disabled={!photoUri || reviewing || capturing} activeOpacity={0.82}>
        <Text style={styles.reviewButtonText}>{reviewing ? 'Uploading and checking…' : 'Check photo with AI'}</Text>
      </TouchableOpacity>

      {review && <View style={styles.resultCard}>
        <Text style={styles.resultEyebrow}>AI SUGGESTION · HUMAN REVIEW REQUIRED</Text>
        <Text style={styles.resultTitle}>{resultLabel}</Text>
        <Text style={styles.resultCopy}>{review.explanation}</Text>
        {!!review.visible_evidence && <Text style={styles.resultDetail}><Text style={styles.bold}>Visible evidence: </Text>{review.visible_evidence}</Text>}
        {!!review.limitations && <Text style={styles.resultDetail}><Text style={styles.bold}>Limitations: </Text>{review.limitations}</Text>}
        <Text style={styles.disclaimer}>This is an AI suggestion, not proof of who completed the work or whether it is correct.</Text>
      </View>}

      <Text style={styles.note}>Your photo is sent to OpenAI for this review. Keep sensitive information out of the image. The AI result is not an automatic approval or rejection.</Text>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#F7F5EE'},
  content: {padding: 24, paddingBottom: 40},
  eyebrow: {color: '#588157', fontWeight: '800', letterSpacing: 1},
  title: {color: '#28422B', fontSize: 28, fontWeight: '800', marginVertical: 12},
  copy: {color: '#6B786B', fontSize: 15, lineHeight: 23},
  label: {color: '#28422B', fontWeight: '700', fontSize: 13, marginTop: 20, marginBottom: 6},
  input: {backgroundColor: '#FFFFFF', borderColor: '#E5E2D8', borderWidth: 1, borderRadius: 11, color: '#28422B', paddingHorizontal: 13, paddingVertical: 12},
  captureButton: {marginTop: 18, borderWidth: 1, borderColor: '#D7D8CC', borderStyle: 'dashed', borderRadius: 18, padding: 22, alignItems: 'center', backgroundColor: '#FFFFFF'},
  icon: {fontSize: 38, color: '#588157'},
  buttonTitle: {color: '#28422B', fontSize: 18, fontWeight: '700', marginTop: 7},
  buttonHint: {color: '#6B786B', marginTop: 7},
  previewCard: {marginTop: 18, backgroundColor: '#FFFFFF', borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: '#E5E2D8'},
  preview: {width: '100%', height: 300, backgroundColor: '#EEECE4'},
  savedRow: {flexDirection: 'row', alignItems: 'center', padding: 13, gap: 8},
  savedDot: {width: 9, height: 9, borderRadius: 5, backgroundColor: '#588157'},
  savedText: {color: '#28422B', fontSize: 12, fontWeight: '600', flex: 1},
  privacyCard: {marginTop: 18, padding: 16, backgroundColor: '#E8EFE4', borderRadius: 14},
  privacyTitle: {color: '#28422B', fontWeight: '800', fontSize: 15},
  privacyText: {color: '#526552', lineHeight: 20, marginTop: 6},
  reviewButton: {marginTop: 16, padding: 15, borderRadius: 12, backgroundColor: '#588157', alignItems: 'center'},
  disabled: {opacity: 0.5},
  reviewButtonText: {color: '#FFFFFF', fontWeight: '800', fontSize: 15},
  resultCard: {marginTop: 18, padding: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5A93B', borderRadius: 14},
  resultEyebrow: {fontSize: 10, color: '#805A14', fontWeight: '800', letterSpacing: 0.7},
  resultTitle: {color: '#28422B', fontSize: 18, fontWeight: '800', marginTop: 8},
  resultCopy: {color: '#526552', lineHeight: 20, marginTop: 7},
  resultDetail: {color: '#526552', lineHeight: 19, marginTop: 9, fontSize: 13},
  bold: {fontWeight: '800', color: '#28422B'},
  disclaimer: {color: '#805A14', fontSize: 12, lineHeight: 17, marginTop: 12},
  note: {color: '#6B786B', lineHeight: 19, marginTop: 18, fontSize: 12},
});
