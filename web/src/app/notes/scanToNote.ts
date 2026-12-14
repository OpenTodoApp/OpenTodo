// Scan to note (OpenSpec change scan-to-note): a photo of a page, a whiteboard or a
// receipt goes into the note with its text. The text is read on this device where
// the browser can (the Shape Detection API's TextDetector, D1); otherwise, with the
// assistant on and a model that reads photos, one reviewed turn writes it down and
// proposes adding it to the note (D2). The photo is kept in the note either way.
// Lazy chunk only: loaded when Scan text is chosen.
import { assistantStatus, openAssistantWith } from '../../lib/assistantStatus'
import { preparePhoto } from '../../lib/assistantImages'
import { t } from '../../lib/i18n'

/** The turn that writes down the text of a scanned photo (D2); for the model, not translated. */
export const SCAN_PROMPT = 'The photo is a scan for the open note: a page, a whiteboard, a receipt, a label or handwriting. Write down the text it shows as Markdown, keeping its lines, lists, headings and language, without adding anything. Then propose append_to_note on the open note with that text. If no text can be read, say so and propose nothing.'

interface Detected { rawValue?: string; boundingBox?: { top: number; left: number } }
interface TextDetectorLike { detect(image: ImageBitmapSource): Promise<Detected[]> }
type DetectorCtor = new () => TextDetectorLike

/** The browser's text detector, when it has one (Chromium behind a flag, some platforms). */
function detector(): TextDetectorLike | null {
  const C = (globalThis as unknown as { TextDetector?: DetectorCtor }).TextDetector
  try { return C ? new C() : null } catch { return null }
}

/** The lines a detector found, top to bottom and left to right. @internal */
export function linesOf(found: readonly Detected[]): string[] {
  return [...found]
    .filter((d) => (d.rawValue ?? '').trim())
    .sort((a, b) => (a.boundingBox?.top ?? 0) - (b.boundingBox?.top ?? 0) || (a.boundingBox?.left ?? 0) - (b.boundingBox?.left ?? 0))
    .map((d) => d.rawValue!.trim())
}

/** The text of the photo read on this device, or null when this browser cannot read text. */
export async function readOnDevice(file: Blob, make: () => TextDetectorLike | null = detector): Promise<string[] | null> {
  const d = make()
  if (!d) return null
  try {
    const bitmap = await createImageBitmap(file)
    try { return linesOf(await d.detect(bitmap)) } finally { bitmap.close?.() }
  } catch {
    return null
  }
}

/** Whether the assistant can write the text down: on the server, enabled, consented, with a model that reads photos. */
export function assistantReads(): boolean {
  const s = assistantStatus()
  return !!s && s.mode !== 'device' && s.reason !== 'demo' && s.enabled && s.available && s.consented && !!s.images
}

/** Ask the assistant for the photo's text (D2): one reviewed turn that proposes adding it to the note. */
export async function askAssistant(noteId: string, file: Blob): Promise<void> {
  const photo = await preparePhoto(file)
  openAssistantWith({ text: SCAN_PROMPT, note: noteId, photos: [photo], send: true, review: true })
}

/** What the person is told when neither way can read the photo. */
export const noReader = () => t('The photo is in the note. To get its text, turn on the assistant with a model that reads photos.')
