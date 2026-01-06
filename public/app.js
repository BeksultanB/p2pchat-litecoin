const $ = (id) => document.getElementById(id);

function getApiKey() {
  return ($('apiKey').value || '').trim();
}

async function apiFetch(path, options = {}) {
  const headers = Object.assign({}, options.headers || {});
  const apiKey = getApiKey();
  if (apiKey) headers['x-api-key'] = apiKey;
  if (!headers['content-type'] && options.body) headers['content-type'] = 'application/json';

  const resp = await fetch(path, Object.assign({}, options, { headers }));
  const text = await resp.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (!resp.ok) {
    const err = new Error(`HTTP ${resp.status}`);
    err.response = json;
    throw err;
  }
  return json;
}

function pretty(x) {
  return JSON.stringify(x, null, 2);
}

function log(msg) {
  const el = $('log');
  el.textContent = `${new Date().toISOString()} ${msg}\n` + el.textContent;
}

$('btnHealth').addEventListener('click', async () => {
  try {
    const data = await apiFetch('/api/v1/health');
    log('health: ok');
    alert('OK');
    $('log').textContent = pretty(data) + '\n' + $('log').textContent;
  } catch (e) {
    log(`health: error ${e.message}`);
    $('log').textContent = pretty(e.response || { error: String(e) }) + '\n' + $('log').textContent;
    alert('Ошибка, см. лог');
  }
});

$('btnCreateWallet').addEventListener('click', async () => {
  $('walletOut').textContent = '';
  $('mnemonicOut').textContent = '';
  try {
    const label = ($('walletLabel').value || '').trim() || undefined;
    const strength = Number($('walletStrength').value || '128');

    const data = await apiFetch('/api/v1/hd/wallets', {
      method: 'POST',
      body: JSON.stringify({ label, strength })
    });

    $('walletOut').textContent = pretty(data.wallet);
    $('mnemonicOut').textContent = data.mnemonic || '';
    $('walletId').value = data.wallet?.id || '';
    log(`hd wallet created: ${data.wallet?.id || ''}`);
  } catch (e) {
    log(`create wallet: error ${e.message}`);
    $('walletOut').textContent = pretty(e.response || { error: String(e) });
  }
});

$('btnDerive').addEventListener('click', async () => {
  $('addressOut').textContent = '';
  try {
    const walletId = ($('walletId').value || '').trim();
    if (!walletId) throw new Error('Укажи HD Wallet ID');

    const addressType = $('addressType').value;
    const wallet = ($('rpcWallet').value || '').trim() || undefined;
    const monitor = $('monitor').checked;
    const rescan = $('rescan').checked;

    const data = await apiFetch(`/api/v1/hd/wallets/${encodeURIComponent(walletId)}/addresses`, {
      method: 'POST',
      body: JSON.stringify({ addressType, wallet, monitor, rescan })
    });

    $('addressOut').textContent = pretty(data);
    $('txAddress').value = data.address || '';
    $('syncWallet').value = (wallet || '').trim();
    log(`derived address: ${data.address || ''}`);
  } catch (e) {
    log(`derive address: error ${e.message}`);
    $('addressOut').textContent = pretty(e.response || { error: String(e) });
  }
});

$('btnListAddresses').addEventListener('click', async () => {
  $('addressesOut').textContent = '';
  try {
    const data = await apiFetch('/api/v1/addresses');
    $('addressesOut').textContent = pretty(data.items || data);
    log(`addresses: ${Array.isArray(data.items) ? data.items.length : 'ok'}`);
  } catch (e) {
    log(`list addresses: error ${e.message}`);
    $('addressesOut').textContent = pretty(e.response || { error: String(e) });
  }
});

$('btnLoadTx').addEventListener('click', async () => {
  $('txOut').textContent = '';
  try {
    const address = ($('txAddress').value || '').trim();
    if (!address) throw new Error('Укажи Address');

    const data = await apiFetch(`/api/v1/addresses/${encodeURIComponent(address)}/transactions?take=50`);
    $('txOut').textContent = pretty(data.items || data);
    log(`tx for address: ${address}`);
  } catch (e) {
    log(`load tx: error ${e.message}`);
    $('txOut').textContent = pretty(e.response || { error: String(e) });
  }
});

$('btnSync').addEventListener('click', async () => {
  $('txOut').textContent = '';
  try {
    const wallet = ($('syncWallet').value || '').trim() || undefined;

    const data = await apiFetch('/api/v1/transactions/sync', {
      method: 'POST',
      body: JSON.stringify({ wallet, count: 200, skip: 0, includeWatchOnly: true })
    });
    $('txOut').textContent = pretty(data);
    log(`sync done wallet=${wallet || '__default__'}`);
  } catch (e) {
    log(`sync error ${e.message}`);
    $('txOut').textContent = pretty(e.response || { error: String(e) });
  }
});


