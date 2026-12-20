import { Component, type ReactNode } from 'react'
import { t } from '@/i18n'

/** Keeps the app usable when one page throws: the nav stays, the page shows a way out. */
export class PageErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {}

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error('Page crashed:', error)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="card p-6 max-w-xl">
        <h2 className="font-display text-xl">{t('app.error.title')}</h2>
        <p className="mt-2 text-sm text-ink-soft">
          {t('app.error.body')}
        </p>
        <p className="mt-2 text-xs font-mono text-ink-soft break-all">{this.state.error.message}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 h-11 rounded-full bg-deep-purple px-5 text-sm font-semibold text-on-accent"
        >
          {t('app.error.reload')}
        </button>
      </div>
    )
  }
}
