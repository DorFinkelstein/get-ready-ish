// The "Developer options" switch under Advanced in the settings. On with `npm run dev`, off in builds
// (GitHub Pages). Not saved on purpose: every page load starts from that default again.
import { Store } from "./store";

export const devOptions = new Store<boolean>(import.meta.env.DEV);
