export type PartyType = 'individual' | 'family' | 'group'
export type AgeGroup = 'adult' | 'child'

export interface TravellerEntry {
  id: string // client uuid, React key only, never sent
  dateOfBirth: string // 'YYYY-MM-DD'
  isLead: boolean
  /** Optional explicit selection from Step 1 Age group select; auto-derived when omitted */
  ageGroup?: AgeGroup
  /**
   * 1-based display number assigned when the traveller is added to the list.
   * Survives normalizeTravellerOrder so labels stay stable after the principal
   * is moved to row 0. Falls back to index + 1 when absent (old sessions).
   */
  displayIndex?: number
}

export interface TravellerView extends Omit<TravellerEntry, 'ageGroup'> {
  index: number // canonical position, 0 = principal
  displayIndex: number // always resolved (never undefined here)
  age: number | null // on departure; null if departure unset or dob invalid
  ageGroup: AgeGroup | null
}
