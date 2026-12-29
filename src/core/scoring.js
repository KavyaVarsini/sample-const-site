/**
 * Transparent construction site scoring and 1-3 star rating calculator.
 * Factors: task completion, worker efficiency, material usage, deadline
 * performance, project management (remaining budget), and waste/conflict penalties.
 */
export function calculateLevelScore({
  completedTasks = 0,
  totalTasks = 1,
  deliveries = 0,
  specialtyBonuses = 0,
  cash = 0,
  timeLimit = null,
  timeRemaining = null,
  isTraining = false,
  invalidAttempts = 0,
  wastedUnits = 0,
}) {
  const taskPoints = completedTasks * 250;
  const efficiencyBonus = deliveries * 20 + specialtyBonuses * 60;
  const materialBonus = wastedUnits === 0 ? 150 : 0;
  const deadlineBonus =
    timeLimit === null
      ? isTraining
        ? 200
        : 0
      : Math.round(Math.max(0, timeRemaining ?? 0) * 5);
  const managementBonus = Math.min(400, Math.floor(Math.max(0, cash) * 0.4));

  const penaltyInvalid = invalidAttempts * 15;
  const penaltyWaste = wastedUnits * 35;
  const totalPenalties = penaltyInvalid + penaltyWaste;

  const total = Math.max(
    0,
    taskPoints + efficiencyBonus + materialBonus + deadlineBonus + managementBonus - totalPenalties
  );

  const allDone = totalTasks > 0 && completedTasks >= totalTasks;
  let stars = 0;
  if (allDone) {
    const threeStarThreshold = isTraining ? 900 : 1550;
    const twoStarThreshold = isTraining ? 600 : 1050;
    stars = total >= threeStarThreshold ? 3 : total >= twoStarThreshold ? 2 : 1;
  }

  return {
    total,
    stars,
    starString: `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`,
    breakdown: {
      taskPoints,
      efficiencyBonus,
      materialBonus,
      deadlineBonus,
      managementBonus,
      penaltyInvalid,
      penaltyWaste,
      totalPenalties,
    },
  };
}
