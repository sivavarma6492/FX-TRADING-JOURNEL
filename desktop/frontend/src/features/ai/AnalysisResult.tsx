import {Bot} from "lucide-react";
import type {AiAnswer} from "../../lib/api";
export const PERIODS:[string,string][]=[["week","Last 7 days"],["month","Last 30 days"],["quarter","Last 90 days"],["year","Last 12 months"],["all","All time"]];
export function AnalysisAnswer({answer,context}:{answer:AiAnswer;context:string}){
 return <section className="glass workspace-card space-y-3" aria-live="polite"><div className="workspace-spread"><div><h2 className="flex gap-2 items-center"><Bot size={20}/> Analysis result</h2><p>{context} · {answer.model}</p></div><span className="workspace-chip">{answer.based_on_trades} closed trade(s)</span></div><div className="workspace-answer">{answer.answer}</div><p className="workspace-note">{answer.disclaimer} Review the source journal records before acting. No market feed or trade execution is connected to this assistant.</p></section>
}
