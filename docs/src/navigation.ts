// Route names for the Health tab. Plug these into the team's React Navigation stack (Step 1/2 owner).
export type HealthStackParams = {
  HealthHome: undefined;
  ReminderSettings: undefined;
  ReminderHistory: undefined;
  // firstClassAt is an ISO string from the timetable (Step 5); the notification tap passes it too.
  SleepAlert: { firstClassAt: string };
};
