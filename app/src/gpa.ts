// İTÜ letter grade → points (+ grades included). Shared by the GPA simulator and its test.
export const GRADE_POINTS: Record<string, number> = {
  AA: 4.0, 'BA+': 3.75, BA: 3.5, 'BB+': 3.25, BB: 3.0, 'CB+': 2.75, CB: 2.5, 'CC+': 2.25, CC: 2.0,
  'DC+': 1.75, DC: 1.5, 'DD+': 1.25, DD: 1.0, 'FD+': 0.5, FD: 0.5, FF: 0.0, VF: 0.0,
};
export const GRADES = Object.keys(GRADE_POINTS);

export type Planned = { credit: number; grade: string };

// New GNO after adding planned courses on top of the current GNO/credits.
// shortcut: treats every planned course as new credits; a retake (which replaces the old grade) is overcounted —
// upgrade by letting the user mark a row as a retake of an existing course and subtracting its old points/credits.
export function simulate(gno: number, credits: number, planned: Planned[]): number {
  let pts = gno * credits, cr = credits;
  for (const p of planned) {
    if (!(p.credit > 0) || !(p.grade in GRADE_POINTS)) continue;
    pts += GRADE_POINTS[p.grade] * p.credit;
    cr += p.credit;
  }
  return cr > 0 ? pts / cr : 0;
}
