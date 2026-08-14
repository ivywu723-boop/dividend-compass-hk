"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type Holding = {
  id: string;
  code: string;
  name: string;
  sector: string;
  target: number;
  amount: number;
  quantity: number;
  avgCost: number;
  marketPrice: number;
  yieldPct: number;
  taxPct: number;
  color: string;
};

type Transaction = {
  id: string;
  holdingId: string;
  code: string;
  name: string;
  date: string;
  type: "buy" | "sell";
  quantity: number;
  price: number;
  fees: number;
  previousQuantity: number;
  previousAvgCost: number;
};

type Dividend = {
  id: string;
  holdingId: string;
  code: string;
  name: string;
  exDate: string;
  payDate: string;
  perShare: number;
  shares: number;
  amount: number;
};

type Snapshot = { id: string; date: string; total: number; income: number; health: number };

const holding = (id: string, code: string, name: string, sector: string, target: number, amount: number, yieldPct: number, taxPct: number, color: string): Holding => ({
  id, code, name, sector, target, amount, yieldPct, taxPct, color, quantity: 0, avgCost: 0, marketPrice: 0,
});

const BASE_HOLDINGS: Holding[] = [
  holding("cmcc", "00941", "中国移动", "电讯", 18, 180000, 6.4, 10, "#b9f36b"),
  holding("ct", "00728", "中国电信", "电讯", 8, 80000, 5.7, 10, "#8ee7d2"),
  holding("hkt", "06823", "香港电讯", "电讯", 10, 100000, 6.1, 0, "#47cdb7"),
  holding("link", "00823", "领展", "REIT", 14, 140000, 5.2, 0, "#f1c75b"),
  holding("clp", "00002", "中电控股", "公用事业", 12, 120000, 4.4, 0, "#d8a85c"),
  holding("cnooc", "00883", "中海油", "能源", 10, 100000, 7, 10, "#ed8b65"),
  holding("shenhua", "01088", "中国神华", "能源", 8, 80000, 7.1, 10, "#d96e5c"),
  holding("hsbc", "00005", "汇丰控股", "银行", 8, 80000, 4.8, 0, "#b68ae8"),
  holding("wharf", "01997", "九龙仓置业", "地产", 5, 50000, 4.9, 0, "#7ba7ee"),
  holding("cash", "CASH", "现金 / 货币基金", "现金", 7, 70000, 2.3, 0, "#7c899b"),
];

const COVERED_CALL = holding("cc", "03416", "国指备兑", "资本分派产品", 5, 0, 12, 0, "#d48aaf");

const money = new Intl.NumberFormat("zh-HK", { style: "currency", currency: "HKD", maximumFractionDigits: 0 });
const number = new Intl.NumberFormat("zh-HK", { maximumFractionDigits: 2 });
const compactMoney = (value: number) => Math.abs(value) >= 1000000
  ? `HK$${(value / 1000000).toFixed(2)}m`
  : Math.abs(value) >= 1000 ? `HK$${(value / 1000).toFixed(0)}k` : money.format(value);
const today = () => new Date().toISOString().slice(0, 10);

export default function Home() {
  const [holdings, setHoldings] = useState<Holding[]>(BASE_HOLDINGS);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [dividends, setDividends] = useState<Dividend[]>([]);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [tolerance, setTolerance] = useState(2);
  const [ready, setReady] = useState(false);
  const [txDraft, setTxDraft] = useState({ holdingId: "cmcc", date: "", type: "buy" as "buy" | "sell", quantity: "", price: "", fees: "" });
  const [divDraft, setDivDraft] = useState({ holdingId: "cmcc", exDate: "", payDate: "", perShare: "", amount: "" });
  const [holdingEditorOpen, setHoldingEditorOpen] = useState(false);
  const [editingHoldingId, setEditingHoldingId] = useState<string | null>(null);
  const [holdingDraft, setHoldingDraft] = useState({ code: "", name: "", sector: "其他", target: "", yieldPct: "", taxPct: "0", color: "#79d6bd" });

  useEffect(() => {
    try {
      const saved = localStorage.getItem("dividend-compass-holdings");
      const savedTransactions = localStorage.getItem("dividend-compass-transactions");
      const savedDividends = localStorage.getItem("dividend-compass-dividends");
      const savedSnapshots = localStorage.getItem("dividend-compass-snapshots");
      const savedTolerance = localStorage.getItem("dividend-compass-tolerance");
      if (saved) {
        const parsed: Holding[] = JSON.parse(saved);
        setHoldings(parsed.map((item) => ({ quantity: 0, avgCost: 0, marketPrice: 0, ...item })));
      }
      if (savedTransactions) setTransactions(JSON.parse(savedTransactions));
      if (savedDividends) setDividends(JSON.parse(savedDividends));
      if (savedSnapshots) setSnapshots(JSON.parse(savedSnapshots));
      if (savedTolerance) setTolerance(Number(savedTolerance));
    } catch {
      // Fall back to the supplied model portfolio.
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem("dividend-compass-holdings", JSON.stringify(holdings));
    localStorage.setItem("dividend-compass-transactions", JSON.stringify(transactions));
    localStorage.setItem("dividend-compass-dividends", JSON.stringify(dividends));
    localStorage.setItem("dividend-compass-snapshots", JSON.stringify(snapshots));
    localStorage.setItem("dividend-compass-tolerance", String(tolerance));
  }, [holdings, transactions, dividends, snapshots, tolerance, ready]);

  const stats = useMemo(() => {
    const rows = holdings.map((item) => {
      const trackedAmount = item.id !== "cash" && item.quantity > 0 && item.marketPrice > 0 ? item.quantity * item.marketPrice : item.amount;
      const costBasis = item.id !== "cash" && item.quantity > 0 && item.avgCost > 0 ? item.quantity * item.avgCost : 0;
      return { ...item, trackedAmount, costBasis, unrealized: costBasis ? trackedAmount - costBasis : 0 };
    });
    const total = rows.reduce((sum, item) => sum + item.trackedAmount, 0);
    const enriched = rows.map((item) => {
      const actual = total ? item.trackedAmount / total * 100 : 0;
      const targetAmount = total * item.target / 100;
      return { ...item, actual, drift: actual - item.target, targetAmount, action: targetAmount - item.trackedAmount };
    });
    const grossIncome = enriched.reduce((sum, item) => sum + item.trackedAmount * item.yieldPct / 100, 0);
    const netIncome = enriched.reduce((sum, item) => sum + item.trackedAmount * item.yieldPct / 100 * (1 - item.taxPct / 100), 0);
    const totalCost = enriched.reduce((sum, item) => sum + item.costBasis, 0);
    const unrealized = enriched.reduce((sum, item) => sum + item.unrealized, 0);
    const telecom = enriched.filter((item) => item.sector === "电讯").reduce((sum, item) => sum + item.actual, 0);
    const coveredCall = enriched.filter((item) => item.id === "cc").reduce((sum, item) => sum + item.actual, 0);
    const maxSingle = Math.max(0, ...enriched.filter((item) => item.id !== "cash").map((item) => item.actual));
    const breachCount = Number(telecom > 40) + Number(coveredCall > 10) + Number(maxSingle > 25);
    const totalDrift = enriched.reduce((sum, item) => sum + Math.abs(item.drift), 0) / 2;
    const health = Math.max(0, Math.round(100 - totalDrift * 2.2 - breachCount * 12));
    return { rows: enriched, total, totalCost, unrealized, grossIncome, netIncome, telecom, coveredCall, maxSingle, totalDrift, health };
  }, [holdings]);

  const currentYear = new Date().getFullYear();
  const ytdDividends = dividends.filter((item) => item.payDate.startsWith(String(currentYear)) && item.payDate <= today()).reduce((sum, item) => sum + item.amount, 0);
  const nextDividend = [...dividends].filter((item) => item.payDate >= today()).sort((a, b) => a.payDate.localeCompare(b.payDate))[0];
  const undoableTransactionIds = useMemo(() => {
    const seen = new Set<string>();
    const result = new Set<string>();
    transactions.forEach((item) => { if (!seen.has(item.holdingId)) { seen.add(item.holdingId); result.add(item.id); } });
    return result;
  }, [transactions]);
  const monthlyMode = holdings.some((item) => item.id === "cc");
  const needsRebalance = stats.rows.filter((item) => Math.abs(item.drift) > tolerance);
  const tradeList = [...stats.rows].filter((item) => Math.abs(item.action) >= 500).sort((a, b) => Math.abs(b.action) - Math.abs(a.action));
  const stockChoices = holdings.filter((item) => item.id !== "cash");
  const targetTotal = holdings.reduce((sum, item) => sum + item.target, 0);

  const updateHolding = (id: string, field: "quantity" | "avgCost" | "marketPrice" | "amount" | "yieldPct", value: number) => {
    setHoldings((current) => current.map((item) => {
      if (item.id !== id) return item;
      const next = { ...item, [field]: Math.max(0, value || 0) };
      if (id !== "cash" && next.quantity > 0 && next.marketPrice > 0) next.amount = next.quantity * next.marketPrice;
      return next;
    }));
  };

  const openNewHolding = () => {
    setEditingHoldingId(null);
    setHoldingDraft({ code: "", name: "", sector: "其他", target: "", yieldPct: "", taxPct: "0", color: "#79d6bd" });
    setHoldingEditorOpen(true);
  };

  const openEditHolding = (item: Holding) => {
    setEditingHoldingId(item.id);
    setHoldingDraft({ code: item.code, name: item.name, sector: item.sector, target: String(item.target), yieldPct: String(item.yieldPct), taxPct: String(item.taxPct), color: item.color });
    setHoldingEditorOpen(true);
  };

  const saveHolding = (event: FormEvent) => {
    event.preventDefault();
    const code = holdingDraft.code.trim().toUpperCase();
    const name = holdingDraft.name.trim();
    if (!code || !name) return;
    if (holdings.some((item) => item.code === code && item.id !== editingHoldingId)) return;
    const details = {
      code,
      name,
      sector: holdingDraft.sector.trim() || "其他",
      target: Math.max(0, Number(holdingDraft.target) || 0),
      yieldPct: Math.max(0, Number(holdingDraft.yieldPct) || 0),
      taxPct: Math.max(0, Number(holdingDraft.taxPct) || 0),
      color: holdingDraft.color,
    };
    if (editingHoldingId) {
      setHoldings((current) => current.map((item) => item.id === editingHoldingId ? { ...item, ...details } : item));
      setTransactions((current) => current.map((item) => item.holdingId === editingHoldingId ? { ...item, code, name } : item));
      setDividends((current) => current.map((item) => item.holdingId === editingHoldingId ? { ...item, code, name } : item));
    } else {
      const next = { ...holding(`custom-${Date.now()}`, code, name, details.sector, details.target, 0, details.yieldPct, details.taxPct, details.color) };
      setHoldings((current) => [...current.filter((item) => item.id !== "cash"), next, ...current.filter((item) => item.id === "cash")]);
      if (!stockChoices.length) {
        setTxDraft((current) => ({ ...current, holdingId: next.id }));
        setDivDraft((current) => ({ ...current, holdingId: next.id }));
      }
    }
    setHoldingEditorOpen(false);
    setEditingHoldingId(null);
  };

  const removeHolding = (item: Holding) => {
    if (item.id === "cash" || !window.confirm(`移除 ${item.name}？历史交易和分红记录仍会保留。`)) return;
    const replacement = holdings.find((candidate) => candidate.id !== item.id && candidate.id !== "cash")?.id || "";
    setHoldings((current) => current.filter((candidate) => candidate.id !== item.id));
    if (txDraft.holdingId === item.id) setTxDraft((current) => ({ ...current, holdingId: replacement }));
    if (divDraft.holdingId === item.id) setDivDraft((current) => ({ ...current, holdingId: replacement }));
    if (editingHoldingId === item.id) { setEditingHoldingId(null); setHoldingEditorOpen(false); }
  };

  const addTransaction = (event: FormEvent) => {
    event.preventDefault();
    const quantity = Number(txDraft.quantity);
    const price = Number(txDraft.price);
    const fees = Number(txDraft.fees) || 0;
    const selected = holdings.find((item) => item.id === txDraft.holdingId);
    if (!selected || quantity <= 0 || price <= 0) return;
    if (txDraft.type === "sell" && quantity > selected.quantity) return;
    const previousQuantity = selected.quantity;
    const previousAvgCost = selected.avgCost;
    setHoldings((current) => current.map((item) => {
      if (item.id !== selected.id) return item;
      const nextQuantity = txDraft.type === "buy" ? item.quantity + quantity : item.quantity - quantity;
      const nextAvgCost = txDraft.type === "buy"
        ? ((item.quantity * item.avgCost) + (quantity * price) + fees) / nextQuantity
        : nextQuantity === 0 ? 0 : item.avgCost;
      return { ...item, quantity: nextQuantity, avgCost: nextAvgCost, marketPrice: item.marketPrice || price, amount: nextQuantity * (item.marketPrice || price) };
    }));
    const record: Transaction = { id: `${Date.now()}`, holdingId: selected.id, code: selected.code, name: selected.name, date: txDraft.date || today(), type: txDraft.type, quantity, price, fees, previousQuantity, previousAvgCost };
    setTransactions((current) => [record, ...current].slice(0, 100));
    setTxDraft((current) => ({ ...current, quantity: "", price: "", fees: "" }));
  };

  const undoTransaction = (record: Transaction) => {
    setHoldings((current) => current.map((item) => item.id === record.holdingId
      ? { ...item, quantity: record.previousQuantity, avgCost: record.previousAvgCost, amount: record.previousQuantity * item.marketPrice }
      : item));
    setTransactions((current) => current.filter((item) => item.id !== record.id));
  };

  const addDividend = (event: FormEvent) => {
    event.preventDefault();
    const selected = holdings.find((item) => item.id === divDraft.holdingId);
    const perShare = Number(divDraft.perShare) || 0;
    if (!selected || !divDraft.payDate || (perShare <= 0 && Number(divDraft.amount) <= 0)) return;
    const calculated = selected.quantity * perShare * (1 - selected.taxPct / 100);
    const record: Dividend = {
      id: `${Date.now()}`,
      holdingId: selected.id,
      code: selected.code,
      name: selected.name,
      exDate: divDraft.exDate,
      payDate: divDraft.payDate,
      perShare,
      shares: selected.quantity,
      amount: Number(divDraft.amount) || calculated,
    };
    setDividends((current) => [record, ...current].sort((a, b) => b.payDate.localeCompare(a.payDate)).slice(0, 100));
    setDivDraft((current) => ({ ...current, exDate: "", payDate: "", perShare: "", amount: "" }));
  };

  const toggleMonthlyMode = () => {
    if (monthlyMode) setHoldings((current) => current.filter((item) => item.id !== "cc").map((item) => item.id === "cash" ? { ...item, target: 7 } : item));
    else setHoldings((current) => [...current.map((item) => item.id === "cash" ? { ...item, target: 2 } : item), COVERED_CALL]);
  };

  const saveSnapshot = () => setSnapshots((current) => [{ id: `${Date.now()}`, date: new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" }).format(new Date()), total: stats.total, income: stats.netIncome, health: stats.health }, ...current].slice(0, 8));

  const exportCsv = () => {
    const rows: (string | number)[][] = [
      ["持仓"], ["代码", "标的", "股数", "平均成本", "当前价格", "当前市值", "目标比例", "实际比例", "浮动盈亏"],
      ...stats.rows.map((item) => [item.code, item.name, item.quantity, item.avgCost, item.marketPrice, Math.round(item.trackedAmount), `${item.target}%`, `${item.actual.toFixed(2)}%`, Math.round(item.unrealized)]),
      [], ["交易记录"], ["日期", "代码", "标的", "类型", "股数", "价格", "费用"],
      ...transactions.map((item) => [item.date, item.code, item.name, item.type === "buy" ? "买入" : "卖出", item.quantity, item.price, item.fees]),
      [], ["分红记录"], ["除净日", "派付日", "代码", "标的", "登记股数", "每股分红", "实收金额"],
      ...dividends.map((item) => [item.exDate, item.payDate, item.code, item.name, item.shares, item.perShare, item.amount]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.join(",")).join("\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `收息航标-${today()}.csv`; link.click(); URL.revokeObjectURL(url);
  };

  const segments = stats.rows.map((item, index) => {
    const start = stats.rows.slice(0, index).reduce((sum, row) => sum + row.actual, 0);
    return `${item.color} ${start}% ${start + item.actual}%`;
  }).join(", ");

  return (
    <main>
      <header className="topbar">
        <div className="brand"><span className="brand-mark">收</span><div><strong>收息航标</strong><span>港股股息组合</span></div></div>
        <nav><a href="#portfolio">组合</a><a href="#ledger">交易</a><a href="#dividends">分红</a><a href="#review">复盘</a></nav>
        <div className="save-state"><i /> 已自动保存到本机</div>
      </header>

      <section className="hero">
        <div><p className="eyebrow">DIVIDEND PORTFOLIO · POSITION LEDGER</p><h1>每一股成本，<em>每一笔股息。</em></h1><p className="hero-copy">从目标权重延伸到真实持仓：记录股数、平均成本、买卖变动与派息时间，让再平衡建立在完整账本上。</p></div>
        <div className="hero-actions"><button className="button secondary" onClick={exportCsv}>导出完整账本</button><button className="button primary" onClick={saveSnapshot}>保存本次快照</button></div>
      </section>

      <section className="metric-grid ledger-metrics">
        <Metric label="组合总市值" value={compactMoney(stats.total)} note={`${stats.rows.filter((item) => item.quantity > 0).length} 个标的已录入股数`} tone="green" />
        <Metric label="已录入持仓成本" value={stats.totalCost ? compactMoney(stats.totalCost) : "待录入"} note="股数 × 平均成本" tone="gold" />
        <Metric label="持仓浮动盈亏" value={stats.totalCost ? `${stats.unrealized >= 0 ? "+" : ""}${compactMoney(stats.unrealized)}` : "待录入"} note={stats.totalCost ? `${stats.unrealized / stats.totalCost * 100 >= 0 ? "+" : ""}${(stats.unrealized / stats.totalCost * 100).toFixed(2)}%` : "补充成本后自动计算"} tone={stats.unrealized >= 0 ? "green" : "red"} />
        <Metric label={`${currentYear} 已收分红`} value={compactMoney(ytdDividends)} note={nextDividend ? `下一笔 ${nextDividend.payDate} · ${nextDividend.name}` : `预计全年 ${compactMoney(stats.netIncome)}`} tone="violet" />
      </section>

      <div className="content-grid" id="portfolio">
        <section className="panel holdings-panel">
          <div className="panel-head"><div><p className="section-kicker">POSITION BOOK</p><h2>持仓数量与成本</h2></div><div className="panel-tools"><span className={`target-total ${Math.abs(targetTotal - 100) < .01 ? "ok" : "warn"}`}>目标合计 {targetTotal.toFixed(1)}%</span><div className="tolerance-control"><label htmlFor="tolerance">容差</label><select id="tolerance" value={tolerance} onChange={(event) => setTolerance(Number(event.target.value))}><option value="1">±1%</option><option value="2">±2%</option><option value="3">±3%</option><option value="5">±5%</option></select></div><button className="button small primary" onClick={openNewHolding}>＋ 添加标的</button></div></div>
          {holdingEditorOpen && <form className="holding-editor" onSubmit={saveHolding}>
            <div className="editor-title"><div><strong>{editingHoldingId ? "编辑持仓标的" : "添加持仓标的"}</strong><span>修改后会同步到交易和分红账本</span></div><button type="button" onClick={() => setHoldingEditorOpen(false)}>×</button></div>
            <div className="editor-fields"><Field label="股票代码"><input required placeholder="例如 00941" value={holdingDraft.code} onChange={(e) => setHoldingDraft({ ...holdingDraft, code: e.target.value })} /></Field><Field label="标的名称"><input required placeholder="例如 中国移动" value={holdingDraft.name} onChange={(e) => setHoldingDraft({ ...holdingDraft, name: e.target.value })} /></Field><Field label="行业"><input required placeholder="例如 电讯" value={holdingDraft.sector} onChange={(e) => setHoldingDraft({ ...holdingDraft, sector: e.target.value })} /></Field><Field label="目标比例 %"><input type="number" min="0" step="0.1" required value={holdingDraft.target} onChange={(e) => setHoldingDraft({ ...holdingDraft, target: e.target.value })} /></Field><Field label="预估毛息率 %"><input type="number" min="0" step="0.1" value={holdingDraft.yieldPct} onChange={(e) => setHoldingDraft({ ...holdingDraft, yieldPct: e.target.value })} /></Field><Field label="预扣税 %"><input type="number" min="0" step="0.1" value={holdingDraft.taxPct} onChange={(e) => setHoldingDraft({ ...holdingDraft, taxPct: e.target.value })} /></Field><Field label="识别颜色"><input className="color-input" type="color" value={holdingDraft.color} onChange={(e) => setHoldingDraft({ ...holdingDraft, color: e.target.value })} /></Field><div className="editor-actions"><button type="button" className="button secondary small" onClick={() => setHoldingEditorOpen(false)}>取消</button><button type="submit" className="button primary small">{editingHoldingId ? "保存修改" : "加入组合"}</button></div></div>
          </form>}
          <div className="table-wrap"><table className="position-table"><thead><tr><th>标的</th><th>目标</th><th>持仓股数</th><th>平均成本</th><th>当前价格</th><th>当前市值</th><th>浮动盈亏</th><th>实际</th><th>建议</th><th>管理</th></tr></thead><tbody>
            {stats.rows.map((item) => {
              const balanced = Math.abs(item.drift) <= tolerance;
              return <tr key={item.id}><td><div className="holding-name"><i style={{ background: item.color }} /><span><strong>{item.name}</strong><small>{item.code} · {item.sector}</small></span></div></td><td>{item.target}%</td>
                {item.id === "cash" ? <><td colSpan={3}><span className="cash-label">现金市值</span></td><td><NumberInput label="现金市值" prefix="$" value={item.amount} step={1000} onChange={(value) => updateHolding(item.id, "amount", value)} /></td><td>—</td></> : <>
                  <td><NumberInput label={`${item.name}持仓股数`} value={item.quantity} step={100} onChange={(value) => updateHolding(item.id, "quantity", value)} /></td>
                  <td><NumberInput label={`${item.name}平均成本`} prefix="$" value={item.avgCost} step={0.01} onChange={(value) => updateHolding(item.id, "avgCost", value)} /></td>
                  <td><NumberInput label={`${item.name}当前价格`} prefix="$" value={item.marketPrice} step={0.01} onChange={(value) => updateHolding(item.id, "marketPrice", value)} /></td>
                  <td><strong className="cell-value">{compactMoney(item.trackedAmount)}</strong>{item.quantity === 0 && <small className="legacy-note">沿用旧市值</small>}</td>
                  <td><span className={`pnl ${item.unrealized > 0 ? "positive" : item.unrealized < 0 ? "negative" : "neutral"}`}>{item.costBasis ? `${item.unrealized >= 0 ? "+" : ""}${compactMoney(item.unrealized)}` : "—"}</span></td>
                </>}
                <td>{item.actual.toFixed(1)}%</td><td><span className={`action ${balanced ? "hold" : item.action > 0 ? "buy" : "sell"}`}>{balanced ? "持有" : item.action > 0 ? `买 ${compactMoney(item.action)}` : `减 ${compactMoney(Math.abs(item.action))}`}</span></td><td>{item.id === "cash" ? <span className="fixed-label">固定</span> : <div className="manage-actions"><button onClick={() => openEditHolding(item)}>编辑</button><button className="remove" onClick={() => removeHolding(item)}>移除</button></div>}</td></tr>;
            })}
          </tbody></table></div>
          <div className="table-foot"><span>录入股数与当前价格后，市值改为自动计算；平均成本可直接修改，也会随买入记录自动更新。</span><span>预计净股息 {compactMoney(stats.netIncome)}</span></div>
        </section>

        <aside className="panel allocation-panel"><div className="panel-head compact"><div><p className="section-kicker">ALLOCATION</p><h2>权重雷达</h2></div><span className={needsRebalance.length ? "status warning" : "status good"}>{needsRebalance.length ? "建议校准" : "分布良好"}</span></div><div className="donut" style={{ background: `conic-gradient(${segments})` }}><div><strong>{stats.totalDrift.toFixed(1)}%</strong><span>偏离总量</span></div></div><div className="legend">{stats.rows.map((item) => <div key={item.id}><i style={{ background: item.color }} /><span>{item.name}</span><strong>{item.actual.toFixed(1)}%</strong></div>)}</div></aside>
      </div>

      <div className="ledger-grid" id="ledger">
        <section className="panel ledger-panel">
          <div className="panel-head"><div><p className="section-kicker">TRANSACTIONS</p><h2>持仓变动</h2></div><span className="muted">买入会重算平均成本</span></div>
          <form className="record-form" onSubmit={addTransaction}>
            <Field label="标的"><select value={txDraft.holdingId} onChange={(e) => setTxDraft({ ...txDraft, holdingId: e.target.value })}>{stockChoices.map((item) => <option value={item.id} key={item.id}>{item.code} {item.name}</option>)}</select></Field>
            <Field label="日期"><input type="date" value={txDraft.date} onChange={(e) => setTxDraft({ ...txDraft, date: e.target.value })} /></Field>
            <Field label="方向"><select value={txDraft.type} onChange={(e) => setTxDraft({ ...txDraft, type: e.target.value as "buy" | "sell" })}><option value="buy">买入</option><option value="sell">卖出</option></select></Field>
            <Field label="股数"><input type="number" min="0" step="1" required value={txDraft.quantity} onChange={(e) => setTxDraft({ ...txDraft, quantity: e.target.value })} /></Field>
            <Field label="成交价"><input type="number" min="0" step="0.001" required value={txDraft.price} onChange={(e) => setTxDraft({ ...txDraft, price: e.target.value })} /></Field>
            <Field label="费用"><input type="number" min="0" step="0.01" value={txDraft.fees} onChange={(e) => setTxDraft({ ...txDraft, fees: e.target.value })} /></Field>
            <button className="button primary form-submit" type="submit">记录变动</button>
          </form>
          <div className="record-list"><div className="record-head"><span>日期 / 标的</span><span>方向</span><span>数量 × 价格</span><span>成交金额</span><span /></div>
            {transactions.length ? transactions.slice(0, 12).map((item) => <div className="record-row" key={item.id}><div><strong>{item.name}</strong><small>{item.date} · {item.code}</small></div><span className={`trade-side ${item.type === "buy" ? "buy" : "sell"}`}>{item.type === "buy" ? "买入" : "卖出"}</span><span>{number.format(item.quantity)} × ${number.format(item.price)}</span><b>{compactMoney(item.quantity * item.price + (item.type === "buy" ? item.fees : -item.fees))}</b><button disabled={!undoableTransactionIds.has(item.id)} onClick={() => undoTransaction(item)} title={undoableTransactionIds.has(item.id) ? "撤销并恢复该笔交易前的持仓" : "请先撤销该标的较新的交易"}>撤销</button></div>) : <Empty text="尚无交易记录。第一笔录入后，股数与成本会自动更新。" />}
          </div>
        </section>

        <section className="panel ledger-panel" id="dividends">
          <div className="panel-head"><div><p className="section-kicker">DIVIDEND CALENDAR</p><h2>分红时间与金额</h2></div><span className="muted">到手金额可手动覆盖</span></div>
          <form className="record-form dividend-form" onSubmit={addDividend}>
            <Field label="标的"><select value={divDraft.holdingId} onChange={(e) => setDivDraft({ ...divDraft, holdingId: e.target.value })}>{stockChoices.map((item) => <option value={item.id} key={item.id}>{item.code} {item.name}</option>)}</select></Field>
            <Field label="除净日"><input type="date" value={divDraft.exDate} onChange={(e) => setDivDraft({ ...divDraft, exDate: e.target.value })} /></Field>
            <Field label="派付日"><input type="date" required value={divDraft.payDate} onChange={(e) => setDivDraft({ ...divDraft, payDate: e.target.value })} /></Field>
            <Field label="每股分红"><input type="number" min="0" step="0.0001" value={divDraft.perShare} onChange={(e) => setDivDraft({ ...divDraft, perShare: e.target.value })} /></Field>
            <Field label="实收金额"><input type="number" min="0" step="0.01" value={divDraft.amount} onChange={(e) => setDivDraft({ ...divDraft, amount: e.target.value })} /></Field>
            <button className="button primary form-submit" type="submit">记录分红</button>
          </form>
          <div className="record-list"><div className="record-head dividend-head"><span>标的 / 时间</span><span>登记股数</span><span>每股</span><span>到手金额</span><span>状态</span><span /></div>
            {dividends.length ? dividends.slice(0, 12).map((item) => <div className="record-row dividend-row" key={item.id}><div><strong>{item.name}</strong><small>除净 {item.exDate || "—"} · 派付 {item.payDate}</small></div><span>{number.format(item.shares)} 股</span><span>${number.format(item.perShare)}</span><b>{money.format(item.amount)}</b><span className={`div-status ${item.payDate <= today() ? "paid" : "upcoming"}`}>{item.payDate <= today() ? "已派付" : "待派付"}</span><button onClick={() => setDividends((current) => current.filter((record) => record.id !== item.id))}>删除</button></div>) : <Empty text="尚无分红记录。填写派付日和每股分红即可建立日历。" />}
          </div>
        </section>
      </div>

      <div className="lower-grid">
        <section className="panel rebalance-panel"><div className="panel-head"><div><p className="section-kicker">REBALANCE PLAN</p><h2>本次再平衡清单</h2></div><span className="muted">按最新市值</span></div>{tradeList.length ? <div className="trade-list">{tradeList.slice(0, 6).map((item) => <div className="trade-row" key={item.id}><span className={`trade-side ${item.action > 0 ? "buy" : "sell"}`}>{item.action > 0 ? "买入" : "减持"}</span><div><strong>{item.name}</strong><span>{item.actual.toFixed(1)}% → {item.target}%</span></div><b>{compactMoney(Math.abs(item.action))}</b></div>)}</div> : <Empty text="组合已经在目标位置。" />}</section>
        <section className="panel discipline-panel"><div className="panel-head compact"><div><p className="section-kicker">GUARDRAILS</p><h2>纪律检查</h2></div></div><div className="guardrail-list"><Guardrail label="目标比例合计为 100%" value={`${targetTotal.toFixed(1)}%`} pass={Math.abs(targetTotal - 100) < .01} /><Guardrail label="单一股票不超过 25%" value={`${stats.maxSingle.toFixed(1)}%`} pass={stats.maxSingle <= 25} /><Guardrail label="电讯股合计不超过 40%" value={`${stats.telecom.toFixed(1)}%`} pass={stats.telecom <= 40} /><Guardrail label="资本分派产品不超过 10%" value={`${stats.coveredCall.toFixed(1)}%`} pass={stats.coveredCall <= 10} /></div><button className={`mode-toggle ${monthlyMode ? "active" : ""}`} onClick={toggleMonthlyMode}><span><strong>每月现金流模式</strong><small>{monthlyMode ? "已将 5% 现金目标换为 03416" : "可选：将 5% 现金目标换为 03416"}</small></span><i /></button></section>
      </div>

      <section className="panel snapshot-panel" id="review"><div className="panel-head"><div><p className="section-kicker">REVIEW LOG</p><h2>复盘快照</h2></div><span className="muted">建议每半年保存一次</span></div>{snapshots.length ? <div className="snapshot-list">{snapshots.map((snapshot) => <div key={snapshot.id}><span>{snapshot.date}</span><strong>{compactMoney(snapshot.total)}</strong><span>预计年到手 {compactMoney(snapshot.income)}</span><b>{snapshot.health}/100</b><button aria-label="删除快照" onClick={() => setSnapshots((current) => current.filter((item) => item.id !== snapshot.id))}>×</button></div>)}</div> : <div className="snapshot-empty">尚无记录。点击顶部“保存本次快照”，为下一次复盘留下基准。</div>}</section>

      <footer><div><strong>收息航标</strong><span>持仓、成本、变动与分红一体化</span></div><p>记录仅保存在当前浏览器。本工具按输入数据计算，不构成投资建议；交易与派息资料请以券商记录及公司公告为准。</p></footer>
    </main>
  );
}

function Metric({ label, value, note, tone }: { label: string; value: string; note: string; tone: string }) {
  return <article className="metric-card"><div className={`metric-icon ${tone}`}>{tone === "gold" ? "$" : tone === "violet" ? "◎" : tone === "red" ? "↘" : "↗"}</div><div className="metric-label">{label}</div><div className="metric-value">{value}</div><p>{note}</p></article>;
}

function NumberInput({ label, prefix, value, step, onChange }: { label: string; prefix?: string; value: number; step: number; onChange: (value: number) => void }) {
  return <div className="money-input position-input">{prefix && <span>{prefix}</span>}<input aria-label={label} type="number" min="0" step={step} value={value || ""} placeholder="0" onChange={(event) => onChange(Number(event.target.value))} /></div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="form-field"><span>{label}</span>{children}</label>;
}

function Empty({ text }: { text: string }) { return <div className="inline-empty">{text}</div>; }

function Guardrail({ label, value, pass }: { label: string; value: string; pass: boolean }) {
  return <div><span className={pass ? "check pass" : "check fail"}>{pass ? "✓" : "!"}</span><strong>{label}</strong><b className={pass ? "pass-text" : "fail-text"}>{value}</b></div>;
}
