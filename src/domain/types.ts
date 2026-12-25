/** The phone's local calendar date, 'YYYY-MM-DD'. */
export type DayKey = string;
export type Kind = 'strength' | 'cardio' | 'stretch';
/** What a set records. Sets of 'reps' and 'time' may also carry a weight. */
export type SetType = 'weight' | 'reps' | 'time';

export interface SetEntry {
  weightKg?: number;
  reps?: number;
  seconds?: number;
  savedAt: number;
  /** False when the set was added to an earlier day by hand. */
  live: boolean;
}

export interface Entry {
  id: string;
  exerciseId: string;
  /** Copied when logging, so history still reads properly if the exercise is later unknown. */
  name: string;
  type: SetType;
  sets: SetEntry[];
  note: string;
}

/** One per day, with at most one entry per exercise. */
export interface Workout {
  day: DayKey;
  entries: Entry[];
}

/** Region or group name to strength: 1 is a main muscle, 0.6 and 0.3 help. */
export type Muscles = Record<string, number>;

export interface Exercise {
  id: string;
  name: string;
  kind: Kind;
  equipment: string | null;
  muscles: Muscles;
  common?: true;
}

export interface Correction {
  exerciseId: string;
  muscles: Muscles;
}
