// Solana Token Check — frontend. All data comes from /api/check; this file
// only renders it and translates labels. No wallet, no signing, no trades.

const I18N = {
  en: {
    tagline: "Check before you buy",
    hero_title: "Paste a Solana token address. Get a risk card in ~10 seconds.",
    hero_sub: "Liquidity, pool age, mint & freeze authority, holder concentration and recent buy/sell pressure — every number traceable to its source.",
    check_btn: "Check token",
    try: "Try:",
    checking: "Checking… fetching CoinGecko + Solana data.",
    error_prefix: "Error: ",
    invalid: "Please paste a valid Solana token (mint) address.",
    flags_title: "Risk flags",
    holders_title: "Top holders",
    trades_title: "Recent trades (top pool)",
    col_holder: "Holder", col_share: "Share", col_side: "Side", col_price: "Price (USD)", col_volume: "Volume (USD)", col_time: "Time",
    how_title: "How it works",
    how_1: "You paste a Solana mint address. Nothing is signed, no wallet is connected, no trade happens.",
    how_2: "The server reads CoinGecko API (token info, top pools, recent trades) and Solana on-chain data (mint authority, largest accounts).",
    how_3: "A rule-based card scores the token on liquidity, pool age, authorities, concentration and sell pressure — with every number linked to its source.",
    attribution_note: "Powered by CoinGecko",
    disclaimer: "Educational tool only — not financial advice. Figures come from CoinGecko API (token, pools, trades) and Solana on-chain data (mint authority, largest accounts). Always do your own research.",
    footer: "Built for the CoinGecko × Superteam Long Tail hackathon (Consumer Apps track). Read-only — no wallet, no trades, no fees.",
    verdict_low: "Lower risk", verdict_medium: "Medium risk", verdict_high: "Higher risk",
    no_flags: "No risk flags triggered. That does not mean the token is safe — it means none of the checks above found a problem.",
    holders_unavailable: "Holder data unavailable from Solana RPC for this token.",
    trades_unavailable: "Recent trade data unavailable for the top pool.",
    sources_label: "Sources: ",
    checked_in: (ms) => `Checked in ${(ms / 1000).toFixed(1)}s · Data mode: ${window.__dataMode || ""}`,
    f_price: "Price (USD)", f_fdv: "FDV", f_mcap: "Market cap", f_liq: "Top pool liquidity",
    f_pool: "Top pool", f_pool_age: "Pool age", f_vol24: "Volume 24h", f_chg24: "Price change 24h",
    conclusion_low: "No major red flags in this check. Still verify the project yourself — a clean card is not a guarantee.",
    conclusion_medium: "A few things to watch — see the flags below before deciding anything.",
    conclusion_high: "Several red flags — treat this token with extra caution and dig into the flagged items.",
    flag: {
      liquidity_very_low: "Top pool liquidity is very low (under $10k) — a small sell can move the price a lot.",
      liquidity_low: "Top pool liquidity is low (under $100k).",
      liquidity_unknown: "Liquidity data was unavailable for this token.",
      pool_new_1d: "The top pool is less than a day old — very new, unproven.",
      pool_new_7d: "The top pool is less than a week old.",
      pool_age_unknown: "Pool creation date was unavailable.",
      mint_enabled: "Mint authority is still enabled — new tokens can be created by the authority holder.",
      freeze_enabled: "Freeze authority is still enabled — the authority holder can freeze token accounts.",
      authority_unknown: "Mint/freeze authority could not be read from Solana for this token.",
      concentration_very_high: "Top 10 holders own over 70% of supply — a few wallets can move the market.",
      concentration_high: "Top 10 holders own over 50% of supply.",
      top_holder_dominant: "The largest holder alone owns over 30% of supply.",
      holders_unknown: "Holder concentration could not be computed (Solana RPC data unavailable).",
      sell_pressure: "In the last 24h, sells clearly outnumbered buys on the top pool.",
      price_drop_24h: "Price is down 20% or more in the last 24h.",
    },
  },
  zh: {
    tagline: "买前先查一下",
    hero_title: "粘贴一个 Solana 代币地址，约 10 秒得到一张风险卡。",
    hero_sub: "流动性、池子年龄、mint / freeze 权限、持仓集中度、近期买卖压力——每个数字都能追溯到来源。",
    check_btn: "检查代币",
    try: "试试：",
    checking: "检查中…正在读取 CoinGecko 与 Solana 数据。",
    error_prefix: "出错：",
    invalid: "请粘贴有效的 Solana 代币（mint）地址。",
    flags_title: "风险提示",
    holders_title: "持仓前十",
    trades_title: "近期交易（最大池子）",
    col_holder: "持有人", col_share: "占比", col_side: "方向", col_price: "价格 (USD)", col_volume: "成交额 (USD)", col_time: "时间",
    how_title: "怎么运作",
    how_1: "你粘贴一个 Solana mint 地址。不签名、不连钱包、不交易。",
    how_2: "服务器读取 CoinGecko API（代币信息、头部池子、近期交易）和 Solana 链上数据（mint 权限、最大持有人）。",
    how_3: "按规则从流动性、池子年龄、权限、集中度、卖压打分，每个数字都标明来源。",
    attribution_note: "数据由 CoinGecko 提供",
    disclaimer: "仅供学习参考，不构成投资建议。数据来自 CoinGecko API（代币、池子、交易）与 Solana 链上数据（mint 权限、最大持有人）。请自行研究。",
    footer: "为 CoinGecko × Superteam Long Tail 黑客松（Consumer Apps 赛道）制作。只读——不连钱包、不交易、不收费。",
    verdict_low: "风险较低", verdict_medium: "风险中等", verdict_high: "风险较高",
    no_flags: "本次检查未触发风险提示。这不代表代币安全，只说明上述检查未发现问题。",
    holders_unavailable: "Solana RPC 未能提供该代币的持有人数据。",
    trades_unavailable: "最大池子的近期交易数据不可用。",
    sources_label: "来源：",
    checked_in: (ms) => `用时 ${(ms / 1000).toFixed(1)} 秒 · 数据模式：${window.__dataMode || ""}`,
    f_price: "价格 (USD)", f_fdv: "FDV", f_mcap: "市值", f_liq: "最大池子流动性",
    f_pool: "最大池子", f_pool_age: "池子年龄", f_vol24: "24h 成交额", f_chg24: "24h 涨跌",
    conclusion_low: "本次检查没有重大危险信号。仍请自行核实项目——干净的卡片不等于保证。",
    conclusion_medium: "有几处需要注意——决定前请看下面的风险提示。",
    conclusion_high: "多项危险信号——请格外谨慎，逐项核对被标记的内容。",
    flag: {
      liquidity_very_low: "最大池子流动性极低（低于 $10k），少量卖出就可能大幅影响价格。",
      liquidity_low: "最大池子流动性偏低（低于 $100k）。",
      liquidity_unknown: "该代币的流动性数据不可用。",
      pool_new_1d: "最大池子不到 1 天——非常新，未经验证。",
      pool_new_7d: "最大池子不到 1 周。",
      pool_age_unknown: "池子创建时间不可用。",
      mint_enabled: "Mint 权限仍开启——权限持有者可以增发代币。",
      freeze_enabled: "Freeze 权限仍开启——权限持有者可以冻结代币账户。",
      authority_unknown: "未能从 Solana 读取该代币的 mint / freeze 权限。",
      concentration_very_high: "前 10 持有人持有超过 70% 供应量——少数钱包即可影响市场。",
      concentration_high: "前 10 持有人持有超过 50% 供应量。",
      top_holder_dominant: "最大持有人单独持有超过 30% 供应量。",
      holders_unknown: "无法计算持仓集中度（Solana RPC 数据不可用）。",
      sell_pressure: "过去 24 小时，最大池子的卖单明显多于买单。",
      price_drop_24h: "过去 24 小时价格下跌 20% 或更多。",
    },
  },
};

let lang = localStorage.getItem("stc-lang") || "en";
const t = (key) => I18N[lang][key] ?? I18N.en[key] ?? key;

const $ = (id) => document.getElementById(id);

function applyI18n() {
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (I18N[lang][key]) el.textContent = I18N[lang][key];
  });
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  $("lang-en").classList.toggle("active", lang === "en");
  $("lang-zh").classList.toggle("active", lang === "zh");
  if (window.__lastResult) render(window.__lastResult);
}

function fmtUsd(n) {
  if (n == null || Number.isNaN(n)) return "—";
  if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
  if (n >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
  if (n >= 1) return "$" + n.toFixed(2);
  return "$" + n.toPrecision(3);
}

function fmtPrice(n) {
  if (n == null || Number.isNaN(n)) return "—";
  if (n >= 1) return "$" + n.toFixed(4);
  return "$" + n.toPrecision(3);
}

function fmtAge(iso) {
  if (!iso) return "—";
  const d = (Date.now() - new Date(iso).getTime()) / 86400000;
  if (Number.isNaN(d)) return "—";
  if (d < 1) return lang === "zh" ? `${Math.max(1, Math.round(d * 24))} 小时` : `${Math.max(1, Math.round(d * 24))}h`;
  if (d < 365) return lang === "zh" ? `${d.toFixed(0)} 天` : `${d.toFixed(0)}d`;
  return lang === "zh" ? `${(d / 365).toFixed(1)} 年` : `${(d / 365).toFixed(1)}y`;
}

function fmtPct(n) {
  if (n == null || Number.isNaN(n)) return "—";
  return (n >= 0 ? "+" : "") + n.toFixed(2) + "%";
}

function shortAddr(a) {
  return a ? a.slice(0, 6) + "…" + a.slice(-4) : "—";
}

function flagText(f) {
  const base = I18N[lang].flag[f.id] || I18N.en.flag[f.id] || f.id;
  let extra = "";
  if (f.value != null && typeof f.value === "number") {
    if (f.id.startsWith("liquidity")) extra = ` (${fmtUsd(f.value)})`;
    else if (f.id.startsWith("concentration") || f.id === "top_holder_dominant") extra = ` (${(f.value * 100).toFixed(1)}%)`;
    else if (f.id.startsWith("pool_new")) extra = ` (${fmtAge(new Date(Date.now() - f.value * 86400000).toISOString())})`;
    else if (f.id === "price_drop_24h") extra = ` (${f.value.toFixed(1)}%)`;
  }
  if (f.value && typeof f.value === "string") extra = ` (${shortAddr(f.value)})`;
  if (f.value && typeof f.value === "object") extra = ` (${f.value.buys} buys / ${f.value.sells} sells)`;
  return base + extra;
}

function render(data) {
  window.__lastResult = data;
  window.__dataMode = data.dataMode;
  const tk = data.token;
  $("result").hidden = false;
  $("token-name").textContent = `${tk.name || "?"} (${tk.symbol || "?"})`;
  $("token-address").textContent = data.address;
  const img = $("token-img");
  img.onerror = () => { img.hidden = true; };
  if (tk.imageUrl) { img.src = tk.imageUrl; img.hidden = false; } else img.hidden = true;

  const v = $("verdict");
  v.className = "verdict " + data.verdict.level;
  v.textContent = t("verdict_" + data.verdict.level);

  $("conclusion").textContent =
    t("conclusion_" + data.verdict.level) + " " + t("checked_in")(data.tookMs);

  const p = data.topPool;
  const facts = [
    [t("f_price"), fmtPrice(tk.priceUsd)],
    [t("f_fdv"), fmtUsd(tk.fdvUsd)],
    [t("f_mcap"), fmtUsd(tk.marketCapUsd)],
    [t("f_liq"), fmtUsd(p?.reserveUsd ?? tk.totalReserveUsd)],
    [t("f_pool"), p ? p.name : "—"],
    [t("f_pool_age"), fmtAge(p?.createdAt)],
    [t("f_vol24"), fmtUsd(p?.volumeH24Usd ?? tk.volumeH24Usd)],
    [t("f_chg24"), fmtPct(p?.priceChangeH24)],
  ];
  $("facts").innerHTML = facts.map(([k, val]) => `<div><dt>${k}</dt><dd>${val}</dd></div>`).join("");

  const flagsEl = $("flags");
  if (!data.flags.length) {
    flagsEl.innerHTML = `<li class="info"><span class="sev">OK</span>${t("no_flags")}</li>`;
  } else {
    flagsEl.innerHTML = data.flags.map((f) =>
      `<li class="${f.severity}"><span class="sev">${f.severity}</span>${flagText(f)}</li>`).join("");
  }

  const hb = $("holders-body");
  if (data.holders && tk.normalizedTotalSupply) {
    hb.innerHTML = data.holders.map((h, i) =>
      `<tr><td>${i + 1}</td><td class="mono">${shortAddr(h.address)}</td><td>${((h.uiAmount / tk.normalizedTotalSupply) * 100).toFixed(2)}%</td></tr>`).join("");
    $("holders-note").textContent = "";
  } else {
    hb.innerHTML = "";
    $("holders-note").textContent = t("holders_unavailable");
  }

  const tb = $("trades-body");
  if (data.trades && data.trades.length) {
    tb.innerHTML = data.trades.map((tr) =>
      `<tr><td class="${tr.kind}">${tr.kind}</td><td>${fmtPrice(tr.priceUsd)}</td><td>${fmtUsd(tr.volumeUsd)}</td><td>${tr.timestamp ? new Date(tr.timestamp).toLocaleString() : "—"}</td></tr>`).join("");
    const a = data.tradesAgg;
    $("trades-summary").textContent = a
      ? `Last ${a.count} trades: ${a.buys} buys / ${a.sells} sells · buy $${a.buyVolumeUsd.toFixed(0)} / sell $${a.sellVolumeUsd.toFixed(0)}`
      : "";
  } else {
    tb.innerHTML = "";
    $("trades-summary").textContent = t("trades_unavailable");
  }

  $("sources").textContent = t("sources_label") + data.sources.map((s) => s.name).join(" · ") +
    (data.unavailable?.length ? ` · ${lang === "zh" ? "部分数据不可用" : "partial data unavailable"}: ${data.unavailable.join(", ")}` : "");
}

async function runCheck(address) {
  const status = $("status");
  const btn = $("check-btn");
  status.className = "status";
  status.textContent = t("checking");
  btn.disabled = true;
  try {
    const res = await fetch(`/api/check?address=${encodeURIComponent(address)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    status.textContent = "";
    render(data);
    $("result").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) {
    status.className = "status error";
    status.textContent = t("error_prefix") + (e.message || e);
  } finally {
    btn.disabled = false;
  }
}

$("check-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const addr = $("address").value.trim();
  if (!addr) { $("status").className = "status error"; $("status").textContent = t("invalid"); return; }
  runCheck(addr);
});
document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    $("address").value = chip.getAttribute("data-address");
    runCheck(chip.getAttribute("data-address"));
  });
});
$("lang-en").addEventListener("click", () => { lang = "en"; localStorage.setItem("stc-lang", lang); applyI18n(); });
$("lang-zh").addEventListener("click", () => { lang = "zh"; localStorage.setItem("stc-lang", lang); applyI18n(); });

// Deep link: ?address=<mint> pre-fills and runs a check (handy for demos).
const params = new URLSearchParams(location.search);
const preset = params.get("address");
if (preset) {
  $("address").value = preset;
  if (params.get("lang") === "zh") { lang = "zh"; localStorage.setItem("stc-lang", lang); }
  applyI18n();
  runCheck(preset);
} else {
  applyI18n();
}
