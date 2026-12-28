"""Synthetic test fixtures only. No broker, paid provider, or live data is contacted."""
import sys,unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"windows/app/backend"))
from app.market_service import evaluate,scan,FRAMES,indicators
from app.mt5_client import READ_ONLY_CALLS,RealMt5Gateway,Mt5Error
NOW=1798358400
def bars(frame,trend=1,n=160):
    seconds=FRAMES[frame][1]
    start=NOW-NOW%seconds-n*seconds
    result=[]
    # Alternating gains and losses keep RSI in the rule's allowed range.
    value=100.0+(-trend*7 if trend<0 else 0)
    for i in range(n):
        last=value
        value+=trend*(.23 if i%3!=2 else -.27)
        result.append(dict(time=start+i*seconds,open=last,close=value,high=max(value,last)+.12,low=min(value,last)-.12))
    return result
def quotes(rows,when=NOW):
    v=rows[-1]["close"]
    return dict(bid=v-.01,ask=v+.01,time=when)
SPEC={"digits":2,"point":.01,"trade_tick_size":.01}
class Market(unittest.TestCase):
    def test_candidate_and_alignment(self):
        rows=bars("60");higher=bars("240")
        d=evaluate("TEST","60",quotes(rows),SPEC,rows,higher,NOW)
        self.assertTrue(d["fresh"]);self.assertEqual(d["status"],"candidate",d["reasons"])
        v=d["setup"];self.assertGreater(v["trigger"],v["invalidation"]);self.assertGreater(v["objective"],v["trigger"])
        self.assertAlmostEqual(v["reward_risk"],2,places=1)
        self.assertEqual(len(d["series"]),48)
        self.assertEqual(evaluate("TEST","60",quotes(rows),SPEC,rows,bars("240",-1),NOW)["status"],"wait")
        short=bars("60",-1);sv=evaluate("TEST","60",quotes(short),SPEC,short,bars("240",-1),NOW)["setup"]
        self.assertIsNotNone(sv);self.assertEqual(sv["direction"],"SHORT");self.assertLess(sv["objective"],sv["trigger"]);self.assertGreater(sv["invalidation"],sv["trigger"])
    def test_stale_wide_missing_or_formed(self):
        rows,higher=bars("60"),bars("240")
        self.assertIsNone(evaluate("TEST","60",quotes(rows,NOW-121),SPEC,rows,higher,NOW)["setup"])
        q=quotes(rows);q["ask"]+=.7
        self.assertIsNone(evaluate("TEST","60",q,SPEC,rows,higher,NOW)["setup"])
        with self.assertRaises(ValueError):evaluate("TEST","60",quotes(rows),SPEC,rows[:5],higher,NOW)
        bad=rows+[dict(time=NOW,open=1,close=2,high=3,low=.9)]
        d=evaluate("TEST","60",quotes(rows),SPEC,bad,higher,NOW)
        self.assertEqual(d["bars_used"],160)
        with self.assertRaises(ValueError):evaluate("TEST","60",quotes(rows),SPEC,rows+[rows[-1]],higher,NOW)
        self.assertFalse(evaluate("TEST","60",quotes(rows),SPEC,[dict(r,time=r["time"]-86400) for r in rows],higher,NOW)["fresh"])
    def test_no_simulation_or_orders(self):
        self.assertIn("copy_rates_from_pos",READ_ONLY_CALLS);self.assertNotIn("order_send",READ_ONLY_CALLS)
        with patch("app.market_service.get_gateway",return_value=SimpleNamespace(simulated=True)):
            with self.assertRaisesRegex(ValueError,"Simulated feeds"):scan(SimpleNamespace(),"TEST","60")
        gw=RealMt5Gateway()
        with self.assertRaises(Mt5Error):gw._call("order_send",{})
        with patch.object(gw,"is_connected",return_value=True),patch.object(gw,"account_info",return_value={"login":1,"server":"A"}):
            with self.assertRaisesRegex(Mt5Error,"does not match"):gw.market_history("TEST","60","240",1,"B")
    def test_gateway_read_only_and_matching(self):
        gw=RealMt5Gateway()
        mt=SimpleNamespace(TIMEFRAME_H1=1,TIMEFRAME_H4=4)
        rows=bars("60")
        calls=[]
        def call(name,*args):
            calls.append((name,args))
            return rows
        with patch.object(gw,"is_connected",return_value=True),patch.object(gw,"account_info",return_value={"login":1,"server":"A"}),patch.object(gw,"_load",return_value=mt),patch.object(gw,"symbol_info",return_value=SPEC),patch.object(gw,"tick",return_value=quotes(rows)),patch.object(gw,"_call",side_effect=call):
            result=gw.market_history("TEST","60","240",1,"A")
            self.assertEqual(len(result["rows"]),160)
            self.assertEqual(calls,[("copy_rates_from_pos",("TEST",1,1,160)),("copy_rates_from_pos",("TEST",4,1,160))])
        with patch.object(gw,"is_connected",return_value=True),patch.object(gw,"account_info",side_effect=[{"login":1,"server":"A"},{"login":2,"server":"A"}]),patch.object(gw,"_load",return_value=mt),patch.object(gw,"symbol_info",return_value=SPEC),patch.object(gw,"tick",return_value=quotes(rows)),patch.object(gw,"_call",side_effect=call):
            with self.assertRaisesRegex(Mt5Error,"changed"):gw.market_history("TEST","60","240",1,"A")
    def test_explanation_privacy_and_consent(self):
        from app.routers import market
        from fastapi import HTTPException
        from pydantic import ValidationError
        payload=dict(account_id=1,symbol="TEST",timeframe="60",provider="anthropic",model="fixture",consent=True)
        with self.assertRaises(ValidationError):market.Explain(**dict(payload,consent=False))
        request=SimpleNamespace(client=SimpleNamespace(host="127.0.0.1"))
        parsed=market.Explain(**payload)
        rows=bars("60")
        snapshot=evaluate("TEST","60",quotes(rows),SPEC,rows,bars("240"),NOW)
        with patch.object(market,"_scan",return_value=dict(snapshot,fresh=False)),patch.object(market.cloud_ai,"chat") as chat:
            with self.assertRaises(HTTPException) as exc:market.explain(parsed,request,None)
            self.assertEqual(exc.exception.status_code,409);chat.assert_not_called()
        with patch.object(market,"_scan",return_value=snapshot) as scan_call,patch.object(market.credentials,"get_secret",return_value="test-key"),patch.object(market.cloud_ai,"chat",return_value="Test-only explanation") as chat:
            result=market.explain(parsed,request,None)
            self.assertEqual(result["snapshot"],snapshot);self.assertEqual(result["answer"],"Test-only explanation")
            scan_call.assert_called_once_with(None,1,"TEST","60")
            prompt=chat.call_args.args[3]
            self.assertNotIn("test-key",prompt);self.assertNotIn("account_id",prompt);self.assertNotIn('"series"',prompt)
            self.assertIn("Do not make additional trade signals",chat.call_args.kwargs["system"])
        with patch.object(market.phone_access,"is_local_host",return_value=False),patch.object(market,"_scan") as call:
            with self.assertRaises(HTTPException) as exc:market.explain(parsed,request,None)
            self.assertEqual(exc.exception.status_code,403);call.assert_not_called()
if __name__=="__main__":unittest.main()
