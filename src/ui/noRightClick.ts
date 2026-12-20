// The right mouse button does nothing anywhere: no browser menu over a game, and no hits or buzzes with it.
// Long presses on phones open that menu too, so they're covered, except in text fields, where it's how you paste a code.

export function disableRightClick() {
  window.addEventListener("contextmenu", (e) => {
    const touch = (e as PointerEvent).pointerType === "touch";
    if (touch && (e.target as Element).closest?.("input, textarea")) return;
    e.preventDefault();
  }, { capture: true });
  // Games listen for pointerdown, which fires for every button. Stop it before it gets to them.
  window.addEventListener("pointerdown", (e) => {
    if (e.button === 2) e.stopImmediatePropagation();
  }, { capture: true });
}
