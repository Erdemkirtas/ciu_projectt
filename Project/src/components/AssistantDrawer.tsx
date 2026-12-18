import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Bot, MessageCircle, Send, X } from 'lucide-react'
import { simulateRagAssistant } from '../sim/mockAi'
import type { AssistantReply } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { cx } from './format'

type Message = { id: number; role: 'user' | 'assistant'; text: string; reply?: AssistantReply }

const QUICK_QUESTIONS = [
  'Which campus block has the highest waste right now?',
  'Can I afford a free full meal with my current balance?',
  'What changes when my break drops from 15 min to 3 min?',
]

export function AssistantDrawer() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const nextId = useRef(0)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const inputId = useId()

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages])

  function ask(question: string) {
    const q = question.trim()
    if (!q) return
    const reply = simulateRagAssistant(q, useSimStore.getState())
    setMessages((m) => [
      ...m,
      { id: nextId.current++, role: 'user', text: q },
      { id: nextId.current++, role: 'assistant', text: reply.answer, reply },
    ])
    setInput('')
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    ask(input)
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ask EcoPulse"
          className="btn btn-primary fixed right-4 bottom-20 z-40 size-11 rounded-full px-0 text-[13px] shadow-md shadow-ciu/25 sm:right-6 sm:size-auto sm:min-h-9 sm:px-3.5 lg:bottom-5"
        >
          <MessageCircle aria-hidden className="size-4" />
          <span className="hidden sm:inline">Ask EcoPulse</span>
        </button>
      )}

      {open && (
        <aside
          aria-labelledby={titleId}
          className="fixed inset-x-0 bottom-0 z-40 flex max-h-[85dvh] flex-col rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:inset-x-auto sm:top-0 sm:right-0 sm:bottom-0 sm:max-h-none sm:w-[400px] sm:rounded-none sm:rounded-l-2xl"
        >
          <header className="flex items-center justify-between gap-3 border-b border-zinc-100 p-4">
            <div className="flex items-center gap-3">
              <span className="brand-surface grid size-10 place-items-center rounded-xl">
                <Bot aria-hidden className="size-5" />
              </span>
              <div>
                <h2 id={titleId} className="font-semibold">
                  EcoPulse Assistant
                </h2>
                <p className="text-xs text-zinc-500">Answers from the live simulation, offline</p>
              </div>
            </div>
            <button type="button" className="btn btn-secondary size-11 px-0" aria-label="Close assistant" onClick={() => setOpen(false)}>
              <X aria-hidden className="size-5" />
            </button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {messages.length === 0 && <p className="text-sm text-zinc-500">Pick a question or type your own.</p>}
            {messages.map((m) => (
              <div key={m.id} className={cx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div
                  className={cx(
                    'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm',
                    m.role === 'user' ? 'bg-ciu text-white' : 'border border-zinc-200 bg-zinc-50 text-ink',
                  )}
                >
                  <p>{m.text}</p>
                  {m.reply && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {Object.entries(m.reply.supportingMetrics).map(([k, v]) => (
                        <span key={k} className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[11px] text-zinc-600 ring-1 ring-zinc-200">
                          {k}: {String(v)}
                        </span>
                      ))}
                      <span className="rounded-md border border-ciu/25 bg-ciu-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ciu-700">
                        [{m.reply.dataOrigin}]
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t border-zinc-100 p-4">
            <div className="flex flex-col gap-1.5">
              {QUICK_QUESTIONS.map((q) => (
                <button key={q} type="button" className="chip chip-light justify-start py-2 text-left" onClick={() => ask(q)}>
                  {q}
                </button>
              ))}
            </div>
            <form onSubmit={onSubmit} className="flex gap-2 pt-1">
              <label htmlFor={inputId} className="sr-only">
                Ask a question
              </label>
              <input
                id={inputId}
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about waste, points or meals"
                autoComplete="off"
                className="field min-h-11 min-w-0 flex-1"
              />
              <button type="submit" className="btn btn-primary size-11 px-0" aria-label="Send question">
                <Send aria-hidden className="size-4" />
              </button>
            </form>
          </div>
        </aside>
      )}
    </>
  )
}
