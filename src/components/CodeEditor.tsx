import { useEffect, useRef } from 'react'
import { basicSetup, EditorView } from 'codemirror'
import { indentUnit, StreamLanguage } from '@codemirror/language'
import { shell } from '@codemirror/legacy-modes/mode/shell'
import { Compartment, EditorState, type Extension } from '@codemirror/state'
import { keymap } from '@codemirror/view'
import { indentWithTab } from '@codemirror/commands'
import { python } from '@codemirror/lang-python'

const theme = EditorView.theme({
  '&': { fontSize: '12.5px', backgroundColor: '#faf9f5' },
  '&.cm-focused': { outline: 'none' },
  '.cm-content': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', padding: '8px 0' },
  '.cm-gutters': { backgroundColor: '#f0eee6', color: '#6f6d66', borderRight: '1px solid #e2dfd3' },
  '.cm-activeLine': { backgroundColor: '#f4e4da55' },
  '.cm-activeLineGutter': { backgroundColor: '#e8e5da' },
  '.cm-scroller': { minHeight: '220px', maxHeight: '560px' },
})

/**
 * 按第一行 #! 选高亮: python 用 Python, 没有 #! 或 sh/bash 用 shell, 其他(如 make)不高亮。
 */
function languageFor(doc: string): Extension {
  const first = doc.split('\n', 1)[0]
  if (!first.startsWith('#!') || /\b(ba|z|da)?sh\b/.test(first)) {
    return StreamLanguage.define(shell)
  }
  if (first.includes('python')) {
    return python()
  }
  return []
}

/**
 * 部署脚本编辑器, 外部改了 value 会同步进来。
 */
export default function CodeEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const language = useRef(new Compartment())
  const latest = useRef(onChange)
  latest.current = onChange

  // 只在挂载时建一次, value 的变化由下面的 effect 同步
  useEffect(() => {
    view.current = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup,
          language.current.of(languageFor(value)),
          indentUnit.of('    '),
          keymap.of([indentWithTab]),
          theme,
          EditorView.updateListener.of((update) => {
            if (!update.docChanged) {
              return
            }
            const doc = update.state.doc.toString()
            // 第一行变了才重选语言
            if (update.startState.doc.line(1).text !== update.state.doc.line(1).text) {
              update.view.dispatch({ effects: language.current.reconfigure(languageFor(doc)) })
            }
            latest.current(doc)
          }),
        ],
      }),
    })
    return () => view.current?.destroy()
  }, [])

  useEffect(() => {
    const current = view.current
    if (current !== null && current.state.doc.toString() !== value) {
      current.dispatch({
        changes: { from: 0, to: current.state.doc.length, insert: value },
        effects: language.current.reconfigure(languageFor(value)),
      })
    }
  }, [value])

  return <div ref={host} className="overflow-hidden rounded-lg border border-line-strong focus-within:border-accent" />
}
