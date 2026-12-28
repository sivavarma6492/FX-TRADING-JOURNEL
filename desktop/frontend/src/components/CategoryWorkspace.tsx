import type {ReactNode} from "react";
import type {LucideIcon} from "lucide-react";
import {RefPanel} from "./ReferenceWidgets";
import "./category-workspace.css";

export function CategoryHeader({title,subtitle,icon:Icon,actions}:{title:string;subtitle:string;icon:LucideIcon;actions?:ReactNode}){
 return <header className="ref-workspace-header category-header"><div className="ref-head-left"><span className="ref-head-icon"><Icon size={29}/></span><div><h1>{title}</h1><p>{subtitle}</p></div></div>{actions&&<div className="ref-actions">{actions}</div>}</header>;
}
export function CategoryTabs<T extends string>({items,value,onChange,label}:{items:{value:T;label:string;icon?:LucideIcon}[];value:T;onChange:(v:T)=>void;label:string}){
 return <div className="category-tabs" role="group" aria-label={label}>{items.map(i=><button key={i.value} type="button" aria-pressed={value===i.value} onClick={()=>onChange(i.value)}>{i.icon&&<i.icon size={16}/>}<span>{i.label}</span></button>)}</div>
}
export function CategoryEmpty({icon:Icon,title,children}:{icon:LucideIcon;title:string;children?:ReactNode}){
 return <div className="category-empty"><span className="ref-head-icon"><Icon size={29}/></span><strong>{title}</strong>{children&&<div className="ref-plain">{children}</div>}</div>;
}
export function CategorySection({title,icon,children,action,className=""}:{title:string;icon?:LucideIcon;children:ReactNode;action?:ReactNode;className?:string}){
 return <RefPanel title={title} icon={icon} action={action} className={"category-section "+className}>{children}</RefPanel>
}
