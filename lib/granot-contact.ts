export type GranotComparison = {
  differs_from_ingested?: unknown;
  changed_since_match?: unknown;
};

export function granotContactWarning(contact: GranotComparison | null | undefined, isCall: boolean) {
  const differs = !isCall && contact?.differs_from_ingested === true;
  if (contact?.changed_since_match === true) {
    return differs ? "Updated in Granot · Differs from form" : "Updated in Granot";
  }
  return differs ? "Differs from form" : undefined;
}
