// insufficient: nothing is recommended; waiting: the setting is what a rule of thumb suggests until answers cite enough
// documents, so nothing confirms it yet; overridden: the admin saved something other than the recommendation
export type TuningStatus = 'insufficient' | 'waiting' | 'matches' | 'recommended' | 'overridden';

type TuningStatusInput = {
  hasRecommendation: boolean;
  matches: boolean;
  // A saved key, even null, is the admin's own choice; an unset one is still open to the recommendation
  saved: boolean;
};

export const tuningStatus = ({ hasRecommendation, matches, saved }: TuningStatusInput): TuningStatus => {
  if (!hasRecommendation) return 'insufficient';
  if (matches) return 'matches';
  return saved ? 'overridden' : 'recommended';
};

// Where a setting of several parts stands, for the sidebar and the overview: its most pressing part
export const overallStatus = (statuses: TuningStatus[]): TuningStatus =>
  (['recommended', 'overridden', 'matches', 'waiting'] as const).find(status => statuses.includes(status)) ?? 'insufficient';
