import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Pencil } from "lucide-react";
import PageHeader from "../components/PageHeader";
import TradeForm from "../components/TradeForm";
import { api, type Trade } from "../lib/api";

export default function EditTrade() {
  const { id } = useParams();
  const [trade, setTrade] = useState<Trade | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.trade(Number(id)).then(setTrade).catch((e: Error) => setError(e.message));
  }, [id]);

  return (
    <div className="page-enter">
      <PageHeader title={trade ? `Edit trade #${trade.id}` : "Edit trade"} subtitle="Changes recalculate net P/L and R:R automatically." icon={Pencil} />
      {error && <p className="text-sm text-loss-soft">{error}</p>}
      {trade && <TradeForm trade={trade} />}
    </div>
  );
}
