import { Landmark, ClipboardList, WalletCards } from "lucide-react";
import {useSearchParams} from "react-router-dom";
import {CategoryHeader,CategoryTabs} from "../../components/CategoryWorkspace";
import FundedPage from "./FundedPage";
import {ProfilesPage} from "../../pages/Professional";
import "../../workspace-panels.css";
export default function FundedWorkspace(){
 const [params,setParams]=useSearchParams();
 const rules=params.get("tab")==="rules";
 return <div className="ref-workspace category-workspace page-enter">
   <CategoryHeader title="Funded Account Management" subtitle="Manage linked prop accounts, configured objectives and payout history" icon={Landmark}/>
   <CategoryTabs label="Funded account sections" value={rules?"rules":"tracker"} items={[{value:"tracker",label:"Account tracker",icon:WalletCards},{value:"rules",label:"Firm rule profiles",icon:ClipboardList}]} onChange={v=>setParams(v==="rules"?{tab:"rules"}:{})}/>
   {rules?<div className="category-embedded"><ProfilesPage kind="firm" embedded/></div>:<FundedPage embedded/>}
 </div>
}
