import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../../types/navigation';
import { UserProfile } from '../../../types/profile';
import { RoutineLogEntry } from '../../../types/routine';
import { ProfileRepository } from '../../../services/profileRepository';
import {supabase} from '../../../config/supabase';
import { RoutineRepository } from '../../../services/routineRepository';
import { Card } from '../../../components/Card';
import { Badge } from '../../../components/Badge';
import { Button } from '../../../components/Button';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;

export const DashboardScreen: React.FC<Props> = ({ navigation }) => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [recentLogs, setRecentLogs] = useState<RoutineLogEntry[]>([]);

  const loadData = useCallback(async () => {
    try {
      const [p, l] = await Promise.all([ProfileRepository.getProfile(), RoutineRepository.getLogs()]);
      setProfile(p);
      setRecentLogs(l.slice(0, 3));
    } catch (error) {
      console.warn('Could not load cloud study sessions:', error);
      setRecentLogs([]);
    }
  }, []);

  useEffect(() => {
    loadData();
    const unsub = navigation.addListener('focus', loadData);
    return unsub;
  }, [navigation, loadData]);

  const handleResetProfile = () => {
    Alert.alert(
      'Clear this device for another user?',
      'This signs out and clears this device’s profile, timer, proof photo and local settings. Your cloud study history stays with your account.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            await ProfileRepository.clearProfile();
            await supabase.auth.signOut();
            navigation.replace('Auth');
          },
        },
      ]
    );
  };

  const isDayScholar = profile?.archetype === 'day_scholar';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Student Archetype Banner */}
      <Card style={styles.profileCard}>
        <View style={styles.profileHeader}>
          <View>
            <Text style={styles.studentName}>{profile?.name || 'Student'}</Text>
            <Text style={styles.studentEmail}>{profile?.email || 'student@komore.app'}</Text>
            {profile?.university ? (
              <Text style={styles.studentUni}>{profile.university}</Text>
            ) : null}
          </View>
          <Badge
            label={isDayScholar ? 'Day Scholar' : 'Hostel Resident'}
            tone={isDayScholar ? 'info' : 'warning'}
          />
        </View>

        <View style={styles.profileDivider} />

        {/* Environmental & Commute Summary */}
        <View style={styles.rulesGrid}>
          {isDayScholar ? (
            <View style={styles.ruleItem}>
              <Text style={styles.ruleLabel}>Daily Commute</Text>
              <Text style={styles.ruleValue}>
                ~{profile?.dayScholarDetails?.commuteMinutesOneWay || 30}m one-way
              </Text>
            </View>
          ) : (
            <View style={styles.ruleItem}>
              <Text style={styles.ruleLabel}>Hostel Curfew</Text>
              <Text style={styles.ruleValue}>
                {profile?.hostelDetails?.curfewTime || '21:30'}
              </Text>
            </View>
          )}

          <View style={styles.ruleItem}>
            <Text style={styles.ruleLabel}>Wake / Sleep</Text>
            <Text style={styles.ruleValue}>
              {profile?.lifestyleBoundaries.wakeTime || '07:00'} -{' '}
              {profile?.lifestyleBoundaries.sleepTime || '23:00'}
            </Text>
          </View>

          <View style={styles.ruleItem}>
            <Text style={styles.ruleLabel}>Focus Span Cap</Text>
            <Text style={styles.ruleValue}>
              {profile?.lifestyleBoundaries.maxContinuousStudyMinutes || 45}m max
            </Text>
          </View>
        </View>
      </Card>

      <View style={styles.actionsGrid}>
        <Button
          testID="btn-nav-focus"
          title="Start a focus timer"
          variant="primary"
          onPress={() => navigation.navigate('Timer' as never)}
          style={styles.actionBtn}
        />
        <TouchableOpacity
          testID="btn-nav-log-routine"
          style={styles.logAction}
          onPress={() => navigation.navigate('RoutineLog')}>
          <Text style={styles.logActionTitle}>+ Log a completed study session</Text>
          <Text style={styles.logActionCopy}>Record study you have already done. This does not start the timer.</Text>
        </TouchableOpacity>
        <Button
          title="Add photo proof"
          variant="outline"
          onPress={() => navigation.navigate('Proof')}
          style={styles.actionBtn}
        />
      </View>

      {/* Recent Activity Log Preview */}
      <Card>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Recent Focus Executions</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Analytics' as never)}>
            <Text style={styles.linkText}>View Full History</Text>
          </TouchableOpacity>
        </View>

        {recentLogs.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>No study sessions yet.</Text>
            <Text style={styles.emptySubtext}>
              Your completed focus rounds and manually logged study sessions will appear here.
            </Text>
            <Button
              title="Log your first study session"
              variant="outline"
              onPress={() => navigation.navigate('RoutineLog')}
              style={styles.demoButton}
            />
          </View>
        ) : (
          recentLogs.map((log) => (
            <View key={log.id} style={styles.logRow}>
              <View style={styles.logLeft}>
                <Text style={styles.logTitle}>{log.title}</Text>
                <Text style={styles.logSubtitle}>
                  {log.durationMinutes}m duration • {log.retentionSpanMinutes}m deep focus •{' '}
                  {log.timeOfDayBlock}
                </Text>
              </View>
              <Badge
                label={`${log.focusRating} ★`}
                tone={log.focusRating >= 4 ? 'success' : 'warning'}
              />
            </View>
          ))
        )}
      </Card>

      {/* Settings / Reset */}
      <View style={styles.footerContainer}>
        <Button
          title="Reset Onboarding / Profile"
          variant="outline"
          onPress={handleResetProfile}
          style={styles.resetButton}
        />
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F5EE',
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 40,
  },
  profileCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#588157',
  },
  profileHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  studentName: {
    color: '#28422B',
    fontSize: 20,
    fontWeight: '800',
  },
  studentEmail: {
    color: '#6B786B',
    fontSize: 13,
    marginTop: 2,
  },
  studentUni: {
    color: '#588157',
    fontSize: 12,
    marginTop: 2,
  },
  profileDivider: {
    height: 1,
    backgroundColor: '#E5E2D8',
    marginVertical: 12,
  },
  rulesGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  ruleItem: {
    flex: 1,
  },
  ruleLabel: {
    color: '#6B786B',
    fontSize: 11,
    fontWeight: '600',
  },
  ruleValue: {
    color: '#28422B',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  actionsGrid: {
    gap: 10,
    marginVertical: 12,
  },
  actionBtn: {
    width: '100%',
  },
  logAction: {
    width: '100%',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5A93B',
    backgroundColor: '#FFF4D8',
  },
  logActionTitle: {color: '#28422B', fontSize: 15, fontWeight: '800'},
  logActionCopy: {color: '#6B786B', fontSize: 12, lineHeight: 17, marginTop: 4},
  cardTitle: {
    color: '#28422B',
    fontSize: 16,
    fontWeight: '700',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  linkText: {
    color: '#588157',
    fontSize: 12,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  emptyText: {
    color: '#647363',
    fontWeight: '600',
    fontSize: 14,
  },
  emptySubtext: {
    color: '#6B786B',
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
  },
  demoButton: {
    marginTop: 14,
  },
  logRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E2D8',
  },
  logLeft: {
    flex: 1,
    marginRight: 8,
  },
  logTitle: {
    color: '#28422B',
    fontSize: 14,
    fontWeight: '600',
  },
  logSubtitle: {
    color: '#6B786B',
    fontSize: 11,
    marginTop: 2,
  },
  footerContainer: {
    marginTop: 20,
    alignItems: 'center',
  },
  resetButton: {
    borderColor: '#647363',
  },
});
