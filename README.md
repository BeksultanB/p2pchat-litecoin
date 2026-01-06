## Litecoin RPC Microservice (Express + Prisma + MySQL)

Микросервис-прокладка для **Litecoin Core JSON-RPC**: создание адресов, отправка переводов, импорт/синхронизация транзакций и сохранение всего этого в **MySQL** через **Prisma**.

Также добавлено:
- **HD-кошелёк (BIP39)** → деривация адресов (BIP44/49/84 для Litecoin)
- **watch-only мониторинг** транзакций по адресам через ноду (импорт адреса в кошелёк ноды + авто-sync)
- минимальный UI: `GET /ui/`

### Быстрый старт (локально)

- Установи зависимости:

```bash
npm install
```

- Подними MySQL (опционально, для локальной разработки):

```bash
docker compose up -d
```

- Создай `.env` на основе `env.example` (в этой среде `.env.example` создавать нельзя, поэтому шаблон лежит без точки):

```bash
copy env.example .env
```

- Подними/обнови схему в MySQL (Prisma):

```bash
npx prisma generate
npx prisma db push
```

- Запусти сервис:

```bash
npm run dev
```

Сервис стартует на `http://localhost:3000`.

### Настройка Litecoin Core RPC (кратко)

Нужны `rpcuser/rpcpassword` и включённый RPC. Например (пример, не копируй слепо):

- `server=1`
- `rpcuser=...`
- `rpcpassword=...`
- `rpcbind=0.0.0.0`
- `rpcallowip=...`
- `rpcport=9332` (или testnet/regtest)

И выставь в `.env`:

- `LTC_RPC_URL` — например `http://127.0.0.1:9332`
- `LTC_RPC_USER`, `LTC_RPC_PASS`
- (опционально) `LTC_RPC_WALLET` — если используешь multiwallet и хочешь ходить в конкретный кошелёк через `/wallet/<name>`

### Безопасность

Если сервис доступен не только с localhost — **обязательно** включи API ключ:

- Укажи `API_KEY` в `.env`
- Передавай заголовок `x-api-key: <API_KEY>` во всех запросах к `/api/v1/*`

Рекомендуется:
- задать `SEED_ENCRYPTION_KEY` (иначе mnemonic будет храниться в БД в открытом виде с префиксом `plain:`)

### UI

- `GET /ui/` — минимальная страница для генерации seed, создания адреса, просмотра адресов/транзакций и ручного sync

### Роуты

База: `/api/v1`

#### Health

- `GET /health`

#### Информация о ноде

- `GET /node/info?wallet=walletname`

#### Адреса

- `POST /addresses`

Body:

```json
{
  "label": "client-1",
  "addressType": "bech32",
  "wallet": "walletname"
}
```

- `GET /addresses`
- `GET /addresses?wallet=walletname`
- `GET /addresses/:address/transactions?take=50&skip=0` — транзакции по конкретному адресу (берутся из MySQL)
- `GET /addresses/:address`

#### HD (BIP39 → адрес → мониторинг)

- `POST /hd/wallets` — создать HD-кошелёк (вернёт mnemonic один раз)

Body:

```json
{
  "label": "user-1",
  "strength": 128
}
```

- `GET /hd/wallets` — список HD-кошельков (без mnemonic)
- `GET /hd/wallets/:id` — кошелёк + последние адреса

- `POST /hd/wallets/:id/addresses` — деривировать следующий адрес и (опционально) импортировать в ноду как watch-only

Body:

```json
{
  "addressType": "bech32",
  "wallet": "walletname",
  "monitor": true,
  "rescan": false
}
```

#### Транзакции (хранение в MySQL)

- `GET /transactions?skip=0&take=50`
- `GET /transactions?wallet=walletname`
- `GET /transactions?address=ltc1...` (фильтр по адресу)
- `GET /transactions/:txid?wallet=walletname&import=true` (если нет в БД — подтянет с ноды и сохранит)
- `POST /transactions/import`

Body:

```json
{
  "txid": "....",
  "wallet": "walletname"
}
```

- `POST /transactions/sync` — подтянет список транзакций с ноды и импортирует в БД через `gettransaction`

Body:

```json
{
  "wallet": "walletname",
  "count": 100,
  "skip": 0,
  "includeWatchOnly": true
}
```

#### Переводы (sendtoaddress)

- `POST /transfers`

Body:

```json
{
  "toAddress": "ltc1....",
  "amount": "0.001",
  "comment": "test",
  "commentTo": "receiver",
  "subtractFeeFromAmount": false,
  "wallet": "walletname"
}
```

Ответ: `txid` + сохранённая транзакция (или минимальная запись, если нода не успела вернуть `gettransaction`).

---

Фоновый мониторинг:
- Если `AUTO_SYNC_INTERVAL_MS > 0`, сервис автоматически делает sync по **кошелькам**, в которых есть адреса с `isMonitored=true`.

Если хочешь, следующим шагом добавлю:
- поддержку `sendmany` / raw tx (`createrawtransaction` → `fundrawtransaction` → `signrawtransactionwithwallet` → `sendrawtransaction`)
- нормальную модель “переводов” (таблица Transfers + статусы)


