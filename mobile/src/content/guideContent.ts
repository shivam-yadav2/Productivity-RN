/**
 * The text of the in-app guide.
 *
 * Kept as data rather than JSX so the guide screen stays a renderer and so the search
 * filter has something to match against. Every entry here describes a feature that
 * actually ships — when a feature changes, this file changes with it, which is the whole
 * reason it lives in the repo instead of in a help site nobody would update.
 *
 * Deliberately free of React and native imports, icons included: that keeps it testable
 * under the plain-Jest setup this project uses (see jest.config.js). The screen maps
 * `id` to an icon.
 */

export type AccentName = 'purple' | 'orange' | 'blue' | 'pink';

export interface GuideEntry {
  id: string;
  title: string;
  /** One line: what this is and why it exists. */
  what: string;
  /** Ordered, literal instructions. Each one should be a thing you can tap. */
  steps: string[];
  /** Optional extra worth knowing once the basics work. */
  tip?: string;
}

export interface GuideSection {
  id: string;
  title: string;
  blurb: string;
  accent: AccentName;
  entries: GuideEntry[];
}

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'basics',
    title: 'Getting around',
    blurb: 'The five tabs, and the fastest ways in.',
    accent: 'purple',
    entries: [
      {
        id: 'tabs',
        title: 'The five tabs',
        what: 'The floating bar at the bottom switches between the whole app: Today, Money, Planner, Documents and Settings.',
        steps: [
          'Tap any tab in the bottom bar to switch. On Android, Back returns to Today.',
          'Today is the daily summary — balance, today’s tasks and habits, upcoming bills.',
          'Money holds the ledger, analytics, budgets and scheduled payments.',
          'Planner holds tasks, habits, notes and reminders.',
          'Documents stores files; Settings holds security, backups and preferences.',
        ],
        tip: 'Screens stay loaded after the first visit, so switching back is instant.',
      },
      {
        id: 'quick-capture',
        title: 'Quick capture bar',
        what: 'A single line at the top of Today that turns typed text into an expense, income, task or note — no form.',
        steps: [
          'Tap the capture bar on Today.',
          'Type naturally: “coffee 120” saves a ₹120 expense and guesses the category.',
          'Type “salary 50000” — words like salary, refund or credited make it income instead.',
          'Type “call plumber tomorrow 5pm” to create a task with a due date and time.',
          'Check the preview line under the bar, then save.',
        ],
        tip: 'Force the type with a prefix when the guess is wrong: “e: 200 parking”, “i: 900 refund”, “t: pay rent”, “n: wifi password”.',
      },
      {
        id: 'search',
        title: 'Search everything',
        what: 'One search across transactions, tasks, habits, notes and documents.',
        steps: [
          'Tap the search icon at the top of any tab.',
          'Type any part of a name, note or amount.',
          'Tap a result to jump straight to it on its own screen.',
        ],
      },
      {
        id: 'theme',
        title: 'Dark mode and feedback',
        what: 'Appearance, sounds and vibration are yours to set, and are remembered between launches.',
        steps: [
          'Open Settings.',
          'Under Appearance, choose System to follow the phone, or Light or Dark to fix it.',
          'Turn Sound effects or Haptics off if you prefer the app silent.',
        ],
      },
    ],
  },
  {
    id: 'money',
    title: 'Money',
    blurb: 'Recording what you spend, and seeing what it means.',
    accent: 'orange',
    entries: [
      {
        id: 'add-transaction',
        title: 'Add an expense, income or transfer',
        what: 'A full-screen sheet with its own keypad, so changing a field never makes the layout jump.',
        steps: [
          'Tap an add tile under “Your day” on Today, or Expense, Income or Transfer on the Money tab.',
          'Type the amount on the keypad that is already open.',
          'Tap the Category row — the options appear in the same space, below the form.',
          'Tap Account to choose where the money moved, and When to change the date.',
          'Add a note if you want one, then tap Save.',
        ],
        tip: 'A transfer swaps Category for a From and To pair; the account picked on one side is greyed out on the other.',
      },
      {
        id: 'accounts',
        title: 'Accounts',
        what: 'Cash, bank, card or wallet — each with its own balance, all adding up to the total on Today.',
        steps: [
          'Open Settings and tap Manage accounts.',
          'Tap Add account, then give it a name, type and opening balance.',
          'Every transaction you save adjusts that account’s balance.',
        ],
      },
      {
        id: 'categories',
        title: 'Categories',
        what: 'How spending gets grouped in analytics and budgets.',
        steps: [
          'Open Settings and tap Manage categories.',
          'Add one with a name, icon and colour, or edit any of the defaults.',
          'Categories you create show up everywhere a category is chosen.',
        ],
      },
      {
        id: 'ledger',
        title: 'The ledger',
        what: 'Every transaction, one month at a time.',
        steps: [
          'Open Money and stay on the Ledger tab.',
          'Use the month control at the top of the list to move between months.',
          'Filter by account, category or type to narrow what you see.',
          'Tap any row to open it, edit it, or delete it.',
        ],
        tip: 'Only the visible month is loaded, which is what keeps the screen quick as the history grows.',
      },
      {
        id: 'safe-to-spend',
        title: 'Safe to spend',
        what: 'One number on Today: what you can spend today without breaking this month’s budgets or missing a scheduled bill.',
        steps: [
          'Add your accounts so the balance is real.',
          'Set budgets for the categories you want protected.',
          'Add your fixed bills as scheduled payments.',
          'The figure on Today then updates itself as you spend.',
        ],
      },
      {
        id: 'budgets',
        title: 'Budgets',
        what: 'A monthly cap per category, with a bar that fills as you spend against it.',
        steps: [
          'Open Money and tap the Budgets & Rules tab.',
          'Tap Manage budgets.',
          'Pick a category, enter a monthly limit and save.',
          'Watch the bar on the Money screen; it changes colour as you approach the cap.',
        ],
      },
      {
        id: 'recurring',
        title: 'Scheduled and subscriptions',
        what: 'Rent, salary, subscriptions — recorded once, then posted automatically each time they come due.',
        steps: [
          'Open Money, tap Budgets & Rules, then Manage scheduled.',
          'Add the amount, category, account and how often it repeats.',
          'Set the next due date.',
          'The transaction is created for you the next time you open the app after that date.',
        ],
        tip: 'Upcoming ones appear on Today before they are charged, so nothing arrives as a surprise.',
      },
      {
        id: 'goals',
        title: 'Savings goals',
        what: 'Something you are saving towards, with progress and optional steps along the way.',
        steps: [
          'Open Money, tap Budgets & Rules, then Manage goals.',
          'Name the goal, then set the target amount and a target date.',
          'Add money to it whenever you put some aside.',
          'Break a big goal into steps so progress is visible before the total is reached.',
        ],
      },
      {
        id: 'debts',
        title: 'Debts',
        what: 'Money you owe or are owed, tracked down to zero.',
        steps: [
          'Open Money, tap Budgets & Rules, then Manage debts.',
          'Add who it involves, the amount, and which direction it goes.',
          'Record payments against it as they happen.',
        ],
      },
      {
        id: 'splits',
        title: 'Split a bill',
        what: 'For a bill you paid that was partly someone else’s — the ledger keeps the full amount, the split records what is coming back.',
        steps: [
          'Open the transaction from the ledger.',
          'Tap to split the bill.',
          'Add each person and their share.',
          'Mark a share as settled once they pay you back.',
        ],
        tip: 'Everything still outstanding is totalled in the Owed to you card on the Money screen.',
      },
      {
        id: 'receipts',
        title: 'Attach a receipt',
        what: 'Photos or PDFs stored with the transaction, viewable inside the app.',
        steps: [
          'Open the transaction from the ledger.',
          'Tap to add a receipt, then pick the file.',
          'Tap the thumbnail any time to preview it full-screen.',
        ],
        tip: 'Receipts are kept if you later delete the transaction — the file outlives the entry on purpose.',
      },
      {
        id: 'analytics',
        title: 'Analytics and trends',
        what: 'Where the money went, how this month compares with the last, and which days are heaviest.',
        steps: [
          'Open Money and tap the Analytics tab.',
          'Switch the period to see today, this week, this month or this year.',
          'Read the category breakdown for the biggest movers.',
          'Use the cash-flow calendar to spot the days you spend most.',
        ],
      },
      {
        id: 'import',
        title: 'Import from Money Manager',
        what: 'Bring an existing history in rather than starting from an empty ledger.',
        steps: [
          'Export your data from Money Manager as a file.',
          'Open Settings and tap the Money Manager import.',
          'Choose the file and let the import finish.',
          'Check the Ledger to confirm the months came across.',
        ],
      },
    ],
  },
  {
    id: 'productivity',
    title: 'Planner',
    blurb: 'Tasks, habits, notes and deep work.',
    accent: 'blue',
    entries: [
      {
        id: 'tasks',
        title: 'Tasks',
        what: 'A to-do list with priorities, due dates and subtasks.',
        steps: [
          'Open Planner and stay on the Tasks tab.',
          'Type into the quick-add box at the top and add it, or use New Task for the full form.',
          'Tap a task to set priority, due date, notes or subtasks.',
          'Tap the circle to complete it.',
          'Use All Tasks, Due Today, Priority and Completed to filter the list.',
        ],
      },
      {
        id: 'habits',
        title: 'Habits',
        what: 'Things you want to do repeatedly, with a streak that counts the days you kept it up.',
        steps: [
          'Open Planner and tap the Habits tab.',
          'Add a habit, then give it a name and how often it should happen.',
          'Add one or more reminder times so the phone nudges you.',
          'Tap the habit each day you do it to keep the streak alive.',
        ],
        tip: 'A habit can remind you several times a day — useful for water, medication or stretching.',
      },
      {
        id: 'focus',
        title: 'Focus timer',
        what: 'A full-screen work timer that keeps the screen on and the phone quiet while it runs.',
        steps: [
          'Open Planner and start Focus, or start it from a specific task.',
          'Set the length and start it.',
          'Leave it running — the screen stays awake and Do Not Disturb takes over.',
          'Close the screen if you need to; the session keeps running and is waiting when you come back.',
        ],
        tip: 'Finished sessions are totalled under the timer, so you can see the hours you actually put in.',
      },
      {
        id: 'notes',
        title: 'Notes',
        what: 'Plain, searchable notes for the things that are not tasks.',
        steps: [
          'Open Planner and tap the Notes tab.',
          'Add a note, write, and close — it saves as you go.',
          'Find it again from the Notes list or from global search.',
        ],
        tip: 'Deleted a note or task by mistake? Tap Undo in the bar that appears at the bottom.',
      },
      {
        id: 'review',
        title: 'Weekly review',
        what: 'A short digest on Today: what you spent, what you finished, and how the habits went.',
        steps: [
          'Use the app through the week.',
          'Read the review card on Today — it is worked out from your own data, and nothing is sent anywhere.',
        ],
      },
    ],
  },
  {
    id: 'reminders',
    title: 'Reminders, alarms and routines',
    blurb: 'Being told at the right moment, not just writing it down.',
    accent: 'pink',
    entries: [
      {
        id: 'reminder',
        title: 'Reminders',
        what: 'A one-off or repeating nudge, either a quiet notification or a full alarm.',
        steps: [
          'Open Planner and tap the Reminders tab.',
          'Add a reminder and give it a name.',
          'Pick the time, and whether it repeats once, daily, on weekdays, or on days you choose.',
          'Choose the style: Notification for a quiet nudge, Alarm for a real one.',
          'Save — it survives a restart, so it still fires after the phone reboots.',
        ],
      },
      {
        id: 'alarm',
        title: 'Alarm style',
        what: 'A proper alarm: it takes over the screen even when the phone is locked, and rings until you deal with it.',
        steps: [
          'Create a reminder and set its style to Alarm.',
          'Allow the alarm and notification permissions when asked.',
          'When it fires, the full screen appears over the lock screen with snooze and dismiss.',
        ],
        tip: 'Use this for sleep and wake times, and Notification style for softer things you do not want jolting you.',
      },
      {
        id: 'routine',
        title: 'Night routine',
        what: 'An alarm with a checklist and a wind-down attached — the thing a plain alarm cannot do.',
        steps: [
          'Open Planner, tap the Reminders tab, and find Routines.',
          'Create a routine, for example at 11:15 pm.',
          'Add the steps you want done before bed; suggestions are offered for the first one.',
          'Set the wind-down length — 30 minutes is a good default.',
          'When it rings, tick the steps off; the wind-down then starts and a final nudge tells you when to put the phone down.',
        ],
      },
    ],
  },
  {
    id: 'documents',
    title: 'Documents',
    blurb: 'Files kept on the device, readable without leaving the app.',
    accent: 'purple',
    entries: [
      {
        id: 'documents',
        title: 'Store and preview files',
        what: 'IDs, policies, bills and receipts, stored on the phone and previewed in place.',
        steps: [
          'Open the Documents tab.',
          'Add a document and pick a file from the phone.',
          'Tap it to preview it inside the app — no other viewer needed.',
          'Use the pencil or bin on a tile to rename or delete it.',
        ],
        tip: 'Files are laid out as a gallery: images show as thumbnails, other files as coloured tiles by type.',
      },
      {
        id: 'vault',
        title: 'Password vault',
        what: 'Logins and passwords, encrypted on the phone with a master passphrase only you know.',
        steps: [
          'Open Documents and switch to Vault.',
          'Choose a master passphrase — four or more unrelated words is strong and memorable.',
          'Tap Add login, then fill in the name, username and password. Use Generate for a strong random password.',
          'Tap the copy button to copy a password; the clipboard is emptied after 30 seconds.',
          'Turn on fingerprint / face unlock from the key icon if you want a faster way in.',
        ],
        tip: 'There is no reset: if the passphrase is forgotten the vault cannot be opened. It locks when you leave the app or after two idle minutes, is hidden from screenshots, and is left out of backups and exports.',
      },
    ],
  },
  {
    id: 'widgets',
    title: 'Home-screen widgets',
    blurb: 'The app on your phone’s home screen.',
    accent: 'blue',
    entries: [
      {
        id: 'widgets',
        title: 'Add and customise a widget',
        what: 'Four widgets — balance, today, habit streaks and quick add — each resizable and themed with the phone.',
        steps: [
          'Long-press an empty spot on your phone’s home screen and choose Widgets.',
          'Find this app in the list and drag the widget you want out.',
          'Drag its edges to resize it.',
          'Open the widget’s settings to choose what it shows.',
        ],
        tip: 'Widgets follow your phone’s light or dark theme, and refresh when the app’s data changes.',
      },
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy, locks and backups',
    blurb: 'Your data stays on the phone. Keeping it safe is on you.',
    accent: 'orange',
    entries: [
      {
        id: 'offline',
        title: 'Everything is offline',
        what: 'There is no account, no server and no sync. Nothing leaves the device unless you export it.',
        steps: [
          'Nothing to set up — this is how the app works.',
          'Because of that, an uninstall takes the data with it, so keep a backup.',
        ],
      },
      {
        id: 'pin',
        title: 'PIN and fingerprint',
        what: 'A lock on the whole app, with the fingerprint prompt offered first when your phone supports it.',
        steps: [
          'Open Settings and set a PIN.',
          'Enter a PIN and confirm it.',
          'Turn on biometrics if your phone has a fingerprint or face sensor.',
          'Choose when it re-locks: immediately, or after a set idle time.',
        ],
      },
      {
        id: 'module-lock',
        title: 'Lock one section only',
        what: 'Lock Money, Planner or Documents individually, so handing someone the phone is not all-or-nothing.',
        steps: [
          'Set a PIN first.',
          'In Settings, turn on the lock for the sections you want protected.',
          'Those tabs then ask for the PIN or fingerprint on their own.',
        ],
      },
      {
        id: 'backup',
        title: 'Backup and restore',
        what: 'A full copy of everything as one file you control.',
        steps: [
          'Open Settings and export a backup.',
          'Save the file somewhere you trust — a cloud drive, another device, anywhere.',
          'To restore, use the import on any install and pick that file.',
          'Export to CSV instead if you want the transactions in a spreadsheet.',
        ],
        tip: 'Do this before changing phones. There is no server copy to fall back on.',
      },
    ],
  },
];

/** Flattened once so search does not rebuild it on every keystroke. */
const SEARCH_INDEX = GUIDE_SECTIONS.flatMap((section) =>
  section.entries.map((entry) => ({
    sectionId: section.id,
    entryId: entry.id,
    haystack: [section.title, entry.title, entry.what, ...entry.steps, entry.tip ?? '']
      .join(' ')
      .toLowerCase(),
  }))
);

/**
 * Filters the guide to entries matching `query`, keeping section order and dropping
 * sections that end up empty. An empty query returns everything, so the screen has one
 * render path whether or not someone is searching.
 */
export function filterGuide(query: string): GuideSection[] {
  const q = query.trim().toLowerCase();
  if (!q) return GUIDE_SECTIONS;

  // Every word must appear somewhere in the entry, so adding a word always narrows.
  const words = q.split(/\s+/);
  const matched = new Set(
    SEARCH_INDEX.filter((row) => words.every((w) => row.haystack.includes(w))).map(
      (row) => `${row.sectionId}/${row.entryId}`
    )
  );

  return GUIDE_SECTIONS.map((section) => ({
    ...section,
    entries: section.entries.filter((e) => matched.has(`${section.id}/${e.id}`)),
  })).filter((section) => section.entries.length > 0);
}

export const GUIDE_ENTRY_COUNT = GUIDE_SECTIONS.reduce((n, s) => n + s.entries.length, 0);
