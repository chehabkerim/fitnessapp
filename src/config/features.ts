// Tabs for later phases stay hidden until their phase ships.
export const FEATURES = {
  food: true, // food log (no calorie targets: logging only)
  progress: true, // workout progress and body weight (calories join in Phase 4)
} as const;
