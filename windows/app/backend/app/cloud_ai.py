"""Explicit opt-in external analysis; no background calls, prices or order tools."""
import json
import httpx
from datetime import datetime, timezone
from . import ai_service, models, report_service, psychology_service
from .providers import credential_manager as credentials
from .ollama_client import OllamaError

PROVIDERS={"anthropic":"https://api.anthropic.com/v1/messages","openai":"https://api.openai.com/v1/responses"}
def key_name(provider):return "journal-ai-"+provider

def chat(provider,model,key,prompt,transport=None,system=None):
    system=system or ai_service.SYSTEM.replace("running on the user's own computer","reviewing explicitly supplied journal statistics")
    if provider=="anthropic":
        headers={"x-api-key":key,"anthropic-version":"2023-06-01"}
        body={"model":model,"max_tokens":1200,"system":system,"messages":[{"role":"user","content":prompt}]}
    elif provider=="openai":
        headers={"Authorization":"Bearer "+key}
        body={"model":model,"instructions":system,"input":prompt,"max_output_tokens":1200,"store":False}
    else:raise ValueError("Unsupported provider")
    try:
        with httpx.Client(timeout=90,trust_env=False,follow_redirects=False,transport=transport) as client:
            res=client.post(PROVIDERS[provider],headers=headers,json=body)
        if res.status_code>=400:raise OllamaError(f"Provider returned HTTP {res.status_code}. Check the selected model, API access and billing.","failed")
        res.raise_for_status();result=res.json()
        if provider=="anthropic":
            parts=[c.get("text","") for c in result.get("content",[]) if c.get("type")=="text"]
        else:
            parts=[c.get("text","") for item in result.get("output",[]) if item.get("type")=="message" for c in item.get("content",[]) if c.get("type")=="output_text"]
        text="\n".join(parts).strip()
        if not text:raise OllamaError("The provider returned no text.","failed")
        return text
    except (httpx.HTTPError,ValueError,TypeError,AttributeError):
        raise OllamaError("Could not complete the provider request. No credentials or provider response were logged.","failed") from None

def analyze(db,provider,model,account_id,period,question):
    account=db.get(models.Account,account_id)
    if not account:raise ValueError("Select an existing account.")
    f=report_service.facts(db,account_id,period)
    if not f["trades"]:raise ValueError("No closed trades in the selected period.")
    f.pop("account",None)
    start,_=report_service._bounds(period)
    ctx={"performance":f,"currency":account.currency,"psychology":psychology_service.insights(db,account_id,start,None)}
    key=credentials.get_secret(key_name(provider))
    if not key:raise ValueError("Save the provider API key first.")
    stamp=datetime.now(timezone.utc).isoformat()
    prompt="Answer the following journal question using only the stored statistics. No current market data supplied.\n"+question+"\nData (JSON):\n"+json.dumps(ctx,default=str)
    return {"answer":chat(provider,model,key,prompt),"model":model,"based_on_trades":f["trades"],"disclaimer":"External AI · statistics from local journal at "+stamp+" UTC. No market feed. Informational only; verify conclusions."}
