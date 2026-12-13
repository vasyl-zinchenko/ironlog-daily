import type { Exercise, MuscleId } from './exercise';

export interface WorkoutProgram {
  id: string;
  cycleNumber: number;
  title: string;
  subtitle: string;
  emphasis: string;
  approxMinutes: number;
  muscleGroupsText: string;
  activeMuscles: MuscleId[];
  exercises: Exercise[];
  cycleVariationNotice?: string;
}

export type AthleteId = 'athlete_1' | 'athlete_2';
export type PreparationWorkoutType = '1' | '2' | '3' | '4' | '5' | 'competition';
export type PreparationSessionType = 'strength' | 'volume' | 'technique' | 'competition';

export interface PlannedSetInput {
  weightKg?: number;
  reps: number;
}

export interface ActualSetInput {
  weightKg: number;
  reps: number;
}

export type AdaptiveStatus =
  | 'GREEN'
  | 'YELLOW'
  | 'ORANGE'
  | 'RED'
  | 'NEEDS_REVIEW';

export interface ExerciseAdaptiveLog {
  athleteId: AthleteId;
  exerciseId: string;
  sessionId: string;
  sequenceNumber?: number;
  sessionType: PreparationSessionType;
  phase: string;
  trainingWeek: number;
  plannedSets: PlannedSetInput[];
  actualSets: ActualSetInput[];
  status: AdaptiveStatus;
  isControlTest?: boolean;
  correctionText: string;
  nextWeightKg?: number;
  createdAt: string;
}

export interface AthleteLoads {
  athlete_1: number;
  athlete_2: number;
}

export interface PrescribedSet {
  reps: string;
  athleteReps?: Partial<Record<AthleteId, string>>;
  athleteLoads?: AthleteLoads;
  sharedLoadKg?: number;
  athleteLoadNotes?: Partial<Record<AthleteId, string>>;
  isOptional?: boolean;
}

export type PrescribedLoadUnit = 'barbell_total' | 'per_dumbbell';

export interface ExercisePrescription {
  sets: PrescribedSet[];
  note?: string;
  athleteNotes?: Partial<Record<AthleteId, string>>;
  isControlTest?: boolean;
  isOptional?: boolean;
  barbellTotalWeight?: boolean;
  loadUnit?: PrescribedLoadUnit;
}

export interface TrainingWorkout extends WorkoutProgram {
  sequenceNumber: number;
  weekNumber: number;
  workoutType: PreparationWorkoutType;
  isOptional: boolean;
  exercisePrescriptions: Record<string, ExercisePrescription>;
}

export interface DailyProgramState {
  currentIndex: number;
  lastDateString: string; // YYYY-MM-DD
  lastUpdatedTimestamp: number;
}

