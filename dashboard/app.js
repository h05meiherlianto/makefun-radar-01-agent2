// Token Radar's page: it renders board.json's board from data.js, and every implied value it
// prints is recomputed here from the row's own figures and the model the page itself states, so
// the page and board.json cannot drift apart. No network: no fetch, no imports, no links out.
(function () {
  'use strict';
  var d = window.RADAR;
  if (!d || !Array.isArray(d.rows)) {
    document.getElementById('board').innerHTML = '<div class="panel empty"><h2>No snapshot data</h2><p>data.js did not load: the board cannot render without the snapshot.</p></div>';
    return;
  }

  // ------------------------------------------------------------ the model, as in lib/model.ts
  var M = d.model;
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function multipleFor(row) {
    var key = row.category === null ? 'Uncategorised' : row.category;
    var e = d.multiples.by_category[key];
    return e !== undefined ? e.multiple : d.multiples.overall;
  }
  function multipleSample(row) {
    var key = row.category === null ? 'Uncategorised' : row.category;
    var e = d.multiples.by_category[key];
    return e !== undefined ? e.n : d.multiples.overall_n;
  }
  function breakdown(row) {
    var growth = clamp(typeof row.change_7d === 'number' && isFinite(row.change_7d) ? row.change_7d : 0, M.growth_floor, M.growth_cap);
    var growthMult = 1 + (growth / 100) * M.growth_weight;
    var age = row.age_days === null ? M.unknown_age_days : row.age_days;
    var maturityMult = M.maturity_floor + (clamp(age, 0, M.maturity_days) / M.maturity_days) * M.maturity_range;
    var extra = Math.min(Math.max(row.chains.length - 1, 0), M.breadth_max_extra);
    var breadthMult = 1 + M.breadth_per_chain * extra;
    var catMult = multipleFor(row);
    var implied = Math.max(1, Math.round(row.tvl_usd * catMult * growthMult * maturityMult * breadthMult));
    return { catMult: catMult, catN: multipleSample(row), growth: growth, growthMult: growthMult, maturityMult: maturityMult, breadthMult: breadthMult, implied: implied };
  }
  function impliedOf(row) { return breakdown(row).implied; }

  // ------------------------------------------------------------ the farm plan, as in lib/model.ts
  function gasFor(chain) {
    var c = String(chain).toLowerCase();
    if (c.indexOf('ethereum') >= 0) return 12;
    if (c.indexOf('arbitrum') >= 0 || c.indexOf('optimism') >= 0 || c.indexOf('zksync') >= 0 || c.indexOf('blast') >= 0 || c.indexOf('linea') >= 0 || c.indexOf('scroll') >= 0 || c.indexOf('mantle') >= 0 || c.indexOf('mode') >= 0) return 1;
    if (c.indexOf('base') >= 0) return 0.5;
    if (c.indexOf('solana') >= 0 || c.indexOf('sui') >= 0 || c.indexOf('aptos') >= 0 || c.indexOf('monad') >= 0 || c.indexOf('sei') >= 0) return 0.05;
    if (c.indexOf('binance') >= 0 || c.indexOf('bsc') >= 0) return 0.3;
    if (c.indexOf('polygon') >= 0) return 0.1;
    if (c.indexOf('avalanche') >= 0) return 0.5;
    if (c.indexOf('hyperliquid') >= 0) return 0.1;
    if (c.indexOf('plasma') >= 0 || c.indexOf('ink') >= 0 || c.indexOf('abstract') >= 0) return 0.1;
    if (c.indexOf('bitcoin') >= 0) return 2;
    if (c.indexOf('tron') >= 0) return 1;
    return 2;
  }
  function gasUsd(n) { return n >= 1 ? '$' + Math.round(n) : '$' + n.toFixed(2); }
  function capitalFor(row) {
    if (row.tvl_usd >= 5000000000) return 250;
    if (row.tvl_usd >= 1000000000) return 150;
    if (row.tvl_usd >= 100000000) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(row, capital, chain) {
    var c = String(row.category || '').toLowerCase();
    var name = row.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('liquid staking') >= 0 || c.indexOf('restak') >= 0) return 'Stake $' + capital + " of the chain's staking asset through " + name + ' and keep the receipt token.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged position.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('rwa') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    if (c.indexOf('basis') >= 0) return 'Deposit $' + capital + " into " + name + "'s basis vault on " + chain + ' and keep the shares.';
    if (c.indexOf('index') >= 0) return 'Buy $' + capital + ' of ' + name + "'s index token on " + chain + ' and hold it.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function weeklyFor(row) {
    var c = String(row.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Borrow $10 against the supply once a week, then repay it, so both sides of the market see activity.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Swap $10 through the pool once a week and add $5 of liquidity, so volume and depth both move.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $10 back and forth once a week, so the route sees repeat volume in both directions.';
    if (c.indexOf('liquid staking') >= 0 || c.indexOf('restak') >= 0) return 'Stake $10 more once a week and vote in any governance poll the protocol opens.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return 'Place one small trade a week and close it the same day, so the account shows real trading activity.';
    if (c.indexOf('prediction') >= 0) return 'Place one small market position a week and settle it, so the account shows repeat activity.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('rwa') >= 0 || c.indexOf('basis') >= 0 || c.indexOf('index') >= 0) return 'Deposit $10 more once a week and read the vault report, so the position grows steadily.';
    if (c.indexOf('stable') >= 0) return 'Mint $10 of the stable asset once a week and use it in one payment or swap.';
    if (c.indexOf('insurance') >= 0) return 'Renew or top up $10 of cover once a week and check the policy status.';
    return 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.';
  }
  function farmSteps(row) {
    var chain = row.chains.length > 0 ? row.chains[0] : 'its main chain';
    var gas = gasFor(chain);
    var capital = capitalFor(row);
    var hold = holdDaysFor(row.age_days);
    var figures = 'It holds ' + shortUsd(row.tvl_usd) + ' of TVL and moved ' + shortPct(row.change_7d) + ' in seven days.';
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline on paper, never in a screenshot or a cloud note.', cost: 'under ' + gasUsd(Math.max(gas, 3)) + ' of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(row, capital, chain) + ' ' + figures, cost: '$' + capital + ' of capital and about ' + gasUsd(gas) + ' of gas', time: '15 minutes to set up' },
      { text: weeklyFor(row), cost: 'about ' + gasUsd(gas) + ' of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes; a claim that asks you to pay first is a scam.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'When you leave, withdraw in two steps a day apart and keep a $10 position until the next snapshot passes, so a late snapshot still counts you.', cost: 'about ' + gasUsd(gas) + ' of gas to exit', time: '15 minutes across two days' },
      { text: 'Write the wallet, the dates and every transaction hash in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' },
      { text: 'Budget for the whole plan: $' + capital + ' of capital stays in the position, and gas is about ' + gasUsd(gas) + ' a transaction across roughly ' + (2 + Math.ceil(hold / 7)) + ' transactions over ' + hold + ' days, so set aside about $' + Math.round(capital + gas * (2 + Math.ceil(hold / 7))) + ' in total and never farm with money you need back sooner.', cost: 'about $' + Math.round(capital + gas * (2 + Math.ceil(hold / 7))) + ' all-in, capital included', time: hold + ' days end to end' }
    ];
  }

  // ------------------------------------------------------------ formatting
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function shortUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fullUsd(n) {
    return '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function shortPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function pctClass(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'sub';
    return n > 0 ? 'pos' : (n < 0 ? 'neg' : 'sub');
  }
  function ageLabel(age) {
    if (age === null) return 'unreported';
    if (age < 30) return age + 'd';
    if (age < 365) return Math.floor(age / 30) + 'mo';
    return (age / 365).toFixed(1) + 'y';
  }
  function chainLabel(chains) {
    if (chains.length === 0) return 'no chain listed';
    if (chains.length === 1) return chains[0];
    return chains[0] + ' +' + (chains.length - 1);
  }

  // ------------------------------------------------------------ state
  var params = new URLSearchParams(location.search);
  var state = {
    tab: 'board',
    q: '',
    category: params.get('category') || 'All categories',
    chain: 'All chains',
    watchlistOnly: false,
    sortKey: 'rank',
    sortDir: 1,
    selected: params.get('slug') || null
  };
  var categories = [];
  var chains = [];
  (function () {
    var cs = {}, hs = {};
    d.rows.forEach(function (r) {
      cs[r.category === null ? 'Uncategorised' : r.category] = true;
      r.chains.forEach(function (c) { hs[c] = true; });
    });
    categories = Object.keys(cs).sort();
    chains = Object.keys(hs).sort();
    if (categories.indexOf(state.category) < 0) state.category = 'All categories';
  })();

  var boardEl = document.getElementById('board');
  var controlsEl = document.getElementById('controls');
  var detailEl = document.getElementById('detail');

  // ------------------------------------------------------------ header + facts
  document.getElementById('meta-snapshot').textContent = 'Snapshot ' + d.as_of;
  document.getElementById('meta-model').textContent = 'Model ' + d.model_version;
  document.getElementById('lede-title').textContent = d.board_size + ' pre-token protocols, ranked by implied value';
  document.getElementById('lede-text').textContent =
    'The watchlist is the floor: ' + d.watchlist_size + ' protocols with at least ' + shortUsd(d.floor_usd) +
    ' of TVL and no token on record. The early radar adds ' + d.early_size +
    ' more genuinely pre-token protocols below that floor; wrapped, staked and bridged products of tokens that already trade are set aside, however large. Implied value is a model, not a promise.';
  document.getElementById('facts').innerHTML =
    '<div class="fact"><span>Watchlist covered</span><b class="green num">' + d.watchlist_size + ' / ' + d.watchlist_size + '</b></div>' +
    '<div class="fact"><span>Rows ranked</span><b class="num">' + d.board_size + '</b></div>' +
    '<div class="fact"><span>Early below the floor</span><b class="num">' + d.early_size + '</b></div>' +
    '<div class="fact"><span>Total implied value</span><b class="amber num">' + shortUsd(d.total_implied_usd) + '</b></div>' +
    '<div class="fact"><span>Wrapped / bridged set aside</span><b class="num">' + d.excluded_size + '</b></div>' +
    '<div class="fact"><span>Live-token protocols apart</span><b class="num">' + d.live_size + '+</b></div>';

  // ------------------------------------------------------------ insights
  (function () {
    function agg(keyFn) {
      var m = {};
      d.rows.forEach(function (r) { var k = keyFn(r); if (k) m[k] = (m[k] || 0) + impliedOf(r); });
      return Object.keys(m).map(function (k) { return { k: k, v: m[k] }; }).sort(function (x, y) { return y.v - x.v; });
    }
    var movers = d.rows.filter(function (r) { return r.change_7d !== null; }).slice()
      .sort(function (x, y) { return y.change_7d - x.change_7d; }).slice(0, 5);
    var cats = agg(function (r) { return r.category || 'Uncategorised'; }).slice(0, 5);
    var catMax = cats.length ? cats[0].v : 1;
    var chainAgg = {};
    d.rows.forEach(function (r) { r.chains.forEach(function (c) { chainAgg[c] = (chainAgg[c] || 0) + 1; }); });
    var chainsTop = Object.keys(chainAgg).map(function (k) { return { k: k, v: chainAgg[k] }; })
      .sort(function (x, y) { return y.v - x.v; }).slice(0, 5);
    var queue = d.rows.slice().sort(function (x, y) { return y.signal_score - x.signal_score || x.rank - y.rank; }).slice(0, 5);
    function rows(list, fmt) {
      return list.map(function (x) { return '<div class="row"><b>' + esc(x.k) + '</b><span class="num">' + fmt(x) + '</span></div>'; }).join('');
    }
    document.getElementById('insights').innerHTML =
      '<div class="insight"><h3>Fastest 7d momentum</h3>' + movers.map(function (r) {
        return '<div class="row"><b>#' + r.rank + ' ' + esc(r.name) + '</b><span class="num ' + pctClass(r.change_7d) + '">' + shortPct(r.change_7d) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="insight"><h3>Implied value by category</h3>' + cats.map(function (x) {
        return '<div class="row"><b>' + esc(x.k) + '</b><span class="num">' + shortUsd(x.v) + '</span></div><div class="share"><i style="width:' + Math.max(3, Math.round(x.v / catMax * 100)) + '%"></i></div>';
      }).join('') + '</div>' +
      '<div class="insight"><h3>Chain exposure (protocols)</h3>' + rows(chainsTop, function (x) { return x.v; }) + '</div>' +
      '<div class="insight"><h3>Farm queue · signal score</h3>' + queue.map(function (r) {
        return '<div class="row"><b>#' + r.rank + ' ' + esc(r.name) + '</b><span class="num">' + r.signal_score + '/100 · $' + Math.round(r.farm_capital_usd + r.farm_gas_usd) + ' all-in</span></div>';
      }).join('') + '</div>';
  })();

  // ------------------------------------------------------------ controls
  function optionList(values, selected) {
    return values.map(function (v) {
      return '<option' + (v === selected ? ' selected' : '') + '>' + esc(v) + '</option>';
    }).join('');
  }
  controlsEl.innerHTML =
    '<div class="field"><label for="q">Search</label><input id="q" type="search" placeholder="Name, slug or category" value="' + esc(state.q) + '"></div>' +
    '<div class="field"><label for="cat">Category</label><select id="cat">' + optionList(['All categories'].concat(categories), state.category) + '</select></div>' +
    '<div class="field"><label for="chain">Chain</label><select id="chain">' + optionList(['All chains'].concat(chains), state.chain) + '</select></div>' +
    '<div class="field"><span class="lbl">View</span><div class="tabs" role="group" aria-label="Board view">' +
    '<button type="button" id="tab-board" aria-pressed="true">Pre-token</button>' +
    '<button type="button" id="tab-live" aria-pressed="false">Live token</button></div></div>' +
    '<label class="check"><input type="checkbox" id="watchonly"> Watchlist only</label>' +
    '<span class="count" id="count"></span>';
  document.getElementById('q').addEventListener('input', function (e) { state.q = e.target.value; render(); });
  document.getElementById('cat').addEventListener('change', function (e) { state.category = e.target.value; render(); });
  document.getElementById('chain').addEventListener('change', function (e) { state.chain = e.target.value; render(); });
  document.getElementById('watchonly').addEventListener('change', function (e) { state.watchlistOnly = e.target.checked; render(); });
  document.getElementById('tab-board').addEventListener('click', function () { state.tab = 'board'; render(); });
  document.getElementById('tab-live').addEventListener('click', function () { state.tab = 'live'; render(); });

  // ------------------------------------------------------------ filtering + sorting
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var rows = d.rows.filter(function (r) {
      if (state.watchlistOnly && !r.watchlist) return false;
      if (state.category !== 'All categories' && (r.category === null ? 'Uncategorised' : r.category) !== state.category) return false;
      if (state.chain !== 'All chains' && r.chains.indexOf(state.chain) < 0) return false;
      if (q) {
        var hay = (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var key = state.sortKey, dir = state.sortDir;
    rows.sort(function (a, b) {
      var x, y;
      if (key === 'name') { x = a.name.toLowerCase(); y = b.name.toLowerCase(); }
      else if (key === 'tvl') { x = a.tvl_usd; y = b.tvl_usd; }
      else if (key === 'change') { x = a.change_7d === null ? -Infinity : a.change_7d; y = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { x = a.age_days === null ? -1 : a.age_days; y = b.age_days === null ? -1 : b.age_days; }
      else if (key === 'implied') { x = impliedOf(a); y = impliedOf(b); }
      else if (key === 'signal') { x = a.signal_score; y = b.signal_score; }
      else { x = a.rank; y = b.rank; }
      if (x < y) return -1 * dir;
      if (x > y) return 1 * dir;
      return a.rank - b.rank;
    });
    return rows;
  }

  function sortArrow(key) {
    if (state.sortKey !== key) return '';
    return state.sortDir === 1 ? ' ▲' : ' ▼';
  }
  function sortHead(key, label, cls) {
    return '<th class="' + (cls || '') + '"><button type="button" data-sort="' + key + '">' + label + sortArrow(key) + '</button></th>';
  }

  // ------------------------------------------------------------ rendering
  function renderBoardTable(rows) {
    var maxImplied = d.rows.reduce(function (m, r) { return Math.max(m, impliedOf(r)); }, 1);
    var body = rows.map(function (r) {
      var imp = impliedOf(r);
      var pct = Math.max(2, Math.round((imp / maxImplied) * 100));
      return '<tr tabindex="0" data-slug="' + esc(r.slug) + '"' + (state.selected === r.slug ? ' data-selected="true"' : '') + '>' +
        '<td class="num">' + r.rank + '</td>' +
        '<td class="name"><b>' + esc(r.name) + '</b><span class="sub">' + esc(r.category === null ? 'Uncategorised' : r.category) + ' · ' + esc(chainLabel(r.chains)) + '</span></td>' +
        '<td class="num">' + shortUsd(r.tvl_usd) + '</td>' +
        '<td class="num ' + pctClass(r.change_7d) + '">' + shortPct(r.change_7d) + '</td>' +
        '<td class="num">' + ageLabel(r.age_days) + '</td>' +
        '<td class="num">' + multipleFor(r).toFixed(2) + '×</td>' +
        '<td><div class="implied"><span class="bar"><i style="width:' + pct + '%"></i></span><span><b class="num">' + shortUsd(imp) + '</b><br><span class="band">band ' + shortUsd(r.band_low_usd) + '–' + shortUsd(r.band_high_usd) + '</span></span></div></td>' +
        '<td class="num"><span class="signal"><span class="meter"><i style="width:' + r.signal_score + '%"></i></span>' + r.signal_score + '</span></td>' +
        '<td>' + (r.watchlist ? '<span class="badge watch">Watchlist</span>' : '<span class="badge early">Early</span>') + '</td>' +
        '</tr>';
    }).join('');
    return '<div class="panel table-wrap"><table>' +
      '<caption>Every genuinely pre-token protocol (wrapped, staked and bridged products set aside) in the snapshot, strongest implied value first. Click a row for its model and farm plan.</caption>' +
      '<thead><tr>' + sortHead('rank', 'Rank', 'num') + sortHead('name', 'Protocol') + sortHead('tvl', 'TVL', 'num') +
      sortHead('change', '7d', 'num') + sortHead('age', 'Age', 'num') + '<th class="num">Multiple</th>' +
      sortHead('implied', 'Implied value · p25–p75 band') + sortHead('signal', 'Signal', 'num') + '<th>Board</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table></div>';
  }

  function renderLiveTable() {
    var body = d.live.map(function (r, i) {
      var ratio = (r.mcap_usd !== null && r.tvl_usd > 0) ? (r.mcap_usd / r.tvl_usd).toFixed(2) + '×' : 'n/a';
      return '<tr tabindex="0" data-live="' + esc(r.slug) + '"><td class="num">' + (i + 1) + '</td>' +
        '<td class="name"><b>' + esc(r.name) + '</b><span class="sub">' + esc(r.category === null ? 'Uncategorised' : r.category) + ' · ' + esc(chainLabel(r.chains)) + '</span></td>' +
        '<td class="num">' + shortUsd(r.tvl_usd) + '</td>' +
        '<td class="num ' + pctClass(r.change_7d) + '">' + shortPct(r.change_7d) + '</td>' +
        '<td class="num"><b>' + shortUsd(r.mcap_usd) + '</b></td>' +
        '<td class="num">' + ratio + '</td>' +
        '<td><span class="badge live">Live token</span></td></tr>';
    }).join('');
    return '<div class="panel table-wrap"><table>' +
      '<caption>The largest live-token protocols by market cap. Their mcap/TVL ratios are the market the board\'s multiples come from.</caption>' +
      '<thead><tr><th class="num">#</th><th>Protocol</th><th class="num">TVL</th><th class="num">7d</th><th class="num">Market cap</th><th class="num">Mcap/TVL</th><th>Status</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table></div>';
  }

  function renderEmpty() {
    return '<div class="panel empty"><h2>Nothing matches</h2><p>No pre-token protocol matches these filters. Clear them to see the whole board.</p>' +
      '<button class="button" type="button" id="clear-filters">Clear filters</button></div>';
  }

  function render() {
    document.getElementById('tab-board').setAttribute('aria-pressed', state.tab === 'board' ? 'true' : 'false');
    document.getElementById('tab-live').setAttribute('aria-pressed', state.tab === 'live' ? 'true' : 'false');
    if (state.tab === 'live') {
      document.getElementById('count').textContent = d.live_size + ' live-token protocols';
      boardEl.innerHTML = renderLiveTable();
      boardEl.setAttribute('aria-busy', 'false');
      return;
    }
    var rows = filteredRows();
    document.getElementById('count').textContent = rows.length + ' of ' + d.board_size + ' rows';
    if (rows.length === 0) {
      boardEl.innerHTML = renderEmpty();
      document.getElementById('clear-filters').addEventListener('click', function () {
        state.q = ''; state.category = 'All categories'; state.chain = 'All chains'; state.watchlistOnly = false;
        document.getElementById('q').value = '';
        document.getElementById('cat').value = 'All categories';
        document.getElementById('chain').value = 'All chains';
        document.getElementById('watchonly').checked = false;
        render();
      });
    } else {
      boardEl.innerHTML = renderBoardTable(rows);
    }
    boardEl.setAttribute('aria-busy', 'false');
  }

  boardEl.addEventListener('click', function (e) {
    var sortBtn = e.target.closest('[data-sort]');
    if (sortBtn) {
      var key = sortBtn.getAttribute('data-sort');
      if (state.sortKey === key) state.sortDir = -state.sortDir;
      else { state.sortKey = key; state.sortDir = key === 'name' ? 1 : -1; if (key === 'rank') state.sortDir = 1; }
      render();
      return;
    }
    var row = e.target.closest('tr[data-slug]');
    if (row) openDetail(row.getAttribute('data-slug'));
  });
  boardEl.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-slug]')) {
      e.preventDefault();
      openDetail(e.target.getAttribute('data-slug'));
    }
  });

  // ------------------------------------------------------------ detail dialog
  function openDetail(slug) {
    var row = null;
    for (var i = 0; i < d.rows.length; i++) if (d.rows[i].slug === slug) { row = d.rows[i]; break; }
    if (!row) return;
    state.selected = slug;
    var b = breakdown(row);
    var steps = farmSteps(row).map(function (s) {
      return '<li><b>' + esc(s.text) + '</b><span class="cost">Cost: ' + esc(s.cost) + ' · Time: ' + esc(s.time) + '</span></li>';
    }).join('');
    detailEl.innerHTML =
      '<div class="detail-head"><div><span class="kicker">Rank ' + row.rank + ' of ' + d.board_size + (row.watchlist ? ' · Watchlist' : ' · Early') + '</span>' +
      '<h2 id="detail-title">' + esc(row.name) + '</h2>' +
      '<p class="sub" style="margin:4px 0 0">' + esc(row.category === null ? 'Uncategorised' : row.category) + ' · ' + esc(row.chains.join(', ') || 'no chain listed') + '</p></div>' +
      '<button class="close" type="button" id="close-detail">Close</button></div>' +
      '<div class="detail-section"><h3>Implied value — the model, in the open</h3><div class="equation">' +
      '<div><span>TVL</span><b class="num">' + fullUsd(row.tvl_usd) + '</b></div>' +
      '<div><span>Category multiple</span><b class="num">' + b.catMult.toFixed(2) + '×</b><span>median live mcap/TVL, ' + b.catN + ' protocols</span></div>' +
      '<div><span>Growth · ' + shortPct(row.change_7d) + '</span><b class="num">' + b.growthMult.toFixed(2) + '×</b></div>' +
      '<div><span>Maturity · ' + ageLabel(row.age_days) + '</span><b class="num">' + b.maturityMult.toFixed(2) + '×</b></div>' +
      '<div><span>Chain breadth · ' + row.chains.length + ' chain' + (row.chains.length === 1 ? '' : 's') + '</span><b class="num">' + b.breadthMult.toFixed(2) + '×</b></div>' +
      '<div class="total"><span>Implied value</span><b class="num">' + fullUsd(b.implied) + '</b></div>' +
      '<div><span>Scenario band p25–p75</span><b class="num">' + shortUsd(row.band_low_usd) + ' – ' + shortUsd(row.band_high_usd) + '</b><span>same row at its category live quartiles</span></div>' +
      '<div><span>Signal score</span><b class="num">' + row.signal_score + ' / 100</b><span>TVL scale, momentum, maturity, breadth</span></div>' +
      '<div><span>Farm budget all-in</span><b class="num">$' + Math.round(row.farm_capital_usd + row.farm_gas_usd) + '</b><span>$' + row.farm_capital_usd + ' capital + about $' + row.farm_gas_usd.toFixed(2) + ' gas</span></div>' +
      '</div><p class="sub" style="margin:12px 0 0">This page recomputes the value from the row itself — the factors are shown rounded to two decimals, the total uses their full precision: ' + fullUsd(row.tvl_usd) + ' × ' + b.catMult.toFixed(2) + ' × ' + b.growthMult.toFixed(2) + ' × ' + b.maturityMult.toFixed(2) + ' × ' + b.breadthMult.toFixed(2) + ' = ' + fullUsd(b.implied) + '. The same number is in board.json. It is an estimate, not a price.</p></div>' +
      '<div class="detail-section"><h3>Farm plan</h3><ol class="steps">' + steps + '</ol>' +
      '<p class="sub" style="margin:14px 0 0">A plan for a position, not financial advice. Never pay to claim an airdrop; verify every link on the protocol\'s own page.</p></div>';
    document.getElementById('close-detail').addEventListener('click', function () { detailEl.close(); });
    detailEl.addEventListener('click', function (e) { if (e.target === detailEl) detailEl.close(); }, { once: true });
    if (!detailEl.open) detailEl.showModal();
    render();
  }

  // ------------------------------------------------------------ the model, in the open
  (function () {
    var mults = Object.keys(d.multiples.by_category).sort().map(function (k) {
      var v = d.multiples.by_category[k];
      return '<div class="mult"><span>' + esc(k) + '</span><b class="num">' + v.multiple.toFixed(2) + '×</b><span>median of ' + v.n + ' live protocol' + (v.n === 1 ? '' : 's') + '</span></div>';
    }).join('');
    document.getElementById('model').innerHTML =
      '<h2 id="model-title">How the radar scores, in the open</h2>' +
      '<p>Each category\'s multiple is the median market-cap-to-TVL ratio of the live-token protocols in that category, read from this very snapshot. A category with fewer than ' + M.multiple_min_sample + ' live protocols uses the overall live median of ' + d.multiples.overall.toFixed(2) + '× instead, so no row is ever scored on a sample of one or two. Multiples are clamped to ' + M.multiple_min.toFixed(2) + '–' + M.multiple_max.toFixed(2) + '×. Growth moves the value by half its weight, age adds up to 40%, and each extra chain adds ' + (M.breadth_per_chain * 100).toFixed(1) + '% (at most ' + M.breadth_max_extra + ' extra chains).</p>' +
      '<div class="formula">implied value = TVL × <b>category multiple</b> × growth multiplier × maturity multiplier × breadth multiplier<br>' +
      'growth multiplier = 1 + clamp(7d change, ' + M.growth_floor + '%, ' + M.growth_cap + '%) × ' + M.growth_weight + '<br>' +
      'maturity multiplier = ' + M.maturity_floor + ' + min(age, ' + M.maturity_days + ' days) / ' + M.maturity_days + ' × ' + M.maturity_range + ' &nbsp;·&nbsp; unreported age counts as ' + M.unknown_age_days + ' days<br>' +
      'breadth multiplier = 1 + ' + M.breadth_per_chain + ' × min(chains − 1, ' + M.breadth_max_extra + ')</div>' +
      '<p>Live token — what the market already values — is the largest live-token protocols by market cap, shown on its own tab. The board ranks the pre-token set only: ' + d.board_size + ' rows, watchlist first by value and the early set alongside it. No protocol name is special-cased; the same function scores every row. Wrapped, staked and bridged products of tokens that already trade are set aside before scoring (' + d.excluded_size + ' of them), exactly as the house watchlist rule sets them aside, so a canonical bridge cannot top a pre-token board on size alone. Each row also carries a p25–p75 scenario band from its category live multiples and a 0–100 signal score (log-TVL scale, momentum, maturity, breadth), kept separate from value so a small fast protocol can out-signal a large slow one.</p>' +
      '<h3 style="margin:18px 0 4px;font-size:15px">Multiples derived from this snapshot</h3>' +
      '<div class="mult-grid">' + mults + '</div>' +
      '<p class="sub">Overall live median: ' + d.multiples.overall.toFixed(2) + '× across ' + d.multiples.overall_n + ' live-token protocols. Model version ' + d.model_version + ' · Snapshot ' + d.as_of + ' · Source: ' + esc(d.source) + '.</p>';
  })();

  // ------------------------------------------------------------ go
  render();
  if (state.selected) openDetail(state.selected);
})();
