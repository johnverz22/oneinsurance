export type PartyType = 'individual' | 'family' | 'group'
export type AgeGroup = 'adult' | 'child'

export interface TravellerEntry {
  id: string // client uuid, React key only, never sent
  dateOfBirth: string // 'YYYY-MM-DD'
  isLead: boolean
  /** Optional explicit selection from Step 1 Age group select; auto-derived when omitted */
  ageGroup?: AgeGroup
}

export interface TravellerView extends Omit<TravellerEntry, 'ageGroup'> {
  index: number // canonical position, 0 = lead
  age: number | null // on departure; null if departure unset or dob invalid
  ageGroup: AgeGroup | null
}
