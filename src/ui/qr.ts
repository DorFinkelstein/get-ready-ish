// The invite link as a QR code, big enough to scan from across the sofa.
import { encode } from "uqr";
import { h, svg } from "../core/dom";
import { copy } from "../core/copy";
import { session } from "../core/session";
import { openSheet } from "./controls";

function qrSvg(text: string) {
  const { data, size } = encode(text, { ecc: "M", border: 3 }); // the quiet edge is part of the code
  let d = "";
  data.forEach((row, y) => row.forEach((dark, x) => dark && (d += `M${x} ${y}h1v1h-1z`)));
  return svg(`<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><path class="f-ink" d="${d}"/></svg>`);
}

/** Returns a function that closes the window. */
export function openQr(link: string) {
  const c = copy.lobby;
  const count = h("p", { class: "qr-count", role: "status" });
  const render = () => (count.textContent = c.players(session.get().players.length));
  render();
  const unsub = session.subscribe(render);
  const body = h("div", { class: "qr" },
    h("p", { class: "muted" }, c.qrHint),
    h("div", { class: "qr-code", role: "img", "aria-label": c.qrAlt }, qrSvg(link)),
    h("p", { class: "qr-lobby" }, session.get().code),
    count);
  return openSheet(c.qrTitle, body, { className: "qr-sheet", onClose: unsub }).close;
}
