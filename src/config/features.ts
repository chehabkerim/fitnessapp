// Tabs for later phases stay hidden until their phase ships.
export const FEATURES = {
  today: false, // Phase 4
  food: true, // food log (no calorie targets: logging only)
  progress: true, // workout progress (body weight, calories and steps join in Phase 4)
} as const;
