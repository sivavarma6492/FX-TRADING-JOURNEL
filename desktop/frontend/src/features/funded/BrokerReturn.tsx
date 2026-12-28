import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
export default function BrokerReturn() {
  const [params]=useSearchParams();
  return params.get("from")==="funded"?<div className="glass p-3 flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-zinc-400">After selecting your account and synchronizing its history, return to link it.</span><Link className="pro-btn" to="/funded"><ArrowLeft size={15}/> Return to funded tracker</Link></div>:null;
}
