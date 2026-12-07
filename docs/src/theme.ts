// Komore design tokens: exact values from design-system.md.
// Cream = background, brown = text/main icons/cards/primary buttons, baby blue = anything tappable.
export const colors = {
  cream: '#F2E8DA',        // screen background
  creamLight: '#FAF5EC',   // cards and dialogs
  creamBorder: '#D9CBB8',  // thin dividers (decoration only)
  brown: '#3B2418',        // text, main icons, dashboard card, primary button
  brownSoft: '#6B5547',    // secondary text, captions
  brownOutline: '#8A7565', // input borders, switch outlines
  babyBlue: '#8EC5FF',     // tappable: icon circles, secondary buttons, selected tab
  onBrown: '#F2E8DA',      // cream text on brown surfaces
  success: '#256B2A',
  warning: '#8A5A00',
  error: '#B3261E',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 }; // 4-point grid
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };               // 12 buttons/inputs, 16 cards
export const TOUCH = 48;                                                  // minimum tappable size

export const type = {
  title: { fontSize: 24, fontWeight: '700' as const, color: colors.brown },
  heading: { fontSize: 20, fontWeight: '600' as const, color: colors.brown },
  sub: { fontSize: 16, fontWeight: '600' as const, color: colors.brown },   // card titles
  body: { fontSize: 16, color: colors.brown },
  small: { fontSize: 12, color: colors.brownSoft },                         // caption (never below 12)
  hero: { fontSize: 44, fontWeight: '800' as const, color: colors.onBrown },
};

export const statusStyle = {
  done: { label: 'Done', color: colors.success },
  snoozed: { label: 'Snoozed', color: colors.warning },
  skipped: { label: 'Skipped', color: colors.brownSoft },
  ignored: { label: 'Ignored', color: colors.error },
  pending: { label: 'Waiting', color: colors.brownSoft },
} as const;
