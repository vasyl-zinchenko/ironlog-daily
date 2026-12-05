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
export type PreparationWorkoutType = 'A' | 'B' | 'C';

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

