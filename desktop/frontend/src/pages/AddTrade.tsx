import { PlusCircle } from "lucide-react";
import PageHeader from "../components/PageHeader";
import TradeForm from "../components/TradeForm";

export default function AddTrade() {
  return (
    <div className="page-enter">
      <PageHeader title="Add Trade" subtitle="Record a trade manually with all journal fields." icon={PlusCircle} />
      <TradeForm />
    </div>
  );
}
