// Known colour themes for the app and for the code. The colours come from the published palettes (all MIT):
// GitHub (Primer), Dracula, Sonokai and Everforest (sainnhe), Solarized (Ethan Schoonover), Nord, Gruvbox (morhetz),
// Catppuccin, One (Atom), Rosé Pine, Tokyo Night (enkia, folke), Monokai (Wimer Hazenberg), One Dark Pro (binaryify).
// Neutral, Charcoal, Ink, Quiet Gray, Atom One Light, One Dark Pro, Islands, JetBrains, Darcula, Paper and Linear are adapted from Oleafly
// (src/lib/theme-presets.ts and src/styles/globals.css, commit fde5a8e), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later.
// Changed for BIRT Studio: the colours of states and code were added, those of Islands and Darcula after the IntelliJ Platform (Apache-2.0).
import { contrast, mix, readable } from './color.ts';

export type Mode = 'light' | 'dark';

/** Twenty colours give a whole theme */
export interface Theme {
  name: string;
  /** Page, behind the page, windows and menus, buttons, selected row, borders */
  bg: string; desk: string; raised: string; fill: string; selected: string; border: string;
  text: string; muted: string;
  accent: string; red: string; orange: string; green: string; cyan: string; blue: string; purple: string;
  /** Code */
  tag: string; attr: string; str: string; key: string; com: string;
}

const list = <T extends Record<string, Theme>>(themes: T) => themes;

const LIGHT = list({
  github: {
    name: 'GitHub', bg: '#ffffff', desk: '#f6f8fa', raised: '#ffffff', fill: '#eaeef2', selected: '#d0d7de', border: '#d0d7de', text: '#1f2328', muted: '#57606a',
    accent: '#0969da', red: '#cf222e', orange: '#953800', green: '#1a7f37', cyan: '#1b7c83', blue: '#0969da', purple: '#8250df',
    tag: '#116329', attr: '#953800', str: '#0a3069', key: '#cf222e', com: '#6e7781',
  },
  solarized: {
    name: 'Solarized', bg: '#fdf6e3', desk: '#eee8d5', raised: '#fdf6e3', fill: '#eee8d5', selected: '#e4ddc8', border: '#d9d2bf', text: '#586e75', muted: '#657b83',
    accent: '#268bd2', red: '#dc322f', orange: '#cb4b16', green: '#859900', cyan: '#2aa198', blue: '#268bd2', purple: '#6c71c4',
    tag: '#268bd2', attr: '#b58900', str: '#2aa198', key: '#859900', com: '#93a1a1',
  },
  gruvbox: {
    name: 'Gruvbox', bg: '#fbf1c7', desk: '#f2e5bc', raised: '#fbf1c7', fill: '#ebdbb2', selected: '#d5c4a1', border: '#d5c4a1', text: '#3c3836', muted: '#665c54',
    accent: '#076678', red: '#9d0006', orange: '#af3a03', green: '#79740e', cyan: '#427b58', blue: '#076678', purple: '#8f3f71',
    tag: '#427b58', attr: '#b57614', str: '#79740e', key: '#9d0006', com: '#928374',
  },
  catppuccin: {
    name: 'Catppuccin Latte', bg: '#eff1f5', desk: '#e6e9ef', raised: '#eff1f5', fill: '#dce0e8', selected: '#ccd0da', border: '#ccd0da', text: '#4c4f69', muted: '#6c6f85',
    accent: '#8839ef', red: '#d20f39', orange: '#fe640b', green: '#40a02b', cyan: '#179299', blue: '#1e66f5', purple: '#8839ef',
    tag: '#1e66f5', attr: '#df8e1d', str: '#40a02b', key: '#8839ef', com: '#7c7f93',
  },
  one: {
    name: 'One Light', bg: '#fafafa', desk: '#f0f0f1', raised: '#ffffff', fill: '#e5e5e6', selected: '#dbdbdc', border: '#dbdbdc', text: '#383a42', muted: '#696c77',
    accent: '#4078f2', red: '#e45649', orange: '#986801', green: '#50a14f', cyan: '#0184bc', blue: '#4078f2', purple: '#a626a4',
    tag: '#e45649', attr: '#986801', str: '#50a14f', key: '#a626a4', com: '#a0a1a7',
  },
  'rose-pine': {
    name: 'Rosé Pine Dawn', bg: '#faf4ed', desk: '#f2e9e1', raised: '#fffaf3', fill: '#f2e9e1', selected: '#dfdad9', border: '#dfdad9', text: '#464261', muted: '#797593',
    accent: '#286983', red: '#b4637a', orange: '#ea9d34', green: '#286983', cyan: '#56949f', blue: '#286983', purple: '#907aa9',
    tag: '#56949f', attr: '#907aa9', str: '#ea9d34', key: '#286983', com: '#9893a5',
  },
  'tokyo-night': {
    name: 'Tokyo Night Day', bg: '#e1e2e7', desk: '#d0d5e3', raised: '#e1e2e7', fill: '#d0d5e3', selected: '#c4c8da', border: '#b4b5b9', text: '#3760bf', muted: '#6172b0',
    accent: '#2e7de9', red: '#f52a65', orange: '#b15c00', green: '#587539', cyan: '#007197', blue: '#2e7de9', purple: '#9854f1',
    tag: '#f52a65', attr: '#9854f1', str: '#587539', key: '#7847bd', com: '#848cb5',
  },
  everforest: {
    name: 'Everforest', bg: '#fdf6e3', desk: '#efebd4', raised: '#fdf6e3', fill: '#f4f0d9', selected: '#e6e2cc', border: '#e0dcc7', text: '#5c6a72', muted: '#829181',
    accent: '#8da101', red: '#f85552', orange: '#f57d26', green: '#8da101', cyan: '#35a77c', blue: '#3a94c5', purple: '#df69ba',
    tag: '#f57d26', attr: '#dfa000', str: '#8da101', key: '#f85552', com: '#939f91',
  },
  neutral: {
    name: 'Neutral', bg: '#ffffff', desk: '#f8f8f8', raised: '#fafafa', fill: '#f2f2f2', selected: '#ededed', border: '#e5e5e5', text: '#0a0a0a', muted: '#737373',
    accent: '#2563eb', red: '#cf222e', orange: '#953800', green: '#1a7f37', cyan: '#1b7c83', blue: '#0969da', purple: '#8250df',
    tag: '#116329', attr: '#953800', str: '#0a3069', key: '#cf222e', com: '#6a737d',
  },
  charcoal: {
    name: 'BIRT Studio', bg: '#ffffff', desk: '#f5f5f5', raised: '#ffffff', fill: '#ececec', selected: '#e6e6e6', border: '#e5e5e5', text: '#181818', muted: '#6b6b6b',
    accent: '#1f6fd1', red: '#cf222e', orange: '#953800', green: '#1a7f37', cyan: '#1b7c83', blue: '#0969da', purple: '#8250df',
    tag: '#116329', attr: '#953800', str: '#0a3069', key: '#cf222e', com: '#6a737d',
  },
  ink: {
    name: 'Ink', bg: '#ffffff', desk: '#f9f9f9', raised: '#ffffff', fill: '#ececec', selected: '#ececec', border: '#e8e8e8', text: '#0d0d0d', muted: '#5d5d5d',
    accent: '#1f6fd1', red: '#cf222e', orange: '#953800', green: '#1a7f37', cyan: '#1b7c83', blue: '#0969da', purple: '#8250df',
    tag: '#116329', attr: '#953800', str: '#0a3069', key: '#cf222e', com: '#6a737d',
  },
  'quiet-gray': {
    name: 'Quiet Gray', bg: '#ffffff', desk: '#fafafb', raised: '#ffffff', fill: '#f1f1f3', selected: '#ececf0', border: '#e6e6ec', text: '#0d0d0d', muted: '#5f5f73',
    accent: '#1f6fd1', red: '#cf222e', orange: '#953800', green: '#1a7f37', cyan: '#1b7c83', blue: '#0969da', purple: '#8250df',
    tag: '#116329', attr: '#953800', str: '#0a3069', key: '#cf222e', com: '#6a737d',
  },
  'atom-one-light': {
    name: 'Atom One Light', bg: '#fafafa', desk: '#eaeaeb', raised: '#ffffff', fill: '#e5e5e6', selected: '#dbdbdc', border: '#dbdbdc', text: '#383a42', muted: '#616470',
    accent: '#4d64e8', red: '#e45649', orange: '#986801', green: '#50a14f', cyan: '#0184bc', blue: '#4078f2', purple: '#a626a4',
    tag: '#e45649', attr: '#986801', str: '#50a14f', key: '#a626a4', com: '#a0a1a7',
  },
  'islands-light': {
    name: 'Islands Light', bg: '#ffffff', desk: '#ffffff', raised: '#ffffff', fill: '#ebecf0', selected: '#d0dffe', border: '#e4e6eb', text: '#080808', muted: '#66696f',
    accent: '#3871e1', red: '#db3b4b', orange: '#a46704', green: '#208a3c', cyan: '#007e8a', blue: '#3574f0', purple: '#834df0',
    tag: '#0033b3', attr: '#174ad4', str: '#067d17', key: '#0033b3', com: '#8c8c8c',
  },
  paper: {
    name: 'Paper', bg: '#faf6ec', desk: '#f3ecdc', raised: '#fdfaf3', fill: '#efe6d2', selected: '#ebe0c7', border: '#ddd0b4', text: '#2f2a23', muted: '#7a6a52',
    accent: '#8c5a2b', red: '#9a3e36', orange: '#996515', green: '#49693a', cyan: '#3b6b6b', blue: '#2b5f80', purple: '#74467a',
    tag: '#7d4f2a', attr: '#8a4b14', str: '#2b5f80', key: '#9a3e36', com: '#857a6b',
  },
});

const DARK = list({
  github: {
    name: 'GitHub', bg: '#0d1117', desk: '#010409', raised: '#161b22', fill: '#21262d', selected: '#30363d', border: '#30363d', text: '#e6edf3', muted: '#8b949e',
    accent: '#1f6feb', red: '#ff7b72', orange: '#d29922', green: '#3fb950', cyan: '#39c5cf', blue: '#58a6ff', purple: '#bc8cff',
    tag: '#7ee787', attr: '#ffa657', str: '#a5d6ff', key: '#ff7b72', com: '#8b949e',
  },
  dracula: {
    name: 'Dracula', bg: '#282a36', desk: '#21222c', raised: '#282a36', fill: '#343746', selected: '#44475a', border: '#44475a', text: '#f8f8f2', muted: '#6272a4',
    accent: '#bd93f9', red: '#ff5555', orange: '#ffb86c', green: '#50fa7b', cyan: '#8be9fd', blue: '#8be9fd', purple: '#bd93f9',
    tag: '#ff79c6', attr: '#50fa7b', str: '#f1fa8c', key: '#ff79c6', com: '#6272a4',
  },
  sonokai: {
    name: 'Sonokai', bg: '#2c2e34', desk: '#222327', raised: '#33353f', fill: '#363944', selected: '#414550', border: '#414550', text: '#e2e2e3', muted: '#7f8490',
    accent: '#76cce0', red: '#fc5d7c', orange: '#f39660', green: '#9ed072', cyan: '#76cce0', blue: '#76cce0', purple: '#b39df3',
    tag: '#fc5d7c', attr: '#76cce0', str: '#e7c664', key: '#b39df3', com: '#7f8490',
  },
  monokai: {
    name: 'Monokai', bg: '#272822', desk: '#1e1f1c', raised: '#272822', fill: '#3e3d32', selected: '#49483e', border: '#49483e', text: '#f8f8f2', muted: '#a6a28c',
    accent: '#a6e22e', red: '#f92672', orange: '#fd971f', green: '#a6e22e', cyan: '#66d9ef', blue: '#66d9ef', purple: '#ae81ff',
    tag: '#f92672', attr: '#a6e22e', str: '#e6db74', key: '#66d9ef', com: '#88846f',
  },
  solarized: {
    name: 'Solarized', bg: '#002b36', desk: '#00212b', raised: '#073642', fill: '#073642', selected: '#0d4250', border: '#164450', text: '#93a1a1', muted: '#839496',
    accent: '#268bd2', red: '#dc322f', orange: '#b58900', green: '#859900', cyan: '#2aa198', blue: '#268bd2', purple: '#6c71c4',
    tag: '#268bd2', attr: '#b58900', str: '#2aa198', key: '#859900', com: '#586e75',
  },
  nord: {
    name: 'Nord', bg: '#2e3440', desk: '#292e39', raised: '#3b4252', fill: '#3b4252', selected: '#434c5e', border: '#434c5e', text: '#d8dee9', muted: '#a3adc0',
    accent: '#88c0d0', red: '#bf616a', orange: '#ebcb8b', green: '#a3be8c', cyan: '#8fbcbb', blue: '#81a1c1', purple: '#b48ead',
    tag: '#81a1c1', attr: '#8fbcbb', str: '#a3be8c', key: '#b48ead', com: '#616e88',
  },
  gruvbox: {
    name: 'Gruvbox', bg: '#282828', desk: '#1d2021', raised: '#32302f', fill: '#3c3836', selected: '#504945', border: '#504945', text: '#ebdbb2', muted: '#a89984',
    accent: '#83a598', red: '#fb4934', orange: '#fe8019', green: '#b8bb26', cyan: '#8ec07c', blue: '#83a598', purple: '#d3869b',
    tag: '#8ec07c', attr: '#fabd2f', str: '#b8bb26', key: '#fb4934', com: '#928374',
  },
  catppuccin: {
    name: 'Catppuccin Mocha', bg: '#1e1e2e', desk: '#181825', raised: '#1e1e2e', fill: '#313244', selected: '#45475a', border: '#313244', text: '#cdd6f4', muted: '#a6adc8',
    accent: '#cba6f7', red: '#f38ba8', orange: '#fab387', green: '#a6e3a1', cyan: '#94e2d5', blue: '#89b4fa', purple: '#cba6f7',
    tag: '#89b4fa', attr: '#f9e2af', str: '#a6e3a1', key: '#cba6f7', com: '#7f849c',
  },
  one: {
    name: 'One Dark', bg: '#282c34', desk: '#21252b', raised: '#282c34', fill: '#31353f', selected: '#393f4a', border: '#3b3f4c', text: '#abb2bf', muted: '#848b98',
    accent: '#61afef', red: '#e86671', orange: '#d19a66', green: '#98c379', cyan: '#56b6c2', blue: '#61afef', purple: '#c678dd',
    tag: '#e86671', attr: '#d19a66', str: '#98c379', key: '#c678dd', com: '#5c6370',
  },
  'rose-pine': {
    name: 'Rosé Pine', bg: '#191724', desk: '#16141f', raised: '#1f1d2e', fill: '#26233a', selected: '#403d52', border: '#403d52', text: '#e0def4', muted: '#908caa',
    accent: '#c4a7e7', red: '#eb6f92', orange: '#f6c177', green: '#9ccfd8', cyan: '#9ccfd8', blue: '#c4a7e7', purple: '#ebbcba',
    tag: '#9ccfd8', attr: '#c4a7e7', str: '#f6c177', key: '#31748f', com: '#6e6a86',
  },
  'tokyo-night': {
    name: 'Tokyo Night', bg: '#1a1b26', desk: '#16161e', raised: '#1a1b26', fill: '#292e42', selected: '#343a55', border: '#292e42', text: '#c0caf5', muted: '#737aa2',
    accent: '#7aa2f7', red: '#f7768e', orange: '#ff9e64', green: '#9ece6a', cyan: '#7dcfff', blue: '#7aa2f7', purple: '#bb9af7',
    tag: '#f7768e', attr: '#bb9af7', str: '#9ece6a', key: '#7dcfff', com: '#565f89',
  },
  everforest: {
    name: 'Everforest', bg: '#2d353b', desk: '#232a2e', raised: '#343f44', fill: '#343f44', selected: '#475258', border: '#475258', text: '#d3c6aa', muted: '#9da9a0',
    accent: '#a7c080', red: '#e67e80', orange: '#e69875', green: '#a7c080', cyan: '#83c092', blue: '#7fbbb3', purple: '#d699b6',
    tag: '#e69875', attr: '#dbbc7f', str: '#a7c080', key: '#e67e80', com: '#859289',
  },
  neutral: {
    name: 'Neutral', bg: '#0a0a0a', desk: '#171717', raised: '#121212', fill: '#262626', selected: '#262626', border: '#232323', text: '#fafafa', muted: '#a3a3a3',
    accent: '#2563eb', red: '#ff7b72', orange: '#d29922', green: '#3fb950', cyan: '#39c5cf', blue: '#58a6ff', purple: '#bc8cff',
    tag: '#7ee787', attr: '#ffa657', str: '#a5d6ff', key: '#ff7b72', com: '#8b949e',
  },
  charcoal: {
    name: 'BIRT Studio', bg: '#181818', desk: '#242424', raised: '#262626', fill: '#2c2c2c', selected: '#3d3d3d', border: '#343434', text: '#ececec', muted: '#a3a3a3',
    accent: '#1f6fd1', red: '#ff7b72', orange: '#d29922', green: '#3fb950', cyan: '#39c5cf', blue: '#58a6ff', purple: '#bc8cff',
    tag: '#7ee787', attr: '#ffa657', str: '#a5d6ff', key: '#ff7b72', com: '#8b949e',
  },
  ink: {
    name: 'Ink', bg: '#212121', desk: '#181818', raised: '#353535', fill: '#2a2a2a', selected: '#303030', border: '#343434', text: '#ececec', muted: '#9b9b9b',
    accent: '#1f6fd1', red: '#ff7b72', orange: '#d29922', green: '#3fb950', cyan: '#39c5cf', blue: '#58a6ff', purple: '#bc8cff',
    tag: '#7ee787', attr: '#ffa657', str: '#a5d6ff', key: '#ff7b72', com: '#8b949e',
  },
  'quiet-gray': {
    name: 'Quiet Gray', bg: '#18181b', desk: '#131316', raised: '#1b1b1f', fill: '#26262c', selected: '#2c2c34', border: '#26262c', text: '#ececf1', muted: '#a9a9bc',
    accent: '#1f6fd1', red: '#ff7b72', orange: '#d29922', green: '#3fb950', cyan: '#39c5cf', blue: '#58a6ff', purple: '#bc8cff',
    tag: '#7ee787', attr: '#ffa657', str: '#a5d6ff', key: '#ff7b72', com: '#8b949e',
  },
  'one-dark-pro': {
    name: 'One Dark Pro', bg: '#282c34', desk: '#21252b', raised: '#21252b', fill: '#2c313a', selected: '#323842', border: '#181a1f', text: '#abb2bf', muted: '#9aa0ab',
    accent: '#4570c4', red: '#e06c75', orange: '#d19a66', green: '#98c379', cyan: '#56b6c2', blue: '#61afef', purple: '#c678dd',
    tag: '#e06c75', attr: '#d19a66', str: '#98c379', key: '#c678dd', com: '#7f848e',
  },
  'one-dark-pro-darker': {
    name: 'One Dark Pro Darker', bg: '#23272e', desk: '#1e2227', raised: '#1e2227', fill: '#2c313a', selected: '#323842', border: '#181a1f', text: '#abb2bf', muted: '#9aa0ab',
    accent: '#4570c4', red: '#e06c75', orange: '#d19a66', green: '#98c379', cyan: '#56b6c2', blue: '#61afef', purple: '#c678dd',
    tag: '#e06c75', attr: '#d19a66', str: '#98c379', key: '#c678dd', com: '#7f848e',
  },
  'one-dark-pro-flat': {
    name: 'One Dark Pro Flat', bg: '#282c34', desk: '#282c34', raised: '#21252b', fill: '#2c313a', selected: '#323842', border: '#23252c', text: '#abb2bf', muted: '#9aa0ab',
    accent: '#4570c4', red: '#e06c75', orange: '#d19a66', green: '#98c379', cyan: '#56b6c2', blue: '#61afef', purple: '#c678dd',
    tag: '#e06c75', attr: '#d19a66', str: '#98c379', key: '#c678dd', com: '#7f848e',
  },
  'islands-dark': {
    name: 'Islands Dark', bg: '#191a1c', desk: '#191a1c', raised: '#26282c', fill: '#2b2d30', selected: '#2a4371', border: '#33353b', text: '#d1d3d9', muted: '#9a9da4',
    accent: '#3871e1', red: '#f75464', orange: '#e08855', green: '#5fad65', cyan: '#24a394', blue: '#548af7', purple: '#a571e6',
    tag: '#d5b778', attr: '#bababa', str: '#6aab73', key: '#cf8e6d', com: '#7a7e85',
  },
  'jetbrains-dark': {
    name: 'JetBrains Dark', bg: '#1e1f22', desk: '#2b2d30', raised: '#2b2d30', fill: '#393b40', selected: '#2e436e', border: '#393b40', text: '#dfe1e5', muted: '#a8abb2',
    accent: '#3871e1', red: '#f75464', orange: '#e08855', green: '#5fad65', cyan: '#24a394', blue: '#548af7', purple: '#a571e6',
    tag: '#d5b778', attr: '#bababa', str: '#6aab73', key: '#cf8e6d', com: '#7a7e85',
  },
  darcula: {
    name: 'Darcula', bg: '#2b2b2b', desk: '#3c3f41', raised: '#3c3f41', fill: '#45494a', selected: '#214283', border: '#515151', text: '#bbbbbb', muted: '#acacac',
    accent: '#4b6eaf', red: '#ff6b68', orange: '#cc7832', green: '#a8c023', cyan: '#299999', blue: '#5394ec', purple: '#ae8abe',
    tag: '#e8bf6a', attr: '#bababa', str: '#6a8759', key: '#cc7832', com: '#808080',
  },
  linear: {
    name: 'Linear', bg: '#08090a', desk: '#0f1011', raised: '#141516', fill: '#1c1d1f', selected: '#262a40', border: '#23252a', text: '#d0d6e0', muted: '#8b92a8',
    accent: '#5e6ad2', red: '#eb5757', orange: '#e6a23c', green: '#4cb782', cyan: '#5fb8c9', blue: '#6e7bf2', purple: '#a78bfa',
    tag: '#6e7bf2', attr: '#a78bfa', str: '#4cb782', key: '#5e6ad2', com: '#6b7280',
  },
});

export const THEMES: { light: Record<string, Theme>; dark: Record<string, Theme> } = { light: LIGHT, dark: DARK };

/** The default one comes first. « birt »: the colours of index.css */
const ids = (themes: Record<string, Theme>) => ['charcoal', 'github', 'birt', ...Object.keys(themes).filter((id) => id !== 'charcoal' && id !== 'github')];
export const LIGHT_THEMES = ids(LIGHT);
export const DARK_THEMES = ids(DARK);
/** The terminal may keep a dark theme in a light app: the name of the theme, then its mode */
export const TERMINAL_THEMES = ['app', ...DARK_THEMES.map((id) => `${id}-dark`), ...LIGHT_THEMES.map((id) => `${id}-light`)];
export const themeNames = (mode: Mode) => (mode === 'dark' ? DARK_THEMES : LIGHT_THEMES).map((id) => THEMES[mode][id]?.name ?? 'Charcoal');

/** The variables of index.css for a theme. A colour too pale to be read is moved toward the text. */
export function themeVariables(id: string, mode: Mode, moreContrast = false): Record<string, string> {
  const p = THEMES[mode][id];
  if (!p) return {};
  const toward = mode === 'dark' ? '#ffffff' : '#000000';
  const surfaces = [p.bg, p.raised, p.desk, p.fill, p.selected];
  // High contrast asks the ratio of every surface a text may sit on; the normal look only of the buttons
  const read = (color: string, least = moreContrast ? 7 : 4.5) => {
    if (!moreContrast) return readable(color, p.fill, toward, least);
    for (let part = 0; part < 1; part += 0.05) {
      const mixed = mix(color, toward, part);
      if (surfaces.every((surface) => contrast(mixed, surface) >= least)) return mixed;
    }
    return toward;
  };
  const red = read(p.red);
  return {
    '--background': p.bg,
    '--foreground': read(p.text, 7),
    '--raised': p.raised,
    '--fill': p.fill,
    '--selected': p.selected,
    '--muted-foreground': read(p.muted),
    '--border': moreContrast ? read(p.border, 3) : p.border,
    '--border-soft': moreContrast ? read(p.border, 3) : mix(p.bg, p.border, 0.6),
    '--field': p.raised,
    '--desk': p.desk,
    '--link': read(p.blue),
    '--success': read(p.green),
    '--warning': read(p.orange),
    '--destructive': red,
    '--destructive-foreground': contrast(red, p.bg) >= contrast(red, '#ffffff') ? p.bg : '#ffffff',
    '--kind-layout': read(p.blue),
    '--kind-text': read(p.purple),
    '--kind-data': read(p.cyan),
    '--kind-media': read(p.orange),
  };
}
export const THEME_VARIABLES = Object.keys(themeVariables('github', 'light'));

/** Colours of the code: closer to the original, a comment may stay discreet. */
export function codeColors(p: Theme, mode: Mode) {
  const read = (color: string, least: number) => readable(color, p.bg, mode === 'dark' ? '#ffffff' : '#000000', least);
  return {
    bg: p.bg, fill: p.fill, border: p.border,
    text: read(p.text, 4.5), muted: read(p.muted, 3.5), com: read(p.com, 3),
    tag: read(p.tag, 3.5), attr: read(p.attr, 3.5), str: read(p.str, 3.5), key: read(p.key, 3.5),
    selection: mix(p.bg, p.blue, 0.3),
  };
}
