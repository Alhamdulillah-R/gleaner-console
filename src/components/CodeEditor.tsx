import { useEffect, useRef } from 'react'
import { basicSetup, EditorView } from 'codemirror'
import { indentUnit } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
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
 * Python 脚本编辑器, 外部改了 value 会同步进来。
 */
export default function CodeEditor({ value, onChange, readOnly = false }: { value: string; onChange?: (value: string) => void; readOnly?: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const latest = useRef(onChange)
  latest.current = onChange

  useEffect(() => {
    view.current = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup,
          python(),
          indentUnit.of('    '),
          keymap.of([indentWithTab]),
          theme,
          EditorState.readOnly.of(readOnly),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              latest.current?.(update.state.doc.toString())
            }
          }),
        ],
      }),
    })
    return () => view.current?.destroy()
    // 只在挂载时建一次, value 的变化由下面的 effect 同步
  }, [readOnly])

  useEffect(() => {
    const current = view.current
    if (current !== null && current.state.doc.toString() !== value) {
      current.dispatch({ changes: { from: 0, to: current.state.doc.length, insert: value } })
    }
  }, [value])

  return <div ref={host} className="overflow-hidden rounded-lg border border-line-strong focus-within:border-accent" />
}
