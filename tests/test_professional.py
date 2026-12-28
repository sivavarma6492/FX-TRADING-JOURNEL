"""Run with the release Python dependencies installed. No network, no real account.
All numbers below are isolated synthetic TEST FIXTURES and never shipped to users.
"""
import os, sys, sqlite3, tempfile, unittest
from pathlib import Path
from datetime import datetime, timezone
from decimal import Decimal
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"windows/app/backend"))
os.environ["SIVAAHO_MT5_SIMULATOR"]="0"
os.environ["SIVAAHO_DESKTOP"]="1"
from alembic import command
from fastapi.testclient import TestClient
from app.migrations_runner import _config
from app.main import app
from app import database, models, cloud_ai, risk_service
from app.providers import credential_manager
import httpx

class Professional(unittest.TestCase):
    def test_upgrade_and_features(self):
        with tempfile.TemporaryDirectory() as tmp:
            os.environ["SIVAAHO_DATA_DIR"]=tmp
            command.upgrade(_config(),"0009")
            dbfile=Path(tmp)/"sivaaho.db"
            with sqlite3.connect(dbfile) as conn:
                # Use existing migrated 0009 tables, not the new model.
                cols=conn.execute("PRAGMA table_info(accounts)").fetchall()
                for name,cur,balance,login,server in [("test USD","USD",1000,123,"Test-A"),("test EUR","EUR",2000,123,"Test-B")]:
                    record={"name":name,"broker":"fixture","account_type":"Demo","platform":"MT5","currency":cur,"starting_balance":balance,"is_active":1,"created_at":"2026-01-01 00:00:00","server":server,"mt5_login":login,"auto_created":1,"balance_calibrated":1,"provider":"local","identity_key":f"mt5|{server.lower()}|{login}"}
                    insert(conn,"accounts",record)
                for a,pl,eid,day in [(1,100,"1","2026-01-02"),(1,-50,"2","2026-01-03"),(2,30,"1","2026-01-02")]:
                    insert(conn,"trades",{"account_id":a,"source":"mt5","external_id":eid,"symbol":"XAUUSD","direction":"BUY","entry_price":100,"exit_price":101,"lot_size":.1,"entry_time":day+" 00:00:00","exit_time":day+" 01:00:00","gross_pl":pl,"net_pl":pl,"commission":0,"swap":0,"strategy":"fixture strategy","rr_ratio":2,"created_at":day+" 00:00:00","updated_at":day+" 00:00:00"})
                insert(conn,"app_settings",{"key":"test.preserved","value":"yes","updated_at":"2026-01-01 00:00:00"})
                before=conn.execute("SELECT id,account_id,external_id,net_pl FROM trades ORDER BY id").fetchall()
            with TestClient(app) as c:
                self.assertEqual(c.get("/api/health").json()["database"]["schema_revision"],"0010")
                files=list((Path(tmp)/"backups").glob("before-hybrid-7-*.db"))
                self.assertEqual(len(files),1)
                with sqlite3.connect(files[0]) as backup:
                    self.assertEqual(backup.execute("select version_num from alembic_version").fetchone()[0],"0009")
                    self.assertEqual(backup.execute("SELECT id,account_id,external_id,net_pl FROM trades ORDER BY id").fetchall(),before)
                with sqlite3.connect(dbfile) as conn:
                    self.assertEqual(conn.execute("SELECT id,account_id,external_id,net_pl FROM trades ORDER BY id").fetchall(),before)
                    self.assertEqual(conn.execute("select value from app_settings where key='test.preserved'").fetchone()[0],"yes")
                    self.assertEqual(conn.execute("select count(distinct identity_key) from accounts").fetchone()[0],2)
                accounts=c.get("/api/professional/accounts").json()
                self.assertEqual([a["balance"] for a in accounts],[1050,2030])
                r=c.put("/api/professional/accounts/1",json={"name":"renamed fixture","account_type":"Demo","archived":True})
                self.assertEqual(r.status_code,200,r.text)
                self.assertTrue(c.get("/api/professional/accounts").json()[0]["archived"])
                wrong=c.post("/api/professional/wallet",json={"account_id":1,"currency":"EUR","kind":"expense","amount":"10.00","day":"2026-01-01"})
                self.assertEqual(wrong.status_code,422)
                entry=c.post("/api/professional/wallet",json={"account_id":1,"currency":"USD","kind":"reset_fee","amount":"10.00","day":"2026-01-01"})
                self.assertEqual(entry.status_code,201,entry.text)
                wallet=c.get("/api/professional/wallet").json()["currencies"]
                self.assertEqual(wallet["USD"]["net_after_fees"],40)
                self.assertEqual(wallet["EUR"]["net_pl"],30)
                self.assertEqual(wallet["USD"]["equity"],None)
                self.assertEqual(c.delete("/api/professional/wallet/"+str(entry.json()["id"])).status_code,204)
                p=c.post("/api/professional/profiles/strategy",json={"name":"fixture strategy","fields":{"Description":"test only"}})
                self.assertEqual(p.status_code,201,p.text)
                stats=c.get("/api/professional/strategy-stats").json()
                self.assertEqual(len(stats),2)
                usd=next(x for x in stats if x["currency"]=="USD")
                self.assertEqual((usd["net"],usd["win_rate"],usd["profit_factor"],usd["drawdown"]),(50,50,2,50))
                p=c.put("/api/professional/profiles/strategy/"+str(p.json()["id"]),json={"name":"new fixture strategy","fields":{}})
                self.assertEqual(p.status_code,200,p.text)
                self.assertTrue(all(x["name"]=="new fixture strategy" for x in c.get("/api/professional/strategy-stats").json()))
                p=c.post("/api/professional/profiles/firm",json={"name":"test firm","fields":{"Rule source":"test only"}})
                self.assertEqual(p.status_code,201,p.text)
                r=c.put("/api/professional/reviews/1",json={"rating":4,"tags":"test","lessons":"test only"})
                self.assertEqual(r.status_code,200,r.text)
                self.assertEqual(c.get("/api/professional/reviews/1").json()["rating"],4)
                self.assertEqual(c.get("/api/professional/reviews/999").status_code,404)
                self.assertEqual(c.get("/api/stats/dashboard?account_id=1").json()["kpis"]["total_pl"],50)
                self.assertEqual(c.put("/api/risk/limits",json={"account_id":1,"max_daily_closed_trades":3,"max_lot_size":.5}).status_code,200)
                self.assertEqual(c.put("/api/risk/limits",json={"account_id":2,"max_daily_closed_trades":8,"max_lot_size":.25}).status_code,200)
                self.assertEqual(c.get("/api/risk/limits?account_id=1").json()["limits"]["max_daily_closed_trades"],3)
                self.assertEqual(c.get("/api/risk/limits?account_id=2").json()["limits"]["max_daily_closed_trades"],8)
                self.assertEqual(c.get("/api/trades?account_id=1&status=closed&sort=entry_time&order=desc&limit=5").status_code,200)
                with database.SessionLocal() as db:
                    a=db.get(models.Account,1)
                    rules={r["key"]:r for r in risk_service.evaluate(db,a,{"today_trades":3,"balance":1000},[{"volume":.7,"risk_amount":None}],True)}
                    self.assertEqual(rules["max_daily_closed_trades"]["state"],"breached")
                    self.assertEqual(rules["max_lot_size"]["state"],"breached")
                    self.assertIsNone(rules["max_open_risk_pct"]["current"])
                # Keys cannot be returned by the status API; unauthorized/invalid consent fails.
                self.assertEqual(c.post("/api/professional/ai/analyze",json={"provider":"openai","model":"test","account_id":1,"period":"all","question":"test","consent":False}).status_code,422)
            with sqlite3.connect(dbfile) as conn:
                self.assertEqual(conn.execute("PRAGMA quick_check").fetchone()[0],"ok")
                self.assertEqual(conn.execute("SELECT id,account_id,external_id,net_pl FROM trades ORDER BY id").fetchall(),before)
    def test_funded_broker_linking(self):
        from datetime import timedelta
        from unittest.mock import patch
        from app import snapshot_service, funded_service
        from app.routers import funded
        from app.settings_store import set_setting
        with tempfile.TemporaryDirectory() as tmp:
            os.environ["SIVAAHO_DATA_DIR"]=tmp
            with TestClient(app) as c:
                with database.SessionLocal() as db:
                    data=[
                        dict(name="Terminal fixture A",platform="MT5",provider="local",mt5_login=88,server="Fixture-A",identity_key="mt5|fixture-a|88"),
                        dict(name="Terminal fixture B",platform="MT5",provider="local",mt5_login=88,server="Fixture-B",identity_key="mt5|fixture-b|88"),
                        dict(name="Match fixture",platform="Match-Trader",provider="matchtrader",server="fixture match",identity_key="match_fixture",provider_meta='{"login":"100"}'),
                        dict(name="TradeLocker fixture",platform="TradeLocker",provider="manual",server="fixture TL"),
                        dict(name="Cloud fixture",platform="MT5",provider="cloud",mt5_login=66,server="Fixture-Cloud",identity_key="mt5|fixture-cloud|66",cloud_account_id="fixture"),
                        dict(name="Manual fixture",platform="Manual",provider="manual",server=""),
                        dict(name="Archived fixture",platform="MT5",provider="local",server="Fixture-Archive",mt5_login=12,identity_key="mt5|fixture-archive|12",archived=True),
                    ]
                    for i,r in enumerate(data,1):
                        db.add(models.Account(id=i,broker="Fixture broker",currency="USD",starting_balance=1000,balance_calibrated=True,auto_created=i!=6,**r))
                    db.commit()
                    set_setting(db,"tradelocker.link.fixture TL|123","4")
                    snapshot_service.save_live(db,3,1200,1180,-20,1,"matchtrader")
                    snapshot_service.save_live(db,4,1300,1290,-10,1,"tradelocker",observed_at=datetime.now(timezone.utc)-timedelta(hours=2))
                    snapshot_service.save_live(db,5,1400,1410,10,1,"cloud")
                rows=c.get("/api/funded/providers/accounts").json()["items"]
                self.assertEqual({x["id"] for x in rows},{1,2,3,4,5})
                self.assertEqual(next(x for x in rows if x["id"]==3)["login"],"100")
                self.assertEqual(next(x for x in rows if x["id"]==4)["login"],"123")
                self.assertEqual(next(x for x in rows if x["id"]==4)["reading_status"],"saved")
                def link(i):
                    return c.post("/api/funded/providers/link",json={"account_id":i,"firm_name":"Fixture prop","profile_name":"Fixture funded "+str(i),"account_type":"Evaluation"})
                for i in [6,7,999]: self.assertEqual(link(i).status_code,409)
                for i in [1,2,3,4,5]:
                    res=link(i);self.assertEqual(res.status_code,201,res.text);self.assertTrue(res.json()["created"])
                    self.assertEqual(res.json()["profile"]["account_id"],i)
                match=link(3).json();self.assertFalse(match["created"])
                self.assertEqual(match["profile"]["balance_source"],"matchtrader")
                self.assertEqual(match["profile"]["current_balance"],1200)
                pid=match["profile"]["profile_id"]
                res=c.put(f"/api/funded/{pid}",json={"rules":{"max_loss_amount":100,"profit_target_amount":150}})
                self.assertEqual(res.status_code,200,res.text)
                self.assertEqual(link(3).json()["profile"]["rules"]["max_loss_amount"],100)
                stale=link(4).json()["profile"];self.assertEqual(stale["balance_status"],"saved")
                res=c.put(f"/api/funded/{stale['profile_id']}",json={"rules":{"max_loss_amount":100,"drawdown_basis":"equity"}})
                self.assertIsNone(res.json()["max_loss_used"])
                self.assertEqual(link(5).json()["profile"]["balance_source"],"cloud")
                # Identical account number on a different server must not reuse a live reading.
                with database.SessionLocal() as db:
                    from sqlalchemy import select
                    a=db.scalar(select(models.FundedAccountProfile).where(models.FundedAccountProfile.account_id==1))
                    info={"login":88,"server":"Fixture-B","currency":"USD","balance":9999,"equity":9999}
                    result=funded_service.calculate_profile(db,a,info)
                    self.assertEqual(result["balance_source"],"journal")
                    self.assertEqual(result["current_balance"],1000)
                    info["server"]="Fixture-A"
                    self.assertEqual(funded_service.calculate_profile(db,a,info)["current_balance"],9999)
                    self.assertEqual(db.query(models.Account).count(),7)
                    self.assertEqual(db.query(models.FundedAccountProfile).count(),5)
                class Gateway:
                    simulated=False
                    def is_connected(self):return True
                    def account_info(self):return {"login":88,"server":"Fixture-B","currency":"USD","balance":1250,"equity":1250}
                with patch.object(funded,"get_gateway",return_value=Gateway()):
                    self.assertEqual(c.post("/api/funded/mt5/import",json={"login":88,"server":"Fixture-A"}).status_code,409)
                    res=c.post("/api/funded/mt5/import",json={"login":88,"server":"Fixture-B"})
                    self.assertEqual(res.status_code,201,res.text)
                    self.assertFalse(res.json()["created"])
                    self.assertEqual(res.json()["profile"]["account_id"],2)

    def test_provider_protocol(self):
        def handler(req):
            if req.url.host=="api.anthropic.com":
                self.assertEqual(req.headers["x-api-key"],"TEST-NOT-A-REAL-KEY");return httpx.Response(200,json={"content":[{"type":"text","text":"fixture"}]})
            self.assertEqual(req.headers["Authorization"],"Bearer TEST-NOT-A-REAL-KEY")
            return httpx.Response(200,json={"output":[{"type":"message","content":[{"type":"output_text","text":"fixture"}]}]})
        for provider in ("anthropic","openai"):
            self.assertEqual(cloud_ai.chat(provider,"test","TEST-NOT-A-REAL-KEY","test",httpx.MockTransport(handler)),"fixture")

def insert(conn,table,record):
    # Supply any legacy required columns not listed above, using neutral fixture defaults.
    for _,k,typ,required,default,pk in conn.execute(f"PRAGMA table_info({table})"):
        if k not in record and required and default is None and not pk:
            record[k]=0 if typ in ("INTEGER","BOOLEAN","FLOAT") else ""
    names=",".join(record)
    conn.execute(f"INSERT INTO {table} ({names}) VALUES ({','.join('?' for _ in record)})",tuple(record.values()))

if __name__=="__main__":unittest.main(verbosity=2)
