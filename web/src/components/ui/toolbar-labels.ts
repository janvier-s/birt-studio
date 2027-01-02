import { createContext, useContext } from 'react';

/** True inside a toolbar when the setting `toolbarLabels` is on. */
export const ToolbarLabels = createContext(false);

export const useToolbarLabels = () => useContext(ToolbarLabels);
