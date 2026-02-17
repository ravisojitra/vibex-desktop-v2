import { useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Tick02Icon, ArrowUp02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from '@renderer/lib/utils'
import type { QuestionData, AskUserQuestion as AskUserQuestionType } from './../../../../preload/index.d'

interface AskUserQuestionProps {
  questionData: QuestionData
  onAnswer: (answers: Record<string, string>) => void
}

interface QuestionItemProps {
  question: AskUserQuestionType
  value: string | string[]
  onChange: (value: string | string[]) => void
  onSingleSelectComplete?: () => void
}

function QuestionItem({ question, value, onChange, onSingleSelectComplete }: QuestionItemProps) {
  const [showCustomInput, setShowCustomInput] = useState(false)
  const [customValue, setCustomValue] = useState('')
  const [blinkingOption, setBlinkingOption] = useState<string | null>(null)

  const handleOptionClick = (optionLabel: string): void => {
    if (question.multiSelect) {
      // Toggle selection for multi-select
      const currentValues = Array.isArray(value) ? value : []
      if (currentValues.includes(optionLabel)) {
        onChange(currentValues.filter((v) => v !== optionLabel))
      } else {
        onChange([...currentValues, optionLabel])
      }
    } else {
      // Single select - blink and auto advance after selection
      onChange(optionLabel)
      setShowCustomInput(false)
      setBlinkingOption(optionLabel)
      // Blink animation then advance
      setTimeout(() => {
        setBlinkingOption(null)
        onSingleSelectComplete?.()
      }, 300)
    }
  }

  const handleOtherSelect = (): void => {
    if (!question.multiSelect) {
      // Clear current selection when selecting "Other" for single select
      onChange('')
    }
    setShowCustomInput(true)
  }

  const handleCustomSubmit = (): void => {
    if (!customValue.trim()) return
    const trimmedValue = customValue.trim()
    if (question.multiSelect) {
      const currentValues = Array.isArray(value) ? value : []
      onChange([...currentValues, trimmedValue])
    } else {
      onChange(trimmedValue)
      // Auto advance for single-select custom input
      setTimeout(() => {
        onSingleSelectComplete?.()
      }, 150)
    }
    setCustomValue('')
    setShowCustomInput(false)
  }

  const isSelected = (optionLabel: string): boolean => {
    if (question.multiSelect) {
      return Array.isArray(value) && value.includes(optionLabel)
    }
    return value === optionLabel
  }

  // Check if "Other" is effectively selected (custom value entered for single select)
  const isOtherSelected =
    !question.multiSelect &&
    typeof value === 'string' &&
    value !== '' &&
    !question.options.some((opt) => opt.label === value)

  return (
    <div className="space-y-3">
      {/* Question text */}
      <p className="text-sm text-foreground">{question.question}</p>

      {/* Options */}
      {question.options && question.options.length > 0 && (
        <div className="space-y-2">
          {question.options.map((option, index) => {
            const selected = isSelected(option.label)
            const isBlinking = blinkingOption === option.label

            return (
              <button
                key={index}
                type="button"
                onClick={() => handleOptionClick(option.label)}
                className={cn(
                  'group flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left transition-all',
                  selected
                    ? 'border-primary bg-primary/5'
                    : 'border-border/50 bg-card/30 hover:border-border hover:bg-card/50'
                )}
              >
                {/* Radio circle for single-select, Checkbox square for multi-select */}
                <div
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center border-2 transition-all',
                    question.multiSelect ? 'rounded' : 'rounded-full',
                    selected ? 'border-primary bg-primary' : 'border-muted-foreground/40',
                    isBlinking && 'animate-pulse scale-110'
                  )}
                >
                  {selected && (
                    <HugeiconsIcon icon={Tick02Icon} className="size-3 text-primary-foreground" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <span className="text-sm font-medium text-foreground">{option.label}</span>
                  {option.description && (
                    <p className="mt-0.5 text-xs text-muted-foreground">{option.description}</p>
                  )}
                </div>
              </button>
            )
          })}

          {/* Other option */}
          <button
            type="button"
            onClick={handleOtherSelect}
            className={cn(
              'group flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left transition-all',
              isOtherSelected || showCustomInput
                ? 'border-primary bg-primary/5'
                : 'border-border/50 bg-card/30 hover:border-border hover:bg-card/50'
            )}
          >
            <div
              className={cn(
                'flex size-5 shrink-0 items-center justify-center border-2 transition-colors',
                question.multiSelect ? 'rounded' : 'rounded-full',
                isOtherSelected || showCustomInput
                  ? 'border-primary bg-primary'
                  : 'border-muted-foreground/40'
              )}
            >
              {(isOtherSelected || showCustomInput) && (
                <HugeiconsIcon icon={Tick02Icon} className="size-3 text-primary-foreground" />
              )}
            </div>
            <span className="text-sm font-medium text-foreground">Other</span>
          </button>
        </div>
      )}

      {/* Custom input when "Other" is selected */}
      {showCustomInput && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="flex gap-2 pl-8"
        >
          <input
            type="text"
            value={customValue}
            onChange={(e) => setCustomValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleCustomSubmit()
              }
            }}
            placeholder="Type your answer..."
            className="flex-1 rounded-lg border border-border/50 bg-card/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-border focus:outline-none"
            autoFocus
          />
          <button
            type="button"
            onClick={handleCustomSubmit}
            disabled={!customValue.trim()}
            className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-colors hover:bg-primary/80 disabled:opacity-50"
          >
            <HugeiconsIcon icon={ArrowUp02Icon} className="size-4" />
          </button>
        </motion.div>
      )}
    </div>
  )
}

export function AskUserQuestion({ questionData, onAnswer }: AskUserQuestionProps) {
  const [activeTab, setActiveTab] = useState(0)

  // Initialize answers state with empty values for each question
  const [answers, setAnswers] = useState<Record<string, string | string[]>>(() => {
    const initial: Record<string, string | string[]> = {}
    for (const q of questionData.questions) {
      initial[q.question] = q.multiSelect ? [] : ''
    }
    return initial
  })

  const handleAnswerChange = useCallback((questionKey: string, value: string | string[]): void => {
    setAnswers((prev) => ({ ...prev, [questionKey]: value }))
  }, [])

  const handleSubmit = useCallback((): void => {
    const finalAnswers: Record<string, string> = {}

    for (const q of questionData.questions) {
      const answer = answers[q.question]
      if (Array.isArray(answer)) {
        finalAnswers[q.question] = answer.join(', ')
      } else if (answer) {
        finalAnswers[q.question] = answer
      }
    }

    onAnswer(finalAnswers)
  }, [questionData.questions, answers, onAnswer])

  // Check if all required questions have answers
  const isComplete = questionData.questions.every((q) => {
    const answer = answers[q.question]
    if (q.multiSelect) {
      return Array.isArray(answer) && answer.length > 0
    }
    return typeof answer === 'string' && answer.trim() !== ''
  })

  // Current question being displayed
  const currentQuestion = questionData.questions[activeTab]

  // Auto-advance to next question (but NOT auto-submit on last question)
  const handleSingleSelectComplete = useCallback((): void => {
    const isLastQuestion = activeTab === questionData.questions.length - 1
    if (!isLastQuestion) {
      // Move to next question
      setActiveTab((prev) => prev + 1)
    }
    // On last question, do nothing - user will manually click submit
  }, [activeTab, questionData.questions.length])

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-lg border border-border/50 bg-card/30 overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border/50 bg-primary/5">
        <svg className="size-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <span className="text-sm font-medium text-primary">Claude has a question</span>
      </div>

      {/* Tabs header */}
      <div className="flex items-center gap-4 border-b border-border/50 px-4 py-2">
        {questionData.questions.map((q, index) => {
          const answer = answers[q.question]
          const hasAnswer = q.multiSelect
            ? Array.isArray(answer) && answer.length > 0
            : typeof answer === 'string' && answer.trim() !== ''

          return (
            <button
              key={q.header}
              type="button"
              onClick={() => setActiveTab(index)}
              className={cn(
                'relative text-sm font-medium transition-colors',
                activeTab === index
                  ? 'text-foreground'
                  : hasAnswer
                    ? 'text-muted-foreground hover:text-foreground'
                    : 'text-muted-foreground/60 hover:text-muted-foreground'
              )}
            >
              {q.header}
              {activeTab === index && (
                <motion.div
                  layoutId="activeTab"
                  className="absolute -bottom-2 left-0 right-0 h-0.5 bg-primary"
                />
              )}
            </button>
          )
        })}

        {/* Multi-select badge */}
        {currentQuestion?.multiSelect && (
          <span className="ml-auto rounded bg-muted/50 px-2 py-0.5 text-[10px] text-muted-foreground">
            Select multiple
          </span>
        )}
      </div>

      {/* Question content */}
      <div className="p-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.15 }}
          >
            {currentQuestion && (
              <QuestionItem
                question={currentQuestion}
                value={answers[currentQuestion.question]}
                onChange={(value) => handleAnswerChange(currentQuestion.question, value)}
                onSingleSelectComplete={!currentQuestion.multiSelect ? handleSingleSelectComplete : undefined}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Footer with submit button */}
      <div className="border-t border-border/50 px-4 py-3">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!isComplete}
          className={cn(
            'flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-all',
            isComplete
              ? 'bg-primary text-primary-foreground hover:bg-primary/90'
              : 'bg-muted/50 text-muted-foreground cursor-not-allowed'
          )}
        >
          <span className="text-muted-foreground/70 mr-1">↵</span>
          <span>Submit answer{questionData.questions.length > 1 ? 's' : ''}</span>
        </button>
      </div>
    </motion.div>
  )
}
