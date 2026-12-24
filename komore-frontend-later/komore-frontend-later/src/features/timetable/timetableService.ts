/**
 * File: timetableService.ts
 * Step 5: generates and saves timetables, and edits task blocks inside them.
 */
import {
  taskRepository,
  timetableRepository,
  classRepository,
} from '../../storage/scheduleRepositories';
import {newId} from '../../services/ids';
import {supabase} from '../../../../../src/config/supabase';
import {classOccursOn} from '../../services/classRules';
import {
  defaultProfileProvider,
  ProfileProvider,
} from '../../services/profileProvider';
import { scheduleDay, SchedulerOptions } from '../../services/scheduler';
import {
  formatDate,
  intervalsOverlap,
  isValidTime,
  minutesOfDay,
  toMinutes,
} from '../../services/timeUtils';
import { Timetable } from '../../types/schedule';

export interface GenerateOptions {
  profileProvider?: ProfileProvider;
  now?: Date;
  schedulerOptions?: Partial<SchedulerOptions>;
}

/**
 * Finds the active timetable for a day.
 * @param date YYYY-MM-DD
 * @returns the timetable, or null if none was generated yet
 */
export async function getTimetable(date: string): Promise<Timetable | null> {
  const all = await timetableRepository.list();
  return all.find(t => t.date === date && t.isActive) ?? null;
}

/**
 * Build (or rebuild) the plan for one day and save it as the active timetable.
 * Older versions for that day are kept but marked inactive.
 * Blocks the student edited by hand are kept.
 */
export async function generateTimetable(
  date: string,
  options: GenerateOptions = {},
): Promise<Timetable> {
  const now = options.now ?? new Date();
  const provider = options.profileProvider ?? defaultProfileProvider;

  const [classes, tasks, profile, all] = await Promise.all([
    classRepository.list(),
    taskRepository.list(),
    provider.getProfile(),
    timetableRepository.list(),
  ]);

  const previous = all.find(t => t.date === date && t.isActive);
  const isToday = date === formatDate(now);

  const result = scheduleDay({
    date,
    classes,
    tasks,
    profile,
    preservedEntries: previous?.entries.filter(e => e.editedByStudent) ?? [],
    options: {
      ...(isToday ? { nowMinutes: minutesOfDay(now) } : {}),
      ...options.schedulerOptions,
    },
  });

  const timetable: Timetable = {
    id: newId('timetable'),
    date,
    generatedAt: now.toISOString(),
    isActive: true,
    entries: result.entries,
    unplaced: result.unplaced,
  };

  const next = all.map(t =>
    t.date === date && t.isActive ? { ...t, isActive: false } : t,
  );
  await timetableRepository.saveAll([...next, timetable]);

  // Tasks that got a block are now "scheduled"
  const placedIds = new Set(
    result.entries.map(e => e.taskId).filter((id): id is string => id !== null),
  );
  if (placedIds.size > 0) {
    await taskRepository.saveAll(
      tasks.map(t =>
        placedIds.has(t.id) && t.status === 'pending'
          ? { ...t, status: 'scheduled' as const }
          : t,
      ),
    );
  }
  return timetable;
}

export type AiScheduleDraft = {timetable: Timetable; rationale: string};

type AiBlock = {taskId: string; startTime: string; endTime: string};

/** Requests an AI proposal, then validates every block locally without saving it. */
export async function generateAiScheduleDraft(date: string, now = new Date()): Promise<AiScheduleDraft> {
  const provider = defaultProfileProvider;
  const [classes, allTasks, profile, allTimetables] = await Promise.all([
    classRepository.list(),
    taskRepository.list(),
    provider.getProfile(),
    timetableRepository.list(),
  ]);
  const tasks = allTasks.filter(task => task.status !== 'completed');
  if (tasks.length === 0) throw new Error('Add at least one unfinished task before asking AI to make a plan.');

  const current = allTimetables.find(item => item.date === date && item.isActive);
  const preserved = current?.entries.filter(entry => entry.kind === 'task_block' && entry.editedByStudent) ?? [];
  const dayClasses = classes.filter(item => classOccursOn(item, date));
  const wakeMinutes = isValidTime(profile.wakeTime ?? '') ? toMinutes(profile.wakeTime as string) : 8 * 60;
  const earliestStart = date === formatDate(now)
    ? Math.max(8 * 60, wakeMinutes, minutesOfDay(now))
    : Math.max(8 * 60, wakeMinutes);
  const earliestText = `${String(Math.floor(earliestStart / 60)).padStart(2, '0')}:${String(earliestStart % 60).padStart(2, '0')}`;

  const {data, error} = await supabase.functions.invoke('suggest-schedule', {
    body: {
      date,
      nowTime: earliestText,
      tasks: tasks.map(task => ({
        id: task.id,
        title: task.title,
        deadline: task.deadline,
        estimatedMinutes: task.estimatedMinutes,
        priority: task.priority,
        category: task.category,
      })),
      classes: [
        ...dayClasses.map(item => ({startTime: item.startTime, endTime: item.endTime})),
        ...preserved.map(item => ({startTime: item.startTime, endTime: item.endTime})),
      ],
      profile,
    },
  });
  if (error) throw new Error(error.message || 'Could not request an AI schedule.');
  if (!data || !Array.isArray(data.blocks)) throw new Error(data?.error || 'AI did not return a schedule draft.');
  if (data.blocks.length > 80) throw new Error('AI returned too many schedule blocks. Please try again.');

  const taskById = new Map(tasks.map(task => [task.id, task]));
  const usedMinutes = new Map<string, number>();
  const entries: Timetable['entries'] = [
    ...dayClasses.map(item => ({
      id: newId('entry'), kind: 'class' as const, classId: item.id, taskId: null,
      startTime: item.startTime, endTime: item.endTime, editedByStudent: false,
    })),
    ...preserved,
  ];
  const sleepCutoff = toMinutes(profile.sleepTime);
  const seen = new Set<string>();

  for (const raw of data.blocks as AiBlock[]) {
    const task = taskById.get(raw.taskId);
    if (!task) throw new Error('AI returned a block for a task that is not in your list. No draft was saved.');
    if (!isValidTime(raw.startTime) || !isValidTime(raw.endTime)) throw new Error('AI returned an invalid time. Please try again.');
    const start = toMinutes(raw.startTime);
    const end = toMinutes(raw.endTime);
    const duration = end - start;
    if (duration < 15 || duration > 180 || start < earliestStart || end > sleepCutoff) {
      throw new Error('AI suggested a block outside your available hours. No draft was saved.');
    }
    if (task.deadline.slice(0, 10) === date && Date.parse(task.deadline) && end > minutesOfDay(new Date(task.deadline))) {
      throw new Error('AI scheduled a task after its deadline. No draft was saved.');
    }
    const total = (usedMinutes.get(task.id) ?? 0) + duration;
    if (total > task.estimatedMinutes) throw new Error('AI scheduled more time than a task requires. No draft was saved.');
    if (entries.some(entry => intervalsOverlap(start, end, toMinutes(entry.startTime), toMinutes(entry.endTime)))) {
      throw new Error('AI suggested overlapping blocks. No draft was saved.');
    }
    const unique = `${task.id}:${raw.startTime}:${raw.endTime}`;
    if (seen.has(unique)) throw new Error('AI returned a duplicate block. Please try again.');
    seen.add(unique);
    usedMinutes.set(task.id, total);
    entries.push({
      id: newId('entry'), kind: 'task_block', classId: null, taskId: task.id,
      startTime: raw.startTime, endTime: raw.endTime, editedByStudent: false,
    });
  }

  const unplaced = tasks.flatMap(task => {
    const remaining = Math.max(0, task.estimatedMinutes - (usedMinutes.get(task.id) ?? 0));
    return remaining > 0 ? [{taskId: task.id, minutes: remaining}] : [];
  });
  const timetable: Timetable = {
    id: newId('timetable'), date, generatedAt: now.toISOString(), isActive: true, entries, unplaced,
  };
  return {timetable, rationale: typeof data.rationale === 'string' ? data.rationale : ''};
}

/** Saves only after the student explicitly approves the validated AI draft. */
export async function saveAiScheduleDraft(timetable: Timetable): Promise<void> {
  const [allTimetables, tasks] = await Promise.all([timetableRepository.list(), taskRepository.list()]);
  const placedIds = new Set(timetable.entries.map(entry => entry.taskId).filter((id): id is string => id !== null));
  await timetableRepository.saveAll([
    ...allTimetables.map(item => item.date === timetable.date && item.isActive ? {...item, isActive: false} : item),
    timetable,
  ]);
  if (placedIds.size > 0) {
    await taskRepository.saveAll(tasks.map(task => placedIds.has(task.id) && task.status === 'pending'
      ? {...task, status: 'scheduled' as const}
      : task));
  }
}

export type EditBlockResult =
  | { status: 'saved'; timetable: Timetable }
  | { status: 'invalid'; errors: string[] }
  | { status: 'conflict' }
  | { status: 'not_found' };

/** Move a task block. Fixed class entries can never be edited. */
export async function updateTaskBlock(
  timetableId: string,
  entryId: string,
  times: { startTime: string; endTime: string },
): Promise<EditBlockResult> {
  const all = await timetableRepository.list();
  const timetable = all.find(t => t.id === timetableId);
  const entry = timetable?.entries.find(e => e.id === entryId);
  if (!timetable || !entry || entry.kind !== 'task_block') {
    return { status: 'not_found' };
  }
  const errors: string[] = [];
  if (!isValidTime(times.startTime) || !isValidTime(times.endTime)) {
    errors.push('Times must look like 09:30.');
  } else if (toMinutes(times.endTime) <= toMinutes(times.startTime)) {
    errors.push('End time must be after the start time.');
  }
  if (errors.length > 0) {
    return { status: 'invalid', errors };
  }
  const start = toMinutes(times.startTime);
  const end = toMinutes(times.endTime);
  const clash = timetable.entries.some(
    e =>
      e.id !== entryId &&
      intervalsOverlap(start, end, toMinutes(e.startTime), toMinutes(e.endTime)),
  );
  if (clash) {
    return { status: 'conflict' };
  }
  const updated: Timetable = {
    ...timetable,
    entries: timetable.entries.map(e =>
      e.id === entryId ? { ...e, ...times, editedByStudent: true } : e,
    ),
  };
  await timetableRepository.saveAll(all.map(t => (t.id === timetableId ? updated : t)));
  return { status: 'saved', timetable: updated };
}

/** Remove a task block from a day. The task goes back to "pending" if it has no block left. */
export async function removeTaskBlock(
  timetableId: string,
  entryId: string,
): Promise<Timetable | null> {
  const all = await timetableRepository.list();
  const timetable = all.find(t => t.id === timetableId);
  const entry = timetable?.entries.find(e => e.id === entryId);
  if (!timetable || !entry || entry.kind !== 'task_block') {
    return null;
  }
  const updated: Timetable = {
    ...timetable,
    entries: timetable.entries.filter(e => e.id !== entryId),
  };
  await timetableRepository.saveAll(all.map(t => (t.id === timetableId ? updated : t)));

  const stillPlaced = all.some(t =>
    t.isActive &&
    (t.id === timetableId ? updated : t).entries.some(e => e.taskId === entry.taskId),
  );
  if (entry.taskId && !stillPlaced) {
    const tasks = await taskRepository.list();
    await taskRepository.saveAll(
      tasks.map(t =>
        t.id === entry.taskId && t.status === 'scheduled'
          ? { ...t, status: 'pending' as const }
          : t,
      ),
    );
  }
  return updated;
}
