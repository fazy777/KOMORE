import {RoutineRepository} from '../src/services/routineRepository';
import {supabase} from '../src/config/supabase';

jest.mock('../src/config/supabase', () => ({
  supabase: {auth: {getUser: jest.fn()}, from: jest.fn()},
}));

const userId = 'student_A';
let rows: any[] = [];

const createQuery = () => {
  let operation: 'select' | 'insert' | 'delete' = 'select';
  let payload: any;
  const filters: Record<string, any> = {};
  const query: any = {
    select: () => query,
    eq: (column: string, value: any) => {filters[column] = value; return query;},
    order: () => query,
    insert: (value: any) => {operation = 'insert'; payload = value; return query;},
    delete: () => {operation = 'delete'; return query;},
    single: async () => {
      const created = {...payload, id: `session-${rows.length + 1}`, created_at: new Date().toISOString()};
      rows.unshift(created);
      return {data: created, error: null};
    },
    then: (resolve: (value: any) => any, reject: (reason: any) => any) => {
      try {
        if (operation === 'delete') rows = rows.filter(row => !Object.entries(filters).every(([key, value]) => row[key] === value));
        const result = rows.filter(row => Object.entries(filters).every(([key, value]) => row[key] === value));
        return Promise.resolve({data: operation === 'delete' ? null : result, error: null}).then(resolve, reject);
      } catch (error) {
        return Promise.reject(error).then(resolve, reject);
      }
    },
  };
  return query;
};

describe('RoutineRepository', () => {
  beforeEach(async () => {
    rows = [];
    (supabase.auth.getUser as jest.Mock).mockResolvedValue({data: {user: {id: userId}}, error: null});
    (supabase.from as jest.Mock).mockImplementation(() => createQuery());
    await RoutineRepository.clearLogs();
  });

  const newEntry = (title: string, studentId = userId) => ({
    studentId,
    title,
    date: new Date().toISOString(),
    timeOfDayBlock: 'evening' as const,
    durationMinutes: 45,
    retentionSpanMinutes: 40,
    focusRating: 4 as const,
    bottleneckCategory: 'none' as const,
    completedSuccessfully: true,
  });

  it('starts with empty cloud logs for the signed-in user', async () => {
    expect(await RoutineRepository.getLogs()).toEqual([]);
  });

  it('adds a routine log to the signed-in user and reads it back', async () => {
    const created = await RoutineRepository.addLog(newEntry('Operating Systems Virtual Memory'));
    expect(created.id).toBeDefined();
    expect(created.createdAt).toBeDefined();
    expect(created.title).toBe('Operating Systems Virtual Memory');
    expect(created.studentId).toBe(userId);
    expect((await RoutineRepository.getLogs()).map(item => item.id)).toContain(created.id);
  });

  it('deletes only the selected cloud log', async () => {
    const first = await RoutineRepository.addLog(newEntry('Linear Algebra'));
    const second = await RoutineRepository.addLog(newEntry('Data Structures'));
    await RoutineRepository.deleteLog(first.id);
    const current = await RoutineRepository.getLogs();
    expect(current).toHaveLength(1);
    expect(current[0].id).toBe(second.id);
  });

  it('does not return another student’s logs', async () => {
    await RoutineRepository.addLog(newEntry('My session'));
    expect(await RoutineRepository.getLogsByStudent('student_B')).toEqual([]);
    expect((await RoutineRepository.getLogsByStudent(userId)).map(item => item.title)).toEqual(['My session']);
  });
});
