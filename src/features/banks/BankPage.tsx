import { useMemo, useState, type MouseEventHandler } from 'react'
import { ChevronRight, Pencil, Plus } from 'lucide-react'
import type { QuestionBank } from '../../contracts/catalog'
import { commands } from '../../services/commands'
import { useDesktopMenu } from '../../services/contextMenu'
import { useContentTransition } from '../../layouts/useContentTransition'
import { useQuestions, questionLabel } from '../study/questions'
import { useBanks } from './catalog'
import { BankEditor } from './BankEditor'
import { useQuestionFilter } from './QuestionFilter'
import { TagEditor } from './TagEditor'

function BankCard({
  bank,
  onContextMenu,
}: {
  bank: QuestionBank
  onContextMenu: MouseEventHandler
}) {
  return (
    <button
      className="bank-card"
      onContextMenu={onContextMenu}
      onClick={() => commands.invoke('bank.open', bank.id)}
    >
      <span className="bank-line">
        <strong>{bank.name}</strong>
        <span>{bank.questionIds.length} 题</span>
      </span>
      <span className="bank-description">{bank.description || '暂无介绍'}</span>
    </button>
  )
}

function QuestionList({ bank }: { bank: QuestionBank }) {
  const byId = useQuestions((s) => s.byId)
  const questions = useMemo(
    () => bank.questionIds.map((id) => byId.get(id)).filter((q) => q !== undefined),
    [bank.questionIds, byId],
  )
  const { items, controls } = useQuestionFilter(questions)
  return (
    <>
      {bank.description && <p className="bank-intro">{bank.description}</p>}
      {questions.length !== bank.questionIds.length && <p role="alert">部分题目不可用</p>}
      {!bank.questionIds.length ? (
        <p className="bank-intro">题库还是空的，点击「编辑题库」添加题目。</p>
      ) : (
        controls
      )}
      <div className="bank-questions">
        {questions.length > 0 && !items.length && <p className="bank-intro">没有匹配的题目</p>}
        {items.map((q) => (
          <details key={q.id}>
            <summary>
              <span className="question-number">{questionLabel(q.id)}</span>
              <span>
                {q.text}
                {q.tags.length > 0 && (
                  <span className="question-tags">
                    {q.tags.map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </span>
                )}
              </span>
              <ChevronRight />
            </summary>
            <ol type="A">
              {q.options.map((option, i) => (
                <li key={i}>{option}</li>
              ))}
            </ol>
            <TagEditor question={q} />
          </details>
        ))}
      </div>
    </>
  )
}

export function BankPage() {
  const { banks, selected, error } = useBanks()
  // null 表示关闭，'new' 表示新建。右击编辑不必先进入题库。
  const [editing, setEditing] = useState<QuestionBank | 'new' | null>(null)
  const showMenu = useDesktopMenu()
  const bank = banks.find((b) => b.id === selected)
  const content = useContentTransition(String(selected), bank ? 'right' : 'left')
  return (
    <section
      className="bank-page"
      onContextMenu={(event) => {
        if (error || bank || editing || event.defaultPrevented) return
        if (event.target instanceof Element && event.target.closest('button')) return
        showMenu(event, [{ text: '新建题库', run: () => setEditing('new') }])
      }}
    >
      <div className="bank-bar">
        {bank ? (
          <div className="bank-trail">
            <button onClick={() => commands.invoke('bank.open', null)}>题库</button>
            <ChevronRight />
            <h2>{bank.name}</h2>
          </div>
        ) : (
          <h2>题库</h2>
        )}
        {!error && (
          <button className="bank-action" onClick={() => setEditing(bank ?? 'new')}>
            {bank ? <Pencil /> : <Plus />}
            {bank ? '编辑题库' : '新建题库'}
          </button>
        )}
      </div>
      <section ref={content} key={selected ?? 'list'}>
        {error ? (
          <p role="alert">{error}</p>
        ) : bank ? (
          <QuestionList bank={bank} />
        ) : (
          <div className="bank-grid">
            {banks.map((item) => (
              <BankCard
                key={item.id}
                bank={item}
                onContextMenu={(event) =>
                  showMenu(event, [
                    { text: '打开题库', run: () => commands.invoke('bank.open', item.id) },
                    { text: '编辑题库', run: () => setEditing(item) },
                  ])
                }
              />
            ))}
          </div>
        )}
      </section>
      {editing && (
        <BankEditor bank={editing === 'new' ? undefined : editing} close={() => setEditing(null)} />
      )}
    </section>
  )
}
