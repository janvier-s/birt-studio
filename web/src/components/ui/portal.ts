import { createContext, useContext } from 'react';

/** Where menus and tooltips are drawn: the open dialog, which keeps the focus inside itself, or else the page. */
export const PortalContext = createContext<HTMLElement | null>(null);

export const usePortalContainer = () => useContext(PortalContext) ?? undefined;
