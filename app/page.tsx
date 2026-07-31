"use client";

import { useEffect, useMemo, useState } from "react";

type Holding = {
  id: string;
  code: string;
  name: string;
  sector: string;
  target: number;
  amount: number;
  yieldPct: number;
  taxPct: number;
  color: string;
};

type Snapshot = {
  id: string;
  date: string;
  total: number;
  income: number;
  health: number;
};

const BASE_HOLDINGS: Holding[] = [
  { id: "cmcc", code: "00941", name: "中国移动", sector: "电讯", target: 18, amount: 180000, yieldPct: 6.4, taxPct: 10, color: "#b9f36b" },
  { id: "ct", code: "00728", name: "中国电信", sector: "电讯", target: 8, amount: 80000, yieldPct: 5.7, taxPct: 10, color: "#8ee7d2" },
  { id: "hkt", code: "06823", name: "香港电讯", sector: "电讯", target: 10, amount: 100000, yieldPct: 6.1, taxPct: 0, color: "#47cdb7" },
  { id: "link", code: "00823", name: "领展", sector: "REIT", target: 14, amount: 140000, yieldPct: 5.2, taxPct: 0, color: "#f1c75b" },
  { id: "clp", code: "00002", name: "中电控股", sector: "公用事业", target: 12, amount: 120000, yieldPct: 4.4, taxPct: 0, color: "#d8a85c" },
  { id: "cnooc", code: "00883", name: "中海油", sector: "能源", target: 10, amount: 100000, yieldPct: 7.0, taxPct: 10, color: "#ed8b65" },
  { id: "shenhua", code: "01088", name: "中国神华", sector: "能源", target: 8, amount: 80000, yieldPct: 7.1, taxPct: 10, color: "#d96e5c" },
  { id: "hsbc", code: "00005", name: "汇丰控股", sector: "银行", target: 8, amount: 80000, yieldPct: 4.8, taxPct: 0, color: "#b68ae8" },
  { id: "wharf", code: "01997", name: "九龙仓置业", sector: "地产", target: 5, amount: 50000, yieldPct: 4.9, taxPct: 0, color: "#7ba7ee" },
  { id: "cash", code: "CASH", name: "现金 / 货币基金", sector: "现金", target: 7, amount: 70000, yieldPct: 2.3, taxPct: 0, color: "#7c899b" },
];

const COVERED_CALL: Holding = {
  id: "cc",
  code: "03416",
  name: "国指备兑",
  sector: "资本分派产品",
  target: 5,
  amount: 0,
  yieldPct: 12,
  taxPct: 0,
  color: "#d48aaf",
};

const money = new Intl.NumberFormat("zh-HK", {
  style: "currency",
  currency: "HKD",
  maximumFractionDigits: 0,
});

const compactMoney = (value: number) => {
  if (Math.abs(value) >= 1000000) return `HK$${(value / 1000000).toFixed(2)}m`;
  if (Math.abs(value) >= 1000) return `HK$${(value / 1000).toFixed(0)}k`;
  return money.format(value);
};

export default function Home() {
  const [holdings, setHoldings] = useState<Holding[]>(BASE_HOLDINGS);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [tolerance, setTolerance] = useState(2);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("dividend-compass-holdings");
      const savedSnapshots = localStorage.getItem("dividend-compass-snapshots");
      const savedTolerance = localStorage.getItem("dividend-compass-tolerance");
      if (saved) setHoldings(JSON.parse(saved));
      if (savedSnapshots) setSnapshots(JSON.parse(savedSnapshots));
      if (savedTolerance) setTolerance(Number(savedTolerance));
    } catch {
      // Keep the supplied default plan if local data cannot be read.
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem("dividend-compass-holdings", JSON.stringify(holdings));
    localStorage.setItem("dividend-compass-snapshots", JSON.stringify(snapshots));
    localStorage.setItem("dividend-compass-tolerance", String(tolerance));
  }, [holdings, snapshots, tolerance, ready]);

  const stats = useMemo(() => {
    const total = holdings.reduce((sum, item) => sum + item.amount, 0);
    const grossIncome = holdings.reduce((sum, item) => sum + item.amount * item.yieldPct / 100, 0);
    const netIncome = holdings.reduce(
      (sum, item) => sum + item.amount * item.yieldPct / 100 * (1 - item.taxPct / 100),
      0,
    );
    const rows = holdings.map((item) => {
      const actual = total ? item.amount / total * 100 : 0;
      const drift = actual - item.target;
      const targetAmount = total * item.target / 100;
      return { ...item, actual, drift, targetAmount, action: targetAmount - item.amount };
    });
    const telecom = rows.filter((item) => item.sector === "电讯").reduce((sum, item) => sum + item.actual, 0);
    const coveredCall = rows.filter((item) => item.id === "cc").reduce((sum, item) => sum + item.actual, 0);
    const maxSingle = Math.max(0, ...rows.filter((item) => item.id !== "cash").map((item) => item.actual));
    const breachCount = Number(telecom > 40) + Number(coveredCall > 10) + Number(maxSingle > 25);
    const totalDrift = rows.reduce((sum, item) => sum + Math.abs(item.drift), 0) / 2;
    const health = Math.max(0, Math.round(100 - totalDrift * 2.2 - breachCount * 12));
    return {
      total,
      grossIncome,
      netIncome,
      grossYield: total ? grossIncome / total * 100 : 0,
      netYield: total ? netIncome / total * 100 : 0,
      rows,
      telecom,
      coveredCall,
      maxSingle,
      health,
      totalDrift,
    };
  }, [holdings]);

  const monthlyMode = holdings.some((item) => item.id === "cc");
  const needsRebalance = stats.rows.filter((item) => Math.abs(item.drift) > tolerance);
  const tradeList = [...stats.rows]
    .filter((item) => Math.abs(item.action) >= 500)
    .sort((a, b) => Math.abs(b.action) - Math.abs(a.action));

  const updateAmount = (id: string, value: number) => {
    setHoldings((current) => current.map((item) => item.id === id ? { ...item, amount: Math.max(0, value || 0) } : item));
  };

  const updateYield = (id: string, value: number) => {
    setHoldings((current) => current.map((item) => item.id === id ? { ...item, yieldPct: Math.max(0, value || 0) } : item));
  };

  const resetToTarget = () => {
    const portfolioTotal = stats.total || 1000000;
    setHoldings((current) => current.map((item) => ({ ...item, amount: portfolioTotal * item.target / 100 })));
  };

  const scalePortfolio = (nextTotal: number) => {
    if (!nextTotal || nextTotal < 0) return;
    setHoldings((current) => current.map((item) => ({ ...item, amount: nextTotal * item.target / 100 })));
  };

  const toggleMonthlyMode = () => {
    if (monthlyMode) {
      setHoldings((current) => current
        .filter((item) => item.id !== "cc")
        .map((item) => item.id === "cash" ? { ...item, target: 7 } : item));
    } else {
      setHoldings((current) => [
        ...current.map((item) => item.id === "cash" ? { ...item, target: 2 } : item),
        COVERED_CALL,
      ]);
    }
  };

  const saveSnapshot = () => {
    const snapshot: Snapshot = {
      id: `${Date.now()}`,
      date: new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" }).format(new Date()),
      total: stats.total,
      income: stats.netIncome,
      health: stats.health,
    };
    setSnapshots((current) => [snapshot, ...current].slice(0, 8));
  };

  const exportCsv = () => {
    const rows = [
      ["代码", "标的", "目标比例", "当前市值(HKD)", "实际比例", "偏离", "建议调整(HKD)", "预估毛息率"],
      ...stats.rows.map((item) => [item.code, item.name, `${item.target}%`, item.amount, `${item.actual.toFixed(2)}%`, `${item.drift.toFixed(2)}%`, Math.round(item.action), `${item.yieldPct}%`]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.join(",")).join("\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `收息航标-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const segments = stats.rows.map((item, index) => {
    const start = stats.rows.slice(0, index).reduce((sum, row) => sum + row.actual, 0);
    return `${item.color} ${start}% ${start + item.actual}%`;
  }).join(", ");

  return (
    <main>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">收</span>
          <div>
            <strong>收息航标</strong>
            <span>港股股息组合</span>
          </div>
        </div>
        <div className="save-state"><i /> 已自动保存到本机</div>
      </header>

      <section className="hero">
        <div>
          <p className="eyebrow">DIVIDEND PORTFOLIO · 3Y+ HORIZON</p>
          <h1>稳稳收息，<em>定期校准。</em></h1>
          <p className="hero-copy">以现金流质量为核心，追踪目标权重、预估股息与组合纪律。更新市值后，再平衡建议会自动重算。</p>
        </div>
        <div className="hero-actions">
          <button className="button secondary" onClick={exportCsv}>导出 CSV</button>
          <button className="button primary" onClick={saveSnapshot}>保存本次快照</button>
        </div>
      </section>

      <section className="metric-grid">
        <article className="metric-card feature">
          <div className="metric-label">组合总市值 <span className="live-pill">LIVE</span></div>
          <div className="portfolio-total">{compactMoney(stats.total)}</div>
          <div className="total-editor">
            <label htmlFor="total">按目标比例重设总额</label>
            <div><span>HK$</span><input id="total" type="number" step="10000" defaultValue={stats.total} onBlur={(event) => scalePortfolio(Number(event.target.value))} /></div>
          </div>
        </article>
        <article className="metric-card">
          <div className="metric-icon green">↗</div>
          <div className="metric-label">预计年到手股息</div>
          <div className="metric-value">{compactMoney(stats.netIncome)}</div>
          <p>毛股息 {compactMoney(stats.grossIncome)}</p>
        </article>
        <article className="metric-card">
          <div className="metric-icon gold">%</div>
          <div className="metric-label">组合预估息率</div>
          <div className="metric-value">{stats.netYield.toFixed(2)}%</div>
          <p>毛息率 {stats.grossYield.toFixed(2)}%</p>
        </article>
        <article className="metric-card">
          <div className="metric-icon violet">◎</div>
          <div className="metric-label">组合健康度</div>
          <div className="metric-value">{stats.health}<small>/100</small></div>
          <p>{needsRebalance.length ? `${needsRebalance.length} 项超出容差` : "全部在目标区间"}</p>
        </article>
      </section>

      <div className="content-grid">
        <section className="panel holdings-panel">
          <div className="panel-head">
            <div>
              <p className="section-kicker">CURRENT HOLDINGS</p>
              <h2>持仓与偏离</h2>
            </div>
            <div className="tolerance-control">
              <label htmlFor="tolerance">再平衡容差</label>
              <select id="tolerance" value={tolerance} onChange={(event) => setTolerance(Number(event.target.value))}>
                <option value="1">±1%</option>
                <option value="2">±2%</option>
                <option value="3">±3%</option>
                <option value="5">±5%</option>
              </select>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>标的</th><th>目标</th><th>当前市值</th><th>实际</th><th>偏离</th><th>预估毛息率</th><th>建议</th></tr>
              </thead>
              <tbody>
                {stats.rows.map((item) => {
                  const balanced = Math.abs(item.drift) <= tolerance;
                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="holding-name"><i style={{ background: item.color }} /><span><strong>{item.name}</strong><small>{item.code} · {item.sector}</small></span></div>
                      </td>
                      <td>{item.target}%</td>
                      <td><div className="money-input"><span>$</span><input aria-label={`${item.name}当前市值`} type="number" step="1000" value={item.amount} onChange={(event) => updateAmount(item.id, Number(event.target.value))} /></div></td>
                      <td>{item.actual.toFixed(1)}%</td>
                      <td><span className={`drift ${balanced ? "ok" : item.drift > 0 ? "high" : "low"}`}>{item.drift > 0 ? "+" : ""}{item.drift.toFixed(1)}%</span></td>
                      <td><div className="yield-input"><input aria-label={`${item.name}预估毛息率`} type="number" min="0" step="0.1" value={item.yieldPct} onChange={(event) => updateYield(item.id, Number(event.target.value))} /><span>%</span></div></td>
                      <td><span className={`action ${balanced ? "hold" : item.action > 0 ? "buy" : "sell"}`}>{balanced ? "持有" : item.action > 0 ? `买 ${compactMoney(item.action)}` : `减 ${compactMoney(Math.abs(item.action))}`}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="table-foot">
            <button className="text-button" onClick={resetToTarget}>一键重设为目标权重</button>
            <span>息率为可编辑估算值；H股到手股息按 10% 预扣作示意。</span>
          </div>
        </section>

        <aside className="panel allocation-panel">
          <div className="panel-head compact">
            <div><p className="section-kicker">ALLOCATION</p><h2>权重雷达</h2></div>
            <span className={needsRebalance.length ? "status warning" : "status good"}>{needsRebalance.length ? "建议校准" : "分布良好"}</span>
          </div>
          <div className="donut" style={{ background: `conic-gradient(${segments})` }}>
            <div><strong>{stats.totalDrift.toFixed(1)}%</strong><span>偏离总量</span></div>
          </div>
          <div className="legend">
            {stats.rows.map((item) => <div key={item.id}><i style={{ background: item.color }} /><span>{item.name}</span><strong>{item.actual.toFixed(1)}%</strong></div>)}
          </div>
        </aside>
      </div>

      <div className="lower-grid">
        <section className="panel rebalance-panel">
          <div className="panel-head">
            <div><p className="section-kicker">REBALANCE PLAN</p><h2>本次再平衡清单</h2></div>
            <span className="muted">基于当前总市值</span>
          </div>
          {tradeList.length ? (
            <div className="trade-list">
              {tradeList.slice(0, 6).map((item) => (
                <div className="trade-row" key={item.id}>
                  <span className={`trade-side ${item.action > 0 ? "buy" : "sell"}`}>{item.action > 0 ? "买入" : "减持"}</span>
                  <div><strong>{item.name}</strong><span>{item.actual.toFixed(1)}% → {item.target}%</span></div>
                  <b>{compactMoney(Math.abs(item.action))}</b>
                </div>
              ))}
            </div>
          ) : <div className="empty-state"><span>✓</span><strong>组合已经在目标位置</strong><p>更新任一持仓市值后，这里会生成交易清单。</p></div>}
        </section>

        <section className="panel discipline-panel">
          <div className="panel-head compact"><div><p className="section-kicker">GUARDRAILS</p><h2>纪律检查</h2></div></div>
          <div className="guardrail-list">
            <Guardrail label="单一股票不超过 25%" value={`${stats.maxSingle.toFixed(1)}%`} pass={stats.maxSingle <= 25} />
            <Guardrail label="电讯股合计不超过 40%" value={`${stats.telecom.toFixed(1)}%`} pass={stats.telecom <= 40} />
            <Guardrail label="资本分派产品不超过 10%" value={`${stats.coveredCall.toFixed(1)}%`} pass={stats.coveredCall <= 10} />
          </div>
          <button className={`mode-toggle ${monthlyMode ? "active" : ""}`} onClick={toggleMonthlyMode}>
            <span><strong>每月现金流模式</strong><small>{monthlyMode ? "已将 5% 现金目标换为 03416" : "可选：将 5% 现金目标换为 03416"}</small></span>
            <i />
          </button>
        </section>
      </div>

      <section className="panel batch-panel">
        <div className="panel-head">
          <div><p className="section-kicker">ENTRY SCHEDULE</p><h2>四批建仓节奏</h2></div>
          <span className="muted">以当前目标金额 {compactMoney(stats.total)} 计算</span>
        </div>
        <div className="batch-grid">
          {[
            { step: "01", pct: 35, title: "建立底仓", note: "现在", accent: true },
            { step: "02", pct: 25, title: "时间分散", note: "4–6 周后" },
            { step: "03", pct: 20, title: "回调加仓", note: "回调 5%–8%" },
            { step: "04", pct: 20, title: "业绩确认", note: "派息与现金流确认后" },
          ].map((batch) => (
            <article key={batch.step} className={batch.accent ? "accent" : ""}>
              <span>{batch.step}</span><strong>{batch.title}</strong><b>{batch.pct}% · {compactMoney(stats.total * batch.pct / 100)}</b><small>{batch.note}</small>
            </article>
          ))}
        </div>
        <p className="batch-note">香港电讯、中电控股与汇丰控股首批可收窄至各自目标仓位的 25%–30%；不要为了除净日追价。</p>
      </section>

      <section className="panel snapshot-panel">
        <div className="panel-head">
          <div><p className="section-kicker">REVIEW LOG</p><h2>复盘快照</h2></div>
          <span className="muted">建议每半年保存一次</span>
        </div>
        {snapshots.length ? <div className="snapshot-list">
          {snapshots.map((snapshot) => <div key={snapshot.id}><span>{snapshot.date}</span><strong>{compactMoney(snapshot.total)}</strong><span>年到手 {compactMoney(snapshot.income)}</span><b>{snapshot.health}/100</b><button aria-label="删除快照" onClick={() => setSnapshots((current) => current.filter((item) => item.id !== snapshot.id))}>×</button></div>)}
        </div> : <div className="snapshot-empty">尚无记录。点击顶部“保存本次快照”，为下一次半年复盘留下基准。</div>}
      </section>

      <footer>
        <div><strong>收息航标</strong><span>稳定收息优先 · 兼顾行业分散</span></div>
        <p>本工具仅按输入数据进行组合计算，不构成投资建议。股价、息率与派息均会变化；交易前请核对最新公告、费用与税务影响。</p>
      </footer>
    </main>
  );
}

function Guardrail({ label, value, pass }: { label: string; value: string; pass: boolean }) {
  return <div><span className={pass ? "check pass" : "check fail"}>{pass ? "✓" : "!"}</span><strong>{label}</strong><b className={pass ? "pass-text" : "fail-text"}>{value}</b></div>;
}
