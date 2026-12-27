// What the terminal is for, as commands that change nothing. They start in the folder of the open report.

export const TERMINAL_EXAMPLES = [
  { id: 'list', command: 'find . -name "*.rptdesign"' },
  { id: 'search', command: 'grep -rl "sale_order" --include="*.rptdesign" .' },
  { id: 'status', command: 'git status --short' },
  { id: 'history', command: 'git --no-pager log --oneline -20' },
] as const;
