import type { ParsedQuestionWritePayload as Patch } from '@/lib/imports'
import type { ParsedQuestion } from '@/types'

interface Entry {
  pending?: Patch
  timer?: ReturnType<typeof setTimeout>
  inFlight?: Promise<boolean>
}

// Serialize writes per question. Other questions may save independently.
export function createQuestionSaveQueue(
  save: (id: number, patch: Patch) => Promise<ParsedQuestion>,
  onSaved: (question: ParsedQuestion) => void,
  onError: (id: number, error: unknown) => void
) {
  const entries = new Map<number, Entry>()

  function flush(id: number, entry: Entry): Promise<boolean> {
    clearTimeout(entry.timer)
    if (entry.inFlight) return entry.inFlight

    const drain = async () => {
      while (entry.pending && entries.get(id) === entry) {
        const patch = entry.pending
        entry.pending = undefined
        try {
          const updated = await save(id, patch)
          if (entries.get(id) !== entry) return false
          if (!entry.pending) onSaved(updated)
        } catch (error) {
          if (entries.get(id) === entry) {
            // A newer edit takes precedence when retrying the failed patch.
            entry.pending = Object.assign({}, patch, entry.pending)
            onError(id, error)
          }
          return false
        }
      }
      entries.delete(id)
      return true
    }
    entry.inFlight = drain().finally(() => {
      entry.inFlight = undefined
    })
    return entry.inFlight
  }

  return {
    schedule(id: number, patch: Patch) {
      const entry: Entry = entries.get(id) ?? {}
      entries.set(id, entry)
      entry.pending = { ...entry.pending, ...patch }
      clearTimeout(entry.timer)
      if (!entry.inFlight) entry.timer = setTimeout(() => void flush(id, entry), 800)
    },
    async flushAll() {
      while (entries.size) {
        const results = await Promise.all(Array.from(entries, ([id, entry]) => flush(id, entry)))
        if (results.includes(false)) return false
      }
      return true
    },
    cancel() {
      entries.forEach(({ timer }) => clearTimeout(timer))
      entries.clear()
    },
  }
}
