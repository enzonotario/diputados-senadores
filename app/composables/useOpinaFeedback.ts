type OpinaShowOpts = {
  anchor?: Element | Event | string | null
}

type OpinaApi = {
  show: (surveyId?: string, opts?: OpinaShowOpts) => void
  prompt?: (surveyId?: string) => void
  hide?: () => void
}

/** Force-open Opina CSAT as a popover on the trigger (footer / explicit user action). */
export function useOpinaFeedback() {
  function openOpinaFeedback(ev?: Event) {
    if (!import.meta.client) return
    const w = window as Window & { Opina?: OpinaApi }
    const opts: OpinaShowOpts = ev ? { anchor: ev } : {}
    if (w.Opina?.show) {
      w.Opina.show(undefined, opts)
      return
    }
    let tries = 0
    const timer = window.setInterval(() => {
      tries += 1
      if (w.Opina?.show) {
        window.clearInterval(timer)
        w.Opina.show(undefined, opts)
      }
      else if (tries >= 20) {
        window.clearInterval(timer)
      }
    }, 100)
  }

  return { openOpinaFeedback }
}
