export interface Question {
  readonly id: number
  readonly topic: string
  readonly tags: readonly string[]
  readonly text: string
  readonly options: readonly string[]
  readonly answer: number
  readonly why: string
}

export interface QuestionBank {
  readonly id: number
  readonly name: string
  readonly description: string
  readonly questionIds: readonly number[]
}

export type BankInput = Omit<QuestionBank, 'id'> & { id?: number }
export interface Catalog {
  questions: readonly Question[]
  banks: readonly QuestionBank[]
}
