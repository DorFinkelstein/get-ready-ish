/** A screen renders into root and may return a cleanup function. */
export type Screen = (root: HTMLElement) => void | (() => void);
