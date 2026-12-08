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
export type PreparationWorkoutType = 'A' | 'B' | 'C' | 'D';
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
  sessionType: PreparationSessionType;
  phase: string;
  trainingWeek: number;
  plannedSets: PlannedSetInput[];
  actualSets: ActualSetInput[];
  status: AdaptiveStatus;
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
  athleteLoads?: AthleteLoads;
  sharedLoadKg?: number;
  athleteLoadNotes?: Partial<Record<AthleteId, string>>;
  isOptional?: boolean;
}

export interface ExercisePrescription {
  sets: PrescribedSet[];
  note?: string;
  isOptional?: boolean;
  barbellTotalWeight?: boolean;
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

