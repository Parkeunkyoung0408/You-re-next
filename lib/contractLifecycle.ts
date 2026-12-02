import type { RelationNotes } from "./studio";

type Statement = { role: string; content: string };

export function explicitlyEndsContract(text: string): boolean {
  return text.split(/(?<=[.!?。])\s*/).some(clause => {
    if (/[?？]|기억|했었|했는|했던|예를|라고\s*(?:했|하면)|끝내지|접지/.test(clause)) return false;
    return /계약(?:은|을)?\s*말고[,\s]*(?:우리로|진짜(?:로)?\s*만나|그냥\s*우리)/.test(clause)
      || /계약(?:은|을)?\s*(?:그만|접고|끝내고|없던\s*일로).*(?:우리|진짜|그냥|만나|이야기)/.test(clause)
      || /맞선을\s*망치는\s*연기\s*말고.*(?:그냥|우리|이야기)/.test(clause);
  });
}

/** Reconcile old saves from actual user statements, never from a meeting flag alone. */
export function reconcileContract(notes: RelationNotes | undefined, messages: Statement[]): RelationNotes | undefined {
  if (!notes) return notes;
  if (notes.contractStatus !== "ended" && !messages.some(m => m.role === "user" && explicitlyEndsContract(m.content))) return notes;
  const isContractPlan = (text: string) => /맞선|연기|계약|차이|친구.*선|망치/.test(text);
  const commitments = notes.commitments?.map(item =>
    isContractPlan(item.text) && (item.status === "agreed" || item.status === "proposed")
      ? {...item, status: "cancelled" as const} : item,
  );
  return {
    ...notes,
    contractStatus: "ended",
    commitments,
    plans: commitments
      ? commitments.filter(item => item.status === "agreed").map(item => item.text)
      : notes.plans?.filter(text => !isContractPlan(text)),
  };
}

export function transcriptStatements(transcript: string): Statement[] {
  return Array.from(transcript.matchAll(/^(user|assistant): ([\s\S]*?)(?=^(?:user|assistant): |$(?![\s\S]))/gm), m => ({role:m[1],content:m[2].trim()}));
}
