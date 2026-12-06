// The page is drawn again, in place, each time the visitor changes a choice
// (see page.js). A drawing attaches a few things outside the elements it
// draws into, which are put back as they were before the next one: listeners
// on the document, and observers. Each is tied to the drawing it belongs to,
// and let go of when the next drawing starts, so they don't pile up.

let controller = new AbortController();

// For addEventListener's `signal`: the listener goes once the next drawing
// starts.
export function drawingSignal() {
  return controller.signal;
}

// Calls `release` (an observer's disconnect, say) once the next drawing starts.
export function untilNextDrawing(release) {
  controller.signal.addEventListener("abort", release, { once: true });
}

// Lets go of everything the drawing so far attached.
export function startNextDrawing() {
  controller.abort();
  controller = new AbortController();
}
