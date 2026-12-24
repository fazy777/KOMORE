import React, {useEffect, useState} from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  Alert,
  Switch,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../../types/navigation';
import {
  StudentArchetype,
  TransportMode,
  NoiseSensitivity,
  PrimaryStudySpace,
  FocusPreference,
  UserProfile,
} from '../../../types/profile';
import { ProfileRepository } from '../../../services/profileRepository';
import {supabase} from '../../../config/supabase';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { InputField } from '../../../components/InputField';
import { ChoiceSelector, ChoiceOption } from '../../../components/ChoiceSelector';
import { Badge } from '../../../components/Badge';

type Props = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;

export const OnboardingScreen: React.FC<Props> = ({ navigation }) => {
  const [showWelcome, setShowWelcome] = useState(true);
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [saving, setSaving] = useState(false);

  // Step 1: Identity & Archetype
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [university, setUniversity] = useState('');
  const [archetype, setArchetype] = useState<StudentArchetype>('day_scholar');

  useEffect(() => {
    supabase.auth.getUser().then(({data}) => {
      if (data.user?.email) setEmail(data.user.email);
    }).catch(() => undefined);
  }, []);
  const [archetypeCustomNotes, setArchetypeCustomNotes] = useState('');

  // Step 2: Commute & Environmental Rules
  const [commuteMinutes, setCommuteMinutes] = useState('45');
  const [morningWindow, setMorningWindow] = useState('07:30 - 08:30');
  const [eveningWindow, setEveningWindow] = useState('16:30 - 17:30');
  const [transportMode, setTransportMode] = useState<TransportMode>('public_bus');
  const [canStudyInCommute, setCanStudyInCommute] = useState(false);

  // Hostel specific fields
  const [curfewTime, setCurfewTime] = useState('21:30');
  const [breakfastTime, setBreakfastTime] = useState('07:30 - 08:45');
  const [dinnerTime, setDinnerTime] = useState('19:45 - 21:00');
  const [roomSharingCount, setRoomSharingCount] = useState('2');

  // Environmental rules
  const [noiseSensitivity, setNoiseSensitivity] = useState<NoiseSensitivity>('moderate');
  const [preferredStudySpace, setPreferredStudySpace] = useState<PrimaryStudySpace>('bedroom');

  // Step 3: Lifestyle Boundaries
  const [wakeTime, setWakeTime] = useState('07:00');
  const [sleepTime, setSleepTime] = useState('23:00');
  const [maxStudyMinutes, setMaxStudyMinutes] = useState('45');
  const [minBreakMinutes, setMinBreakMinutes] = useState('10');
  const [focusPreference, setFocusPreference] = useState<FocusPreference>('morning');
  const [strictLockdown, setStrictLockdown] = useState(true);

  // Validation
  const validateStep1 = () => {
    if (!name.trim()) {
      Alert.alert('Required Field', 'Please enter your student name.');
      return false;
    }
    if (!email.trim() || !email.includes('@')) {
      Alert.alert('Invalid Email', 'Please enter a valid university/student email.');
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (currentStep === 1) {
      if (!validateStep1()) {
        return;
      }
      setCurrentStep(2);
    } else if (currentStep === 2) {
      setCurrentStep(3);
    }
  };

  const handleBack = () => {
    if (currentStep === 3) {
      setCurrentStep(2);
    } else if (currentStep === 2) {
      setCurrentStep(1);
    }
  };

  const handleFinishOnboarding = async () => {
    setSaving(true);
    try {
      const {data: sessionData, error: sessionError} = await supabase.auth.getSession();
      const authUser = sessionData.session?.user;
      if (sessionError || !authUser) {
        navigation.replace('Auth');
        return;
      }
      const profile: UserProfile = {
        id: authUser.id,
        name: name.trim(),
        email: authUser.email || email.trim().toLowerCase(),
        university: university.trim() || undefined,
        archetype,
        archetypeCustomNotes: archetypeCustomNotes.trim() || undefined,
        dayScholarDetails:
          archetype === 'day_scholar'
            ? {
                commuteMinutesOneWay: parseInt(commuteMinutes, 10) || 30,
                morningCommuteWindow: morningWindow,
                eveningCommuteWindow: eveningWindow,
                transportMode,
                canStudyDuringCommute: canStudyInCommute,
              }
            : undefined,
        hostelDetails:
          archetype === 'hostel'
            ? {
                curfewTime,
                diningMessHours: {
                  breakfast: breakfastTime,
                  lunch: '12:30 - 14:00',
                  dinner: dinnerTime,
                },
                dormEnvironment: 'moderate',
                roomSharingCount: parseInt(roomSharingCount, 10) || 2,
              }
            : undefined,
        environmentalRules: {
          noiseSensitivity,
          preferredStudySpace,
          allowCommuteStudy: canStudyInCommute,
          distractingAppsWhitelist: ['WhatsApp (Academic Groups)'],
        },
        lifestyleBoundaries: {
          wakeTime,
          sleepTime,
          maxContinuousStudyMinutes: parseInt(maxStudyMinutes, 10) || 45,
          minimumBreakMinutes: parseInt(minBreakMinutes, 10) || 10,
          preferredStudyTime: focusPreference,
          strictLockdownEnabled: strictLockdown,
        },
        isOnboarded: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const {error: profileError} = await supabase.from('profiles').upsert({
        id: authUser.id,
        email: profile.email,
        full_name: profile.name,
        university: profile.university || null,
        archetype: profile.archetype,
        preferences: profile,
        updated_at: profile.updatedAt,
      });
      if (profileError) throw profileError;
      await ProfileRepository.saveProfile(profile);
      navigation.replace('Main');
    } catch (e: any) {
      console.error('Student profile save failed:', e);
      const details = typeof e?.message === 'string' ? `\n\nDetails: ${e.message}` : '';
      Alert.alert('Profile save failed', `Komore could not save your student profile. Please try again.${details}`);
    } finally {
      setSaving(false);
    }
  };

  const archetypeOptions: ChoiceOption<StudentArchetype>[] = [
    {
      value: 'day_scholar',
      label: 'Day Scholar',
      sublabel: 'Commutes from home, transit intervals',
    },
    {
      value: 'hostel',
      label: 'Hostel Resident',
      sublabel: 'On-campus dorm, mess hours & curfew',
    },
    {
      value: 'other',
      label: 'Custom Lifestyle',
      sublabel: 'Hybrid / distance learner',
    },
  ];

  const transportOptions: ChoiceOption<TransportMode>[] = [
    { value: 'public_bus', label: 'Public Bus' },
    { value: 'metro_train', label: 'Metro / Train' },
    { value: 'college_bus', label: 'College Bus' },
    { value: 'personal_vehicle', label: 'Bike / Car' },
    { value: 'walking_bicycle', label: 'Walking / Cycle' },
  ];

  const noiseOptions: ChoiceOption<NoiseSensitivity>[] = [
    { value: 'low', label: 'Low', sublabel: 'Needs total silence' },
    { value: 'moderate', label: 'Moderate', sublabel: 'Tolerates ambient buzz' },
    { value: 'high', label: 'High', sublabel: 'Focuses through anything' },
  ];

  const studySpaceOptions: ChoiceOption<PrimaryStudySpace>[] = [
    { value: 'bedroom', label: 'Quiet Room' },
    { value: 'campus_library', label: 'Library' },
    { value: 'hostel_study_room', label: 'Study Hall' },
    { value: 'cafe', label: 'Cafe' },
  ];

  const focusPreferenceOptions: ChoiceOption<FocusPreference>[] = [
    { value: 'early_morning', label: '05:00 - 08:00', sublabel: 'Dawn focus' },
    { value: 'morning', label: '08:00 - 12:00', sublabel: 'Standard morning' },
    { value: 'afternoon', label: '12:00 - 17:00', sublabel: 'Midday' },
    { value: 'evening', label: '17:00 - 21:00', sublabel: 'Twilight' },
    { value: 'late_night', label: '21:00 - 02:00', sublabel: 'Night owl' },
  ];

  if (showWelcome) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.welcomeContent}>
        <View style={styles.heroStage}>
          <View style={styles.heroHalo} />
          <View style={styles.heroOrbit} />
          <View style={styles.heroLogoCard}>
            <Image source={require('../../../assets/komore-icon.png')} style={styles.heroLogo} resizeMode="contain" />
          </View>
          <View style={styles.heroChip}><Text style={styles.heroChipText}>YOUR STUDY SPACE</Text></View>
          <View style={styles.heroDotOne} />
          <View style={styles.heroDotTwo} />
        </View>
        <Text style={styles.welcomeEyebrow}>WELCOME TO KOMORE</Text>
        <Text style={styles.welcomeTitle}>Make room for your focus.</Text>
        <Text style={styles.welcomeCopy}>A calmer place to plan classes, build a study rhythm, and protect time for the work that matters.</Text>
        <View style={styles.welcomePoints}>
          <Text style={styles.welcomePoint}>✦  A focus timer that stays with you</Text>
          <Text style={styles.welcomePoint}>✦  A schedule shaped around your day</Text>
          <Text style={styles.welcomePoint}>✦  Private study data saved on your phone</Text>
        </View>
        <Button testID="btn-start-onboarding" title="Let’s build my student profile" onPress={() => setShowWelcome(false)} style={styles.welcomeButton} />
        <Text style={styles.welcomeFootnote}>A few details help Komore shape a study plan around your day.</Text>
      </ScrollView>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={styles.brandTitle}>KOMORE</Text>
          <Text style={styles.stepTitle}>
            Step {currentStep} of 3:{' '}
            {currentStep === 1
              ? 'Student Archetype'
              : currentStep === 2
              ? 'Commute & Environment'
              : 'Lifestyle & Focus Boundaries'}
          </Text>
          <View style={styles.progressBar}>
            <View
              style={[
                styles.progressFill,
                { width: currentStep === 1 ? '33%' : currentStep === 2 ? '66%' : '100%' },
              ]}
            />
          </View>
        </View>

        {currentStep === 1 && (
          <View>
            <Card>
              <Text style={styles.sectionHeader}>Baseline Identity</Text>
              <InputField
                testID="input-name"
                label="Full Name *"
                placeholder="e.g. Faizan Ali"
                value={name}
                onChangeText={setName}
              />
              <InputField
                testID="input-email"
                label="Student Email *"
                placeholder="student@university.edu"
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
              />
              <InputField
                testID="input-university"
                label="University / College (Optional)"
                placeholder="e.g. NUST / FAST / UET"
                value={university}
                onChangeText={setUniversity}
              />
            </Card>

            <Card>
              <Text style={styles.sectionHeader}>Select Student Archetype</Text>
              <Text style={styles.sectionHint}>
                Komore adapts schedule constraints based on whether you commute daily or live in a
                dorm.
              </Text>
              <ChoiceSelector
                testIDPrefix="archetype"
                options={archetypeOptions}
                selected={archetype}
                onSelect={setArchetype}
              />
              <InputField
                testID="input-archetype-notes"
                label="Special Routine Notes (Optional)"
                placeholder="e.g. Lab days on Wed, thesis research semesters"
                value={archetypeCustomNotes}
                onChangeText={setArchetypeCustomNotes}
                multiline
              />
            </Card>
          </View>
        )}

        {currentStep === 2 && (
          <View>
            {archetype === 'day_scholar' ? (
              <Card>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionHeader}>Commute Intervals</Text>
                  <Badge label="Day Scholar" tone="info" />
                </View>
                <Text style={styles.sectionHint}>
                  Komore guards these hours so timetable logic doesn't assign deep focus during
                  transit.
                </Text>
                <InputField
                  testID="input-commute-minutes"
                  label="One-Way Commute Duration (Minutes)"
                  placeholder="e.g. 45"
                  keyboardType="numeric"
                  value={commuteMinutes}
                  onChangeText={setCommuteMinutes}
                />
                <InputField
                  testID="input-morning-window"
                  label="Morning Commute Window"
                  placeholder="07:30 - 08:30"
                  value={morningWindow}
                  onChangeText={setMorningWindow}
                />
                <InputField
                  testID="input-evening-window"
                  label="Evening Commute Window"
                  placeholder="16:30 - 17:30"
                  value={eveningWindow}
                  onChangeText={setEveningWindow}
                />
                <ChoiceSelector
                  label="Primary Commute Mode"
                  options={transportOptions}
                  selected={transportMode}
                  onSelect={setTransportMode}
                />
                <View style={styles.switchRow}>
                  <View style={styles.switchTextContainer}>
                    <Text style={styles.switchLabel}>Can Read/Review During Commute?</Text>
                    <Text style={styles.switchSubtext}>
                      Enables low-intensity flashcards or audio recap tasks while in transit.
                    </Text>
                  </View>
                  <Switch
                    testID="switch-study-commute"
                    value={canStudyInCommute}
                    onValueChange={setCanStudyInCommute}
                    trackColor={{ false: '#D7D8CC', true: '#28422B' }}
                    thumbColor={canStudyInCommute ? '#588157' : '#6B786B'}
                  />
                </View>
              </Card>
            ) : (
              <Card>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionHeader}>Hostel & Dorm Boundaries</Text>
                  <Badge label="Hostel Resident" tone="purple" />
                </View>
                <InputField
                  testID="input-curfew"
                  label="Hostel In-Time / Curfew"
                  placeholder="21:30"
                  value={curfewTime}
                  onChangeText={setCurfewTime}
                />
                <InputField
                  testID="input-breakfast"
                  label="Breakfast Mess Window"
                  placeholder="07:30 - 08:45"
                  value={breakfastTime}
                  onChangeText={setBreakfastTime}
                />
                <InputField
                  testID="input-dinner"
                  label="Dinner Mess Window"
                  placeholder="19:45 - 21:00"
                  value={dinnerTime}
                  onChangeText={setDinnerTime}
                />
                <InputField
                  testID="input-room-sharing"
                  label="Number of Roommates"
                  placeholder="2"
                  keyboardType="numeric"
                  value={roomSharingCount}
                  onChangeText={setRoomSharingCount}
                />
              </Card>
            )}

            <Card>
              <Text style={styles.sectionHeader}>Environmental Rules</Text>
              <ChoiceSelector
                label="Noise Sensitivity"
                options={noiseOptions}
                selected={noiseSensitivity}
                onSelect={setNoiseSensitivity}
              />
              <ChoiceSelector
                label="Primary Study Space"
                options={studySpaceOptions}
                selected={preferredStudySpace}
                onSelect={setPreferredStudySpace}
              />
            </Card>
          </View>
        )}

        {currentStep === 3 && (
          <View>
            <Card>
              <Text style={styles.sectionHeader}>Sleep & Wake Preferences</Text>
              <InputField
                testID="input-wake-time"
                label="Typical Wake Time"
                placeholder="07:00"
                value={wakeTime}
                onChangeText={setWakeTime}
              />
              <InputField
                testID="input-sleep-time"
                label="Target Bed Time"
                placeholder="23:00"
                value={sleepTime}
                onChangeText={setSleepTime}
              />
            </Card>

            <Card>
              <Text style={styles.sectionHeader}>Study Constraints & Focus Span</Text>
              <InputField
                testID="input-max-study"
                label="Max Continuous Focus Span (Minutes)"
                placeholder="45"
                keyboardType="numeric"
                value={maxStudyMinutes}
                onChangeText={setMaxStudyMinutes}
                helperText="Prevents cognitive fatigue by enforcing break boundaries."
              />
              <InputField
                testID="input-min-break"
                label="Minimum Rest Break Between Tasks (Minutes)"
                placeholder="10"
                keyboardType="numeric"
                value={minBreakMinutes}
                onChangeText={setMinBreakMinutes}
              />
              <ChoiceSelector
                label="Self-Reported Peak Focus Window"
                options={focusPreferenceOptions}
                selected={focusPreference}
                onSelect={setFocusPreference}
              />
              <View style={styles.switchRow}>
                <View style={styles.switchTextContainer}>
                  <Text style={styles.switchLabel}>Strict Anti-Distraction Lockdown</Text>
                  <Text style={styles.switchSubtext}>
                    Blocks distracting apps during active scheduled study sessions.
                  </Text>
                </View>
                <Switch
                  testID="switch-strict-lockdown"
                  value={strictLockdown}
                  onValueChange={setStrictLockdown}
                  trackColor={{ false: '#D7D8CC', true: '#28422B' }}
                  thumbColor={strictLockdown ? '#588157' : '#6B786B'}
                />
              </View>
            </Card>
          </View>
        )}

        <View style={styles.navigationButtons}>
          {currentStep > 1 && (
            <Button
              testID="btn-back"
              title="Back"
              variant="secondary"
              onPress={handleBack}
              style={styles.backButton}
            />
          )}
          <Button
            testID={currentStep === 3 ? 'btn-finish' : 'btn-next'}
            title={currentStep === 3 ? 'Finish & Save Profile' : 'Next Step'}
            variant="primary"
            loading={saving}
            onPress={currentStep === 3 ? handleFinishOnboarding : handleNext}
            style={styles.nextButton}
          />
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F7F5EE',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  welcomeContent: {flexGrow: 1, paddingHorizontal: 24, paddingTop: 18, paddingBottom: 32, justifyContent: 'center'},
  heroStage: {height: 250, alignItems: 'center', justifyContent: 'center', marginBottom: 8},
  heroHalo: {position: 'absolute', width: 218, height: 218, borderRadius: 109, backgroundColor: '#FFF0C7'},
  heroOrbit: {position: 'absolute', width: 174, height: 174, borderRadius: 87, borderWidth: 2, borderColor: '#588157', borderStyle: 'dashed'},
  heroLogoCard: {width: 142, height: 142, borderRadius: 32, backgroundColor: '#FFFFFF', padding: 8, elevation: 6, shadowColor: '#28422B', shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: {width: 0, height: 7}},
  heroLogo: {width: '100%', height: '100%', borderRadius: 26},
  heroChip: {position: 'absolute', bottom: 26, right: 22, backgroundColor: '#588157', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8},
  heroChipText: {color: '#FFFFFF', fontSize: 10, fontWeight: '800', letterSpacing: 0.8},
  heroDotOne: {position: 'absolute', top: 34, left: 46, width: 14, height: 14, borderRadius: 7, backgroundColor: '#E5A93B'},
  heroDotTwo: {position: 'absolute', bottom: 39, left: 55, width: 9, height: 9, borderRadius: 5, backgroundColor: '#8BA88A'},
  welcomeEyebrow: {textAlign: 'center', color: '#805A14', fontWeight: '800', fontSize: 11, letterSpacing: 1.5, marginTop: 6},
  welcomeTitle: {color: '#28422B', fontSize: 32, lineHeight: 38, fontWeight: '900', textAlign: 'center', marginTop: 10},
  welcomeCopy: {color: '#6B786B', fontSize: 15, lineHeight: 23, textAlign: 'center', marginTop: 10},
  welcomePoints: {gap: 10, marginTop: 22, marginBottom: 22, padding: 16, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E2D8'},
  welcomePoint: {color: '#28422B', fontSize: 13, fontWeight: '600'},
  welcomeButton: {marginTop: 2},
  welcomeFootnote: {color: '#6B786B', fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 10},
  header: {
    marginBottom: 16,
  },
  brandTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#588157',
    letterSpacing: 2,
  },
  stepTitle: {
    fontSize: 14,
    color: '#6B786B',
    marginTop: 4,
    fontWeight: '500',
  },
  progressBar: {
    height: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
    marginTop: 10,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#588157',
  },
  sectionHeader: {
    fontSize: 16,
    fontWeight: '700',
    color: '#28422B',
    marginBottom: 8,
  },
  sectionHint: {
    fontSize: 12,
    color: '#6B786B',
    marginBottom: 12,
    lineHeight: 16,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E5E2D8',
  },
  switchTextContainer: {
    flex: 1,
    paddingRight: 12,
  },
  switchLabel: {
    color: '#28422B',
    fontSize: 14,
    fontWeight: '600',
  },
  switchSubtext: {
    color: '#6B786B',
    fontSize: 11,
    marginTop: 2,
  },
  navigationButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  backButton: {
    flex: 1,
  },
  nextButton: {
    flex: 2,
  },
});
